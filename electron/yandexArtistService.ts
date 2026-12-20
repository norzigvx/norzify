import { DbTrack } from './database';
import { ArtistAlbum, SoundCloudService } from './soundcloudService';

const YM_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  Accept: 'application/json',
  Referer: 'https://music.yandex.ru/'
};

/* ---------------------------- Album dedup ---------------------------- */

const SUFFIX_RE =
  /\b(feat\.?|ft\.?|featuring|prod\.?|remix(es)?|deluxe|edition|expanded|remaster(ed)?|version|bonus|explicit|clean|single|ep|lp|сингл|делюкс|ремикс|издание|версия)\b.*$/i;

export function normalizeAlbumTitle(title: string): string {
  let s = (title || '').toLowerCase().replace(/ё/g, 'е');
  s = s.replace(/[([{【][^)\]}】]*[)\]}】]/g, ' ');
  s = s.replace(/\s[-–—]\s.*(remix|deluxe|edition|remaster|version|ep|single).*$/i, ' ');
  s = s.replace(SUFFIX_RE, ' ');
  s = s.replace(/[^\p{L}\p{N}\s]/gu, ' ');
  return s.replace(/\s+/g, ' ').trim();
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

const norm = (s: string) => (s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]/gu, '');

async function ymJson(url: string, timeout = 6000): Promise<any | null> {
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
  const target = norm(artistName);
  const exact = results.find((a) => norm(a.name) === target);
  return Number((exact || results[0]).id) || null;
}

export async function fetchYandexArtistAlbums(artistName: string, limit = 20): Promise<ArtistAlbum[]> {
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
    .map((a) => ({
      id: `ym_alb_${a.id}`,
      title: String(a.title) + (a.version ? ` (${a.version})` : ''),
      artist: String(a.artists?.[0]?.name || artistName),
      coverUrl: ymCover(a.coverUri || a.ogImage),
      year: a.year ? String(a.year) : a.releaseDate ? String(a.releaseDate).slice(0, 4) : '',
      trackCount: Number(a.trackCount) || 0,
      playbackCount: Number(a.likesCount) || 0,
      tracks: []
    }));
}

/** Resolves a Yandex album's tracklist into playable SoundCloud tracks (title + artist search). */
export async function resolveYandexAlbumViaSoundCloud(
  sc: SoundCloudService,
  ymAlbumId: string | number,
  artistName: string
): Promise<DbTrack[]> {
  const id = String(ymAlbumId).replace(/^ym_alb_/, '');
  const data = await ymJson(`https://api.music.yandex.net/albums/${id}/with-tracks`, 8000);
  const volumes: any[][] = data?.result?.volumes || [];
  const ymTracks = volumes.flat().filter((t) => t && t.title);
  const albumTitle = String(data?.result?.title || '');
  const albumCover = ymCover(data?.result?.coverUri);

  const results: (DbTrack | null)[] = new Array(ymTracks.length).fill(null);
  let cursor = 0;
  const worker = async () => {
    while (cursor < ymTracks.length) {
      const i = cursor++;
      const t = ymTracks[i];
      const artist = String(t.artists?.[0]?.name || artistName);
      const title = String(t.title) + (t.version ? ` ${t.version}` : '');
      try {
        const found = await sc.search(`${artist} ${title}`, 6);
        const nt = norm(t.title);
        const na = norm(artist);
        const best =
          found.find((f) => norm(f.title).includes(nt) && (norm(f.artist).includes(na) || norm(f.title).includes(na))) ||
          found.find((f) => norm(f.title).includes(nt)) ||
          null;
        if (best) {
          results[i] = {
            ...best,
            album: albumTitle || best.album,
            coverUrl: best.coverUrl || albumCover
          };
        }
      } catch {
        // skip
      }
    }
  };
  await Promise.all(Array.from({ length: 5 }, worker));
  const seen = new Set<string>();
  return results.filter((t): t is DbTrack => {
    if (!t || seen.has(t.id)) return false;
    seen.add(t.id);
    return true;
  });
}
