import fs from 'fs';
import path from 'path';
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

interface WaveHistoryStore {
  trackIds: string[];
  titles: string[];
  lastWaveArtists: string[];
}

const HAS_CYRILLIC = /[а-яА-ЯёЁ]/;
const JUNK_WAVE_RE =
  /\b(dj\s*set|live\s*set|megamix|continuous\s*mix|deep\s*house|tech\s*house|house\s*mix|podcast|подкаст|radio\s*show|type\s*beat|slowed|reverb|nightcore|sped\s*up|8d\s*audio|karaoke|mashup|1\s*hour|2\s*hours|микс|сет)\b/i;

// Known Russian/CIS artists whose stage names are frequently written in Latin
const RU_LATIN_ARTIST_RE =
  /\b(icegergert|madk1d|friendly\s*thug|alblak|52\s*ngg|big\s*baby\s*tape|og\s*buda|mayot|soda\s*luv|scally\s*milano|kizaru|kai\s*angel|9mice|viperr|heronwater|toxi\$|toxis|pharaoh|miyagi|andy\s*panda|rocket|lildrughill|aarne|bushido\s*zho|whole\s*lotta\s*swag|fortuna\s*812|baby\s*melo|morgenshtern|saluki|markul|oxxxymiron|skryptonite|scriptonite|lida|cmh|dekma|shadowraze|zxcursed|pyrokinesis|sqwore|rizza|17\s*seventeen|macan|jakone|a\.v\.g|xcho|jony|yanix|obladaet|feduk|eldzhey|gone\.fludd|cakeboy|lovv66|163onmyneck|uglystephan|blago\s*white|thrill\s*pill|ic3peak|norzi|n0rzi|elyaplugg|krestall|platina|molchat\s*doma|kehlani\s*ru|buerak|ssshhhiiittt)\b/i;

function shuffleArray<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickRandom<T>(arr: readonly T[], count: number): T[] {
  return shuffleArray(arr).slice(0, Math.max(0, count));
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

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
 * (catches SC reuploads like artist="user99" title="темный принц - отвратительный король").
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
  const dashSplit = titleStr.split(/\s+[-–—]\s+/);
  if (dashSplit.length >= 2 && dashSplit[0].length <= 48) {
    for (const part of splitArtists(dashSplit[0])) {
      const clean = normToken(part);
      if (clean.length >= 2) entities.add(clean);
    }
  }

  const featMatch = /(?:feat\.?|ft\.?|with)\s+([^)\]]+)/i.exec(titleStr);
  if (featMatch && featMatch[1]) {
    for (const part of splitArtists(featMatch[1])) {
      const clean = normToken(part);
      if (clean.length >= 2) entities.add(clean);
    }
  }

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

const DISCOVERY_MODIFIERS_RU: Record<WaveMood, string[]> = {
  'for-you': ['underground', 'new wave', 'plugg', 'cloud', 'alt', 'vibe', '2025', '2026', 'архив', 'звук', 'андеграунд', 'вайб'],
  energy: ['rage', 'opium', 'hard', 'hyperpop', 'phonk', 'drill', 'banger', '2025', '2026', 'кач', 'агрессивный'],
  calm: ['ambient', 'chill', 'sad', 'night', 'dream', 'melodic', 'lofi', 'лирика', 'ночной', 'грустный', 'атмосферный']
};

const DISCOVERY_MODIFIERS_EN: Record<WaveMood, string[]> = {
  'for-you': ['underground', 'new wave', 'pluggnb', 'alternative', 'indie', 'alt', 'vibe', '2025', '2026', 'rare', 'gem'],
  energy: ['rage', 'opium', 'hype', 'trap', 'hyperpop', 'electronic', 'hard', '2025', '2026', 'club'],
  calm: ['ambient', 'dreamy', 'late night', 'melodic', 'chill', 'atmospheric', 'bedroom', 'indie']
};

