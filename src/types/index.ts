export type TrackSource = 'local' | 'youtube' | 'soundcloud';
export type WaveMood = 'for-you' | 'energy' | 'calm';
export type WaveLanguage = 'auto' | 'ru' | 'en';
export type ThemeId =
  | 'oled'
  | 'minimal'
  | 'minimal-white'
  | 'minimal-discord'
  | 'minimal-slate'
  | 'minimal-forest'
  | 'minimal-mocha'
  | 'glow'
  | 'pure-white'
  | 'violet'
  | 'sky'
  | 'crimson'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'cyber'
  | 'sakura'
  | 'ocean'
  | 'sunset'
  | 'mint'
  | 'gold'
  | 'gta6'
  | 'spotify'
  | 'soundcloud'
  | 'yandex'
  | 'white-sky'
  | 'white-rose'
  | 'white-violet'
  | 'white-mint'
  | 'white-amber'
  | 'white-sunset'
  | 'obsidian'
  | 'espresso'
  | 'matcha'
  | 'bordeaux'
  | 'slate'
  | 'tokyo'
  | 'copper'
  | 'white-sandstone'
  | 'white-arctic'
  | 'white-paper'
  | 'custom';

export interface CustomThemeConfig {
  bloomColor: string;
  surfaceOpacity: number;
  backgroundUrl: string | null;
}

export interface CustomThemePreset extends CustomThemeConfig {
  id: string;
  name: string;
}
export type TabStyle = 'pill' | 'minimal' | 'glass';
export type SearchPosition = 'sidebar' | 'topbar';
export type SidebarPosition = 'left' | 'right' | 'top';
export type SidebarStyle = 'classic' | 'floating' | 'glass-bloom' | 'neon-rail' | 'archive' | 'cards' | 'zen-rail';
export type FontSizeOption = 'sm' | 'md' | 'lg';
export type FontFamilyOption =
  | 'montserrat'
  | 'open-sans'
  | 'nunito'
  | 'druk'
  | '3270-condensed'
  | 'soyuz-grotesk'
  | 'advent-pro'
  | 'lack'
  | 'lack-line';
export type BloomLevel = 'off' | 'soft' | 'vivid';
export type MiniPlayerStyle = 'classic' | 'floating' | 'compact';
export type CoverShape = 'rounded' | 'vinyl';
export type ProgressStyle = 'glow' | 'capsule-fill' | 'waveform' | 'top-edge' | 'segments' | 'pulse' | 'minimal';
export type FullscreenViz = 'spectrum' | 'mirror' | 'waveform' | 'none';
export type FullscreenCoverAnim = 'bounce' | 'pulse' | 'vinyl' | 'tilt' | 'float' | 'static';
export type FullscreenLayout = 'split' | 'centered' | 'cinema' | 'minimal';
export type FullscreenCoverShape = 'rounded' | 'circle' | 'sharp' | 'square' | 'vinyl';
export type FullscreenLyricsPos = 'right' | 'left' | 'center' | 'cinema' | 'bottom';
export type LyricsAnimStyle = 'kinetic' | 'fade-up' | 'words' | 'slide' | 'karaoke' | 'minimal';

export interface UserAccount {
  id: string;
  numericId: string;
  email: string;
  displayName: string;
  username: string;
  bio: string;
  statusText: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  backgroundUrl: string | null;
  accentColor: string;
  provider: 'email' | 'google';
  badge: string;
  createdAt: number;
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  source: TrackSource;
  sourceUrl: string | null;
  localPath: string | null;
  coverUrl: string | null;
  isOfflineReady: boolean;
  isLiked: boolean;
  replayGainDb: number;
  addedAt: number;
  lastPlayedAt: number | null;
  playCount: number;
  playbackCount?: number;
  popularity?: number;
  isExplicit?: boolean;
  releaseDate?: string | null;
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
  coverUrl: string | null;
  year: string;
  releaseDate?: string;
  trackCount: number;
  playbackCount?: number;
  tracks: Track[];
  artist?: string;
  kind?: 'album' | 'release';
}

export interface LyricLine {
  time: number;
  text: string;
}

export interface SpotifyImportProgress {
  stage: 'fetching' | 'matching' | 'saving' | 'done' | 'error';
  playlistName?: string;
  done: number;
  total: number;
  matched: number;
  currentTrack?: string;
  error?: string;
}

export interface LyricsResult {
  found: boolean;
  synced: boolean;
  lines: LyricLine[];
  plainText: string;
  instrumental?: boolean;
  source?: string;
}

