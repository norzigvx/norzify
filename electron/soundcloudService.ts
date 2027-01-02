import crypto from 'crypto';
import { DbTrack } from './database';
import { ResolvedStream } from './ytdlpService';
import type { ProxyService } from './proxyService';

interface ScTranscoding {
  url: string;
  preset?: string;
  snipped?: boolean;
  format?: {
    protocol?: string;
    mime_type?: string;
  };
}

export interface ArtistSummary {
  id: string;
  scUserId?: number;
  name: string;
  avatarUrl: string | null;
  followers: number;
  trackCount: number;
  permalinkUrl?: string;
  verified?: boolean;
}

export interface ArtistAlbum {
  id: string;
  scPlaylistId?: number;
  title: string;
  artist?: string;
  kind?: 'album' | 'release';
  coverUrl: string | null;
  year: string;
  releaseDate?: string;
  trackCount: number;
  playbackCount?: number;
  tracks: DbTrack[];
}

export interface ArtistProfile {
  name: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  followers: number;
  bio: string;
  verified?: boolean;
  tracks: DbTrack[];
  albums: ArtistAlbum[];
}

const UNOFFICIAL_ARTIST_RE =
  /\b(fan\s*page|fanpage|reupload|re-upload|archive|архив|перезалив|слив|сливы|leaks?|unofficial|tribute|slowed|reverb|sped\s*up|nightcore|lyrics|тексты|клипы|mashup|editz?)\b/i;

export const DERIVATIVE_KEYWORDS_RE =
  /\b(mashup|mash-up|mash\s+up|megamix|dj\s*mix|mix|blend|bootleg|flip|rework|remix|rmx|slowed|reverb|nightcore|sped\s*up|speed\s*up|8d|instrumental|karaoke|cover|tribute|acoustic|piano\s*(version|cover)?|guitar\s*(version|cover)?|lo-?fi|chopped|screwed|hardtekk|hardstyle|phonk|tiktok|transition|type\s*beat|live\s*(at|from|in|version|performance)?|unplugged|concert|pitched|bass\s*boost(ed)?|1\s*hour|loop|acapella|a\s*capella|vocals?\s*only|edit|ремикс|мэшап|микс|замедл\p{L}*|ускор\p{L}*|кавер|караоке|инструментал|минус|лайв)\b/iu;

const NOISE_TITLE_WORDS = new Set([
  'official', 'audio', 'video', 'music', 'lyric', 'lyrics', 'hd', 'hq', 'full',
  'original', 'explicit', 'clean', 'album', 'version', 'track', 'song', 'feat',
  'ft', 'prod', 'by', 'with', 'the', 'and', 'topic', 'vevo', 'records', 'music'
]);

function normWords(s: string): string[] {
  return (s || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\(prod\.?[^)]*\)|\[prod\.?[^\]]*\]|\(feat\.?[^)]*\)|\(ft\.?[^)]*\)|\(official[^)]*\)|\[official[^\]]*\]/gi, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

/**
 * Detects whether a candidate title is a mashup, mix, remix, slowed/sped-up, edit, cover, or multi-track blend
 * when the original target/query did NOT ask for one.
 */
export function isDerivativeOrMashup(candTitle: string, targetOrQuery: string, targetArtist = ''): boolean {
  const cLower = (candTitle || '').toLowerCase();
  const qLower = (targetOrQuery || '').toLowerCase();

  // Check explicit derivative keywords (remix, mashup, mix, slowed, edit, cover, live, etc.)
  const candKw = cLower.match(DERIVATIVE_KEYWORDS_RE);
  if (candKw && !qLower.includes(candKw[0])) {
    return true;
  }

  // Detect mashup/blend separators like "Track A x Track B", "Track A // Track B", "Track A vs Track B", "Track A + Track B"
  const hasMashupSep =
    /\s\/\/\s|\s\/\s|\svs\.?\s|\s×\s|\s\+\s/i.test(candTitle) &&
    !/\s\/\/\s|\s\/\s|\svs\.?\s|\s×\s|\s\+\s/i.test(targetOrQuery);
  if (hasMashupSep) return true;

  // " x " is often a mashup between two songs unless it's a known artist collab in targetArtist/targetOrQuery
  if (/\s+x\s+/i.test(candTitle) && !/\s+x\s+/i.test(targetOrQuery) && !/\s+x\s+/i.test(targetArtist)) {
    // Allow "Artist1 x Artist2 - TrackTitle" ONLY if the "x" is before " - " and matches artist words
    const dashIdx = candTitle.indexOf(' - ');
    const xIdx = candTitle.search(/\s+x\s+/i);
    const artistTokens = new Set(normWords(targetArtist));
    if (dashIdx === -1 || xIdx > dashIdx) {
      return true;
    }
    const beforeDashWords = normWords(candTitle.slice(0, dashIdx));
    const matchesArtist = beforeDashWords.some((w) => artistTokens.has(w));
    if (!matchesArtist) return true;
  }

  return false;
}

/**
 * Scores how strongly a track matches the original studio version for a given search query.
 * Clean originals ALWAYS outrank remixes, mashups, slowed/sped-up edits, and 30s snippets.
 */
export function scoreTrackOriginality(track: { title: string; artist: string; duration?: number; popularity?: number; playbackCount?: number }, query: string, isSnipped = false): number {
  const qWords = normWords(query);
  const tWords = normWords(track.title);
  const aWords = normWords(track.artist);
  const allWords = new Set([...tWords, ...aWords]);

  const matched = qWords.filter((w) => allWords.has(w)).length;
  const matchRatio = qWords.length > 0 ? matched / qWords.length : 0;

  let score = 0;

  // 1. Original vs derivative/mashup (dominant tier)
  const derivative = isDerivativeOrMashup(track.title, query, track.artist);
  if (derivative) {
    score -= 5_000_000;
  } else {
    score += 2_000_000;
  }

  // 2. Full playable track (>60s) strongly preferred over 30s Go+ snippets
  if (isSnipped) {
    score -= 800_000;
  } else if ((track.duration || 0) >= 75) {
    score += 500_000;
  }

  // 3. Query relevance + clean title bonus (fewer stray extra words = more likely exact original)
  score += Math.round(matchRatio * 1_500_000);
  const qSet = new Set(qWords);
  const extraTitleWords = tWords.filter((w) => !qSet.has(w) && !NOISE_TITLE_WORDS.has(w));
  if (!derivative && extraTitleWords.length === 0 && matchRatio >= 0.8) {
    score += 900_000; // exact title match!
  } else {
    score -= Math.min(600_000, extraTitleWords.length * 140_000);
  }

  // 4. Official / Topic / high-popularity tie-breaker (log-scaled so viral mashups can't beat originals)
  const pop = Math.max(0, Number(track.popularity || track.playbackCount || 0));
  if (pop > 0) {
    score += Math.round(Math.log10(pop + 1) * 95_000);
  }
  if (/ - topic$/i.test(track.artist)) {
    score += 350_000;
  }

  return score;
}