const BROAD_DISCOVERY_QUERIES_RU: Record<WaveMood, string[]> = {
  'for-you': [
    'русский андеграунд 2025',
    'ру рэп новинки 2026',
    'soundcloud ru underground',
    'hyperpop russia 2025',
    'plugg ru 2025',
    'dark plugg russia',
    'альтернатива ру 2025',
    'ру инди 2025',
    'new wave ru rap',
    'ru cloud rap 2025'
  ],
  energy: [
    'rage rap ru 2025',
    'opium russia 2025',
    'ру дрилл 2025',
    'ру рейдж 2026',
    'hyperpop ru banger',
    'ru trap 2025'
  ],
  calm: [
    'ночной ру рэп',
    'грустный андеграунд ру',
    'ru chill alt 2025',
    'меланхоличный ру инди',
    'ambient ru 2025',
    'лирика ру 2025'
  ]
};

const BROAD_DISCOVERY_QUERIES_EN: Record<WaveMood, string[]> = {
  'for-you': [
    'underground rap 2025',
    'pluggnb 2025',
    'alternative rnb 2025',
    'dark trap 2025',
    'indie alt 2025',
    'new wave soundcloud 2026',
    'cloud rap 2025',
    'experimental hip hop 2025'
  ],
  energy: [
    'rage trap 2025',
    'opium type 2025',
    'hyperpop 2025',
    'uk drill 2025',
    'electronic bass 2025'
  ],
  calm: [
    'late night rnb 2025',
    'ambient electronic 2025',
    'dream pop 2025',
    'chill indie 2025',
    'melodic cloud 2025'
  ]
};

/**
 * High-Variety Dynamic «Моя волна» Engine v3:
 * - Persistent cross-session history (remembers last 240 shown tracks + 90 titles + last wave artists)
 *   so every restart or refresh generates a genuinely fresh, non-repeating queue!
 * - True Fisher-Yates randomization + randomized SoundCloud API offsets + wide rotating seed artists
 * - Real 0%..80% Diversity scaling: at 80% diversity, pulls deep multi-hop related + varied scene/mood queries
 *   with strict 1-track-per-artist cap and zero deterministic popularity sorting.
 */
export class WaveService {
  private db: NorziDatabase;
  private soundcloud: SoundCloudService;
  private ytdlp: YtDlpService;
  private historyFile: string | null;
  private history: WaveHistoryStore;

  constructor(db: NorziDatabase, soundcloud: SoundCloudService, ytdlp: YtDlpService, userDataDir?: string) {
    this.db = db;
    this.soundcloud = soundcloud;
    this.ytdlp = ytdlp;
    this.historyFile = userDataDir ? path.join(userDataDir, 'wave-history.json') : null;
    this.history = this.loadHistory();
  }

  private loadHistory(): WaveHistoryStore {
    if (!this.historyFile) return { trackIds: [], titles: [], lastWaveArtists: [] };
    try {
      if (fs.existsSync(this.historyFile)) {
        const parsed = JSON.parse(fs.readFileSync(this.historyFile, 'utf8'));
        return {
          trackIds: Array.isArray(parsed?.trackIds) ? parsed.trackIds.slice(-240) : [],
          titles: Array.isArray(parsed?.titles) ? parsed.titles.slice(-90) : [],
          lastWaveArtists: Array.isArray(parsed?.lastWaveArtists) ? parsed.lastWaveArtists.slice(-20) : []
        };
      }
    } catch {
      // ignore corrupted history
    }
    return { trackIds: [], titles: [], lastWaveArtists: [] };
  }

