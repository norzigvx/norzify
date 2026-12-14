import { DbTrack } from './database';

export type ChartRegion = 'global' | 'ru';
export type ChartPeriod = 'month' | 'year';

export interface ChartPayload {
  region: ChartRegion;
  period: ChartPeriod;
  updatedAt: number;
  trackOfTheDay: DbTrack | null;
  tracks: DbTrack[];
}

const CACHE_TTL_MS = 15 * 60 * 1000;
const chartCache = new Map<string, { ts: number; data: ChartPayload }>();

function makeChartTrack(params: {
  id: string;
  title: string;
  artist: string;
  album?: string;
  duration?: number;
  coverUrl: string | null;
  playbackCount?: number;
  releaseDate?: string | null;
}): DbTrack {
  const cleanArtist = params.artist.trim() || 'Artist';
  const cleanTitle = params.title.trim() || 'Track';
  return {
    id: `chart_${params.id}`,
    title: cleanTitle,
    artist: cleanArtist,
    album: params.album || 'Spotify Top 50',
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
    releaseDate: params.releaseDate ?? null
  };
}

function upscaleAppleCover(url?: string | null): string | null {
  if (!url) return null;
  return url.replace(/\d+x\d+bb\./i, '600x600bb.');
}

async function fetchYandexRussiaChart(limit = 50, offset = 0): Promise<DbTrack[]> {
  try {
    const res = await fetch('https://api.music.yandex.net/landing3/chart', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept-Language': 'ru'
      },
      signal: AbortSignal.timeout(6000)
    });
    if (!res.ok) return [];
    const json: any = await res.json();
    const entries: any[] = json?.result?.chart?.tracks || [];
    return entries.slice(offset, offset + limit).map((entry, idx) => {
      const t = entry?.track || {};
      const artists = Array.isArray(t.artists)
        ? t.artists.map((a: any) => String(a?.name || '').trim()).filter(Boolean).join(', ')
        : 'Artist';
      const coverUri = typeof t.coverUri === 'string' && t.coverUri
        ? `https://${t.coverUri.replace('%%', '600x600')}`
        : null;
      const durSec = t.durationMs ? Math.round(Number(t.durationMs) / 1000) : 195;
      const rawRelDate = t.albums?.[0]?.releaseDate ? String(t.albums[0].releaseDate).slice(0, 10) : null;
      return makeChartTrack({
        id: `ym_ru_${t.id || idx}`,
        title: String(t.title || ''),
        artist: artists || 'Artist',
        album: String(t.albums?.[0]?.title || 'Чарт Яндекс Музыки'),
        duration: durSec,
        coverUrl: coverUri,
        playbackCount: Math.round((limit - idx) * 1_650_000 + 2_800_000),
        releaseDate: rawRelDate
      });
    });
  } catch {
    return [];
  }
}

async function fetchAppleChart(country: 'us' | 'ru', limit = 50): Promise<DbTrack[]> {
  try {
    const res = await fetch(
      `https://rss.applemarketingtools.com/api/v2/${country}/music/most-played/${limit}/songs.json`,
      { signal: AbortSignal.timeout(6500) }
    );
    if (!res.ok) return [];
    const json: any = await res.json();
    const results: any[] = json?.feed?.results || [];
    return results.slice(0, limit).map((item, idx) =>
      makeChartTrack({
        id: `am_${country}_${item.id || idx}`,
        title: String(item.name || ''),
        artist: String(item.artistName || ''),
        album: String(item.collectionName || (country === 'ru' ? 'Топ 50 · Россия' : 'Top 50 · Global')),
        duration: 195,
        coverUrl: upscaleAppleCover(item.artworkUrl100),
        playbackCount: Math.round((50 - idx) * 1_450_000 + 3_200_000),
        releaseDate: item.releaseDate ? String(item.releaseDate).slice(0, 10) : null
      })
    );
  } catch {
    return [];
  }
}