function isOfficialVerifiedUser(u: any): boolean {
  if (!u) return false;
  const followers = Number(u.followers_count) || 0;
  if (followers < 20_000) return false;
  const name = String(u.username || u.full_name || '').trim();
  const permalink = String(u.permalink || '');
  if (!name || UNOFFICIAL_ARTIST_RE.test(name) || UNOFFICIAL_ARTIST_RE.test(permalink)) {
    return false;
  }
  if (u.verified === true || u.badges?.verified === true) return true;
  const tracks = Number(u.track_count) || 0;
  return tracks >= 1;
}

function normArtistKey(name: string): string {
  return (name || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}]/gu, '');
}

/**
 * Direct SoundCloud API v2 client in pure Node.js:
 * - Instant search for tracks & artists (~200-350ms)
 * - Full Artist Profile (avatar, bio, top tracks, albums/playlists)
 * - Native /tracks/{id}/related for diverse, taste-matched My Wave
 */
export class SoundCloudService {
  private clientId: string | null = null;
  private clientIdFetchedAt = 0;
  private clientIdPromise: Promise<string | null> | null = null;
  private transcodingCache = new Map<string, { items: ScTranscoding[]; expiresAt: number }>();
  private snippedCache = new Map<string, boolean>();
  private true30sSnipCache = new Map<string, boolean>();
  private trackScIdCache = new Map<string, number>();
  private trackMetaCache = new Map<string, { title: string; artist: string; fullDurSec?: number }>();
  private streamCache = new Map<string, { info: ResolvedStream; expiresAt: number }>();
  private inFlightResolve = new Map<string, Promise<ResolvedStream>>();
  private artistAvatarCache = new Map<string, { url: string | null; expiresAt: number }>();
  private trackPlaysByTitle = new Map<string, number>();
  private hydratedPlaysByUrl = new Map<string, number>();
  private proxyService?: ProxyService;

  getCachedPlaysByTitle(artist: string, title: string): number {
    const k = `${normArtistKey(artist)}::${normArtistKey(title)}`;
    return this.trackPlaysByTitle.get(k) || 0;
  }

  setProxyService(proxy: ProxyService): void {
    this.proxyService = proxy;
  }

  private scFetch(url: string, init?: RequestInit): Promise<Response> {
    return this.proxyService ? this.proxyService.fetch(url, init) : fetch(url, init);
  }

  warmup(): void {
    this.ensureClientId().catch(() => {});
  }

  invalidateStream(sourceUrl: string): void {
    this.streamCache.delete(sourceUrl);
    this.transcodingCache.delete(sourceUrl);
  }