  private saveHistory(wave: DbTrack[], knownEntities: string[]): void {
    if (!wave.length) return;
    const nextIds = Array.from(new Set([...this.history.trackIds, ...wave.map((t) => t.id)])).slice(-240);
    const waveTitles = wave.map((t) => getNormalizedSongTitle(t)).filter((s) => s.length >= 3);
    const nextTitles = Array.from(new Set([...this.history.titles, ...waveTitles])).slice(-90);
    const waveArtists = Array.from(
      new Set(wave.flatMap((t) => extractArtistEntities(t, knownEntities)))
    ).slice(0, 20);

    this.history = {
      trackIds: nextIds,
      titles: nextTitles,
      lastWaveArtists: waveArtists
    };

    if (!this.historyFile) return;
    try {
      fs.writeFileSync(this.historyFile, JSON.stringify(this.history), 'utf8');
    } catch {
      // ignore disk write errors
    }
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
    const recent = this.db.getRecentTracks(60);
    const library = this.db.getAllTracks();
    const skippedIds = this.db.getRecentSkippedIds(80);
    const skippedArtists = this.db.getRecentSkippedArtists(50);
    const dislikedIds = this.db.getDislikedTrackIds();
    const dislikedArtists = this.db.getDislikedArtists();
    const dislikedTokens = this.db.getDislikedTokens();
    const playedLast7Days = this.db.getPlayedTrackIdsSince(Date.now() - 7 * 24 * 60 * 60 * 1000);

    // Hard exclusions (user explicitly skipped/disliked/played or already in active queue)
    const hardExcluded = new Set<string>([
      ...excludeIds,
      ...Array.from(skippedIds),
      ...Array.from(dislikedIds),
      ...Array.from(playedLast7Days)
    ]);

    // Soft exclusions (tracks/titles already served in recent waves — strictly avoided unless pool runs dry)
    const recentWaveTrackIds = new Set<string>(this.history.trackIds);
    const recentWaveTitles = new Set<string>(this.history.titles);
    const lastWaveArtistsSet = new Set<string>(this.history.lastWaveArtists);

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

    // Build wide artist taste graph (up to 24 artists) with jitter + anti-repetition penalty for last wave
    const artistScores = new Map<string, number>();
    const addScore = (artist: string, weight: number) => {
      const clean = (artist || '').trim();
      if (!clean || clean.toLowerCase() === 'unknown artist') return;
      const penalty = (skippedArtists.get(clean.toLowerCase()) || 0) * 3;
      artistScores.set(clean, (artistScores.get(clean) || 0) + weight - penalty);
    };

    recent.forEach((t, idx) => {
      const recencyBoost = Math.max(1, 5 - idx * 0.15);
      addScore(t.artist, 3.5 + recencyBoost + Math.min(5, t.playCount * 1.1));
    });
    liked.forEach((t) => addScore(t.artist, 5.5));
    library.slice(0, 40).forEach((t) => addScore(t.artist, 1.5));
    cleanFollowed.forEach((fa) => {
      if (!dislikedArtists.has(fa.toLowerCase())) {
        addScore(fa, 5.0);
      }
    });

    const rankedArtists = Array.from(artistScores.entries())
      .filter(([, score]) => score > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([artist]) => artist)
      .slice(0, 24);

    // Rotate seeds every run! Mix top-tier + mid-tier + random followed artists with random weighting
    const rotatedArtists = rankedArtists
      .map((artist, idx) => {
        const baseWeight = Math.max(0.25, 1.0 - idx * 0.035);
        const repeatPenalty = lastWaveArtistsSet.has(normToken(artist)) ? 0.45 : 1.0;
        return { artist, sortKey: Math.random() * baseWeight * repeatPenalty };
      })
      .sort((a, b) => b.sortKey - a.sortKey)
      .map((x) => x.artist);

    const topArtists = rankedArtists.slice(0, 8);
    const knownEntities = Array.from(
      new Set([
        ...rankedArtists.map((a) => normToken(a)),
        ...cleanFollowed.map((a) => normToken(a)),
        ...Array.from(knownArtists)
      ])
    ).filter((k) => k.length >= 3);

    // Pick fresh random SoundCloud seed tracks from ALL likes + recent + library
    const allScTracks = Array.from(
      new Map(
        [...liked, ...recent, ...library]
          .filter((t) => t.sourceUrl && t.sourceUrl.includes('soundcloud.com'))
          .map((t) => [t.id, t])
      ).values()
    );
    const scSeeds = pickRandom(allScTracks, divRatio >= 0.5 ? 5 : 4);

    const fallbackRu = shuffleArray(['ICEGERGERT', 'FRIENDLY THUG 52 NGG', 'Платина', 'OG Buda', 'Kai Angel', 'SALUKI', 'ROCKET', '9mice', 'MAYOT', 'GONE.Fludd']);
    const fallbackEn = shuffleArray(['The Weeknd', 'Playboi Carti', 'Travis Scott', 'Frank Ocean', 'Don Toliver', 'SZA', 'Destroy Lonely', 'Ken Carson', 'Joji', 'Brent Faiyaz']);
    const fallbackMixed = shuffleArray([...fallbackRu.slice(0, 5), ...fallbackEn.slice(0, 5)]);

    const seedArtistsForRun =
      rotatedArtists.length > 0
        ? rotatedArtists.slice(0, 4)
        : preferRussianOnly
          ? fallbackRu.slice(0, 4)
          : preferEnglishOnly
            ? fallbackEn.slice(0, 4)
            : fallbackMixed.slice(0, 4);

    // Randomized SoundCloud API offsets so every run pulls different slices of search & playlists!
    const coreOffsetA = randomInt(0, 18);
    const coreOffsetB = randomInt(0, 24);
    const plOffsetA = randomInt(0, 12);
    const plOffsetB = randomInt(0, 16);

    const [coreRelated, coreSearches, fanPlaylistLists] = await Promise.all([
      Promise.all(scSeeds.map((s) => this.soundcloud.getRelatedTracks(s.sourceUrl!, 20).catch(() => []))),
      Promise.all([
        seedArtistsForRun[0] ? this.soundcloud.search(seedArtistsForRun[0], 14, coreOffsetA).catch(() => []) : Promise.resolve([]),
        seedArtistsForRun[1] ? this.soundcloud.search(seedArtistsForRun[1], 14, coreOffsetB).catch(() => []) : Promise.resolve([])
      ]),
      Promise.all([
        seedArtistsForRun[0] ? this.soundcloud.searchPlaylists(seedArtistsForRun[0], 8, plOffsetA).catch(() => []) : Promise.resolve([]),
        seedArtistsForRun[2] || seedArtistsForRun[1]
          ? this.soundcloud.searchPlaylists(seedArtistsForRun[2] || seedArtistsForRun[1], 8, plOffsetB).catch(() => [])
          : Promise.resolve([])
      ])
    ]);

    // Pick 4 RANDOM fan playlists (not always the first 3!)
    const eligiblePlaylists = Array.from(
      new Set(
        fanPlaylistLists
          .flat()
          .filter((pl) => pl.scPlaylistId && pl.trackCount >= 5)
          .map((pl) => pl.scPlaylistId!)
      )
    );
    const fanPlaylistIds = pickRandom(eligiblePlaylists, 4);

    const fanTracksNested = await Promise.all(
      fanPlaylistIds.map((pid) => this.soundcloud.getAlbumTracks(pid).catch(() => []))
    );
    const fanPool = shuffleArray(
      fanTracksNested.flat().filter((t) => isCleanWaveTrack(t) && matchesLanguage(t))
    );

    let corePool = shuffleArray(
      [...coreRelated.flat(), ...coreSearches.flat()].filter((t) => isCleanWaveTrack(t) && matchesLanguage(t))
    );

    // 2) BRIDGES: Fan-playlist artists + 2nd-hop /related from random non-top seeds
    const topNormSet = new Set(topArtists.slice(0, divRatio >= 0.45 ? 4 : 2).map((a) => normToken(a)));
    const bridgeCandidatesForHop = shuffleArray(
      [...fanPool, ...corePool].filter(
        (t) =>
          t.sourceUrl &&
          t.sourceUrl.includes('soundcloud.com') &&
          !hardExcluded.has(t.id) &&
          !recentWaveTrackIds.has(t.id)
      )
    );
    // Pick seeds from DIFFERENT artists so 2nd-hop fans out widely
    const bridgeSeeds: DbTrack[] = [];
    const bridgeSeedArtists = new Set<string>();
    for (const c of bridgeCandidatesForHop) {
      const aNorm = normToken(c.artist);
      if (aNorm && bridgeSeedArtists.has(aNorm)) continue;
      if (aNorm) bridgeSeedArtists.add(aNorm);
      bridgeSeeds.push(c);
      if (bridgeSeeds.length >= (divRatio >= 0.5 ? 5 : 3)) break;
    }

    const bridgeRelated = await Promise.all(
      bridgeSeeds.map((s) => this.soundcloud.getRelatedTracks(s.sourceUrl!, 16).catch(() => []))
    );
    const bridgePool = shuffleArray(
      [...fanPool, ...bridgeRelated.flat()].filter((t) => {
        if (!isCleanWaveTrack(t) || !matchesLanguage(t)) return false;
        const ents = extractArtistEntities(t, knownEntities);
        return !ents.some((e) => topNormSet.has(e));
      })
    );

    // 3) DISCOVERY: Deep 3rd-hop /related + rotating scene/mood queries with random offsets (NO deterministic popularity sort!)
    let discoveryPool: DbTrack[] = [];
    if (clampedDiversity > 0) {
      const discoverySeedCandidates = shuffleArray(
        bridgePool.filter((t) => t.sourceUrl && t.sourceUrl.includes('soundcloud.com') && !recentWaveTrackIds.has(t.id))
      );
      const discoverySeeds: DbTrack[] = [];
      const discSeedArtists = new Set<string>();
      for (const c of discoverySeedCandidates) {
        const aNorm = normToken(c.artist);
        if (aNorm && discSeedArtists.has(aNorm)) continue;
        if (aNorm) discSeedArtists.add(aNorm);
        discoverySeeds.push(c);
        if (discoverySeeds.length >= (divRatio >= 0.6 ? 5 : 3)) break;
      }

      const modDict = preferEnglishOnly ? DISCOVERY_MODIFIERS_EN[mood] : DISCOVERY_MODIFIERS_RU[mood];
      const broadDict = preferEnglishOnly ? BROAD_DISCOVERY_QUERIES_EN[mood] : BROAD_DISCOVERY_QUERIES_RU[mood];
      const pickedMods = pickRandom(modDict, 2);
      const pickedBroad = pickRandom(broadDict, divRatio >= 0.6 ? 2 : 1);
      const anchorA = pickRandom(seedArtistsForRun, 1)[0];
      const anchorB = pickRandom(rotatedArtists.slice(1, 10), 1)[0] || seedArtistsForRun[1];

      const discoveryQueries: string[] = [];
      if (anchorA) discoveryQueries.push(`${anchorA} ${pickedMods[0]}`);
      if (divRatio >= 0.45 && anchorB && pickedMods[1]) discoveryQueries.push(`${anchorB} ${pickedMods[1]}`);
      discoveryQueries.push(...pickedBroad);

      const [discoveryRelated, discoverySearches] = await Promise.all([
        Promise.all(discoverySeeds.map((s) => this.soundcloud.getRelatedTracks(s.sourceUrl!, 16).catch(() => []))),
        Promise.all(
          discoveryQueries.slice(0, divRatio >= 0.6 ? 4 : 2).map((q) =>
            this.soundcloud.search(q, 14, randomInt(0, 30)).catch(() => [])
          )
        )
      ]);

      // Optional YouTube discovery injection at high diversity for fresh non-SC tracks
      let ytDiscovery: DbTrack[] = [];
      if (divRatio >= 0.65 && pickedBroad[0]) {
        ytDiscovery = await this.ytdlp.search(pickedBroad[0], 'youtube', 8).catch(() => []);
      }

      discoveryPool = shuffleArray(
        [...discoveryRelated.flat(), ...discoverySearches.flat(), ...ytDiscovery].filter((t) => {
          if (!isCleanWaveTrack(t) || !matchesLanguage(t)) return false;
          const ents = extractArtistEntities(t, knownEntities);
          return !ents.some((e) => knownArtists.has(e));
        })
      );
    }

    if (corePool.length < 8 && seedArtistsForRun[0]) {
      const ytCore = await this.ytdlp.search(seedArtistsForRun[0], 'youtube', 10).catch(() => []);
      corePool = shuffleArray([...corePool, ...ytCore.filter((t) => isCleanWaveTrack(t) && matchesLanguage(t))]);
    }

    // Dynamic 20-track balance driven by user's Diversity slider (0% .. 80%)
    // 0%  -> Core 15 / Bridge 5 / Discovery 0  (anchored to your artists, fresh tracks)
    // 20% -> Core 9  / Bridge 7 / Discovery 4  (balanced daily mix)
    // 50% -> Core 5  / Bridge 8 / Discovery 7  (mostly fresh artists in your vibe)
    // 80% -> Core 2  / Bridge 7 / Discovery 11 (maximum exploration & brand new artists!)
    const discoveryTarget = clampedDiversity === 0 ? 0 : Math.round(1 + divRatio * 10);
    const bridgeTarget = Math.round(5 + Math.sin(divRatio * Math.PI) * 3 + divRatio * 2);
    const coreTarget = Math.max(2, 20 - bridgeTarget - discoveryTarget);

    // Anti-repeat + reupload shield + strict per-artist cap
    const seen = new Set<string>(hardExcluded);
    const seenTitles = new Set<string>();
    const wave: DbTrack[] = [];
    const waveEntityHistory: string[][] = [];
    const waveArtistCounts = new Map<string, number>();
    const dynamicSeenArtists = new Set<string>();
    const softDeferred: DbTrack[] = [];
    const relaxedDeferred: DbTrack[] = [];
    const maxTracksPerArtist = clampedDiversity >= 35 ? 1 : 2;

    const canPlace = (item: DbTrack, mode: 'strict' | 'allowHistory' | 'relaxed'): boolean => {
      if (seen.has(item.id)) return false;
      if (!isCleanWaveTrack(item)) return false;
      if (isDislikedStyle(item)) return false;

      if (mode === 'strict' && recentWaveTrackIds.has(item.id)) return false;

      const normTitle = getNormalizedSongTitle(item);
      if (isDuplicateSongTitle(normTitle, seenTitles)) return false;
      if (mode === 'strict' && isDuplicateSongTitle(normTitle, recentWaveTitles)) return false;

      const ents = extractArtistEntities(item, knownEntities, dynamicSeenArtists);
      for (const e of ents) {
        if ((skippedArtists.get(e) || 0) >= 3) return false;
      }

      const n = waveEntityHistory.length;
      if (n >= 1 && ents.length > 0) {
        const prevEnts = waveEntityHistory[n - 1];
        if (ents.some((e) => prevEnts.includes(e))) return false;
      }

      // Keep the first 6 visible slots completely fresh from last wave's artists!
      if (mode === 'strict' && n < 6 && ents.some((e) => lastWaveArtistsSet.has(e))) {
        return false;
      }

      if (mode !== 'relaxed' && ents.length > 0) {
        const minGap = clampedDiversity >= 35 ? 6 : 4;
        const recentWindow = waveEntityHistory.slice(Math.max(0, n - minGap));
        for (const e of ents) {
          for (const row of recentWindow) {
            if (row.includes(e)) return false;
          }
          if ((waveArtistCounts.get(e) || 0) >= maxTracksPerArtist) return false;
        }
      }

      return true;
    };

    const commitItem = (item: DbTrack) => {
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
    };

    const takeFrom = (pool: DbTrack[], count: number, mode: 'strict' | 'allowHistory' | 'relaxed') => {
      let added = 0;
      for (const item of pool) {
        if (added >= count || wave.length >= 20) break;
        if (seen.has(item.id)) continue;
        if (!canPlace(item, mode)) {
          if (mode === 'strict') softDeferred.push(item);
          else if (mode === 'allowHistory') relaxedDeferred.push(item);
          continue;
        }
        commitItem(item);
        added++;
      }
    };

    // Randomize pool draw order each round so slot #1..#5 never follow a fixed template!
    let cRem = coreTarget;
    let bRem = bridgeTarget;
    let dRem = discoveryTarget;
    for (let round = 0; round < 5 && wave.length < 20; round++) {
      const roundsLeft = 5 - round;
      const buckets = shuffleArray([
        { kind: 'core' as const, take: Math.ceil(cRem / roundsLeft) },
        { kind: 'bridge' as const, take: Math.ceil(bRem / roundsLeft) },
        { kind: 'discovery' as const, take: Math.ceil(dRem / roundsLeft) }
      ]);
      for (const b of buckets) {
        if (b.take <= 0 || wave.length >= 20) continue;
        if (b.kind === 'core') {
          takeFrom(corePool, b.take, 'strict');
          cRem = Math.max(0, cRem - b.take);
        } else if (b.kind === 'bridge') {
          takeFrom(bridgePool, b.take, 'strict');
          bRem = Math.max(0, bRem - b.take);
        } else {
          takeFrom(discoveryPool, b.take, 'strict');
          dRem = Math.max(0, dRem - b.take);
        }
      }
    }

    if (wave.length < 20) {
      takeFrom(shuffleArray([...discoveryPool, ...bridgePool, ...corePool]), 20 - wave.length, 'strict');
    }
    if (wave.length < 20) {
      takeFrom(shuffleArray([...softDeferred, ...discoveryPool, ...bridgePool, ...corePool]), 20 - wave.length, 'allowHistory');
    }
    if (wave.length < 20) {
      takeFrom(shuffleArray([...relaxedDeferred, ...softDeferred]), 20 - wave.length, 'relaxed');
    }

    // Persist served wave so next launch / refresh NEVER repeats this queue!
    this.saveHistory(wave, knownEntities);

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
   * High-precision, diverse "Волна по треку" (Track Genre & Vibe Radio)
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

    if (scSeedId) {
      try {
        const rel1 = await this.soundcloud.getRelatedTracks(scSeedId, 36);
        pushToPools(rel1);
      } catch {
        // continue
      }
    }

    const hop2Seeds: DbTrack[] = [];
    const hop2SeenArtists = new Set<string>();
    for (const t of shuffleArray(otherArtistPool)) {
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

    if (otherArtistPool.length < 12) {
      const vibeQueries: string[] = [];
      if (seedTrack.title) vibeQueries.push(`${seedTrack.title} ${seedIsRu ? 'русский' : ''}`.trim());
      if (seedTrack.artist) vibeQueries.push(`${seedTrack.artist} similar`);
      const extras = await Promise.all(
        vibeQueries.map((q) => this.soundcloud.search(q, 14, randomInt(0, 12)).catch(() => []))
      );
      for (const arr of extras) pushToPools(arr);
    }

    const orderedCandidates: DbTrack[] = [
      ...shuffleArray(otherArtistPool),
      ...shuffleArray(sameArtistPool).slice(0, 2)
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
      if (entities.some((e) => lastArtistEnts.has(e))) return false;

      const isSeed = entities.some((e) => seedEntities.has(e));
      if (isSeed) {
        if (seedArtistUsed >= 1 || result.length < 3) return false;
      }

      for (const ent of entities) {
        if ((artistCount.get(ent) || 0) >= 1) return false;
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

    for (const t of orderedCandidates) {
      if (result.length >= 24) break;
      acceptTrack(t, true);
    }

    if (result.length < 12) {
      for (const t of orderedCandidates) {
        if (result.length >= 20) break;
        acceptTrack(t, false);
      }
    }

    return result;
  }
}
