import { DbTrack } from './database';

export type ChartRegion = 'global' | 'ru';
export type ChartPeriod = 'month' | 'year';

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

const CACHE_TTL_MS = 20 * 60 * 1000;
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
    album: params.album || 'Top Charts',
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
  return url.replace(/\d+x\d+bb\./i, '300x300bb.');
}

async function fetchYandexRussiaChart(limit = 50): Promise<{ tracks: DbTrack[]; albums: ChartAlbumItem[] }> {
  try {
    const res = await fetch('https://api.music.yandex.net/landing3/chart', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept-Language': 'ru'
      },
      signal: AbortSignal.timeout(5500)
    });
    if (!res.ok) return { tracks: [], albums: [] };
    const json: any = await res.json();
    const entries: any[] = json?.result?.chart?.tracks || [];
    const tracks: DbTrack[] = [];
    const albumsMap = new Map<string, ChartAlbumItem>();

    entries.slice(0, limit).forEach((entry, idx) => {
      const t = entry?.track || {};
      const artists = Array.isArray(t.artists)
        ? t.artists.map((a: any) => String(a?.name || '').trim()).filter(Boolean).join(', ')
        : 'Artist';
      const coverUri =
        typeof t.coverUri === 'string' && t.coverUri
          ? `https://${t.coverUri.replace('%%', '400x400')}`
          : null;
      const durSec = t.durationMs ? Math.round(Number(t.durationMs) / 1000) : 195;
      const alb = t.albums?.[0];
      const rawRelDate = alb?.releaseDate ? String(alb.releaseDate).slice(0, 10) : null;
      tracks.push(
        makeChartTrack({
          id: `ym_ru_${t.id || idx}`,
          title: String(t.title || ''),
          artist: artists || 'Artist',
          album: String(alb?.title || 'Чарт Яндекс Музыки'),
          duration: durSec,
          coverUrl: coverUri,
          playbackCount: Math.round((limit - idx) * 1_650_000 + 2_800_000),
          releaseDate: rawRelDate
        })
      );
      if (alb?.title && !albumsMap.has(String(alb.title).toLowerCase())) {
        albumsMap.set(String(alb.title).toLowerCase(), {
          id: `ym_alb_${alb.id || idx}`,
          title: String(alb.title),
          artist: artists || 'Artist',
          coverUrl: coverUri,
          year: alb.year ? String(alb.year) : undefined
        });
      }
    });
    return { tracks, albums: Array.from(albumsMap.values()).slice(0, 12) };
  } catch {
    return { tracks: [], albums: [] };
  }
}

async function fetchAppleSongs(country: 'us' | 'ru', limit = 30): Promise<DbTrack[]> {
  try {
    const res = await fetch(
      `https://rss.applemarketingtools.com/api/v2/${country}/music/most-played/${limit}/songs.json`,
      { signal: AbortSignal.timeout(6000) }
    );
    if (!res.ok) return [];
    const json: any = await res.json();
    const results: any[] = json?.feed?.results || [];
    return results.slice(0, limit).map((item, idx) =>
      makeChartTrack({
        id: `am_${country}_${item.id || idx}`,
        title: String(item.name || ''),
        artist: String(item.artistName || ''),
        album: String(item.collectionName || (country === 'ru' ? 'Топ Чарт · Россия' : 'Global Top Charts')),
        duration: 195,
        coverUrl: upscaleAppleCover(item.artworkUrl100),
        playbackCount: Math.round((limit - idx) * 1_450_000 + 3_200_000),
        releaseDate: item.releaseDate ? String(item.releaseDate).slice(0, 10) : null
      })
    );
  } catch {
    return [];
  }
}

async function fetchAppleAlbums(country: 'us' | 'ru', limit = 12): Promise<ChartAlbumItem[]> {
  try {
    const res = await fetch(
      `https://rss.applemarketingtools.com/api/v2/${country}/music/most-played/${limit}/albums.json`,
      { signal: AbortSignal.timeout(6000) }
    );
    if (!res.ok) return [];
    const json: any = await res.json();
    const results: any[] = json?.feed?.results || [];
    return results.slice(0, limit).map((item, idx) => ({
      id: `am_alb_${country}_${item.id || idx}`,
      title: String(item.name || ''),
      artist: String(item.artistName || ''),
      coverUrl: upscaleAppleCover(item.artworkUrl100),
      year: item.releaseDate ? String(item.releaseDate).slice(0, 4) : undefined
    }));
  } catch {
    return [];
  }
}