  private getCachedTranscodings(url: string): ScTranscoding[] | undefined {
    const entry = this.transcodingCache.get(url);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      this.transcodingCache.delete(url);
      return undefined;
    }
    return entry.items;
  }

  private setCachedTranscodings(url: string, items: ScTranscoding[]): void {
    if (this.transcodingCache.size > 400) {
      const oldest = this.transcodingCache.keys().next().value;
      if (oldest) this.transcodingCache.delete(oldest);
    }
    this.transcodingCache.set(url, { items, expiresAt: Date.now() + 15 * 60 * 1000 });
  }

  private async ensureClientId(forceRefresh = false): Promise<string | null> {
    if (forceRefresh) {
      this.clientId = null;
      this.clientIdFetchedAt = 0;
    }
    if (this.clientId && Date.now() - this.clientIdFetchedAt < 30 * 60 * 1000) {
      return this.clientId;
    }
    if (this.clientIdPromise) return this.clientIdPromise;

    this.clientIdPromise = this.fetchClientId()
      .then((cid) => {
        if (cid) {
          this.clientId = cid;
          this.clientIdFetchedAt = Date.now();
        }
        return cid;
      })
      .finally(() => {
        this.clientIdPromise = null;
      });

    return this.clientIdPromise;
  }

  private async fetchClientId(): Promise<string | null> {
    try {
      const res = await this.scFetch('https://soundcloud.com', {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
        signal: AbortSignal.timeout(4500)
      });
      const html = await res.text();
      const matches = Array.from(html.matchAll(/https:\/\/a-v2\.sndcdn\.com\/assets\/[^"]+\.js/g)).map((m) => m[0]);
      const candidates = matches.slice(-6).reverse();
      const results = await Promise.all(
        candidates.map(async (jsUrl) => {
          try {
            const jsRes = await this.scFetch(jsUrl, { signal: AbortSignal.timeout(4000) });
            const js = await jsRes.text();
            const m = /client_id\s*:\s*"([a-zA-Z0-9]{20,40})"/.exec(js);
            return m ? m[1] : null;
          } catch {
            return null;
          }
        })
      );
      return results.find(Boolean) || null;
    } catch {
      return null;
    }
  }

  private isPlayableTranscoding(t: ScTranscoding | null | undefined): boolean {
    if (!t || t.snipped === true) return false;
    const url = String(t.url || '').toLowerCase();
    if (!url || url.includes('/preview/')) return false;
    const proto = String(t.format?.protocol || '').toLowerCase();
    // SoundCloud DRM-encrypted HLS (cbc-encrypted-hls / ctr-encrypted-hls = FairPlay/Widevine/PlayReady)
    // cannot be decrypted in standard Electron/hls.js without a Widevine CDM.
    // Treating them as non-directly-playable triggers seamless substitution with an unencrypted
    // full SoundCloud upload or YouTube studio audio without affecting any normal tracks.
    if (proto.includes('encrypted') || url.includes('encrypted-hls')) return false;
    return true;
  }

  /**
   * True ONLY when SoundCloud literally restricts the track to a <=30s Go+ preview
   * (e.g. Kanye West, The Weeknd, Drake, Travis Scott) — NOT for full-length tracks
   * like OG Buda / MIA BOYKA that merely use encrypted-hls on the official upload.
   */
  private isItemTrue30sSnip(item: any): boolean {
    const dur = Number(item?.duration) || 0;
    const fullDur = Number(item?.full_duration) || 0;
    const policy = String(item?.policy || '').toUpperCase();
    return policy === 'SNIP' || (fullDur > 45000 && dur > 0 && dur <= 32500);
  }

  private isItemSnipped(item: any): boolean {
    const transcodings: ScTranscoding[] = item?.media?.transcodings || [];
    const dur = Number(item?.duration) || 0;
    const fullDur = Number(item?.full_duration) || 0;
    const policy = String(item?.policy || '').toUpperCase();
    const hasFullPlayableTranscoding = transcodings.some((t) => this.isPlayableTranscoding(t));
    const allTranscodingsSnipped =
      transcodings.length > 0 && !hasFullPlayableTranscoding;

    return (
      policy === 'SNIP' ||
      policy === 'BLOCK' ||
      allTranscodingsSnipped ||
      (fullDur > 45000 && dur > 0 && dur <= 32500) ||
      (dur > 0 && dur <= 31500 && !hasFullPlayableTranscoding)
    );
  }

  isUrlKnownSnipped(sourceUrl: string): boolean {
    return this.snippedCache.get(sourceUrl) === true;
  }

  isUrlTrue30sSnip(sourceUrl: string): boolean {
    return this.true30sSnipCache.get(sourceUrl) === true;
  }

  private mapScTrack(item: any): (DbTrack & { _snipped?: boolean; _true30sSnip?: boolean }) | null {
    const permalink: string = item?.permalink_url || '';
    if (!permalink) return null;

    const transcodings: ScTranscoding[] = item?.media?.transcodings || [];
    const snipped = this.isItemSnipped(item);
    const true30s = this.isItemTrue30sSnip(item);
    this.snippedCache.set(permalink, snipped);
    this.true30sSnipCache.set(permalink, true30s);

    if (transcodings.length > 0) {
      this.setCachedTranscodings(permalink, transcodings);
    }
    if (item?.id) {
      this.trackScIdCache.set(permalink, Number(item.id));
    }

    const mappedTitle = String(item.title || 'Unknown Track').trim();
    const mappedArtist = String(item.publisher_metadata?.artist || item.user?.username || 'SoundCloud Artist').trim();
    const durationSec = Math.round((Number(item.full_duration || item.duration) || 0) / 1000);
    this.trackMetaCache.set(permalink, {
      title: mappedTitle,
      artist: mappedArtist,
      fullDurSec: durationSec
    });

    const id = `soundcloud_${crypto.createHash('sha1').update(permalink).digest('hex').slice(0, 14)}`;
    const rawArt: string | null = item.artwork_url || item.user?.avatar_url || null;
    const coverUrl = rawArt ? rawArt.replace('-large.', '-t500x500.') : null;
    const popularity = (Number(item.playback_count) || 0) + (Number(item.likes_count) || 0) * 15;
    const isExplicit = Boolean(item.publisher_metadata?.explicit);
    const rawDate = item.release_date || item.display_date || item.created_at || null;
    const releaseDate = rawDate ? String(rawDate).slice(0, 10) : null;
    const plays = Number(item.playback_count) || 0;
    if (plays > 0) {
      const primaryA = mappedArtist.split(/\s*(?:,|&|feat\.?|ft\.?|×|x\s)\s*/i)[0]?.trim() || mappedArtist;
      const artistKeys = Array.from(new Set([normArtistKey(mappedArtist), normArtistKey(primaryA)].filter(Boolean)));
      const strippedTitle = mappedTitle
        .replace(/^[^-–—:|]{1,40}\s*[-–—:|]\s*/, '')
        .replace(/[([{【][^)\]}】]*[)\]}】]/g, ' ')
        .replace(/\b(feat\.?|ft\.?|featuring|prod\.?\s*by)\b.*$/i, ' ')
        .trim();
      const titleKeys = Array.from(new Set([normArtistKey(mappedTitle), normArtistKey(strippedTitle)].filter(Boolean)));
      for (const ak of artistKeys) {
        for (const tk of titleKeys) {
          const pk = `${ak}::${tk}`;
          const prev = this.trackPlaysByTitle.get(pk) || 0;
          if (plays > prev) this.trackPlaysByTitle.set(pk, plays);
        }
      }
    }

    return {
      id,
      title: mappedTitle,
      artist: mappedArtist,
      album: 'SoundCloud',
      duration: durationSec,
      source: 'soundcloud',
      sourceUrl: permalink,
      localPath: null,
      coverUrl,
      isOfflineReady: false,
      isLiked: false,
      replayGainDb: 0,
      addedAt: Date.now(),
      lastPlayedAt: null,
      playCount: 0,
      playbackCount: Number(item.playback_count) || 0,
      popularity,
      isExplicit,
      releaseDate,
      _snipped: snipped,
      _true30sSnip: this.isItemTrue30sSnip(item)
    };
  }

  async search(query: string, limit = 15, offset = 0): Promise<DbTrack[]> {
    const cid = await this.ensureClientId();
    if (!cid) throw new Error('SoundCloud client_id unavailable');

    // Fetch extra items so we can drop 30s Go+ snippets in favor of full unofficial uploads
    const fetchLimit = Math.min(30, limit + 10);
    const safeOffset = Math.max(0, Math.floor(Number(offset) || 0));
    const url = `https://api-v2.soundcloud.com/search/tracks?q=${encodeURIComponent(query.trim())}&client_id=${cid}&limit=${fetchLimit}${safeOffset > 0 ? `&offset=${safeOffset}` : ''}`;
    const res = await this.scFetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
      signal: AbortSignal.timeout(5000)
    });
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) this.clientId = null;
      throw new Error(`SoundCloud search HTTP ${res.status}`);
    }

    const data: any = await res.json();
    const items: any[] = Array.isArray(data?.collection) ? data.collection : [];
    const mapped = items.map((i) => this.mapScTrack(i)).filter((t): t is DbTrack & { _snipped?: boolean } => Boolean(t));

    // Rank original full versions strictly above remixes, mashups, slowed edits, and 30s Go+ snippets
    const ranked = mapped.sort((a, b) => {
      const sa = scoreTrackOriginality(a, query, Boolean(a._snipped));
      const sb = scoreTrackOriginality(b, query, Boolean(b._snipped));
      return sb - sa;
    });

    const cleanFull = ranked.filter((t) => !t._snipped && !isDerivativeOrMashup(t.title, query, t.artist));
    const others = ranked.filter((t) => t._snipped || isDerivativeOrMashup(t.title, query, t.artist));

    const combined = [...cleanFull, ...others]
      .slice(0, limit)
      .map(({ _snipped, ...rest }) => rest);

    return combined;
  }

  async searchArtists(query: string, limit = 6): Promise<ArtistSummary[]> {
    const cid = await this.ensureClientId();
    if (!cid || !query.trim()) return [];
    try {
      const url = `https://api-v2.soundcloud.com/search/users?q=${encodeURIComponent(query.trim())}&client_id=${cid}&limit=${limit}`;
      const res = await this.scFetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
        signal: AbortSignal.timeout(4500)
      });
      if (!res.ok) return [];
      const data: any = await res.json();
      const users: any[] = Array.isArray(data?.collection) ? data.collection : [];
      const mapped = users
        .map((u) => ({
          id: `sc_user_${u.id}`,
          scUserId: Number(u.id),
          name: String(u.username || u.full_name || 'Artist').trim(),
          avatarUrl: u.avatar_url ? String(u.avatar_url).replace('-large.', '-t500x500.') : null,
          followers: Number(u.followers_count) || 0,
          trackCount: Number(u.track_count) || 0,
          permalinkUrl: u.permalink_url ? String(u.permalink_url) : undefined,
          verified: isOfficialVerifiedUser(u)
        }))
        .sort((a, b) => {
          if (Boolean(a.verified) !== Boolean(b.verified)) return a.verified ? -1 : 1;
          return b.followers - a.followers;
        });

      // Deduplicate artists by normalized name so the same artist never repeats
      const seen = new Set<string>();
      const unique: ArtistSummary[] = [];
      for (const a of mapped) {
        const key = normArtistKey(a.name);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        unique.push(a);
      }
      return unique;
    } catch {
      return [];
    }
  }

  async searchAlbums(query: string, limit = 8): Promise<ArtistAlbum[]> {
    const cid = await this.ensureClientId();
    if (!cid || !query.trim()) return [];
    try {
      const url = `https://api-v2.soundcloud.com/search/albums?q=${encodeURIComponent(query.trim())}&client_id=${cid}&limit=${limit}`;
      const res = await this.scFetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
        signal: AbortSignal.timeout(4500)
      });
      if (!res.ok) return [];
      const data: any = await res.json();
      const col: any[] = Array.isArray(data?.collection) ? data.collection : [];
      const albums: ArtistAlbum[] = [];

      for (const p of col) {
        const rawArt = p.artwork_url || p.tracks?.[0]?.artwork_url || p.user?.avatar_url || null;
        const coverUrl = rawArt ? String(rawArt).replace('-large.', '-t500x500.') : null;
        const year = p.release_date || p.created_at ? String(p.release_date || p.created_at).slice(0, 4) : '';
        const rawTracks: any[] = Array.isArray(p.tracks) ? p.tracks : [];
        const hydrated = rawTracks
          .filter((t) => t && t.permalink_url)
          .map((t) => this.mapScTrack(t))
          .filter((t): t is DbTrack => Boolean(t));

        const totalPlays = hydrated.reduce((acc, t) => acc + (t.playbackCount || 0), 0);
        albums.push({
          id: `sc_alb_${p.id}`,
          scPlaylistId: Number(p.id),
          title: String(p.title || 'Album').trim(),
          artist: String(p.user?.username || 'Artist').trim(),
          coverUrl,
          year,
          trackCount: Number(p.track_count) || hydrated.length,
          playbackCount: totalPlays || (Number(p.likes_count) || 0) * 18,
          tracks: hydrated
        });
      }

      return albums
        .filter((a) => a.trackCount > 0)
        .sort((a, b) => (b.playbackCount || 0) - (a.playbackCount || 0));
    } catch {
      return [];
    }
  }

  async searchPlaylists(query: string, limit = 8, offset = 0): Promise<ArtistAlbum[]> {
    const cid = await this.ensureClientId();
    if (!cid || !query.trim()) return [];
    try {
      const safeOffset = Math.max(0, Math.floor(Number(offset) || 0));
      const url = `https://api-v2.soundcloud.com/search/playlists_without_albums?q=${encodeURIComponent(query.trim())}&client_id=${cid}&limit=${limit}${safeOffset > 0 ? `&offset=${safeOffset}` : ''}`;
      const res = await this.scFetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
        signal: AbortSignal.timeout(4500)
      });
      if (!res.ok) return [];
      const data: any = await res.json();
      const col: any[] = Array.isArray(data?.collection) ? data.collection : [];
      const playlists: ArtistAlbum[] = [];

      for (const p of col) {
        const rawArt = p.artwork_url || p.tracks?.[0]?.artwork_url || p.user?.avatar_url || null;
        const coverUrl = rawArt ? String(rawArt).replace('-large.', '-t500x500.') : null;
        const year = p.release_date || p.created_at ? String(p.release_date || p.created_at).slice(0, 4) : '';
        const rawTracks: any[] = Array.isArray(p.tracks) ? p.tracks : [];
        const hydrated = rawTracks
          .filter((t) => t && t.permalink_url)
          .map((t) => this.mapScTrack(t))
          .filter((t): t is DbTrack => Boolean(t));

        const totalPlays = hydrated.reduce((acc, t) => acc + (t.playbackCount || 0), 0);
        playlists.push({
          id: `sc_pl_${p.id}`,
          scPlaylistId: Number(p.id),
          title: String(p.title || 'Playlist').trim(),
          artist: String(p.user?.username || 'SoundCloud').trim(),
          coverUrl,
          year,
          trackCount: Number(p.track_count) || hydrated.length,
          playbackCount: totalPlays || (Number(p.likes_count) || 0) * 14,
          tracks: hydrated
        });
      }

      return playlists
        .filter((a) => a.trackCount > 0)
        .sort((a, b) => (b.playbackCount || 0) - (a.playbackCount || 0));
    } catch {
      return [];
    }
  }

  async resolvePlaylistByUrl(
    playlistUrl: string
  ): Promise<{ name: string; coverUrl: string | null; tracks: DbTrack[] } | null> {
    const cid = await this.ensureClientId();
    if (!cid) return null;
    try {
      const res = await this.scFetch(
        `https://api-v2.soundcloud.com/resolve?url=${encodeURIComponent(playlistUrl.trim())}&client_id=${cid}`,
        {
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
          signal: AbortSignal.timeout(7000)
        }
      );
      if (!res.ok) return null;
      const p: any = await res.json();
      if (!p || !p.id) return null;
      const name = String(p.title || 'SoundCloud Playlist').trim();
      const rawArt = p.artwork_url || p.tracks?.[0]?.artwork_url || p.user?.avatar_url || null;
      const coverUrl = rawArt ? String(rawArt).replace('-large.', '-t500x500.') : null;
      const tracks = await this.getAlbumTracks(Number(p.id));
      return { name, coverUrl, tracks };
    } catch {
      return null;
    }
  }

  async getAlbumTracks(scPlaylistId: number): Promise<DbTrack[]> {
    const cid = await this.ensureClientId();
    if (!cid || !scPlaylistId) return [];
    try {
      const res = await this.scFetch(`https://api-v2.soundcloud.com/playlists/${scPlaylistId}?client_id=${cid}`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
        signal: AbortSignal.timeout(5500)
      });
      if (!res.ok) return [];
      const p: any = await res.json();
      const rawTracks: any[] = Array.isArray(p?.tracks) ? p.tracks : [];

      const byId = new Map<number, DbTrack>();
      const missingIds: number[] = [];

      for (const t of rawTracks) {
        if (!t) continue;
        if (t.permalink_url) {
          const mapped = this.mapScTrack(t);
          if (mapped && t.id) byId.set(Number(t.id), mapped);
        } else if (t.id) {
          missingIds.push(Number(t.id));
        }
      }

      // Hydrate stub track IDs in chunks of 40
      for (let i = 0; i < missingIds.length; i += 40) {
        const chunk = missingIds.slice(i, i + 40);
        try {
          const trRes = await this.scFetch(
            `https://api-v2.soundcloud.com/tracks?ids=${chunk.join(',')}&client_id=${cid}`,
            { signal: AbortSignal.timeout(5500) }
          );
          if (trRes.ok) {
            const arr: any[] = await trRes.json();
            if (Array.isArray(arr)) {
              for (const item of arr) {
                const mapped = this.mapScTrack(item);
                if (mapped && item.id) byId.set(Number(item.id), mapped);
              }
            }
          }
        } catch {
          // continue
        }
      }

      const ordered: DbTrack[] = [];
      for (const t of rawTracks) {
        const idNum = Number(t?.id);
        const found = byId.get(idNum);
        if (found) ordered.push(found);
      }
      return ordered;
    } catch {
      return [];
    }
  }

  async getArtistProfile(artistName: string, scUserId?: number): Promise<ArtistProfile> {
    const cid = await this.ensureClientId();
    let user: any = null;

    if (cid) {
      try {
        if (scUserId) {
          const uRes = await this.scFetch(`https://api-v2.soundcloud.com/users/${scUserId}?client_id=${cid}`);
          if (uRes.ok) user = await uRes.json();
        }
        if (!user) {
          const sRes = await this.scFetch(
            `https://api-v2.soundcloud.com/search/users?q=${encodeURIComponent(artistName.trim())}&client_id=${cid}&limit=5`
          );
          if (sRes.ok) {
            const sJson: any = await sRes.json();
            const list: any[] = Array.isArray(sJson?.collection) ? sJson.collection : [];
            const exact = list.find(
              (u) => String(u.username || '').toLowerCase() === artistName.trim().toLowerCase()
            );
            user = exact || list.sort((a, b) => (b.followers_count || 0) - (a.followers_count || 0))[0] || null;
          }
        }
      } catch {
        // ignore
      }
    }

    let tracks: DbTrack[] = [];
    const albums: ArtistAlbum[] = [];

    if (cid && user?.id) {
      const [tracksRes, albumsRes] = await Promise.all([
        this.scFetch(`https://api-v2.soundcloud.com/users/${user.id}/tracks?client_id=${cid}&limit=30`).catch(() => null),
        this.scFetch(`https://api-v2.soundcloud.com/users/${user.id}/playlists_without_albums?client_id=${cid}&limit=8`).catch(() => null)
      ]);

      const albumsAltRes = await this.scFetch(
        `https://api-v2.soundcloud.com/users/${user.id}/albums?client_id=${cid}&limit=10`
      ).catch(() => null);

      if (tracksRes && tracksRes.ok) {
        const tj: any = await tracksRes.json();
        const col: any[] = Array.isArray(tj?.collection) ? tj.collection : [];
        tracks = col
          .map((i) => this.mapScTrack(i))
          .filter((t): t is DbTrack & { _snipped?: boolean; _true30sSnip?: boolean } => Boolean(t))
          .map(({ _snipped, _true30sSnip, ...rest }) => rest);
      }

      const rawSets: any[] = [];
      if (albumsAltRes && albumsAltRes.ok) {
        const aj: any = await albumsAltRes.json();
        if (Array.isArray(aj?.collection)) rawSets.push(...aj.collection);
      }
      if (albumsRes && albumsRes.ok) {
        const pj: any = await albumsRes.json();
        if (Array.isArray(pj?.collection)) rawSets.push(...pj.collection);
      }

      const seenAlb = new Set<string>();
      for (const setItem of rawSets.slice(0, 10)) {
        const aid = String(setItem.id || setItem.title);
        if (seenAlb.has(aid)) continue;
        seenAlb.add(aid);

        const rawTrackEntries: any[] = Array.isArray(setItem.tracks) ? setItem.tracks : [];
        // SoundCloud only embeds full data for first 5 tracks in album listings; hydrate ALL remaining stub IDs in chunks of 40!
        const missingIds = rawTrackEntries
          .filter((t) => t && t.id && !t.title)
          .map((t) => Number(t.id))
          .slice(0, 120);

        const hydratedMap = new Map<number, any>();
        if (missingIds.length > 0 && cid) {
          for (let ci = 0; ci < missingIds.length; ci += 40) {
            const chunk = missingIds.slice(ci, ci + 40);
            try {
              const hRes = await this.scFetch(
                `https://api-v2.soundcloud.com/tracks?ids=${chunk.join(',')}&client_id=${cid}`
              );
              if (hRes.ok) {
                const hList: any[] = await hRes.json();
                if (Array.isArray(hList)) {
                  for (const ht of hList) {
                    if (ht?.id) hydratedMap.set(Number(ht.id), ht);
                  }
                }
              }
            } catch {
              // ignore chunk error
            }
          }
        }

        const setTracks = rawTrackEntries
          .map((t: any) => this.mapScTrack(t?.title ? t : hydratedMap.get(Number(t?.id))))
          .filter((t): t is DbTrack & { _snipped?: boolean; _true30sSnip?: boolean } => Boolean(t))
          .map(({ _snipped, _true30sSnip, ...rest }) => rest);

        const rawCover = setItem.artwork_url || setTracks[0]?.coverUrl || null;
        const sumPlays = setTracks.reduce((acc, t) => acc + (Number(t.playbackCount) || 0), 0);
        const totalCnt = Number(setItem.track_count) || setTracks.length;
        const rawRel = setItem.release_date || setItem.display_date || setItem.created_at || '';
        const relIso = rawRel ? String(rawRel).slice(0, 10) : '';
        albums.push({
          id: `sc_alb_${aid}`,
          title: String(setItem.title || 'Album').trim(),
          kind: totalCnt <= 1 ? 'release' : 'album',
          coverUrl: rawCover ? String(rawCover).replace('-large.', '-t500x500.') : null,
          year: relIso ? relIso.slice(0, 4) : '',
          releaseDate: relIso,
          trackCount: Math.max(Number(setItem.track_count) || 0, setTracks.length),
          playbackCount: sumPlays > 0 ? sumPlays : Number(setItem.playback_count) || 0,
          tracks: setTracks
        });
      }
    }

    // Fallback to track search by artist name if user endpoint returned few tracks (strictly originals only!)
    if (tracks.length < 5 && cid) {
      const extra = await this.search(artistName, 16).catch(() => []);
      const seen = new Set(tracks.map((t) => t.id));
      for (const t of extra) {
        if (!seen.has(t.id) && !isDerivativeOrMashup(t.title, '', artistName)) {
          seen.add(t.id);
          tracks.push(t);
        }
      }
    }

    // Filter out fan remixes/mashups/mixes from artist profile tracklist when clean original releases exist
    const cleanProfileTracks = tracks.filter((t) => !isDerivativeOrMashup(t.title, '', artistName));
    if (cleanProfileTracks.length >= 3) {
      tracks = cleanProfileTracks;
    }

    tracks.sort((a, b) => (b.popularity || 0) - (a.popularity || 0));

    const avatarUrl = user?.avatar_url
      ? String(user.avatar_url).replace('-large.', '-t500x500.')
      : tracks[0]?.coverUrl || null;
    // Only set bannerUrl when SoundCloud actually provides a real profile visual banner (not avatar fallback)
    const bannerUrl = user?.visuals?.visuals?.[0]?.visual_url || null;

    return {
      name: user?.username ? String(user.username) : artistName,
      avatarUrl,
      bannerUrl,
      followers: Number(user?.followers_count) || 0,
      bio: String(user?.description || '').slice(0, 220),
      verified: isOfficialVerifiedUser(user),
      tracks,
      albums
    };
  }

  async getArtistAvatar(artistName: string): Promise<string | null> {
    const clean = (artistName || '').trim();
    if (!clean || clean.toLowerCase() === 'unknown artist') return null;
    // Strip feat./x/& secondary artists to look up the primary artist cleanly
    const primary = clean.split(/\s*(?:,|&|feat\.?|ft\.?|×|x\s)\s*/i)[0].trim() || clean;
    const key = primary.toLowerCase();
    const cached = this.artistAvatarCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.url;
    }
    try {
      const artists = await this.searchArtists(primary, 4);
      const exact =
        artists.find((a) => a.name.trim().toLowerCase() === key && a.avatarUrl) ||
        artists.find((a) => a.avatarUrl && !a.avatarUrl.includes('default_avatar'));
      const url = exact?.avatarUrl || null;
      if (this.artistAvatarCache.size > 300) {
        const oldest = this.artistAvatarCache.keys().next().value;
        if (oldest) this.artistAvatarCache.delete(oldest);
      }
      this.artistAvatarCache.set(key, { url, expiresAt: Date.now() + 60 * 60 * 1000 });
      return url;
    } catch {
      return null;
    }
  }

  /**
   * Fetch truly related tracks via SoundCloud's recommendation graph (/tracks/{id}/related)
   * so My Wave stays diverse and genuinely musically similar!
   */
  async getRelatedTracks(sourceUrl: string, limit = 12): Promise<DbTrack[]> {
    const cid = await this.ensureClientId();
    if (!cid || !sourceUrl) return [];
    try {
      let scId = this.trackScIdCache.get(sourceUrl);
      if (!scId) {
        const res = await this.scFetch(
          `https://api-v2.soundcloud.com/resolve?url=${encodeURIComponent(sourceUrl)}&client_id=${cid}`
        );
        if (res.ok) {
          const item: any = await res.json();
          if (item?.id) {
            scId = Number(item.id);
            this.trackScIdCache.set(sourceUrl, scId);
          }
        }
      }
      if (!scId) return [];
      const relRes = await this.scFetch(
        `https://api-v2.soundcloud.com/tracks/${scId}/related?client_id=${cid}&limit=${limit}`
      );
      if (!relRes.ok) return [];
      const data: any = await relRes.json();
      const col: any[] = Array.isArray(data?.collection) ? data.collection : [];
      return col.map((i) => this.mapScTrack(i)).filter((t): t is DbTrack => Boolean(t));
    } catch {
      return [];
    }
  }

  private isReasonableMatch(candTitle: string, candArtist: string, targetTitle: string, targetArtist: string): boolean {
    const cleanCore = (s: string) =>
      s
        .toLowerCase()
        .replace(/\(prod\.?[^)]*\)|\[prod\.?[^\]]*\]|\(feat\.?[^)]*\)|\(ft\.?[^)]*\)/gi, ' ')
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const coreTitle = cleanCore(targetTitle);
    const hay = cleanCore(`${candTitle} ${candArtist}`);
    const titleWords = coreTitle.split(' ').filter((w) => w.length >= 2);
    if (titleWords.length === 0) return false;

    const matchedTitleWords = titleWords.filter((w) => hay.includes(w));
    const titleRatio = matchedTitleWords.length / titleWords.length;
    if (titleWords.length <= 2 ? titleRatio < 1 : titleRatio < 0.7) {
      return false;
    }

    const artistWords = cleanCore(targetArtist)
      .split(' ')
      .filter((w) => w.length >= 2 && w !== 'artist' && w !== 'unknown');
    if (artistWords.length > 0 && titleWords.length < 2) {
      const hasArtist = artistWords.some((w) => hay.includes(w));
      if (!hasArtist) return false;
    }
    return true;
  }

  /**
   * Find a STRICT original full (non-snipped, non-mashup/remix/mix) SoundCloud upload for a Go+ 30s preview track.
   * Rejects mashups, mixes, edits, slowed/sped-up versions, and extra-song blends so main.ts falls back cleanly
   * to the exact official studio audio on YouTube instead of playing a wrong mashup!
   */
  private async findFullUnofficialAlternative(
    title: string,
    artist: string,
    expectedDurSec = 0
  ): Promise<string | null> {
    const cid = await this.ensureClientId();
    if (!cid) return null;
    try {
      const cleanTitle = title.replace(/\(.*?\)|\[.*?\]/g, '').trim();
      const allowedTokens = new Set([...normWords(title), ...normWords(artist), ...NOISE_TITLE_WORDS]);

      const fetchQuery = async (q: string): Promise<any[]> => {
        if (!q) return [];
        const url = `https://api-v2.soundcloud.com/search/tracks?q=${encodeURIComponent(q)}&client_id=${cid}&limit=25`;
        const res = await this.scFetch(url, {
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
          signal: AbortSignal.timeout(4500)
        });
        if (!res.ok) return [];
        const data: any = await res.json();
        return Array.isArray(data?.collection) ? data.collection : [];
      };

      const filterItems = (items: any[], relaxedArtist = false) =>
        items
          .filter((item) => {
            if (!item || item.policy === 'BLOCK' || this.isItemSnipped(item)) return false;
            const trs: any[] = item?.media?.transcodings || [];
            if (!trs.some((t) => this.isPlayableTranscoding(t))) return false;
            const durMs = Number(item?.duration) || 0;
            if (durMs < 60000) return false;

            const candTitle = String(item?.title || '');
            const candArtist = String(item?.publisher_metadata?.artist || item?.user?.username || '');

            // Strictly block mashups, mixes, remixes, slowed/reverb, sped up, edits, covers, "Track A x Track B"
            if (isDerivativeOrMashup(candTitle, title, artist)) return false;

            if (!this.isReasonableMatch(candTitle, candArtist, title, relaxedArtist ? '' : artist)) {
              return false;
            }

            // Reject titles stuffed with extra unrelated words (classic mashup / two-song mix signature)
            const extraWords = normWords(candTitle).filter((w) => !allowedTokens.has(w));
            if (extraWords.length > 2) return false;

            // Tight duration verification against the official track's full_duration
            if (expectedDurSec > 45) {
              const dSec = durMs / 1000;
              const maxDiff = Math.max(18, expectedDurSec * 0.14);
              if (Math.abs(dSec - expectedDurSec) > maxDiff) return false;
            }
            return true;
          })
          .sort((a, b) => {
            // Prefer closest duration match + cleanest title + higher plays
            const durA = expectedDurSec > 45 ? Math.abs((Number(a.duration) || 0) / 1000 - expectedDurSec) : 0;
            const durB = expectedDurSec > 45 ? Math.abs((Number(b.duration) || 0) / 1000 - expectedDurSec) : 0;
            const extraA = normWords(String(a.title || '')).filter((w) => !allowedTokens.has(w)).length;
            const extraB = normWords(String(b.title || '')).filter((w) => !allowedTokens.has(w)).length;
            const scoreA = -extraA * 1000 - durA * 12 + Math.log10((Number(a.playback_count) || 0) + 1) * 40;
            const scoreB = -extraB * 1000 - durB * 12 + Math.log10((Number(b.playback_count) || 0) + 1) * 40;
            return scoreB - scoreA;
          });

      const primaryItems = await fetchQuery(`${artist} ${cleanTitle}`.trim());
      let candidates = filterItems(primaryItems, false);

      // Fallback for official tracks uploaded under Cyrillic/Latin alias (e.g. MIA BOYKA / МИА БОЙКА)
      if (candidates.length === 0 && cleanTitle.length >= 2) {
        candidates = filterItems(primaryItems, true);
      }
      if (candidates.length === 0 && cleanTitle.length >= 3) {
        const titleOnlyItems = await fetchQuery(cleanTitle);
        candidates = filterItems(titleOnlyItems, false);
        if (candidates.length === 0) {
          candidates = filterItems(titleOnlyItems, true);
        }
      }

      if (candidates.length === 0) return null;
      const best = candidates[0];
      const mapped = this.mapScTrack(best);
      return mapped?.sourceUrl || null;
    } catch {
      return null;
    }
  }

  async resolveStream(sourceUrl: string, trackMeta?: { title?: string; artist?: string }): Promise<ResolvedStream> {
    const cached = this.streamCache.get(sourceUrl);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.info;
    }

    const existing = this.inFlightResolve.get(sourceUrl);
    if (existing) {
      return existing;
    }

    const promise = this.resolveStreamFresh(sourceUrl, trackMeta).finally(() => {
      this.inFlightResolve.delete(sourceUrl);
    });
    this.inFlightResolve.set(sourceUrl, promise);
    return promise;
  }

  private async resolveStreamFresh(
    sourceUrl: string,
    trackMeta?: { title?: string; artist?: string },
    allowRetry = true
  ): Promise<ResolvedStream> {
    const cid = await this.ensureClientId(!allowRetry);
    if (!cid) throw new Error('SoundCloud client_id unavailable');

    let targetUrl = sourceUrl;
    let transcodings = this.getCachedTranscodings(targetUrl);
    let isSnipped = this.snippedCache.get(targetUrl) === true;
    const cachedMeta = this.trackMetaCache.get(targetUrl);
    let resolvedMeta = trackMeta?.title ? { ...trackMeta, fullDurSec: cachedMeta?.fullDurSec } : cachedMeta;

    if (!transcodings || transcodings.length === 0) {
      const res = await this.scFetch(
        `https://api-v2.soundcloud.com/resolve?url=${encodeURIComponent(targetUrl)}&client_id=${cid}`,
        { signal: AbortSignal.timeout(4500) }
      );
      if (!res.ok) {
        if ((res.status === 401 || res.status === 403) && allowRetry) {
          this.clientId = null;
          this.clientIdFetchedAt = 0;
          return this.resolveStreamFresh(sourceUrl, trackMeta, false);
        }
        throw new Error(`SoundCloud resolve HTTP ${res.status}`);
      }
      const item: any = await res.json();
      if (item?.id) this.trackScIdCache.set(targetUrl, Number(item.id));
      isSnipped = this.isItemSnipped(item);
      this.snippedCache.set(targetUrl, isSnipped);
      transcodings = item?.media?.transcodings || [];
      if (transcodings && transcodings.length > 0) {
        this.setCachedTranscodings(targetUrl, transcodings);
      }
      if (item?.title) {
        const metaObj = {
          title: String(item.title),
          artist: String(item.publisher_metadata?.artist || item.user?.username || ''),
          fullDurSec: Math.round((Number(item.full_duration || item.duration) || 0) / 1000)
        };
        this.trackMetaCache.set(targetUrl, metaObj);
        if (!resolvedMeta?.title) resolvedMeta = metaObj;
      }
    }

    // If this track is a 30-second Go+ preview, geo-blocked, or DRM-encrypted HLS (no directly playable transcodings),
    // automatically substitute a full unencrypted SoundCloud upload before falling back to YouTube!
    const hasPlayableDirect =
      Array.isArray(transcodings) &&
      transcodings.some((t) => this.isPlayableTranscoding(t));

    if (isSnipped || !hasPlayableDirect) {
      const altUrl = resolvedMeta?.title
        ? await this.findFullUnofficialAlternative(
            resolvedMeta.title,
            resolvedMeta.artist || '',
            resolvedMeta.fullDurSec || 0
          )
        : null;
      const altTranscodings = altUrl ? this.getCachedTranscodings(altUrl) : undefined;
      if (altUrl && altTranscodings && altTranscodings.length > 0) {
        targetUrl = altUrl;
        transcodings = altTranscodings;
        isSnipped = false;
      } else {
        // Throw specific marker so main.ts immediately fetches full studio audio from YouTube!
        throw new Error('SC_SNIPPED_ONLY');
      }
    }

    if (!transcodings || transcodings.length === 0) {
      throw new Error('No SoundCloud audio transcodings found');
    }

    const nonSnipped = transcodings.filter((t) => this.isPlayableTranscoding(t));
    if (nonSnipped.length === 0) {
      throw new Error('SC_SNIPPED_ONLY');
    }
    const sortedPool = [...nonSnipped].sort((a, b) => {
      const score = (t: ScTranscoding): number => {
        const proto = t.format?.protocol || '';
        const mime = (t.format?.mime_type || '').toLowerCase();
        if (proto === 'progressive' && mime === 'audio/mpeg') return 1;
        if (proto === 'progressive') return 2;
        if (proto === 'hls' && mime.includes('mp4')) return 3;
        if (proto === 'hls' && mime.includes('audio/mpeg') && !mime.includes('mpegurl')) return 4;
        if (proto === 'hls' && !mime.includes('mpegurl')) return 5;
        return 6;
      };
      return score(a) - score(b);
    });

    let picked: ScTranscoding | null = null;
    let finalUrl = '';
    let lastStatus = 0;

    for (const candidate of sortedPool) {
      const sep = candidate.url.includes('?') ? '&' : '?';
      try {
        const mediaRes = await this.scFetch(`${candidate.url}${sep}client_id=${cid}`, {
          signal: AbortSignal.timeout(4500)
        });
        if (!mediaRes.ok) {
          lastStatus = mediaRes.status;
          continue;
        }
        const mediaJson: any = await mediaRes.json();
        if (mediaJson?.url) {
          picked = candidate;
          finalUrl = String(mediaJson.url);
          break;
        }
      } catch {
        // try next transcoding
      }
    }

    if (!picked || !finalUrl) {
      this.transcodingCache.delete(targetUrl);
      if (allowRetry && (lastStatus === 401 || lastStatus === 403 || lastStatus === 404 || lastStatus === 410 || lastStatus === 0)) {
        if (lastStatus === 401 || lastStatus === 403) {
          this.clientId = null;
          this.clientIdFetchedAt = 0;
        }
        return this.resolveStreamFresh(sourceUrl, trackMeta, false);
      }
      throw new Error(
        lastStatus ? `SoundCloud media URL HTTP ${lastStatus}` : 'SoundCloud returned empty media URL'
      );
    }

    const isHls = picked.format?.protocol === 'hls' || finalUrl.includes('.m3u8');
    const ext = picked.format?.mime_type?.includes('mpeg') ? 'mp3' : 'm4a';

    const info: ResolvedStream = {
      url: finalUrl,
      ext,
      protocol: isHls ? 'm3u8_native' : 'https',
      httpHeaders: {},
      isHls,
      sourceUrl
    };

    if (this.streamCache.size > 120) {
      const oldest = this.streamCache.keys().next().value;
      if (oldest) this.streamCache.delete(oldest);
    }
    this.streamCache.set(sourceUrl, {
      info,
      expiresAt: Date.now() + 4 * 60 * 1000
    });
    return info;
  }

  prefetch(sourceUrl: string): void {
    if (!sourceUrl) return;
    const cached = this.streamCache.get(sourceUrl);
    if (cached && cached.expiresAt > Date.now()) return;
    this.resolveStream(sourceUrl).catch(() => {});
  }

  /**
   * Resolves real SoundCloud playback_count for tracks whose stored playbackCount is 0/missing.
   * Checks API /resolve first, then falls back to page HTML metadata if API omits playback_count.
   */
  async hydrateMissingPlays(
    items: Array<{ id: string; sourceUrl: string }>
  ): Promise<Record<string, number>> {
    const out: Record<string, number> = {};
    if (!Array.isArray(items) || items.length === 0) return out;
    const cid = await this.ensureClientId();
    const pending: Array<{ id: string; sourceUrl: string }> = [];

    for (const it of items.slice(0, 24)) {
      if (!it?.id || !it?.sourceUrl || !/^https?:\/\/(?:www\.|m\.)?soundcloud\.com\//i.test(it.sourceUrl)) {
        continue;
      }
      const cached = this.hydratedPlaysByUrl.get(it.sourceUrl);
      if (cached !== undefined) {
        if (cached > 0) out[it.id] = cached;
        continue;
      }
      pending.push(it);
    }

    let cursor = 0;
    const worker = async () => {
      while (cursor < pending.length) {
        const it = pending[cursor++];
        let plays = 0;
        try {
          if (cid) {
            const res = await this.scFetch(
              `https://api-v2.soundcloud.com/resolve?url=${encodeURIComponent(it.sourceUrl)}&client_id=${cid}`,
              { signal: AbortSignal.timeout(4500) }
            );
            if (res.ok) {
              const json: any = await res.json();
              plays = Number(json?.playback_count) || 0;
              if (plays <= 0 && json?.id) {
                const trRes = await this.scFetch(
                  `https://api-v2.soundcloud.com/tracks/${json.id}?client_id=${cid}`,
                  { signal: AbortSignal.timeout(4000) }
                ).catch(() => null);
                if (trRes && trRes.ok) {
                  const tj: any = await trRes.json();
                  plays = Number(tj?.playback_count) || 0;
                }
              }
            }
          }
          if (plays <= 0) {
            const htmlRes = await this.scFetch(it.sourceUrl, {
              headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
              signal: AbortSignal.timeout(5000)
            }).catch(() => null);
            if (htmlRes && htmlRes.ok) {
              const html = await htmlRes.text();
              const m = html.match(/"playback_count"\s*:\s*(\d+)/);
              if (m) plays = Number(m[1]) || 0;
            }
          }
        } catch {
          // keep 0
        }
        if (this.hydratedPlaysByUrl.size > 1500) {
          const oldest = this.hydratedPlaysByUrl.keys().next().value;
          if (oldest) this.hydratedPlaysByUrl.delete(oldest);
        }
        this.hydratedPlaysByUrl.set(it.sourceUrl, plays);
        if (plays > 0) {
          out[it.id] = plays;
        }
      }
    };

    await Promise.all(Array.from({ length: Math.min(4, pending.length) }, worker));
    return out;
  }
}