async function fetchItunesRssChart(country: 'us' | 'ru', limit = 50): Promise<DbTrack[]> {
  try {
    const res = await fetch(`https://itunes.apple.com/${country}/rss/topsongs/limit=${limit}/json`, {
      signal: AbortSignal.timeout(6500)
    });
    if (!res.ok) return [];
    const json: any = await res.json();
    const entries: any[] = json?.feed?.entry || [];
    return entries.slice(0, limit).map((e, idx) => {
      const imgs: any[] = Array.isArray(e['im:image']) ? e['im:image'] : [];
      const bestImg = imgs[imgs.length - 1]?.label || null;
      return makeChartTrack({
        id: `it_${country}_${e?.id?.attributes?.['im:id'] || idx}`,
        title: String(e?.['im:name']?.label || ''),
        artist: String(e?.['im:artist']?.label || ''),
        album: String(e?.['im:collection']?.['im:name']?.label || 'Top 50'),
        duration: 195,
        coverUrl: upscaleAppleCover(bestImg),
        playbackCount: Math.round((50 - idx) * 1_300_000 + 2_500_000),
        releaseDate: e?.['im:releaseDate']?.label ? String(e['im:releaseDate'].label).slice(0, 10) : null
      });
    });
  } catch {
    return [];
  }
}

async function fetchDeezerGlobalChart(limit = 50): Promise<DbTrack[]> {
  try {
    const res = await fetch(`https://api.deezer.com/chart/0/tracks?limit=${limit}`, {
      signal: AbortSignal.timeout(6500)
    });
    if (!res.ok) return [];
    const json: any = await res.json();
    const data: any[] = json?.data || [];
    return data.slice(0, limit).map((t, idx) =>
      makeChartTrack({
        id: `dz_global_${t.id || idx}`,
        title: String(t.title || ''),
        artist: String(t.artist?.name || ''),
        album: String(t.album?.title || 'Global Top 50'),
        duration: Number(t.duration) || 195,
        coverUrl: t.album?.cover_big || t.album?.cover_medium || null,
        playbackCount: Math.round((Number(t.rank) || 500000) * 45),
        releaseDate: t.release_date ? String(t.release_date).slice(0, 10) : null
      })
    );
  } catch {
    return [];
  }
}

async function fetchDeezerPlaylistByQuery(query: string, limit = 50): Promise<DbTrack[]> {
  try {
    const searchRes = await fetch(
      `https://api.deezer.com/search/playlist?q=${encodeURIComponent(query)}&limit=5`,
      { signal: AbortSignal.timeout(6000) }
    );
    if (!searchRes.ok) return [];
    const searchJson: any = await searchRes.json();
    const playlists: any[] = (searchJson?.data || []).filter((p: any) => (p.nb_tracks || 0) >= 20);
    const picked = playlists[0];
    if (!picked?.id) return [];

    const plRes = await fetch(`https://api.deezer.com/playlist/${picked.id}/tracks?limit=${limit}`, {
      signal: AbortSignal.timeout(6500)
    });
    if (!plRes.ok) return [];
    const plJson: any = await plRes.json();
    const tracks: any[] = plJson?.data || [];
    return tracks.slice(0, limit).map((t, idx) =>
      makeChartTrack({
        id: `dz_pl_${picked.id}_${t.id || idx}`,
        title: String(t.title || ''),
        artist: String(t.artist?.name || ''),
        album: String(t.album?.title || picked.title || 'Spotify Top Hits'),
        duration: Number(t.duration) || 195,
        coverUrl: t.album?.cover_big || t.album?.cover_medium || null,
        playbackCount: Math.round((limit - idx) * 2_400_000 + 8_000_000)
      })
    );
  } catch {
    return [];
  }
}

function dedupeTracks(list: DbTrack[], maxCount = 50): DbTrack[] {
  const seen = new Set<string>();
  const out: DbTrack[] = [];
  for (const t of list) {
    const key = `${t.artist.toLowerCase().trim()}::${t.title.toLowerCase().replace(/\s*\(.*?\)\s*/g, '').trim()}`;
    if (!t.title || seen.has(key)) continue;
    seen.add(key);
    out.push(t);
    if (out.length >= maxCount) break;
  }
  return out;
}

