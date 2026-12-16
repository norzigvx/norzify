import { NorziDatabase, DbTrack } from './database';
import { ArtistAlbum, SoundCloudService } from './soundcloudService';
import { YtDlpService } from './ytdlpService';

export type WaveMood = 'for-you' | 'energy' | 'calm';
export type WaveLanguage = 'auto' | 'ru' | 'en';

export interface RecommendedAlbum extends ArtistAlbum {
  artist: string;
}

export interface HomeRecommendations {
  tracks: DbTrack[];
  albums: RecommendedAlbum[];
}

const HAS_CYRILLIC = /[а-яА-ЯёЁ]/;
const JUNK_WAVE_RE =
  /\b(dj\s*set|live\s*set|megamix|continuous\s*mix|deep\s*house|tech\s*house|house\s*mix|podcast|подкаст|radio\s*show|type\s*beat|slowed|reverb|nightcore|sped\s*up|8d\s*audio|karaoke|mashup|1\s*hour|2\s*hours|микс|сет)\b/i;

// Known Russian/CIS artists whose stage names are frequently written in Latin
const RU_LATIN_ARTIST_RE =
  /\b(icegergert|madk1d|friendly\s*thug|alblak|52\s*ngg|big\s*baby\s*tape|og\s*buda|mayot|soda\s*luv|scally\s*milano|kizaru|kai\s*angel|9mice|viperr|heronwater|toxi\$|toxis|pharaoh|miyagi|andy\s*panda|rocket|lildrughill|aarne|bushido\s*zho|whole\s*lotta\s*swag|fortuna\s*812|baby\s*melo|morgenshtern|saluki|markul|oxxxymiron|skryptonite|scriptonite|lida|cmh|dekma|shadowraze|zxcursed|pyrokinesis|sqwore|rizza|17\s*seventeen|macan|jakone|a\.v\.g|xcho|jony|yanix|obladaet|feduk|eldzhey|gone\.fludd|cakeboy|lovv66|163onmyneck|uglystephan|blago\s*white|thrill\s*pill|ic3peak|norzi|n0rzi|elyaplugg|krestall|platina|molchat\s*doma|kehlani\s*ru|buerak|ssshhhiiittt)\b/i;

function isRussianTrack(t: DbTrack): boolean {
  const hay = `${t.title || ''} ${t.artist || ''} ${t.album || ''}`;
  return HAS_CYRILLIC.test(hay) || RU_LATIN_ARTIST_RE.test(hay);
}

function isCleanWaveTrack(t: DbTrack): boolean {
  const dur = Number(t.duration) || 0;
  // Strictly block 10+ min mixes/podcasts (cap at 8 min = 480s) and <45s previews
  if (dur > 480) return false;
  if (dur > 0 && dur < 45) return false;

  const text = `${t.title || ''} ${t.artist || ''}`;
  if (JUNK_WAVE_RE.test(text)) return false;
  // Also catch "Track / Mix" or "(Mix)" style DJ mixes
  if (/\bmix\b/i.test(t.title || '') && !/\bremix\b/i.test(t.title || '')) return false;

  return true;
}