export interface HomeRecommendations {
  tracks: Track[];
  albums: ArtistAlbum[];
}

export interface ArtistProfile {
  name: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  followers: number;
  bio: string;
  verified?: boolean;
  tracks: Track[];
  albums: ArtistAlbum[];
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  coverUrl: string | null;
  createdAt: number;
  trackCount: number;
  isSystem?: boolean;
  isSharedFromFriend?: boolean;
  sharedByName?: string;
  sharedByUsername?: string;
  ownerId?: string;
  remoteTracks?: Track[];
}

export interface EqPreset {
  id: string;
  name: string;
  bands: number[];
  isCustom: boolean;
}

export interface DownloadProgress {
  trackId: string;
  progress: number;
  status: 'downloading' | 'embedding' | 'done' | 'error';
  error?: string;
}

export interface ListeningStats {
  totalSeconds: number;
  totalPlays: number;
  favoriteTrack: Track | null;
  topTracks?: Track[];
  topArtists: Array<{ artist: string; plays: number; coverUrl: string | null }>;
  uniqueTracks?: number;
  uniqueArtists?: number;
  playsToday?: number;
  playsThisWeek?: number;
  streakDays?: number;
  peakHour?: number;
  hourlyPlays?: number[];
  dailyPlays?: Array<{ label: string; count: number }>;
}

export type BorderRadiusPreset = 'sharp' | 'normal' | 'rounded' | 'ultra';
export type GlassBlurPreset = 'none' | 'soft' | 'medium' | 'heavy';
export type BgPattern =
  | 'grid'
  | 'dots'
  | 'aurora'
  | 'diagonal'
  | 'hex'
  | 'waves'
  | 'stars'
  | 'crosshair'
  | 'scanlines'
  | 'clean';
export type TrackDensity = 'compact' | 'comfortable' | 'spacious';
export type AnimSpeed = 'fast' | 'normal' | 'off';

export interface AppSettings {
  theme: ThemeId;
  borderRadius: BorderRadiusPreset;
  glassBlur: GlassBlurPreset;
  bgPattern: BgPattern;
  bloomIntensity: number;
  artistBannerBloom?: boolean;
  showTrackReleaseDate?: boolean;
  trackDensity: TrackDensity;
  animSpeed: AnimSpeed;
  vinylSpin: boolean;
  bloom: BloomLevel;
  coverBloom: boolean;
  coverBloomStrength: number;
  lyricsAnim: LyricsAnimStyle;
  lyricsAnimMigratedV2?: boolean;
  uiScale: number;
  fontSize: FontSizeOption;
  fontFamily: FontFamilyOption;
  tabStyle: TabStyle;
  searchPosition: SearchPosition;
  sidebarPosition: SidebarPosition;
  sidebarStyle: SidebarStyle;
  sidebarOpacity: number;
  zenRailBloom?: number;
  zenRailOpacity?: number;
  animatedBg: boolean;
  parallaxGrid: boolean;
  notifications: boolean;
  waveAutoRefill: boolean;
  miniPlayerStyle: MiniPlayerStyle;
  miniPlayerOpacity: number;
  miniPlayerBlur: boolean;
  miniPlayerShowCover: boolean;
  miniPlayerShowArtistAvatar: boolean;
  miniPlayerShowSource: boolean;
  miniPlayerGlowBorder: boolean;
  coverShape: CoverShape;
  progressStyle: ProgressStyle;
  profileBgDim: number;
  profileBgBlur: number;
  profileStatsBloomMode: 'profile' | 'track' | 'custom' | 'transparent';
  profileStatsBloomColor: string;
  profileGlassOpacity?: number;
  customTheme?: CustomThemeConfig;
  customThemePresets?: CustomThemePreset[];
  searchPanelOpacity?: number;
  searchPanelBloom?: number;
  ambientScreensaver: boolean;
  ambientIdleMinutes: number;
  autoCacheOnExit: boolean;
  enable3dTilt: boolean;
  cosmicDust: boolean;
  gameMode: boolean;
  sidebarOrder: string[];
  zenRailOrder?: string[];
  hiddenSidebarTabs: string[];
  followedArtists: Array<{ name: string; avatarUrl: string | null; followedAt: number }>;
  waveKineticStyle: 'orbital' | 'pulse' | 'nebula' | 'minimal';
  waveBeatIntensity: number;
  waveEdgeBlur: number;
  waveShowStars: boolean;
  waveShowCovers: boolean;
  waveShowArtists: boolean;
  waveShowQueue: boolean;
  waveShowVibeBadge: boolean;
  waveDriftSpeed: 'calm' | 'slow' | 'normal';
  waveBloomIntensity: number;
  waveDiversity: number;
  nowPlayingStyle?: 'nebula' | 'pulse' | 'minimal';
  fullscreenViz: FullscreenViz;
  fullscreenCoverAnim: FullscreenCoverAnim;
  fullscreenBounceStrength: number;
  fullscreenLayout: FullscreenLayout;
  fullscreenCoverShape: FullscreenCoverShape;
  fullscreenLyricsPos: FullscreenLyricsPos;
  fullscreenBlur: boolean;
  fullscreenGlow: boolean;
  fullscreenGrid: boolean;
  fullscreenSpace3d?: boolean;
  fullscreenTilt3d?: boolean;
  fullscreenProgressStyle?: 'glow' | 'minimal' | 'capsule' | 'wave';
  fullscreenTrackAnim?: 'portal' | 'slide' | 'fade' | 'flip3d';
  fullscreenInfoPos?: 'below' | 'beside' | 'top';
}

