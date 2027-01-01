import { DbTrack } from './database';
import { ArtistAlbum, SoundCloudService, isDerivativeOrMashup } from './soundcloudService';

const YM_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  Accept: 'application/json',
  'Accept-Language': 'ru',
  Referer: 'https://music.yandex.ru/'
};

/* ---------------------------- Album & Track dedup ---------------------------- */

const SUFFIX_RE =
  /\b(feat\.?|ft\.?|featuring|prod\.?|remix(es)?|deluxe|edition|expanded|remaster(ed)?|version|bonus|explicit|clean|single|ep|lp|сингл|делюкс|ремикс|издание|версия)\b.*$/i;

const VARIANT_PENALTY_RE =
  /\b(slowed|reverb|sped\s*up|nightcore|8d|bass\s*boost|karaoke|instrumental|cover|кавер|минус|ремикс|remix|pitched|mashup|live)\b/i;

export function normalizeAlbumTitle(title: string): string {
  let s = (title || '').toLowerCase().replace(/ё/g, 'е');
  s = s.replace(/[([{【][^)\]}】]*[)\]}】]/g, ' ');
  s = s.replace(/\s[-–—]\s.*(remix|deluxe|edition|remaster|version|ep|single).*$/i, ' ');
  s = s.replace(SUFFIX_RE, ' ');
  s = s.replace(/[^\p{L}\p{N}\s]/gu, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

export function normalizeTrackTitle(title: string, artistHint?: string): string {
  let s = (title || '').toLowerCase().replace(/ё/g, 'е');
  if (artistHint) {
    const cleanA = artistHint.toLowerCase().replace(/ё/g, 'е').trim();
    if (cleanA.length >= 2) {
      const escaped = cleanA.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      s = s.replace(new RegExp(`^${escaped}\\s*[-–—:|]\\s*`, 'i'), '');
    }
  }
  s = s.replace(/[([{【][^)\]}】]*[)\]}】]/g, ' ');
  s = s.replace(/\b(feat\.?|ft\.?|featuring|prod\.?\s*by)\b.*$/i, ' ');
  s = s.replace(/[^\p{L}\p{N}\s]/gu, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

export function dedupTracksByTitle(tracks: DbTrack[], artistHint?: string): DbTrack[] {
  const seenIds = new Set<string>();
  const seenTitles = new Set<string>();
  const out: DbTrack[] = [];
  for (const t of tracks) {
    if (!t || !t.id) continue;
    if (seenIds.has(t.id)) continue;
    const key = normalizeTrackTitle(t.title, artistHint || t.artist);
    if (key && seenTitles.has(key)) continue;
    seenIds.add(t.id);
    if (key) seenTitles.add(key);
    out.push(t);
  }
  return out;
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

export function albumSimilarity(a: string, b: string): number {
  const na = normalizeAlbumTitle(a);
  const nb = normalizeAlbumTitle(b);
  if (!na || !nb) return na === nb ? 1 : 0;
  if (na === nb) return 1;
  const lev = 1 - levenshtein(na, nb) / Math.max(na.length, nb.length);
  const ta = new Set(na.split(' '));
  const tb = new Set(nb.split(' '));
  let inter = 0;
  ta.forEach((t) => {
    if (tb.has(t)) inter++;
  });
  const tok = inter / Math.max(ta.size, tb.size);
  return Math.max(lev, tok);
}

/** Strict dedup: keeps the first occurrence (or the one with more tracks). */
export function dedupAlbums(albums: ArtistAlbum[], threshold = 0.85): ArtistAlbum[] {
  const out: ArtistAlbum[] = [];
  for (const alb of albums) {
    const idx = out.findIndex((o) => albumSimilarity(o.title, alb.title) >= threshold);
    if (idx === -1) {
      out.push(alb);
    } else {
      const kept = out[idx];
      if (!kept.tracks.length && alb.tracks.length) out[idx] = alb;
      else if (!kept.coverUrl && alb.coverUrl) kept.coverUrl = alb.coverUrl;
    }
  }
  return out;
}

/* --------------------------- Yandex Music --------------------------- */

const normCompact = (s: string) => (s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]/gu, '');

function tokenOverlap(a: string, b: string): number {
  const ta = new Set(a.split(' ').filter((w) => w.length >= 2));
  const tb = new Set(b.split(' ').filter((w) => w.length >= 2));
  if (ta.size === 0 || tb.size === 0) return 0;
  let inter = 0;
  ta.forEach((w) => {
    if (tb.has(w)) inter++;
  });
  return inter / Math.max(ta.size, tb.size);
}

async function ymJson(url: string, timeout = 6500): Promise<any | null> {
  try {
    const res = await fetch(url, { headers: YM_HEADERS, signal: AbortSignal.timeout(timeout) });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function ymCover(uri?: string | null): string | null {
  if (!uri) return null;
  return `https://${String(uri).replace('%%', '400x400')}`;
}

async function findYandexArtistId(artistName: string): Promise<number | null> {
  const data = await ymJson(
    `https://api.music.yandex.net/search?type=artist&page=0&nocorrect=false&text=${encodeURIComponent(artistName)}`
  );
  const results: any[] = data?.result?.artists?.results || [];
  if (!results.length) return null;
  const target = normCompact(artistName);
  const exact = results.find((a) => normCompact(a.name) === target);
  return Number((exact || results[0]).id) || null;
}

const ymBannerCache = new Map<string, { url: string | null; expiresAt: number }>();

export async function fetchYandexArtistBanner(artistName: string): Promise<string | null> {
  const key = normCompact(artistName);
  if (!key) return null;
  const cached = ymBannerCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.url;

  try {
    const id = await findYandexArtistId(artistName);
    if (!id) {
      ymBannerCache.set(key, { url: null, expiresAt: Date.now() + 30 * 60 * 1000 });
      return null;
    }
    const brief = await ymJson(`https://api.music.yandex.net/artists/${id}/brief-info`, 5500);
    const artist = brief?.result?.artist;
    const allCovers: any[] = Array.isArray(brief?.result?.allCovers) ? brief.result.allCovers : [];

    // Prefer dedicated artist press photos / banners (from-artist-photos) in original aspect ratio
    const artistPhotos = allCovers.filter(
      (c) => c && c.uri && String(c.type || '').toLowerCase() === 'from-artist-photos'
    );
    const chosenUri: string | null =
      artistPhotos[1]?.uri ||
      artistPhotos[0]?.uri ||
      (artist?.cover?.uri && String(artist.cover.type || '').toLowerCase() === 'from-artist-photos'
        ? artist.cover.uri
        : null) ||
      artist?.ogImage ||
      null;

    const bannerUrl = chosenUri ? `https://${String(chosenUri).replace('%%', 'orig')}` : null;
    if (ymBannerCache.size > 200) {
      const oldest = ymBannerCache.keys().next().value;
      if (oldest) ymBannerCache.delete(oldest);
    }
    ymBannerCache.set(key, { url: bannerUrl, expiresAt: Date.now() + 60 * 60 * 1000 });
    return bannerUrl;
  } catch {
    return null;
  }
}

export async function fetchYandexArtistAlbums(artistName: string, limit = 36): Promise<ArtistAlbum[]> {
  const id = await findYandexArtistId(artistName);
  if (!id) return [];
  let list: any[] = [];
  const direct = await ymJson(`https://api.music.yandex.net/artists/${id}/direct-albums?page=0&page-size=${limit}`);
  list = direct?.result?.albums || [];
  if (!list.length) {
    const brief = await ymJson(`https://api.music.yandex.net/artists/${id}/brief-info`);
    list = brief?.result?.albums || [];
  }
  return list
    .filter((a) => a && a.id && a.title)
    .slice(0, limit)
    .map((a) => {
      const tc = Number(a.trackCount) || 0;
      const isSingle = String(a.type || '').toLowerCase() === 'single' || tc <= 1;
      return {
        id: `ym_alb_${a.id}`,
        title: String(a.title) + (a.version ? ` (${a.version})` : ''),
        artist: String(a.artists?.[0]?.name || artistName),
        kind: isSingle ? 'release' : 'album',
        coverUrl: ymCover(a.coverUri || a.ogImage),
        year: a.year ? String(a.year) : a.releaseDate ? String(a.releaseDate).slice(0, 4) : '',
        releaseDate: a.releaseDate ? String(a.releaseDate).slice(0, 10) : a.year ? `${a.year}-01-01` : '',
        trackCount: tc || 1,
        playbackCount: 0,
        tracks: []
      };
    });
}

function scoreSoundCloudCandidate(
  cand: DbTrack,
  targetTitleNorm: string,
  targetTitleCompact: string,
  targetArtistCompact: string,
  targetDurationSec: number,
  origHasVariantWord: boolean
): number {
  const candTitleNorm = normalizeTrackTitle(cand.title, cand.artist);
  const candTitleCompact = normCompact(candTitleNorm || cand.title);
  const candArtistCompact = normCompact(cand.artist);
  const candFullCompact = normCompact(`${cand.artist} ${cand.title}`);

  let score = 0;

  if (candTitleCompact && targetTitleCompact) {
    if (candTitleCompact === targetTitleCompact) {
      score += 110;
    } else if (candTitleCompact.includes(targetTitleCompact) || targetTitleCompact.includes(candTitleCompact)) {
      score += 75;
    } else {
      const sim = 1 - levenshtein(candTitleNorm, targetTitleNorm) / Math.max(1, candTitleNorm.length, targetTitleNorm.length);
      const ov = tokenOverlap(candTitleNorm, targetTitleNorm);
      score += Math.round(Math.max(sim, ov) * 70);
    }
  }

  if (targetArtistCompact.length >= 2) {
    if (candArtistCompact === targetArtistCompact) {
      score += 50;
    } else if (candArtistCompact.includes(targetArtistCompact) || candFullCompact.includes(targetArtistCompact)) {
      score += 36;
    }
  }

  if (targetDurationSec > 20 && cand.duration > 20) {
    const diff = Math.abs(cand.duration - targetDurationSec);
    if (diff <= 6) score += 28;
    else if (diff <= 15) score += 16;
    else if (diff > 60) score -= 22;
  }

  if (!origHasVariantWord && VARIANT_PENALTY_RE.test(cand.title)) {
    score -= 65;
  }

  if ((cand.playbackCount || 0) > 10000) score += 8;

  return score;
}

const resolvedYmAlbumCache = new Map<string, { tracks: DbTrack[]; expiresAt: number }>();
const inFlightYmAlbum = new Map<string, Promise<DbTrack[]>>();

/**
 * Resolves EVERY track of a Yandex album:
 * 1) Prefers a strictly verified FULL ORIGINAL SoundCloud track (exact duration ±12%, zero remixes/mashups/30s previews).
 * 2) For major-label / Go+ 30s-preview artists (e.g. Kanye West, Drake, Travis Scott) where SoundCloud has no clean full original,
 *    binds a clean YouTube Official Audio resolver (`ytorig://...`) while keeping the EXACT Yandex album cover, title & duration!
 */
export async function resolveYandexAlbumViaSoundCloud(
  sc: SoundCloudService,
  ymAlbumId: string | number,
  artistName: string
): Promise<DbTrack[]> {
  const id = String(ymAlbumId).replace(/^ym_alb_/, '');
  const cacheKey = `${id}::${normCompact(artistName)}`;
  const cached = resolvedYmAlbumCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.tracks;
  }
  const existingFlight = inFlightYmAlbum.get(cacheKey);
  if (existingFlight) {
    return existingFlight;
  }

  const promise = (async (): Promise<DbTrack[]> => {
    const data = await ymJson(`https://api.music.yandex.net/albums/${id}/with-tracks`, 9000);
    const volumes: any[][] = data?.result?.volumes || [];
    const ymTracks = volumes.flat().filter((t) => t && t.title);
    const albumTitle = String(data?.result?.title || '');
    const albumCover = ymCover(data?.result?.coverUri);
    const albumYear = data?.result?.year ? String(data.result.year) : '';

    const results: (DbTrack | null)[] = new Array(ymTracks.length).fill(null);
    let cursor = 0;

    const worker = async () => {
      while (cursor < ymTracks.length) {
        const i = cursor++;
        const t = ymTracks[i];
        const allArtists = Array.isArray(t.artists)
          ? t.artists.map((a: any) => String(a?.name || '').trim()).filter(Boolean)
          : [];
        const primaryArtist = allArtists[0] || artistName;
        const fullArtistDisplay = allArtists.join(', ') || artistName;
        const rawTitle = String(t.title || '').trim();
        const fullTitle = rawTitle + (t.version ? ` (${String(t.version).trim()})` : '');
        const targetTitleNorm = normalizeTrackTitle(rawTitle, primaryArtist);
        const targetTitleCompact = normCompact(targetTitleNorm || rawTitle);
        const targetArtistCompact = normCompact(primaryArtist);
        const targetDurationSec = t.durationMs ? Math.round(Number(t.durationMs) / 1000) : 0;
        const origHasVariantWord = VARIANT_PENALTY_RE.test(fullTitle);

        const isStrictOriginalSc = (c: DbTrack): boolean => {
          if (!c?.sourceUrl) return false;
          // Never bind genuine <=30s Go+ previews (but allow full-length SC tracks like OG Buda!)
          if (sc.isUrlTrue30sSnip(c.sourceUrl)) return false;
          if (c.duration > 0 && c.duration < 45 && targetDurationSec > 55) return false;
          // Strictly reject remixes, mashups, mixes, slowed/reverb, sped up, edits, covers, "Track A x Track B"
          if (!origHasVariantWord && isDerivativeOrMashup(c.title, fullTitle, fullArtistDisplay)) {
            return false;
          }
          // Strict duration match against official Yandex album track duration (blocks 10:01 mixes & 1:59 cuts!)
          if (targetDurationSec > 35 && c.duration > 0) {
            const maxDiff = Math.max(14, targetDurationSec * 0.12);
            if (Math.abs(c.duration - targetDurationSec) > maxDiff) return false;
          }
          return true;
        };

        const pickBest = (candidates: DbTrack[]) => {
          let best: DbTrack | null = null;
          let bestScore = -999;
          for (const c of candidates) {
            if (!isStrictOriginalSc(c)) continue;
            const scVal = scoreSoundCloudCandidate(
              c,
              targetTitleNorm,
              targetTitleCompact,
              targetArtistCompact,
              targetDurationSec,
              origHasVariantWord
            );
            if (scVal > bestScore) {
              bestScore = scVal;
              best = c;
            }
          }
          return { best, bestScore };
        };

        let searchPool: DbTrack[] = [];
        try {
          // Stage 1: Artist + exact title on SoundCloud
          searchPool = await sc.search(`${primaryArtist} ${rawTitle}`, 10);
          let picked = pickBest(searchPool);

          // Stage 2: Title + Artist (if no strong verified original yet)
          if (!picked.best || picked.bestScore < 105) {
            const p2 = await sc.search(`${rawTitle} ${primaryArtist}`, 8).catch(() => []);
            const c2 = pickBest([...searchPool, ...p2]);
            if (c2.bestScore > picked.bestScore) picked = c2;
            searchPool = [...searchPool, ...p2];
          }

          if (picked.best && picked.bestScore >= 95) {
            results[i] = {
              ...picked.best,
              title: fullTitle || picked.best.title,
              artist: fullArtistDisplay || picked.best.artist,
              album: albumTitle || picked.best.album,
              duration: targetDurationSec || picked.best.duration,
              coverUrl: albumCover || picked.best.coverUrl
            };
            continue;
          }
        } catch {
          // fall through to clean YouTube Official Audio resolver
        }

        // No clean full original on SoundCloud (e.g. Go+ 30s preview artist) -> resolve exact studio audio from YouTube
        // while preserving the album's EXACT cover art, title, artist & duration!
        const ytPayload = encodeURIComponent(
          JSON.stringify({
            artist: fullArtistDisplay,
            title: fullTitle,
            duration: targetDurationSec
          })
        );
        // Extract real source play count from the best matching official (even 30s-snipped) SoundCloud candidate first
        let poolPlays = 0;
        let bestPoolScore = 0;
        for (const cand of searchPool) {
          const pc = Number(cand.playbackCount) || 0;
          if (pc <= 0) continue;
          if (!origHasVariantWord && isDerivativeOrMashup(cand.title, fullTitle, fullArtistDisplay)) continue;
          const s = scoreSoundCloudCandidate(
            cand,
            targetTitleNorm,
            targetTitleCompact,
            targetArtistCompact,
            targetDurationSec,
            origHasVariantWord
          );
          if (s >= 90 && (s > bestPoolScore || (s === bestPoolScore && pc > poolPlays))) {
            bestPoolScore = s;
            poolPlays = pc;
          }
        }
        const knownPlays =
          poolPlays ||
          sc.getCachedPlaysByTitle(primaryArtist, rawTitle) ||
          sc.getCachedPlaysByTitle(artistName, rawTitle) ||
          sc.getCachedPlaysByTitle(primaryArtist, targetTitleNorm) ||
          0;
        results[i] = {
          id: `ym_yt_${id}_${t.id || i}`,
          title: fullTitle,
          artist: fullArtistDisplay,
          album: albumTitle || 'Album',
          duration: targetDurationSec,
          source: 'youtube',
          sourceUrl: `ytorig://${ytPayload}`,
          localPath: null,
          coverUrl: albumCover,
          isOfflineReady: false,
          isLiked: false,
          replayGainDb: 0,
          addedAt: Date.now(),
          lastPlayedAt: null,
          playCount: 0,
          playbackCount: knownPlays,
          popularity: knownPlays,
          isExplicit: Boolean(t.contentWarning === 'explicit'),
          releaseDate: albumYear ? `${albumYear}-01-01` : null
        };
      }
    };

    await Promise.all(Array.from({ length: 4 }, worker));
    const resolved = dedupTracksByTitle(
      results.filter((t): t is DbTrack => Boolean(t)),
      artistName
    );
    if (resolved.length > 0) {
      if (resolvedYmAlbumCache.size > 160) {
        const oldest = resolvedYmAlbumCache.keys().next().value;
        if (oldest) resolvedYmAlbumCache.delete(oldest);
      }
      resolvedYmAlbumCache.set(cacheKey, { tracks: resolved, expiresAt: Date.now() + 30 * 60 * 1000 });
    }
    return resolved;
  })();

  inFlightYmAlbum.set(cacheKey, promise);
  try {
    return await promise;
  } finally {
    inFlightYmAlbum.delete(cacheKey);
  }
}
