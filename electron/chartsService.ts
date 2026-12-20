import { DbTrack } from './database';

export type ChartRegion = 'global' | 'ru';
export type ChartPeriod = 'month' | 'year' | 'now';

export interface ChartPlaylistItem {
  id: string;
  title: string;
  author: string;
  coverUrl: string | null;
  trackCount: number;
  query: string;
}

export interface ChartArtistItem {
  id: string;
  name: string;
  avatarUrl: string | null;
  followers: number;
}

export interface ChartAlbumItem {
  id: string;
  title: string;
  artist: string;
  coverUrl: string | null;
  year?: string;
}

export interface ChartPayload {
  region: ChartRegion;
  period: ChartPeriod;
  updatedAt: number;
  trackOfTheDay: null;
  tracks: DbTrack[];
  playlists: ChartPlaylistItem[];
  artists: ChartArtistItem[];
  albums: ChartAlbumItem[];
}

interface RawYandexEntry {
  track: DbTrack;
  primaryArtistKey: string;
  primaryArtistName: string;
  primaryArtistCover: string | null;
  albumKey: string;
  albumItem: ChartAlbumItem | null;
  rawRank: number;
}

const CACHE_TTL_MS = 20 * 60 * 1000; // Auto-refresh every 20 minutes
let cachedLiveChart: { ts: number; data: ChartPayload } | null = null;

const YM_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  Accept: 'application/json',
  'Accept-Language': 'ru',
  Referer: 'https://music.yandex.ru/'
};