export type RepeatMode = 'off' | 'all' | 'one';
export type SearchTab = 'all' | 'local' | 'youtube' | 'soundcloud';
export type NavView = 'home' | 'discover' | 'search' | 'taste-map' | 'library' | 'offline' | 'playlist' | 'playlists-hub' | 'stats' | 'settings' | 'artist' | 'profile' | 'friends' | 'friend-profile';

export interface NorziAPI {
  windowControl: (action: 'minimize' | 'maximize' | 'close') => Promise<void>;
  setZoom: (factor: number) => void;
  clearRendererCache?: () => void;
  onTrimMemory?: (cb: () => void) => () => void;
  onWindowRestored?: (cb: () => void) => () => void;
  getLibrary: () => Promise<Track[]>;
  getOfflineTracks: () => Promise<Track[]>;
  getRecentTracks: () => Promise<Track[]>;
  getWatchedFolders: () => Promise<string[]>;
  pickAndAddFolder: () => Promise<Track[]>;
  pickAndAddAudioFiles: () => Promise<Track[]>;
  removeWatchedFolder: (folderPath: string) => Promise<void>;
  importFiles: (filePaths: string[]) => Promise<Track[]>;
  pickImageFile: () => Promise<string | null>;

  searchTracks: (query: string, tab: SearchTab, searchId?: number) => Promise<Track[]>;
  onSearchPartial: (cb: (ev: { searchId: number; tracks: Track[] }) => void) => () => void;
  searchArtists: (query: string) => Promise<ArtistSummary[]>;
  searchAlbums: (query: string) => Promise<ArtistAlbum[]>;
  searchPlaylists: (query: string) => Promise<ArtistAlbum[]>;
  getAlbumTracks: (albumId: number | string, artistName?: string) => Promise<Track[]>;
  getArtistProfile: (artistName: string, scUserId?: number) => Promise<ArtistProfile>;
  getArtistAvatar: (artistName: string) => Promise<string | null>;
  setPlaylistCover: (id: string, coverFilePath: string) => Promise<string | null>;
  resolvePlaybackUrl: (track: Track) => Promise<string>;
  prefetchStream: (sourceUrl: string) => void;
  downloadTrackOffline: (track: Track) => Promise<Track>;