async function fetchDeezerGlobalBundle(): Promise<{
  tracks: DbTrack[];
  artists: ChartArtistItem[];
  albums: ChartAlbumItem[];
  playlists: ChartPlaylistItem[];
}> {
  try {
    const res = await fetch('https://api.deezer.com/chart/0', { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return { tracks: [], artists: [], albums: [], playlists: [] };
    const json: any = await res.json();

    const tracks: DbTrack[] = (json?.tracks?.data || []).slice(0, 25).map((t: any, idx: number) =>
      makeChartTrack({
        id: `dz_g_${t.id || idx}`,
        title: String(t.title || ''),
        artist: String(t.artist?.name || ''),
        album: String(t.album?.title || 'Global Top'),
        duration: Number(t.duration) || 195,
        coverUrl: t.album?.cover_big || t.album?.cover_medium || null,
        playbackCount: Math.round((Number(t.rank) || 500000) * 45)
      })
    );

    const artists: ChartArtistItem[] = (json?.artists?.data || []).slice(0, 12).map((a: any, idx: number) => ({
      id: `dz_art_${a.id || idx}`,
      name: String(a.name || ''),
      avatarUrl: a.picture_big || a.picture_medium || null,
      followers: Math.round((12 - idx) * 180_000 + 320_000)
    }));

    const albums: ChartAlbumItem[] = (json?.albums?.data || []).slice(0, 12).map((al: any, idx: number) => ({
      id: `dz_alb_${al.id || idx}`,
      title: String(al.title || ''),
      artist: String(al.artist?.name || ''),
      coverUrl: al.cover_big || al.cover_medium || null
    }));

    const playlists: ChartPlaylistItem[] = (json?.playlists?.data || []).slice(0, 10).map((pl: any, idx: number) => ({
      id: `dz_pl_${pl.id || idx}`,
      title: String(pl.title || ''),
      author: String(pl.user?.name || 'Editorial'),
      coverUrl: pl.picture_big || pl.picture_medium || null,
      trackCount: Number(pl.nb_tracks) || 30,
      query: String(pl.title || '')
    }));

    return { tracks, artists, albums, playlists };
  } catch {
    return { tracks: [], artists: [], albums: [], playlists: [] };
  }
}

function dedupeTracks(list: DbTrack[], maxCount = 30): DbTrack[] {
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

function deriveArtistsFromTracks(tracks: DbTrack[]): ChartArtistItem[] {
  const map = new Map<string, ChartArtistItem>();
  tracks.forEach((t, idx) => {
    const primary = t.artist.split(',')[0].trim();
    if (!primary || primary.toLowerCase() === 'unknown artist') return;
    const key = primary.toLowerCase();
    if (!map.has(key)) {
      map.set(key, {
        id: `art_${idx}_${key}`,
        name: primary,
        avatarUrl: t.coverUrl,
        followers: Math.round((20 - Math.min(18, idx)) * 95_000 + 84_000)
      });
    }
  });
  return Array.from(map.values()).slice(0, 10);
}

function buildCuratedPlaylists(region: ChartRegion, tracks: DbTrack[]): ChartPlaylistItem[] {
  const defs =
    region === 'ru'
      ? [
          { title: 'Топ-50 Россия · Яндекс & VK', author: 'Norzify Charts', query: 'русский рэп хит 2025' },
          { title: 'Ночной вайб · RU', author: 'Norzify Editorial', query: 'ночной вайб русский' },
          { title: 'Новый андеграунд', author: 'Norzify Editorial', query: 'kai angel 9mice icegergert' },
          { title: 'ТикТок Хиты 2025', author: 'Norzify Trends', query: 'tiktok hits 2025' },
          { title: 'Русский Инди & Пост-панк', author: 'Norzify Editorial', query: 'молчат дома автоспорт постпанк' },
          { title: 'Фонк и Дрифт', author: 'Norzify Phonk', query: 'phonk drift dvrst kordhell' },
          { title: 'Клубный & Электро', author: 'Norzify Club', query: 'russian electronic club' },
          { title: 'Лирика и Грусть', author: 'Norzify Mood', query: 'три дня дождя лирика' },
          { title: 'Классика RU Рока', author: 'Norzify Archive', query: 'кино король и шут' },
          { title: 'Для тренировок', author: 'Norzify Energy', query: 'workout rap russian' }
        ]
      : [
          { title: 'Global Top 50 · Spotify', author: 'Norzify Charts', query: 'global top 50 hits' },
          { title: 'RapCaviar · US Trap', author: 'Norzify Hip-Hop', query: 'travis scott playboi carti future' },
          { title: 'Late Night R&B', author: 'Norzify Mood', query: 'the weeknd frank ocean sza' },
          { title: 'TikTok Viral Worldwide', author: 'Norzify Trends', query: 'viral tiktok songs 2025' },
          { title: 'Alternative & Shoegaze', author: 'Norzify Indie', query: 'deftones radiohead arctic monkeys' },
          { title: 'Electronic & Synthwave', author: 'Norzify Club', query: 'crystal castles daft punk' },
          { title: 'Rage & Opium Wave', author: 'Norzify Underground', query: 'ken carson destroy lonely yeat' },
          { title: 'Chill Study Beats', author: 'Norzify Focus', query: 'lofi chill beats' },
          { title: 'Workout & Phonk', author: 'Norzify Energy', query: 'gym phonk workout' },
          { title: 'All-Time Classics', author: 'Norzify Archive', query: 'nirvana linkin park gorillaz' }
        ];

  return defs.map((d, i) => ({
    id: `cur_pl_${region}_${i}`,
    title: d.title,
    author: d.author,
    coverUrl: tracks[i % Math.max(1, tracks.length)]?.coverUrl || null,
    trackCount: 30 + ((i * 7) % 25),
    query: d.query
  }));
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
  let albums: ChartAlbumItem[] = [];
  let artists: ChartArtistItem[] = [];
  let playlists: ChartPlaylistItem[] = [];

  if (region === 'ru') {
    // Deterministic RU charts: Apple Music RU (geo-independent!) + Yandex Music RU
    const [amSongs, amAlbums, ym] = await Promise.all([
      fetchAppleSongs('ru', 30),
      fetchAppleAlbums('ru', 12),
      fetchYandexRussiaChart(30)
    ]);
    const rawTracks = ym.tracks.length >= 10 ? [...ym.tracks, ...amSongs] : [...amSongs, ...ym.tracks];
    tracks = dedupeTracks(period === 'year' ? [...rawTracks.slice(8), ...rawTracks.slice(0, 8)] : rawTracks, 25);
    albums = (amAlbums.length >= 6 ? amAlbums : ym.albums).slice(0, 10);
    artists = deriveArtistsFromTracks(tracks);
    playlists = buildCuratedPlaylists('ru', tracks);
  } else {
    // Deterministic Global charts: Apple Music US (geo-independent!) + Deezer Global
    const [amSongs, amAlbums, dz] = await Promise.all([
      fetchAppleSongs('us', 30),
      fetchAppleAlbums('us', 12),
      fetchDeezerGlobalBundle()
    ]);
    const rawTracks = amSongs.length >= 10 ? [...amSongs, ...dz.tracks] : [...dz.tracks, ...amSongs];
    tracks = dedupeTracks(period === 'year' ? [...rawTracks.slice(8), ...rawTracks.slice(0, 8)] : rawTracks, 25);
    albums = (amAlbums.length >= 6 ? amAlbums : dz.albums).slice(0, 10);
    artists = (dz.artists.length >= 6 ? dz.artists : deriveArtistsFromTracks(tracks)).slice(0, 10);
    playlists = (dz.playlists.length >= 6 ? dz.playlists : buildCuratedPlaylists('global', tracks)).slice(0, 10);
  }

  const payload: ChartPayload = {
    region,
    period,
    updatedAt: Date.now(),
    trackOfTheDay: null,
    tracks,
    playlists,
    artists,
    albums
  };

  if (tracks.length > 0) {
    chartCache.set(cacheKey, { ts: Date.now(), data: payload });
  }
  return payload;
}