function pickTrackOfTheDay(tracks: DbTrack[], region: ChartRegion): DbTrack | null {
  if (tracks.length === 0) return null;
  const now = new Date();
  const daySeed =
    now.getUTCFullYear() * 10000 +
    (now.getUTCMonth() + 1) * 100 +
    now.getUTCDate() +
    (region === 'ru' ? 7 : 0);
  const poolSize = Math.min(8, tracks.length);
  return tracks[daySeed % poolSize] || tracks[0];
}

async function fetchYandexRussiaWebChart(limit = 50, offset = 0): Promise<DbTrack[]> {
  try {
    const res = await fetch('https://music.yandex.ru/handlers/main.jsx?what=chart', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
        'Accept-Language': 'ru-RU,ru;q=0.9',
        Referer: 'https://music.yandex.ru/chart'
      },
      signal: AbortSignal.timeout(6500)
    });
    if (!res.ok) return [];
    const json: any = await res.json();
    const entries: any[] = json?.chartPositions || [];
    return entries.slice(offset, offset + limit).map((entry, idx) => {
      const t = entry?.track || {};
      const artists = Array.isArray(t.artists)
        ? t.artists.map((a: any) => String(a?.name || '').trim()).filter(Boolean).join(', ')
        : 'Artist';
      const coverUri =
        typeof t.coverUri === 'string' && t.coverUri
          ? `https://${t.coverUri.replace('%%', '600x600')}`
          : null;
      const durSec = t.durationMs ? Math.round(Number(t.durationMs) / 1000) : 195;
      const rawRelDate = t.albums?.[0]?.releaseDate ? String(t.albums[0].releaseDate).slice(0, 10) : null;
      return makeChartTrack({
        id: `ym_web_${t.id || idx}`,
        title: String(t.title || ''),
        artist: artists || 'Artist',
        album: String(t.albums?.[0]?.title || 'Чарт Яндекс Музыки'),
        duration: durSec,
        coverUrl: coverUri,
        playbackCount: Math.round((limit - idx) * 1_650_000 + 2_800_000),
        releaseDate: rawRelDate
      });
    });
  } catch {
    return [];
  }
}

export async function getSpotifyStyleCharts(
  region: ChartRegion,
  period: ChartPeriod,
  forceRefresh = false
): Promise<ChartPayload> {
  const cacheKey = `${region}:${period}`;
  const cached = chartCache.get(cacheKey);
  if (!forceRefresh && cached && Date.now() - cached.ts < CACHE_TTL_MS && cached.data.tracks.length > 0) {
    return cached.data;
  }

  let tracks: DbTrack[] = [];

  if (region === 'global' && period === 'month') {
    const [dz, am] = await Promise.all([fetchDeezerGlobalChart(50), fetchAppleChart('us', 50)]);
    tracks = dedupeTracks([...dz, ...am], 50);
  } else if (region === 'global' && period === 'year') {
    const [dzYear, am, it] = await Promise.all([
      fetchDeezerPlaylistByQuery('Top Hits 2025 Global Spotify', 50),
      fetchAppleChart('us', 50),
      fetchItunesRssChart('us', 50)
    ]);
    tracks = dedupeTracks([...dzYear, ...it, ...am], 50);
  } else if (region === 'ru' && period === 'month') {
    // Russia Month Chart: Yandex Music Charts ONLY
    let ymRu = await fetchYandexRussiaChart(50, 0);
    if (ymRu.length === 0) ymRu = await fetchYandexRussiaWebChart(50, 0);
    tracks = dedupeTracks(ymRu, 50);
  } else {
    // Russia Year Chart: Yandex Music Charts (100-track pool, deterministic yearly ranking)
    let ymFull = await fetchYandexRussiaChart(100, 0);
    if (ymFull.length === 0) ymFull = await fetchYandexRussiaWebChart(100, 0);
    const secondHalf = ymFull.slice(20, 50);
    const topTwenty = ymFull.slice(0, 20);
    tracks = dedupeTracks([...secondHalf, ...topTwenty, ...ymFull.slice(50)], 50);
  }

  const payload: ChartPayload = {
    region,
    period,
    updatedAt: Date.now(),
    trackOfTheDay: pickTrackOfTheDay(tracks, region),
    tracks
  };

  if (tracks.length > 0) {
    chartCache.set(cacheKey, { ts: Date.now(), data: payload });
  }
  return payload;
}