  toggleLike: (track: Track) => Promise<boolean>;
  dislikeTrack: (track: Track) => Promise<boolean>;
  recordPlay: (track: Track, accountId?: string) => Promise<void>;
  recordSkip: (trackId: string, artist: string) => Promise<void>;
  deleteTrack: (trackId: string) => Promise<void>;
  showTrackInFolder: (localPath: string) => Promise<void>;
  getStats: (accountId?: string) => Promise<ListeningStats>;
  addListeningSeconds: (seconds: number, accountId?: string) => void;
  getStatsSnapshot: (accountId?: string) => Promise<any>;
  mergeStatsSnapshot: (accountId: string, snapshot: any) => Promise<ListeningStats>;
  syncAccountStats: () => Promise<{ syncedAt: number; stats: ListeningStats }>;
  exportStatsBundle: () => Promise<boolean>;
  importStatsBundle: () => Promise<ListeningStats | null>;
  clearSearchCache: () => Promise<void>;
  openDataDir: () => Promise<void>;
  generateWave: (
    mood: WaveMood,
    excludeIds: string[],
    language?: WaveLanguage,
    followedArtists?: string[],
    diversity?: number
  ) => Promise<Track[]>;
  generateWaveByTrack: (seedTrack: Track, excludeIds?: string[]) => Promise<Track[]>;
  toggleMiniWidget: () => Promise<boolean>;
  closeMiniWidget: () => Promise<void>;
  sendMiniWidgetState: (state: any) => void;
  onMiniWidgetState: (cb: (state: any) => void) => () => void;
  sendMiniWidgetCommand: (cmd: 'prev' | 'toggle' | 'next' | 'close') => void;
  onMiniWidgetCommand: (cb: (cmd: 'prev' | 'toggle' | 'next' | 'close') => void) => () => void;
  trayAction: (action: 'open' | 'quit' | 'prev' | 'toggle' | 'next' | 'close') => void;
  setAutoCacheOnExit: (enabled: boolean) => void;
  setGameMode: (enabled: boolean) => void;
  getHomeRecommendations: () => Promise<HomeRecommendations>;
  getCharts: (
    region: 'global' | 'ru',
    period: 'month' | 'year',
    force?: boolean
  ) => Promise<{
    region: 'global' | 'ru';
    period: 'month' | 'year';
    updatedAt: number;
    trackOfTheDay: Track | null;
    tracks: Track[];
    playlists?: Array<{ id: string; title: string; author: string; coverUrl: string | null; trackCount: number; query: string }>;
    artists?: Array<{ id: string; name: string; avatarUrl: string | null; followers: number }>;
    albums?: Array<{ id: string; title: string; artist: string; coverUrl: string | null; year?: string }>;
  }>;
  getViralTiktokTracks: (force?: boolean) => Promise<Track[]>;
  getLyrics: (title: string, artist: string, duration: number) => Promise<LyricsResult>;
  hydrateTrackPlays?: (items: Array<{ id: string; sourceUrl: string }>) => Promise<Record<string, number>>;
  importSpotifyUrl: (
    url: string,
    accountId?: string
  ) => Promise<{ playlistId: string; playlistName: string; total: number; matched: number }>;
  importSpotifyText: (
    playlistName: string,
    rawList: string,
    accountId?: string
  ) => Promise<{ playlistId: string; playlistName: string; total: number; matched: number }>;
  onSpotifyImportProgress: (cb: (ev: SpotifyImportProgress) => void) => () => void;

  authGetUser: () => Promise<UserAccount | null>;
  authRegisterEmail: (email: string, password: string, displayName?: string) => Promise<UserAccount>;
  authLoginEmail: (email: string, password: string) => Promise<UserAccount>;
  authSendCode: (email: string) => Promise<{ sent: boolean; previewCode?: string; message: string }>;
  authVerifyCode: (email: string, code: string, displayName?: string) => Promise<UserAccount>;
  authGoogleSignIn: (mode?: 'login' | 'register') => Promise<UserAccount>;
  authGetGoogleConfig: () => Promise<{ clientId: string; clientSecret: string }>;
  authSaveGoogleConfig: (clientId: string, clientSecret: string) => Promise<void>;
  authUpdateProfile: (payload: {
    displayName?: string;
    username?: string;
    bio?: string;
    statusText?: string;
    badge?: string;
    accentColor?: string;
    avatarUrl?: string | null;
    bannerUrl?: string | null;
    backgroundUrl?: string | null;
    avatarFilePath?: string | null;
    bannerFilePath?: string | null;
    backgroundFilePath?: string | null;
  }) => Promise<UserAccount>;
  authLogout: () => Promise<void>;

  discordGetStatus: () => Promise<{ enabled: boolean; connected: boolean; clientId: string }>;
  discordSetConfig: (enabled: boolean, clientId?: string) => Promise<{ enabled: boolean; connected: boolean; clientId: string }>;
  discordUpdatePresence: (payload: {
    title: string;
    artist: string;
    album?: string;
    coverUrl?: string | null;
    isPlaying: boolean;
    currentTime: number;
    duration: number;
  }) => void;

  updateTrackTags: (
    trackId: string,
    payload: { title: string; artist: string; album: string; coverFilePath?: string | null }
  ) => Promise<Track>;