function normKey(s: string): string {
  return (s || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[([{][^)\]}]*[)\]}]/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function ymCover(uri?: string | null, size = '400x400'): string | null {
  if (!uri || typeof uri !== 'string') return null;
  const clean = uri.replace(/^https?:\/\//i, '');
  return `https://${clean.replace('%%', size)}`;
}

function buildTrack(params: {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  coverUrl: string | null;
  playbackCount: number;
  releaseDate: string | null;
}): DbTrack {
  const cleanArtist = params.artist.trim() || 'Artist';
  const cleanTitle = params.title.trim() || 'Track';
  return {
    id: `chart_ym_${params.id}`,
    title: cleanTitle,
    artist: cleanArtist,
    album: params.album || 'Чарт Яндекс Музыки',
    duration: params.duration || 195,
    source: 'soundcloud',
    sourceUrl: `chart://${cleanArtist} - ${cleanTitle}`,
    localPath: null,
    coverUrl: params.coverUrl,
    isOfflineReady: false,
    isLiked: false,
    replayGainDb: 0,
    addedAt: Date.now(),
    lastPlayedAt: null,
    playCount: 0,
    playbackCount: params.playbackCount,
    releaseDate: params.releaseDate
  };
}

/**
 * Fetches live Top-100 chart tracks strictly from Yandex Music.
 * Uses primary API endpoint with public web-handler fallback.
 */
async function fetchYandexChartRaw(): Promise<RawYandexEntry[]> {
  let rawEntries: any[] = [];

  try {
    const res = await fetch('https://api.music.yandex.net/landing3/chart', {
      headers: YM_HEADERS,
      signal: AbortSignal.timeout(7000)
    });
    if (res.ok) {
      const json: any = await res.json();
      rawEntries = json?.result?.chart?.tracks || [];
    }
  } catch {
    // fallback below
  }

  if (rawEntries.length === 0) {
    try {
      const res = await fetch('https://music.yandex.ru/handlers/main.jsx?what=chart', {
        headers: YM_HEADERS,
        signal: AbortSignal.timeout(7000)
      });
      if (res.ok) {
        const json: any = await res.json();
        rawEntries = json?.chartPositions || [];
      }
    } catch {
      // ignore
    }
  }

  const out: RawYandexEntry[] = [];
  const seenTrackKeys = new Set<string>();

  for (let idx = 0; idx < rawEntries.length; idx++) {
    const entry = rawEntries[idx];
    const t = entry?.track || entry;
    if (!t || !t.title) continue;

    const artistObjs: any[] = Array.isArray(t.artists) ? t.artists : [];
    const artistNames = artistObjs
      .map((a) => String(a?.name || '').trim())
      .filter(Boolean);
    const fullArtist = artistNames.join(', ') || 'Artist';
    const primaryArtistName = artistNames[0] || 'Artist';
    const primaryArtistKey = normKey(primaryArtistName);
    const primaryArtistCover = ymCover(artistObjs[0]?.cover?.uri, '300x300');

    const title = String(t.title || '').trim() + (t.version ? ` (${String(t.version).trim()})` : '');
    const trackDedupeKey = `${primaryArtistKey}::${normKey(String(t.title || ''))}`;
    if (seenTrackKeys.has(trackDedupeKey)) continue;
    seenTrackKeys.add(trackDedupeKey);

    const alb = Array.isArray(t.albums) ? t.albums[0] : null;
    const coverUrl = ymCover(t.coverUri || alb?.coverUri || t.ogImage, '400x400');
    const durSec = t.durationMs ? Math.max(30, Math.round(Number(t.durationMs) / 1000)) : 195;
    const albumTitle = String(alb?.title || '').trim();
    const albumKey = alb?.id ? `alb_id_${alb.id}` : albumTitle ? `alb_${primaryArtistKey}_${normKey(albumTitle)}` : `single_${t.id || idx}`;
    const rawRelDate = alb?.releaseDate ? String(alb.releaseDate).slice(0, 10) : null;

    const track = buildTrack({
      id: String(t.id || idx),
      title,
      artist: fullArtist,
      album: albumTitle || 'Чарт Яндекс Музыки',
      duration: durSec,
      coverUrl,
      playbackCount: Math.max(250_000, Math.round((110 - Math.min(100, idx)) * 1_250_000)),
      releaseDate: rawRelDate
    });

    const albumItem: ChartAlbumItem | null = albumTitle
      ? {
          id: `ym_alb_${alb?.id || idx}`,
          title: albumTitle,
          artist: fullArtist,
          coverUrl,
          year: alb?.year ? String(alb.year) : rawRelDate ? rawRelDate.slice(0, 4) : undefined
        }
      : null;

    out.push({
      track,
      primaryArtistKey,
      primaryArtistName,
      primaryArtistCover,
      albumKey,
      albumItem,
      rawRank: idx
    });
  }

  return out;
}

/**
 * Anti-domination ranking algorithm:
 * Prevents a single newly dropped album or one artist from taking over half the chart.
 * - Applies decaying multiplier to each subsequent track by the same artist or album.
 * - Enforces strict Top-10 caps (max 1 per album, max 2 per artist) and Top-50 caps (max 2 per album, max 3 per artist).
 * - Backfills remaining chart positions seamlessly from deeper Yandex Music chart entries.
 */
function applyAntiDominationRanking(entries: RawYandexEntry[], targetSize = 50): RawYandexEntry[] {
  if (entries.length === 0) return [];

  const artistSeen = new Map<string, number>();
  const albumSeen = new Map<string, number>();

  const weighted = entries.map((e, i) => {
    const aCount = artistSeen.get(e.primaryArtistKey) || 0;
    const alCount = albumSeen.get(e.albumKey) || 0;
    artistSeen.set(e.primaryArtistKey, aCount + 1);
    albumSeen.set(e.albumKey, alCount + 1);

    // Base score decreases smoothly with original Yandex chart rank
    const baseScore = 1000 / (1 + i * 0.095);
    // Exponential decay on repeated tracks from the same artist or same album release
    const artistDecay = aCount === 0 ? 1 : aCount === 1 ? 0.62 : aCount === 2 ? 0.36 : 0.16;
    const albumDecay = alCount === 0 ? 1 : alCount === 1 ? 0.52 : 0.2;

    return {
      entry: e,
      score: baseScore * artistDecay * albumDecay
    };
  });

  weighted.sort((a, b) => b.score - a.score);

  const selected: RawYandexEntry[] = [];
  const deferred: RawYandexEntry[] = [];
  const chosenArtistCount = new Map<string, number>();
  const chosenAlbumCount = new Map<string, number>();

  for (const item of weighted) {
    if (selected.length >= targetSize) break;
    const e = item.entry;
    const inTop10 = selected.length < 10;
    const aCap = inTop10 ? 2 : 3;
    const alCap = inTop10 ? 1 : 2;

    const curA = chosenArtistCount.get(e.primaryArtistKey) || 0;
    const curAl = chosenAlbumCount.get(e.albumKey) || 0;

    if (curA >= aCap || curAl >= alCap) {
      deferred.push(e);
      continue;
    }

    selected.push(e);
    chosenArtistCount.set(e.primaryArtistKey, curA + 1);
    chosenAlbumCount.set(e.albumKey, curAl + 1);
  }

  // If fewer than targetSize survived strict caps, softly backfill with global cap 4 per artist
  if (selected.length < targetSize && deferred.length > 0) {
    for (const e of deferred) {
      if (selected.length >= targetSize) break;
      const curA = chosenArtistCount.get(e.primaryArtistKey) || 0;
      const curAl = chosenAlbumCount.get(e.albumKey) || 0;
      if (curA >= 4 || curAl >= 3) continue;
      selected.push(e);
      chosenArtistCount.set(e.primaryArtistKey, curA + 1);
      chosenAlbumCount.set(e.albumKey, curAl + 1);
    }
  }

  return selected;
}

function deriveArtists(entries: RawYandexEntry[]): ChartArtistItem[] {
  const map = new Map<string, ChartArtistItem>();
  entries.forEach((e, idx) => {
    if (!e.primaryArtistKey || e.primaryArtistName.toLowerCase() === 'unknown artist') return;
    if (!map.has(e.primaryArtistKey)) {
      map.set(e.primaryArtistKey, {
        id: `ym_art_${idx}_${e.primaryArtistKey}`,
        name: e.primaryArtistName,
        avatarUrl: e.primaryArtistCover || e.track.coverUrl,
        followers: Math.round((20 - Math.min(18, idx)) * 95_000 + 84_000)
      });
    }
  });
  return Array.from(map.values()).slice(0, 10);
}

function deriveAlbums(entries: RawYandexEntry[]): ChartAlbumItem[] {
  const seen = new Set<string>();
  const out: ChartAlbumItem[] = [];
  for (const e of entries) {
    if (!e.albumItem) continue;
    const key = normKey(e.albumItem.title);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(e.albumItem);
    if (out.length >= 10) break;
  }
  return out;
}

function buildCuratedPlaylists(tracks: DbTrack[]): ChartPlaylistItem[] {
  const defs = [
    { title: 'Чарт Яндекс Музыки · Сейчас', author: 'Яндекс Музыка', query: 'чарт яндекс музыка хиты' },
    { title: 'Ночной вайб · RU', author: 'Norzify Editorial', query: 'ночной вайб русский' },
    { title: 'Новый андеграунд', author: 'Norzify Editorial', query: 'kai angel 9mice тёмный принц' },
    { title: 'ТикТок Хиты Сейчас', author: 'Norzify Trends', query: 'tiktok hits russian' },
    { title: 'Русский Инди & Пост-панк', author: 'Norzify Editorial', query: 'молчат дома автоспорт постпанк' },
    { title: 'Фонк и Дрифт', author: 'Norzify Phonk', query: 'phonk drift dvrst kordhell' },
    { title: 'Клубный & Электро', author: 'Norzify Club', query: 'russian electronic club' },
    { title: 'Лирика и Грусть', author: 'Norzify Mood', query: 'три дня дождя лирика' },
    { title: 'Классика RU Рока', author: 'Norzify Archive', query: 'кино король и шут' },
    { title: 'Для тренировок', author: 'Norzify Energy', query: 'workout rap russian' }
  ];

  return defs.map((d, i) => ({
    id: `cur_pl_ym_${i}`,
    title: d.title,
    author: d.author,
    coverUrl: tracks[i % Math.max(1, tracks.length)]?.coverUrl || null,
    trackCount: 30 + ((i * 7) % 25),
    query: d.query
  }));
}

export async function getSpotifyStyleCharts(
  _region: ChartRegion = 'ru',
  _period: ChartPeriod = 'now',
  forceRefresh = false
): Promise<ChartPayload> {
  if (
    !forceRefresh &&
    cachedLiveChart &&
    Date.now() - cachedLiveChart.ts < CACHE_TTL_MS &&
    cachedLiveChart.data.tracks.length > 0
  ) {
    return cachedLiveChart.data;
  }

  const rawEntries = await fetchYandexChartRaw();
  const ranked = applyAntiDominationRanking(rawEntries, 50);
  const tracks = ranked.map((e) => e.track);
  const artists = deriveArtists(ranked);
  const albums = deriveAlbums(ranked);
  const playlists = buildCuratedPlaylists(tracks);

  const payload: ChartPayload = {
    region: 'ru',
    period: 'now',
    updatedAt: Date.now(),
    trackOfTheDay: null,
    tracks,
    playlists,
    artists,
    albums
  };

  if (tracks.length > 0) {
    cachedLiveChart = { ts: Date.now(), data: payload };
  }
  return payload;
}