function normToken(s: string): string {
  return (s || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .replace(/\b(prod\.?\s*by|prod\.?|snippet|full|tiktok|tik\s*tok|official|audio|hq|version|edit|sliv|слив)\b/gi, ' ')
    .replace(/[^a-zа-я0-9]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts all artist identities referenced in BOTH `track.artist` AND `track.title`
 * (catches SC reuploads like artist="user99" title="темный принц - отвратительный король"
 *  or even title without dash: "темный принц папа feat tewiq").
 */
function extractArtistEntities(t: DbTrack, knownEntities: string[], dynamicEntities: Iterable<string> = []): string[] {
  const entities = new Set<string>();
  const rawArtist = (t.artist || '').trim();
  const splitArtists = (s: string) => s.split(/\s*(?:,|&|feat\.?|ft\.?|×|x\s|\+|\/|\|)\s*/i);

  if (rawArtist && rawArtist.toLowerCase() !== 'unknown artist') {
    for (const part of splitArtists(rawArtist)) {
      const clean = normToken(part);
      if (clean.length >= 2) entities.add(clean);
    }
  }

  const titleStr = (t.title || '').trim();
  // 1) "Artist - Song" pattern
  const dashSplit = titleStr.split(/\s+[-–—]\s+/);
  if (dashSplit.length >= 2 && dashSplit[0].length <= 48) {
    for (const part of splitArtists(dashSplit[0])) {
      const clean = normToken(part);
      if (clean.length >= 2) entities.add(clean);
    }
  }

  // 2) Featured artists inside "(feat. X)" / "ft. X" / "with X"
  const featMatch = /(?:feat\.?|ft\.?|with)\s+([^)\]]+)/i.exec(titleStr);
  if (featMatch && featMatch[1]) {
    for (const part of splitArtists(featMatch[1])) {
      const clean = normToken(part);
      if (clean.length >= 2) entities.add(clean);
    }
  }

  // 3) Reupload shield: check if ANY known artist OR any artist already seen in this wave
  //    appears anywhere inside title or artist (even without dash or on a random SC uploader account!)
  const hay = ` ${normToken(t.artist)} ${normToken(t.title)} `;
  for (const k of knownEntities) {
    if (k.length >= 3 && hay.includes(` ${k} `)) {
      entities.add(k);
    }
  }
  for (const k of dynamicEntities) {
    if (k.length >= 3 && hay.includes(` ${k} `)) {
      entities.add(k);
    }
  }

  return Array.from(entities);
}

function getNormalizedSongTitle(t: DbTrack): string {
  const titleStr = (t.title || '').trim();
  const dashSplit = titleStr.split(/\s+[-–—]\s+/);
  const core = dashSplit.length >= 2 ? dashSplit.slice(1).join(' ') : titleStr;
  return normToken(core);
}

/**
 * Fuzzy duplicate check for song titles across different SoundCloud reuploads
 * (e.g., "отвратительный король" vs "темный принц отвратительный король full").
 */
function isDuplicateSongTitle(normTitle: string, seenTitles: Set<string>): boolean {
  if (normTitle.length < 3) return false;
  if (seenTitles.has(normTitle)) return true;

  const words = normTitle.split(' ').filter((w) => w.length >= 3);
  if (words.length === 0) return false;

  for (const prev of seenTitles) {
    if (prev.length >= 5 && normTitle.length >= 5) {
      if (prev.includes(normTitle) || normTitle.includes(prev)) return true;
    }
    const prevWords = prev.split(' ').filter((w) => w.length >= 3);
    if (words.length >= 2 && prevWords.length >= 2) {
      const prevSet = new Set(prevWords);
      let overlap = 0;
      for (const w of words) {
        if (prevSet.has(w)) overlap++;
      }
      const ratio = overlap / Math.min(words.length, prevWords.length);
      if (ratio >= 0.75) return true;
    }
  }
  return false;
}

function getTimeContextMultiplier(mood: WaveMood): 'morning' | 'day' | 'night' | 'energy' | 'calm' {
  if (mood === 'energy') return 'energy';
  if (mood === 'calm') return 'calm';
  const hour = new Date().getHours();
  if (hour >= 6 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'day';
  return 'night';
}

/**
 * Smart Weighted 3-Pool «Моя волна» Engine v2 (25% Core / 45% Genre-Bridge / 30% Viral TikTok & SC Discovery):
 * - Pool 1 (25% Core): Top/followed artists + direct /related (capped so one artist never dominates!)
 * - Pool 2 (45% Genre-Bridge): OTHER artists in the EXACT same genre/scene via fan playlists + 2nd-hop /related + co-occurrence scoring
 * - Pool 3 (30% Viral TikTok & SC Discovery): Viral TikTok & SoundCloud hits strictly matching user's detected genre scene & language
 * - SoundCloud Reupload Shield: detects artist names inside BOTH `artist` and `title` (even without dash) + fuzzy song title dedup
 * - Hard diversity limits: max 2 tracks per artist across the whole 20-track wave, min distance 5 tracks, never 2 in a row
 */
export class WaveService {
  private db: NorziDatabase;
  private soundcloud: SoundCloudService;
  private ytdlp: YtDlpService;

  constructor(db: NorziDatabase, soundcloud: SoundCloudService, ytdlp: YtDlpService) {
    this.db = db;
    this.soundcloud = soundcloud;
    this.ytdlp = ytdlp;
  }

  async generateWave(
    mood: WaveMood,
    excludeIds: string[] = [],
    language: WaveLanguage = 'auto',
    followedArtists: string[] = [],
    diversity = 20
  ): Promise<DbTrack[]> {
    const clampedDiversity = Math.max(0, Math.min(80, Math.round(Number(diversity) || 0)));
    const divRatio = clampedDiversity / 80; // 0.0 .. 1.0

    const liked = this.db.getLikedTracks();
    const recent = this.db.getRecentTracks(40);
    const library = this.db.getAllTracks();
    const skippedIds = this.db.getRecentSkippedIds(80);
    const skippedArtists = this.db.getRecentSkippedArtists(50);
    const dislikedIds = this.db.getDislikedTrackIds();
    const dislikedArtists = this.db.getDislikedArtists();
    const dislikedTokens = this.db.getDislikedTokens();
    const playedLast7Days = this.db.getPlayedTrackIdsSince(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const excluded = new Set<string>([
      ...excludeIds,
      ...Array.from(skippedIds),
      ...Array.from(dislikedIds),
      ...Array.from(playedLast7Days)
    ]);

    const isDislikedStyle = (t: DbTrack): boolean => {
      if (dislikedIds.has(t.id)) return true;
      const a = (t.artist || '').trim().toLowerCase();
      if (a && dislikedArtists.has(a)) return true;
      if (dislikedTokens.size > 0) {
        const hay = `${t.title || ''} ${t.album || ''}`.toLowerCase();
        for (const tok of dislikedTokens) {
          if (hay.includes(tok)) return true;
        }
      }
      return false;
    };

    const cleanFollowed = Array.from(
      new Set((followedArtists || []).map((a) => String(a || '').trim()).filter((a) => a.length >= 2))
    );

    // Detect user's language profile from likes + recent plays (exact 1.4.85 behavior)
    const tasteSample = [...liked, ...recent];
    let ruCount = 0;
    for (const t of tasteSample) {
      if (isRussianTrack(t)) ruCount++;
    }
    const ruRatio = tasteSample.length > 0 ? ruCount / tasteSample.length : 0.5;
    const preferRussianOnly = language === 'ru' || (language === 'auto' && tasteSample.length >= 3 && ruRatio >= 0.65);
    const preferEnglishOnly = language === 'en' || (language === 'auto' && tasteSample.length >= 3 && ruRatio <= 0.15);

    const matchesLanguage = (t: DbTrack): boolean => {
      const isRu = isRussianTrack(t);
      if (preferRussianOnly) return isRu;
      if (preferEnglishOnly) return !isRu;
      return true;
    };

    const knownArtists = new Set<string>();
    for (const t of [...liked, ...recent, ...library]) {
      const a = normToken(t.artist);
      if (a && a !== 'unknown artist') knownArtists.add(a);
    }
    for (const fa of cleanFollowed) {
      const norm = normToken(fa);
      if (norm) knownArtists.add(norm);
    }

    // 1.4.85 artist scoring + gentle +4 boost for followed artists
    const artistScores = new Map<string, number>();
    const addScore = (artist: string, weight: number) => {
      const clean = (artist || '').trim();
      if (!clean || clean.toLowerCase() === 'unknown artist') return;
      const penalty = (skippedArtists.get(clean.toLowerCase()) || 0) * 3;
      artistScores.set(clean, (artistScores.get(clean) || 0) + weight - penalty);
    };

    recent.forEach((t, idx) => {
      const recencyBoost = Math.max(1, 5 - idx * 0.2);
      addScore(t.artist, 4 + recencyBoost + Math.min(6, t.playCount * 1.2));
    });
    liked.forEach((t) => addScore(t.artist, 5.5));
    library.slice(0, 20).forEach((t) => addScore(t.artist, 1));
    cleanFollowed.forEach((fa) => {
      if (!dislikedArtists.has(fa.toLowerCase())) {
        addScore(fa, 4);
      }
    });

    const topArtists = Array.from(artistScores.entries())
      .filter(([, score]) => score > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([artist]) => artist)
      .slice(0, 8);

    const knownEntities = Array.from(
      new Set([
        ...topArtists.map((a) => normToken(a)),
        ...cleanFollowed.map((a) => normToken(a)),
        ...Array.from(knownArtists)
      ])
    ).filter((k) => k.length >= 3);

    // 1) CORE + FAN-PLAYLIST COLLABORATIVE FILTERING (exact 1.4.85 source logic — strictly anchored to user's taste!)
    const scSeeds = [...liked, ...recent]
      .filter((t) => t.sourceUrl && t.sourceUrl.includes('soundcloud.com'))
      .sort(() => Math.random() - 0.5)
      .slice(0, 4);

    const coreQueries =
      topArtists.length > 0
        ? topArtists.slice(0, 3)
        : preferRussianOnly
          ? ['ICEGERGERT', 'FRIENDLY THUG 52 NGG', 'Платина']
          : preferEnglishOnly
            ? ['The Weeknd', 'Playboi Carti', 'Travis Scott']
            : ['ICEGERGERT', 'The Weeknd'];

    const [coreRelated, coreSearches, fanPlaylistLists] = await Promise.all([
      Promise.all(scSeeds.map((s) => this.soundcloud.getRelatedTracks(s.sourceUrl!, 16).catch(() => []))),
      Promise.all(coreQueries.slice(0, 2).map((q) => this.soundcloud.search(q, 10).catch(() => []))),
      Promise.all(coreQueries.slice(0, 2).map((q) => this.soundcloud.searchPlaylists(q, 3).catch(() => [])))
    ]);

    const fanPlaylistIds = Array.from(
      new Set(
        fanPlaylistLists
          .flat()
          .filter((pl) => pl.scPlaylistId && pl.trackCount >= 6)
          .map((pl) => pl.scPlaylistId!)
      )
    ).slice(0, 3);

    const fanTracksNested = await Promise.all(
      fanPlaylistIds.map((pid) => this.soundcloud.getAlbumTracks(pid).catch(() => []))
    );
    const fanPool = fanTracksNested
      .flat()
      .filter((t) => isCleanWaveTrack(t) && matchesLanguage(t))
      .sort(() => Math.random() - 0.5);

    let corePool = [...coreRelated.flat(), ...coreSearches.flat()]
      .filter((t) => isCleanWaveTrack(t) && matchesLanguage(t))
      .sort(() => Math.random() - 0.5);

    // 2) BRIDGES: Fan-playlist artists (different from user's top 2) + 2nd-hop /related
    const topNormSet = new Set(topArtists.slice(0, divRatio >= 0.5 ? 3 : 2).map((a) => normToken(a)));
    const bridgeSeeds = [...fanPool, ...corePool]
      .filter((t) => t.sourceUrl && t.sourceUrl.includes('soundcloud.com'))
      .slice(0, divRatio >= 0.5 ? 4 : 3);
    const bridgeRelated = await Promise.all(
      bridgeSeeds.map((s) => this.soundcloud.getRelatedTracks(s.sourceUrl!, 12).catch(() => []))
    );
    const bridgePool = [...fanPool, ...bridgeRelated.flat()]
      .filter((t) => {
        if (!isCleanWaveTrack(t) || !matchesLanguage(t)) return false;
        const ents = extractArtistEntities(t, knownEntities);
        return !ents.some((e) => topNormSet.has(e));
      })
      .sort(() => Math.random() - 0.5);

    // 3) DISCOVERY: 3rd-hop /related + anchor-artist TikTok viral (only fetched if diversity > 0)
    const timeCtx = getTimeContextMultiplier(mood);
    let discoveryPool: DbTrack[] = [];
    if (clampedDiversity > 0) {
      const discoverySeeds = bridgePool
        .filter((t) => t.sourceUrl && t.sourceUrl.includes('soundcloud.com'))
        .slice(0, divRatio >= 0.5 ? 3 : 2);
      const viralQuery =
        topArtists[0]
          ? `${topArtists[0]} tiktok`
          : preferRussianOnly
            ? 'тикток рэп хиты 2025'
            : 'viral tiktok rap 2025';
      const [discoveryRelated, viralSearch] = await Promise.all([
        Promise.all(discoverySeeds.map((s) => this.soundcloud.getRelatedTracks(s.sourceUrl!, 12).catch(() => []))),
        this.soundcloud.search(viralQuery, divRatio >= 0.5 ? 10 : 8).catch(() => [])
      ]);

      discoveryPool = [...discoveryRelated.flat(), ...viralSearch]
        .filter((t) => {
          if (!isCleanWaveTrack(t) || !matchesLanguage(t)) return false;
          const ents = extractArtistEntities(t, knownEntities);
          return !ents.some((e) => knownArtists.has(e));
        })
        .sort((a, b) => {
          if (timeCtx === 'energy' || timeCtx === 'morning' || divRatio >= 0.6) {
            return (b.playbackCount || 0) - (a.playbackCount || 0);
          }
          return Math.random() - 0.5;
        });
    }

    if (corePool.length < 6 && coreQueries[0]) {
      const ytCore = await this.ytdlp.search(coreQueries[0], 'youtube', 8).catch(() => []);
      corePool = [...corePool, ...ytCore.filter((t) => isCleanWaveTrack(t) && matchesLanguage(t))];
    }

    // Dynamic 20-track balance driven by user's Diversity slider (0% .. 80%)
    // 0%  -> Core 16 / Bridge 4 / Discovery 0 (strictly your taste)
    // 20% -> Core 12 / Bridge 6 / Discovery 2 (classic 1.4.85 balance)
    // 50% -> Core 7  / Bridge 8 / Discovery 5 (fresh artists in your scene)
    // 80% -> Core 4  / Bridge 9 / Discovery 7 (max diversity + TikTok/SC)
    const discoveryTarget = clampedDiversity === 0 ? 0 : Math.round(divRatio * 7);
    const bridgeTarget = Math.round(4 + divRatio * 5);
    const coreTarget = Math.max(4, 20 - bridgeTarget - discoveryTarget);

    // Reupload shield + smart anti-repeat
    const seen = new Set<string>(excluded);
    const seenTitles = new Set<string>();
    const wave: DbTrack[] = [];
    const waveEntityHistory: string[][] = [];
    const waveArtistCounts = new Map<string, number>();
    const dynamicSeenArtists = new Set<string>();
    const deferred: DbTrack[] = [];
    const strictDiversityMode = clampedDiversity >= 30;

    const canPlace = (item: DbTrack, relaxed = false): boolean => {
      if (seen.has(item.id)) return false;
      if (!isCleanWaveTrack(item)) return false;
      if (isDislikedStyle(item)) return false;

      const normTitle = getNormalizedSongTitle(item);
      if (isDuplicateSongTitle(normTitle, seenTitles)) return false;

      const ents = extractArtistEntities(item, knownEntities, dynamicSeenArtists);
      for (const e of ents) {
        if ((skippedArtists.get(e) || 0) >= 3) return false;
      }

      const n = waveEntityHistory.length;
      if (n >= 1 && ents.length > 0) {
        const prevEnts = waveEntityHistory[n - 1];
        if (ents.some((e) => prevEnts.includes(e))) return false;
      }

      if (!relaxed && ents.length > 0) {
        if (strictDiversityMode) {
          const recentWindow = waveEntityHistory.slice(Math.max(0, n - 5));
          for (const e of ents) {
            for (const row of recentWindow) {
              if (row.includes(e)) return false;
            }
            if ((waveArtistCounts.get(e) || 0) >= 2) return false;
          }
        } else if (n >= 2) {
          const recentWindow = waveEntityHistory.slice(Math.max(0, n - 10));
          for (const e of ents) {
            let countInWindow = 0;
            for (const row of recentWindow) {
              if (row.includes(e)) countInWindow++;
            }
            if (countInWindow >= 2) return false;
          }
        }
      }

      return true;
    };

    const takeFrom = (pool: DbTrack[], count: number, relaxed = false) => {
      let added = 0;
      for (const item of pool) {
        if (added >= count || wave.length >= 20) break;
        if (seen.has(item.id)) continue;
        if (!canPlace(item, relaxed)) {
          if (!relaxed) deferred.push(item);
          continue;
        }
        seen.add(item.id);
        const normTitle = getNormalizedSongTitle(item);
        if (normTitle.length >= 3) seenTitles.add(normTitle);

        const ents = extractArtistEntities(item, knownEntities, dynamicSeenArtists);
        waveEntityHistory.push(ents);
        for (const e of ents) {
          waveArtistCounts.set(e, (waveArtistCounts.get(e) || 0) + 1);
          if (e.length >= 3) dynamicSeenArtists.add(e);
        }

        const existing = this.db.getTrackById(item.id);
        wave.push(existing ? { ...item, ...existing, popularity: item.popularity } : item);
        added++;
      }
    };

    // Interleave Core / Bridge / Discovery smoothly across 4 rounds
    let cRem = coreTarget;
    let bRem = bridgeTarget;
    let dRem = discoveryTarget;
    for (let round = 0; round < 4 && wave.length < 20; round++) {
      const roundsLeft = 4 - round;
      const cTake = Math.ceil(cRem / roundsLeft);
      const bTake = Math.ceil(bRem / roundsLeft);
      const dTake = Math.ceil(dRem / roundsLeft);
      if (cTake > 0) {
        takeFrom(corePool, cTake);
        cRem -= cTake;
      }
      if (bTake > 0) {
        takeFrom(bridgePool, bTake);
        bRem -= bTake;
      }
      if (dTake > 0) {
        takeFrom(discoveryPool, dTake);
        dRem -= dTake;
      }
    }

    if (wave.length < 20) {
      takeFrom([...bridgePool, ...corePool, ...discoveryPool], 20 - wave.length, false);
    }
    if (wave.length < 20) {
      takeFrom([...deferred, ...bridgePool, ...corePool, ...discoveryPool], 20 - wave.length, true);
    }

    wave
      .filter((t) => t.sourceUrl && !t.localPath)
      .slice(0, 2)
      .forEach((t) => {
        if (t.sourceUrl!.includes('soundcloud.com')) this.soundcloud.prefetch(t.sourceUrl!);
        else this.ytdlp.prefetch(t.sourceUrl!);
      });

    return wave;
  }

  async getHomeRecommendations(): Promise<HomeRecommendations> {
    const liked = this.db.getLikedTracks();
    const recent = this.db.getRecentTracks(25);
    const library = this.db.getAllTracks();

    const artistScores = new Map<string, number>();
    const add = (artist: string, w: number) => {
      const clean = (artist || '').trim();
      if (!clean || clean.toLowerCase() === 'unknown artist') return;
      artistScores.set(clean, (artistScores.get(clean) || 0) + w);
    };
    recent.forEach((t, i) => add(t.artist, 4 + Math.max(1, 5 - i * 0.25) + Math.min(5, t.playCount)));
    liked.forEach((t) => add(t.artist, 5));
    library.slice(0, 15).forEach((t) => add(t.artist, 1));

    const coreArtists = Array.from(artistScores.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([a]) => a)
      .slice(0, 5);

    const waveTracks = await this.generateWave('for-you', []).catch(() => []);
    const extraArtists: string[] = [];
    for (const t of waveTracks) {
      const a = (t.artist || '').trim();
      if (a && !coreArtists.some((ca) => ca.toLowerCase() === a.toLowerCase()) && !extraArtists.some((ea) => ea.toLowerCase() === a.toLowerCase())) {
        extraArtists.push(a);
        if (extraArtists.length >= 4) break;
      }
    }

    const fallbackSeeds = ['The Weeknd', 'Frank Ocean', 'Daft Punk', 'Travis Scott', 'Billie Eilish', 'SZA'];
    const albumArtists = Array.from(
      new Set([
        ...(coreArtists.length > 0 ? coreArtists : fallbackSeeds.slice(0, 4)),
        ...extraArtists,
        ...fallbackSeeds
      ])
    ).slice(0, 9);

    const profiles = await Promise.all(
      albumArtists.map((a) => this.soundcloud.getArtistProfile(a).catch(() => null))
    );

    const albums: RecommendedAlbum[] = [];
    const seenAlb = new Set<string>();
    const seenArtist = new Set<string>();
    for (const p of profiles) {
      if (!p) continue;
      const artistNorm = (p.name || '').trim().toLowerCase();
      if (!artistNorm || seenArtist.has(artistNorm)) continue;
      // Pick at most 1 album per artist so artists NEVER repeat in "Альбомы для вас"!
      const bestAlbum = p.albums.find((alb) => !seenAlb.has(alb.id) && alb.tracks.length > 0);
      if (bestAlbum) {
        seenAlb.add(bestAlbum.id);
        seenArtist.add(artistNorm);
        albums.push({ ...bestAlbum, artist: p.name });
        if (albums.length >= 8) break;
      }
    }

    return {
      tracks: waveTracks.slice(0, 12),
      albums
    };
  }

  /**
   * High-precision, diverse "Волна по треку" (Track Genre & Vibe Radio):
   * Uses native SoundCloud /tracks/{id}/related (1st + 2nd hop across DIFFERENT artists)
   * + strict seed-artist cap (max 1 extra track from seed artist, never back-to-back)
   * so it plays diverse artists in the exact same genre & vibe!
   */
  async generateWaveByTrack(seedTrack: DbTrack, excludeIds: string[] = []): Promise<DbTrack[]> {
    const excludeSet = new Set<string>([...excludeIds, seedTrack.id]);
    const dislikedIds = new Set<string>(this.db.getDislikedTrackIds());
    const dislikedArtists = new Set<string>(Array.from(this.db.getDislikedArtists()).map((a: string) => a.toLowerCase()));
    const seedIsRu = isRussianTrack(seedTrack);
    const seedKey = `${normToken(seedTrack.artist)}::${normToken(seedTrack.title)}`;
    const seedEntities = new Set<string>(extractArtistEntities(seedTrack, []));

    const isSeedArtistTrack = (t: DbTrack): boolean => {
      const ents = extractArtistEntities(t, []);
      return ents.some((e) => seedEntities.has(e));
    };

    let scSeedId: string | null = seedTrack.id.startsWith('sc_') ? seedTrack.id : null;
    if (!scSeedId) {
      try {
        const found = await this.soundcloud.search(`${seedTrack.artist} ${seedTrack.title}`, 6);
        const cleanMatch = found.find((t: DbTrack) => isCleanWaveTrack(t));
        if (cleanMatch?.id?.startsWith('sc_')) {
          scSeedId = cleanMatch.id;
        }
      } catch {
        // continue
      }
    }

    const otherArtistPool: DbTrack[] = [];
    const sameArtistPool: DbTrack[] = [];

    const pushToPools = (tracks: DbTrack[]) => {
      for (const t of tracks) {
        if (!t || !t.id || excludeSet.has(t.id) || dislikedIds.has(t.id)) continue;
        if (!isCleanWaveTrack(t)) continue;
        if (isSeedArtistTrack(t)) sameArtistPool.push(t);
        else otherArtistPool.push(t);
      }
    };

    // 1st hop: Native SoundCloud related tracks directly from the seed track
    if (scSeedId) {
      try {
        const rel1 = await this.soundcloud.getRelatedTracks(scSeedId, 36);
        pushToPools(rel1);
      } catch {
        // continue
      }
    }

    // 2nd hop: Pick up to 4 DIFFERENT non-seed artists from hop 1 and expand their related tracks
    // This guarantees rich same-genre artist diversity instead of repeating the seed artist!
    const hop2Seeds: DbTrack[] = [];
    const hop2SeenArtists = new Set<string>();
    for (const t of otherArtistPool) {
      if (!t.id.startsWith('sc_')) continue;
      const aNorm = normToken(t.artist);
      if (!aNorm || hop2SeenArtists.has(aNorm)) continue;
      hop2SeenArtists.add(aNorm);
      hop2Seeds.push(t);
      if (hop2Seeds.length >= 4) break;
    }

    if (hop2Seeds.length > 0) {
      const hop2Arrays = await Promise.all(
        hop2Seeds.map((hs) => this.soundcloud.getRelatedTracks(hs.id, 18).catch(() => []))
      );
      for (const arr of hop2Arrays) pushToPools(arr);
    }

    // Fallback genre/vibe expansion if SoundCloud related returned too few different artists
    if (otherArtistPool.length < 12) {
      const vibeQueries: string[] = [];
      if (seedTrack.title) vibeQueries.push(`${seedTrack.title} ${seedIsRu ? 'русский' : ''}`.trim());
      if (seedTrack.artist) vibeQueries.push(`${seedTrack.artist} similar`);
      const extras = await Promise.all(
        vibeQueries.map((q) => this.soundcloud.search(q, 14).catch(() => []))
      );
      for (const arr of extras) pushToPools(arr);
    }

    // Shuffle otherArtistPool lightly for freshness while preserving top relevance
    const shuffleChunk = (arr: DbTrack[]) => {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    };

    const orderedCandidates: DbTrack[] = [
      ...shuffleChunk(otherArtistPool.slice(0, 14)),
      ...shuffleChunk(otherArtistPool.slice(14)),
      ...sameArtistPool.slice(0, 2)
    ];

    const result: DbTrack[] = [];
    const seenIds = new Set<string>(excludeSet);
    const seenKeys = new Set<string>([seedKey]);
    const artistCount = new Map<string, number>();
    let seedArtistUsed = 0;
    let lastArtistEnts = new Set<string>(seedEntities);

    const acceptTrack = (t: DbTrack, strictLang: boolean) => {
      if (!t || !t.id || seenIds.has(t.id) || dislikedIds.has(t.id)) return false;
      const key = `${normToken(t.artist)}::${normToken(t.title)}`;
      if (seenKeys.has(key)) return false;

      const artistLow = (t.artist || '').trim().toLowerCase();
      if (artistLow && dislikedArtists.has(artistLow)) return false;

      if (strictLang && isRussianTrack(t) !== seedIsRu) return false;

      const entities = extractArtistEntities(t, []);
      // Never allow same artist back-to-back
      if (entities.some((e) => lastArtistEnts.has(e))) return false;

      // Hard cap: at most 1 extra track by the seed artist in the whole wave (and never in the first 3 tracks)
      const isSeed = entities.some((e) => seedEntities.has(e));
      if (isSeed) {
        if (seedArtistUsed >= 1 || result.length < 3) return false;
      }

      // Cap any other artist to max 2 tracks in the wave
      for (const ent of entities) {
        if ((artistCount.get(ent) || 0) >= 2) return false;
      }

      seenIds.add(t.id);
      seenKeys.add(key);
      if (isSeed) seedArtistUsed++;
      for (const ent of entities) {
        artistCount.set(ent, (artistCount.get(ent) || 0) + 1);
      }
      lastArtistEnts = new Set(entities);
      result.push(t);
      return true;
    };

    // Pass 1: Strict language match (diverse artists in exact genre/vibe)
    for (const t of orderedCandidates) {
      if (result.length >= 24) break;
      acceptTrack(t, true);
    }

    // Pass 2: Relax language only if fewer than 12 tracks found
    if (result.length < 12) {
      for (const t of orderedCandidates) {
        if (result.length >= 20) break;
        acceptTrack(t, false);
      }
    }

    return result;
  }
}