  getPlaylists: (accountId?: string) => Promise<Playlist[]>;
  createPlaylist: (
    name: string,
    description: string,
    coverFilePath?: string | null,
    accountId?: string
  ) => Promise<Playlist>;
  updatePlaylist: (id: string, name: string, description: string, coverFilePath?: string | null) => Promise<void>;
  deletePlaylist: (id: string) => Promise<void>;
  clearGuestPlaylists: () => Promise<void>;
  replaceAccountPlaylists: (
    accountId: string,
    cloudPlaylists: Array<{
      id: string;
      name: string;
      description?: string;
      coverUrl?: string | null;
      updatedAt?: number;
      tracks: Track[];
    }>
  ) => Promise<void>;
  claimLegacyPlaylists: (accountId: string) => Promise<Array<{ playlist: Playlist; tracks: Track[] }>>;
  replaceLikedTracks: (tracks: Track[]) => Promise<void>;
  getHistoryWithTimestamps: (limit?: number) => Promise<Array<{ track: Track; playedAt: number }>>;
  replaceHistory: (entries: Array<{ track: Track; playedAt: number }>) => Promise<void>;
  getAllDislikes: () => Promise<Array<{ trackId: string; artist: string; title: string; tokens: string; dislikedAt: number }>>;
  replaceDislikes: (items: Array<{ trackId: string; artist: string; title?: string; tokens?: string; dislikedAt?: number }>) => Promise<void>;
  clearAccountLocalState: () => Promise<void>;
  encryptSecret?: (plaintext: string) => Promise<string>;
  decryptSecret?: (ciphertext: string) => Promise<string>;
  getPlaylistTracks: (playlistId: string) => Promise<Track[]>;
  addTrackToPlaylist: (playlistId: string, track: Track) => Promise<void>;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  reorderPlaylistTracks: (playlistId: string, orderedTrackIds: string[]) => Promise<void>;

  getEqPresets: () => Promise<EqPreset[]>;
  saveEqPreset: (name: string, bands: number[]) => Promise<EqPreset>;
  deleteEqPreset: (id: string) => Promise<void>;

  installerGetDefaultPath: () => Promise<string>;
  installerPickFolder: () => Promise<string | null>;
  installerRun: (options: {
    targetDir: string;
    desktopShortcut: boolean;
    startMenuShortcut: boolean;
  }) => Promise<{ installedExe: string }>;
  installerLaunchInstalled: (targetDir: string) => Promise<void>;
  onInstallerProgress: (cb: (ev: { percent: number; stage: string; currentFile?: string }) => void) => () => void;
  openExternalUrl: (url: string) => void;

  updaterGetInfo: () => Promise<{ version: string; buildNumber: number; isPackaged: boolean }>;
  updaterCheck: () => Promise<{
    available: boolean;
    currentVersion: string;
    currentBuild: number;
    latestVersion?: string;
    latestBuild?: number;
    notes?: string;
    downloadUrl?: string;
    fileSizeMb?: number;
    error?: string;
  }>;
  updaterInstall: (downloadUrl: string) => Promise<void>;
  onUpdaterProgress: (cb: (ev: { percent: number; stage: string }) => void) => () => void;

  notifyTrackChange: (title: string, artist: string) => void;
  getAutoLaunch: () => Promise<boolean>;
  setAutoLaunch: (enabled: boolean) => Promise<boolean>;
  proxyGetConfig?: () => Promise<{
    enabled: boolean;
    protocol: 'socks5' | 'http';
    host: string;
    port: number;
    username?: string;
    password?: string;
    detectedApp?: string;
  }>;
  proxySetConfig?: (patch: Partial<{
    enabled: boolean;
    protocol: 'socks5' | 'http';
    host: string;
    port: number;
    username?: string;
    password?: string;
    detectedApp?: string;
  }>) => Promise<{
    enabled: boolean;
    protocol: 'socks5' | 'http';
    host: string;
    port: number;
    username?: string;
    password?: string;
    detectedApp?: string;
  }>;
  proxyAutoDetect?: () => Promise<{
    found: boolean;
    best: { protocol: 'socks5' | 'http'; host: string; port: number; appName: string } | null;
    all: Array<{ protocol: 'socks5' | 'http'; host: string; port: number; appName: string }>;
  }>;
  proxyTest?: (override?: any) => Promise<{
    soundcloud: { ok: boolean; ms: number; status?: number; error?: string };
    youtube: { ok: boolean; ms: number; status?: number; error?: string };
    viaProxy: boolean;
  }>;
  proxyGetIpInfo?: (override?: any) => Promise<{
    ok: boolean;
    ip: string;
    country: string;
    countryCode: string;
    city: string;
    viaProxy: boolean;
    proxyLabel: string;
    error?: string;
  }>;

  onDownloadProgress: (cb: (ev: DownloadProgress) => void) => () => void;
  onMediaKey: (cb: (key: 'play-pause' | 'next' | 'prev' | 'stop') => void) => () => void;
  onLibraryUpdated: (cb: () => void) => () => void;
}

declare global {
  interface Window {
    norzi?: NorziAPI;
  }
}
