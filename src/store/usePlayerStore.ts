import { create } from 'zustand';
import {
  AppSettings,
  ArtistAlbum,
  ArtistProfile,
  ArtistSummary,
  DownloadProgress,
  EqPreset,
  HomeRecommendations,
  ListeningStats,
  NavView,
  Playlist,
  RepeatMode,
  SearchTab,
  Track,
  UserAccount,
  WaveLanguage,
  WaveMood
} from '../types';
import { AudioEngine } from '../audio/AudioEngine';
import { DEFAULT_HOTKEYS, HotkeyAction, HotkeyMap } from '../utils/hotkeys';
import { CoverPalette, extractCoverPalette } from '../utils/colorExtractor';
import { getThemeBloomColor, isCoverDrivenTheme } from '../utils/themeColors';
import { sanitizeSafeImageUrl, sanitizeSafeTrackSourceUrl, sanitizeText } from '../utils/sanitize';
import {
  adjustRoomMembers,
  cleanupStaleRoomSessions,
  closeListeningRoom,
  CloudProfile,
  createListeningRoom,
  deleteCloudPlaylist,
  fetchListeningRoom,
  getAcceptedSharedPlaylists,
  getCloudCurrentUser,
  getMyHostedRoom,
  getRoomMeta,
  getRoomParticipants,
  getSyncedServerIso,
  getSyncedServerNowMs,
  isRoomCollaborative,
  isRoomPlayableTrack,
  ListeningRoom,
  logoutCloud,
  markCloudOfflineBeacon,
  normalizeExplorationArtistKey,
  normalizeExplorationTrackKey,
  pullFullCloudAccountState,
  pushCloudDislikes,
  pushCloudFollowedArtists,
  pushCloudHistory,
  pushCloudLikes,
  RoomChannelHandle,
  RoomControlEvent,
  RoomMeta,
  syncServerClockOffset,
  saveCloudArtistExploration,
  saveCurrentAccountSession,
  SavedAccountEntry,
  sendRoomJoinRequest,
  setMyActiveRoom,
  subscribeToListeningRoom,
  subscribeToSharedPlaylists,
  switchToSavedAccount,
  syncCloudStatsWithLocal,
  updateCloudPresence,
  updateListeningRoom,
  upsertCloudPlaylist
} from '../services/cloudService';

interface PlayerState {
  // Navigation & UI
  appReady: boolean;
  activeView: NavView;
  activePlaylistId: string | null;
  activeFriendId: string | null;
  tasteMapUserId: string | null;
  sidebarWidth: number;
  sidebarCollapsed: boolean;
  sidebarEditMode: boolean;
  isOnline: boolean;
  immersiveOpen: boolean;
  eqModalOpen: boolean;
  queueDrawerOpen: boolean;
  lyricsDrawerOpen: boolean;
  editingTrack: Track | null;
  playlistModalOpen: boolean;
  editingPlaylist: Playlist | null;
  spotifyImportModalOpen: boolean;
  authModalOpen: boolean;
  authModalMode: 'login' | 'register';
  settingsTab: 'appearance' | 'account' | 'vpn' | 'hotkeys' | 'audio' | 'about';
  settingsFocus: 'none' | 'navigation' | 'effects' | 'wave' | 'miniplayer' | 'fullscreen';
  toastMessage: string | null;

  // Motion & Feedback
  trackDirection: 1 | -1;
  volumeHudVisible: boolean;
  coverBloomColor: string;
  coverPalette: CoverPalette | null;

  // My Wave (Моя волна) & Home Recommendations
  isWaveActive: boolean;
  waveMood: WaveMood;
  waveLanguage: WaveLanguage;
  waveTracks: Track[];
  waveSeedTrack: Track | null;
  isWaveLoading: boolean;
  homeRecs: HomeRecommendations;
  isHomeRecsLoading: boolean;

  // Stats, Settings, Account & Hotkeys
  stats: ListeningStats;
  settings: AppSettings;
  user: UserAccount | null;
  hotkeys: HotkeyMap;
  activeRoom: ListeningRoom | null;
  roomParticipants: CloudProfile[];
  isRoomHost: boolean;
  guestLocalPaused: boolean;

  // Library & Playlists
  library: Track[];
  offlineTracks: Track[];
  recentTracks: Track[];
  watchedFolders: string[];
  playlists: Playlist[];
  sharedPlaylists: Playlist[];
  activePlaylistTracks: Track[];

  // Search & Artist Profile
  searchQuery: string;
  searchTab: SearchTab;
  searchResults: Track[];
  searchArtists: ArtistSummary[];
  searchAlbums: ArtistAlbum[];
  searchPlaylists: ArtistAlbum[];
  isSearching: boolean;
  activeArtistProfile: ArtistProfile | null;
  isArtistLoading: boolean;

  // Playback
  currentTrack: Track | null;
  queue: Track[];
  queueIndex: number;
  isPlaying: boolean;
  isLoadingTrack: boolean;
  currentTime: number;
  duration: number;
  buffered: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;

  // Advanced Audio
  eqBands: number[];
  eqPresets: EqPreset[];
  activePresetId: string;
  crossfadeSec: number;
  normalizeEnabled: boolean;
  playbackRate: number;
  preservePitch: boolean;
  audioFx: {
    reverb: boolean;
    reverbAmount: number;
    bassBoost: boolean;
    bassDb: number;
    audio8D: boolean;
    speed8D: number;
    slowed: boolean;
    nightcore: boolean;
  };
  sleepTimerEnd: number | null;
  sleepTimerTrackEnd: boolean;
  commandPaletteOpen: boolean;

  // Downloads
  downloads: Record<string, DownloadProgress>;

  // Actions
  initApp: () => Promise<void>;
  refreshLibrary: () => Promise<void>;
  setOnline: (online: boolean) => void;
  setActiveView: (view: NavView, playlistId?: string | null) => Promise<void>;
  setSidebarWidth: (w: number) => void;
  toggleSidebarCollapsed: () => void;
  setSidebarEditMode: (editing: boolean) => void;
  setToast: (msg: string | null) => void;

  startWave: (mood?: WaveMood) => Promise<void>;
  startWaveByTrack: (seedTrack: Track) => Promise<void>;
  setWaveMood: (mood: WaveMood) => Promise<void>;
  setWaveLanguage: (lang: WaveLanguage) => Promise<void>;
  refillWaveIfNeeded: () => Promise<void>;
  loadHomeRecs: (force?: boolean) => Promise<void>;

  playTrack: (track: Track, contextQueue?: Track[], useCrossfade?: boolean, fromWave?: boolean) => Promise<void>;
  togglePlay: () => Promise<void>;
  nextTrack: (fromCrossfade?: boolean) => Promise<void>;
  prevTrack: () => Promise<void>;
  seek: (sec: number) => void;
  setVolume: (v: number) => void;
  toggleMute: () => void;
  outputDeviceId: string;
  setOutputDevice: (deviceId: string) => Promise<void>;
  toggleShuffle: () => void;
  cycleRepeat: () => void;

  playNextInQueue: (track: Track) => void;
  addToQueue: (track: Track) => void;
  addManyToQueue: (tracks: Track[]) => void;
  removeFromQueue: (index: number) => void;

  toggleLike: (track: Track) => Promise<void>;
  dislikeTrack: (track: Track) => Promise<void>;
  deleteTrack: (track: Track) => Promise<void>;
  showTrackInFolder: (track: Track) => Promise<void>;
  refreshStats: () => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => void;
  resetDesignSettings: () => void;
  setPlaybackSpeed: (rate: number, preservePitch?: boolean) => void;
  toggleAudioFx: (effect: 'reverb' | 'bassBoost' | 'audio8D' | 'slowed' | 'nightcore') => void;
  updateAudioFxParams: (
    patch: Partial<{
      reverb: boolean;
      reverbAmount: number;
      bassBoost: boolean;
      bassDb: number;
      audio8D: boolean;
      speed8D: number;
      slowed: boolean;
      nightcore: boolean;
    }>
  ) => void;
  resetAudioFx: () => void;
  setSleepTimer: (mode: number | 'track-end' | null) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setHotkey: (action: HotkeyAction, combo: string) => void;
  resetHotkeys: () => void;
  setUser: (user: UserAccount | null) => void;
  switchAccount: (entry: SavedAccountEntry) => Promise<boolean>;
  logoutUser: () => Promise<void>;
  hostListeningRoom: (opts?: {
    title?: string;
    maxMembers?: number;
    isPublic?: boolean;
    requireApproval?: boolean;
    allowGuestControl?: boolean;
  }) => Promise<ListeningRoom | null>;
  setRoomAllowGuestControl: (allow: boolean) => Promise<void>;
  joinListeningRoom: (roomId: string, bypassApproval?: boolean) => Promise<void>;
  leaveListeningRoom: () => Promise<void>;
  restoreHostedRoom: () => Promise<void>;
  refreshRoomParticipants: () => Promise<void>;
  refreshSharedPlaylists: () => Promise<void>;
  syncAccountPlaylists: (accountId: string) => Promise<void>;
  clearSearchCache: () => Promise<void>;
  downloadTrackOffline: (track: Track) => Promise<void>;
  downloadPlaylistOffline: (tracks: Track[]) => Promise<void>;
  setSearch: (query: string, tab?: SearchTab) => void;
  runSearch: (query?: string, tab?: SearchTab) => Promise<void>;
  openArtistProfile: (artistName: string, scUserId?: number) => Promise<void>;
  openFriendProfile: (friendId: string) => void;
  openUserTasteMap: (userId: string | null) => void;
  setPlaylistCover: (playlistId: string) => Promise<void>;

  addFolder: () => Promise<void>;
  removeFolder: (folder: string) => Promise<void>;
  importDroppedFiles: (paths: string[]) => Promise<void>;

  createPlaylist: (name: string, description: string, coverFilePath?: string | null) => Promise<void>;
  updatePlaylist: (id: string, name: string, description: string, coverFilePath?: string | null) => Promise<void>;
  deletePlaylist: (id: string) => Promise<void>;
  addTrackToPlaylist: (playlistId: string, track: Track) => Promise<void>;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  reorderPlaylistTracks: (playlistId: string, orderedTracks: Track[]) => Promise<void>;
  updateTrackTags: (
    trackId: string,
    payload: { title: string; artist: string; album: string; coverFilePath?: string | null }
  ) => Promise<void>;

  setEqBand: (index: number, gain: number) => void;
  applyEqPreset: (preset: EqPreset) => void;
  saveCustomPreset: (name: string) => Promise<void>;
  deleteCustomPreset: (id: string) => Promise<void>;
  setCrossfade: (sec: number) => void;
  toggleNormalize: () => void;

  setImmersiveOpen: (open: boolean) => void;
  setEqModalOpen: (open: boolean) => void;
  setQueueDrawerOpen: (open: boolean) => void;
  setLyricsDrawerOpen: (open: boolean) => void;
  setEditingTrack: (track: Track | null) => void;
  openPlaylistModal: (playlist?: Playlist | null) => void;
  closePlaylistModal: () => void;
  setSpotifyImportModalOpen: (open: boolean) => void;
  openAuthModal: (mode?: 'login' | 'register') => void;
  closeAuthModal: () => void;
  setSettingsTab: (tab: 'appearance' | 'account' | 'vpn' | 'hotkeys' | 'audio' | 'about') => void;
  setSettingsFocus: (focus: 'none' | 'navigation' | 'effects' | 'wave' | 'miniplayer' | 'fullscreen') => void;
}

export let audioEngine: AudioEngine;
let volumeHudTimer: ReturnType<typeof setTimeout> | null = null;
let searchSeq = 0;
let playSeq = 0;
let lastSmtcPosUpdate = 0;
let listenTicker: ReturnType<typeof setInterval> | null = null;
let activeTrackListenSec = 0;
let activeTrackRecordedPlay = false;
let activeTrackUnlockedTasteMap = false;
let liveStatsTickCounter = 0;
let sleepTimerHandle: ReturnType<typeof setTimeout> | null = null;
let roomHandle: RoomChannelHandle | null = null;
let hostHeartbeatTimer: ReturnType<typeof setInterval> | null = null;
let hostSuppressHeartbeatUntil = 0;
let guestApplyFn: ((r: ListeningRoom | null, forceReload?: boolean) => Promise<void>) | null = null;
let sharedPlUnsub: (() => void) | null = null;
let applyingRemoteRoomDepth = 0;
const isApplyingRemoteRoom = () => applyingRemoteRoomDepth > 0;
const seenRoomControlIds = new Set<string>();
let restoredPendingLoad = false;
let restoredSeekSec = 0;
let artistProfileSeq = 0;

function rememberControlId(id: string): void {
  if (!id) return;
  seenRoomControlIds.add(id);
  if (seenRoomControlIds.size > 100) {
    const first = seenRoomControlIds.values().next().value;
    if (first) seenRoomControlIds.delete(first);
  }
}

function makeControlId(): string {
  return `ctrl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

let roomPresenceHeartbeatTimer: ReturnType<typeof setInterval> | null = null;
let hostAbsentGraceTimer: ReturnType<typeof setTimeout> | null = null;

function stopHostHeartbeat(): void {
  if (hostHeartbeatTimer) {
    clearInterval(hostHeartbeatTimer);
    hostHeartbeatTimer = null;
  }
  if (roomPresenceHeartbeatTimer) {
    clearInterval(roomPresenceHeartbeatTimer);
    roomPresenceHeartbeatTimer = null;
  }
  if (hostAbsentGraceTimer) {
    clearTimeout(hostAbsentGraceTimer);
    hostAbsentGraceTimer = null;
  }
}

function canControlRoom(s: Pick<PlayerState, 'activeRoom' | 'isRoomHost'>): boolean {
  if (!s.activeRoom) return true;
  if (isApplyingRemoteRoom()) return true;
  if (s.isRoomHost) return true;
  return isRoomCollaborative(s.activeRoom);
}

function resolveLocalLikeState(library: Track[], track: Track, trustIncomingLike: boolean): boolean {
  const byId = library.find((t) => t.id === track.id);
  if (byId) return Boolean(byId.isLiked);
  if (track.sourceUrl) {
    const byUrl = library.find((t) => t.sourceUrl && t.sourceUrl === track.sourceUrl);
    if (byUrl) return Boolean(byUrl.isLiked);
  }
  return trustIncomingLike ? Boolean(track.isLiked) : false;
}

function buildRoomBroadcastTrack(
  track: Track | null,
  audioFx: PlayerState['audioFx'],
  playbackRate: number,
  preservePitch: boolean,
  meta?: RoomMeta
): Track | null {
  const roomMeta: RoomMeta = {
    allowGuestControl: Boolean(meta?.allowGuestControl),
    ...(meta?.lastControlId ? { lastControlId: meta.lastControlId } : {}),
    ...(meta?.lastActorId ? { lastActorId: meta.lastActorId } : {}),
    ...(meta?.lastActorName ? { lastActorName: meta.lastActorName } : {})
  };
  if (!track || (track as any)._metaOnly) {
    // Sentinel metadata object so allowGuestControl is preserved even before a track is playing
    return {
      _metaOnly: true,
      _roomMeta: roomMeta,
      _roomFx: { audioFx, playbackRate, preservePitch }
    } as any;
  }
  // If host/guest plays a local-only file, give others a playable stream query so it still plays for everyone!
  const needsRemoteFallback = !track.sourceUrl || track.source === 'local';
  const safeSource: Track['source'] = needsRemoteFallback ? 'soundcloud' : track.source;
  const safeSourceUrl = needsRemoteFallback
    ? `chart://${`${track.artist || ''} ${track.title || ''}`.trim()}`
    : track.sourceUrl;
  // Never leak personal like/local-file flags into shared Listen Together room state
  return {
    ...track,
    source: safeSource,
    sourceUrl: safeSourceUrl,
    isLiked: false,
    localPath: null,
    isOfflineReady: false,
    _roomMeta: roomMeta,
    _roomFx: { audioFx, playbackRate, preservePitch }
  } as any;
}

function computeLiveRoomPosition(r: ListeningRoom, isLiveBroadcast = false): number {
  const basePos = Math.max(0, Number(r.position_sec) || 0);
  const dur = isRoomPlayableTrack(r.track_json) ? Number(r.track_json.duration) || 0 : 0;
  const clampToDur = (val: number) =>
    dur > 2 ? Math.min(Math.max(0, dur - 0.5), Math.max(0, val)) : Math.max(0, val);

  // Realtime Broadcast events arrive live in ~50-100ms — NEVER subtract sender's wall-clock from receiver's clock!
  if (isLiveBroadcast || !r.is_playing || !r.updated_at) {
    return clampToDur(basePos);
  }

  const updatedMs = Date.parse(r.updated_at);
  if (!Number.isFinite(updatedMs)) return clampToDur(basePos);

  // Compare against server-calibrated UTC clock so cross-PC clock skew can NEVER teleport tracks to the end!
  const rawElapsedSec = (getSyncedServerNowMs() - updatedMs) / 1000;
  // Firewall: live rooms heartbeat every 15s; if elapsed is negative or >90s (e.g. an older client with a wrong clock),
  // fall back safely to basePos instead of adding +600s and jumping to the end of the song!
  if (rawElapsedSec < -2 || rawElapsedSec > 90) {
    return clampToDur(basePos);
  }

  const rate = Math.max(0.5, Math.min(1.6, Number((r.track_json as any)?._roomFx?.playbackRate) || 1.0));
  const elapsedSec = Math.max(0, rawElapsedSec);
  return clampToDur(basePos + elapsedSec * rate);
}

let roomFxDebounceTimer: ReturnType<typeof setTimeout> | null = null;

function describeFxChange(
  prev: PlayerState['audioFx'],
  next: PlayerState['audioFx'],
  nextRate: number
): string | null {
  const anyNext = next.reverb || next.bassBoost || next.audio8D || next.slowed || next.nightcore || Math.abs(nextRate - 1) > 0.02;
  const anyPrev = prev.reverb || prev.bassBoost || prev.audio8D || prev.slowed || prev.nightcore;
  if (!anyNext && anyPrev) return 'сбросил эффекты';
  if (next.nightcore && !prev.nightcore) return 'включил Nightcore';
  if (!next.nightcore && prev.nightcore) return 'выключил Nightcore';
  if (next.slowed && !prev.slowed) return 'включил Slowed';
  if (!next.slowed && prev.slowed) return 'выключил Slowed';
  if (next.reverb && !prev.reverb) return 'включил Reverb';
  if (!next.reverb && prev.reverb) return 'выключил Reverb';
  if (next.bassBoost && !prev.bassBoost) return 'включил Bass Boost';
  if (!next.bassBoost && prev.bassBoost) return 'выключил Bass Boost';
  if (next.audio8D && !prev.audio8D) return 'включил 8D Audio';
  if (!next.audio8D && prev.audio8D) return 'выключил 8D Audio';
  if (Math.abs(nextRate - 1) > 0.02) return `изменил скорость (${nextRate.toFixed(2)}x)`;
  return 'обновил эффекты';
}

const LAST_PLAYBACK_KEY = 'norzify_last_playback_v1';

function saveLastPlaybackState(
  track: Track | null,
  queue: Track[],
  queueIndex: number,
  currentTime: number,
  duration: number,
  accountId: string | null = null
) {
  if (!track) return;
  try {
    const compact = (t: Track): Track => ({
      id: t.id,
      title: t.title,
      artist: t.artist,
      album: t.album,
      duration: t.duration,
      source: t.source,
      sourceUrl: t.sourceUrl,
      localPath: t.localPath,
      coverUrl: t.coverUrl,
      isOfflineReady: t.isOfflineReady,
      isLiked: t.isLiked,
      replayGainDb: t.replayGainDb,
      addedAt: t.addedAt,
      lastPlayedAt: t.lastPlayedAt,
      playCount: t.playCount
    });
    const safeQueue = (queue.length > 0 ? queue : [track]).slice(0, 60).map(compact);
    const safeIdx = Math.max(0, Math.min(safeQueue.length - 1, queueIndex));
    localStorage.setItem(
      LAST_PLAYBACK_KEY,
      JSON.stringify({
        accountId: accountId || 'guest',
        track: compact(track),
        queue: safeQueue,
        queueIndex: safeIdx,
        currentTime: Math.max(0, Number(currentTime) || 0),
        duration: Math.max(0, Number(duration) || track.duration || 0)
      })
    );
  } catch {
    // ignore quota errors
  }
}

function loadLastPlaybackState(expectedAccountId: string | null = null): {
  track: Track;
  queue: Track[];
  queueIndex: number;
  currentTime: number;
  duration: number;
} | null {
  try {
    const raw = localStorage.getItem(LAST_PLAYBACK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.track?.id || !parsed?.track?.title) return null;
    const expected = expectedAccountId || 'guest';
    if (parsed.accountId && parsed.accountId !== expected) return null;
    return parsed;
  } catch {
    return null;
  }
}

function persistSettingsToLocal(settings: AppSettings): void {
  try {
    // Account-owned subscriptions (`followedArtists`) are STRICTLY cloud-only and NEVER persisted locally
    const { followedArtists: _omit, ...deviceOnly } = settings;
    localStorage.setItem('norzify_settings', JSON.stringify(deviceOnly));
  } catch {
    // ignore
  }
}

function sanitizeRoomTrackPayload(raw: any): Track | null {
  if (!raw || typeof raw !== 'object' || !raw.id || !raw.title) return null;
  const src: Track['source'] =
    raw.source === 'youtube' || raw.source === 'local' ? raw.source : 'soundcloud';
  const safeSourceUrl = sanitizeSafeTrackSourceUrl(raw.sourceUrl);
  if (src !== 'local' && !safeSourceUrl) return null;
  const cleaned: Track = {
    id: sanitizeText(raw.id, 180),
    title: sanitizeText(raw.title, 200, 'Без названия'),
    artist: sanitizeText(raw.artist, 140, 'Неизвестный исполнитель'),
    album: sanitizeText(raw.album, 160),
    duration: Number.isFinite(Number(raw.duration)) ? Math.max(0, Math.min(86400, Number(raw.duration))) : 0,
    source: src,
    sourceUrl: safeSourceUrl,
    localPath: null,
    coverUrl: sanitizeSafeImageUrl(raw.coverUrl),
    isOfflineReady: false,
    isLiked: false,
    replayGainDb: Number.isFinite(Number(raw.replayGainDb)) ? Number(raw.replayGainDb) : 0,
    addedAt: Number(raw.addedAt) || Date.now(),
    lastPlayedAt: null,
    playCount: 0
  };
  if ((raw as any)._roomFx) (cleaned as any)._roomFx = (raw as any)._roomFx;
  if ((raw as any)._roomMeta) (cleaned as any)._roomMeta = (raw as any)._roomMeta;
  return cleaned;
}

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'oled',
  borderRadius: 'normal',
  glassBlur: 'medium',
  bgPattern: 'stars',
  bloomIntensity: 2.0,
  artistBannerBloom: true,
  showTrackReleaseDate: false,
  trackDensity: 'comfortable',
  animSpeed: 'normal',
  vinylSpin: false,
  bloom: 'soft',
  coverBloom: true,
  coverBloomStrength: 0.3,
  lyricsAnim: 'fade-up',
  uiScale: 0.95,
  fontSize: 'md',
  fontFamily: 'montserrat',
  tabStyle: 'pill',
  searchPosition: 'sidebar',
  sidebarPosition: 'left',
  sidebarStyle: 'zen-rail',
  sidebarOpacity: 0.85,
  zenRailBloom: 0.65,
  zenRailOpacity: 0.92,
  animatedBg: true,
  parallaxGrid: true,
  notifications: true,
  waveAutoRefill: true,
  miniPlayerStyle: 'classic',
  miniPlayerOpacity: 0.85,
  miniPlayerBlur: true,
  miniPlayerShowCover: true,
  miniPlayerShowArtistAvatar: true,
  miniPlayerShowSource: true,
  miniPlayerGlowBorder: false,
  coverShape: 'rounded',
  progressStyle: 'capsule-fill',
  profileBgDim: 0.45,
  profileBgBlur: 6,
  profileStatsBloomMode: 'profile',
  profileStatsBloomColor: '#8B5CF6',
  profileGlassOpacity: 0.16,
  customTheme: {
    bloomColor: '#8B5CF6',
    surfaceOpacity: 0.65,
    backgroundUrl: null
  },
  customThemePresets: [],
  searchPanelOpacity: 0.62,
  searchPanelBloom: 0.45,
  ambientScreensaver: true,
  ambientIdleMinutes: 2,
  autoCacheOnExit: true,
  enable3dTilt: true,
  cosmicDust: true,
  gameMode: false,
  sidebarOrder: ['home', 'discover', 'search', 'taste-map', 'library', 'friends'],
  zenRailOrder: ['taste-map', 'library', 'discover', 'friends', 'playlists-hub'],
  hiddenSidebarTabs: [],
  followedArtists: [],
  waveKineticStyle: 'nebula',
  waveBeatIntensity: 1.2,
  waveEdgeBlur: 20,
  waveShowStars: true,
  waveShowCovers: true,
  waveShowArtists: true,
  waveShowQueue: true,
  waveShowVibeBadge: true,
  waveDriftSpeed: 'slow',
  waveBloomIntensity: 1.1,
  waveDiversity: 20,
  nowPlayingStyle: 'nebula',
  fullscreenViz: 'none',
  fullscreenCoverAnim: 'bounce',
  fullscreenBounceStrength: 1.2,
  fullscreenLayout: 'split',
  fullscreenCoverShape: 'rounded',
  fullscreenLyricsPos: 'right',
  fullscreenBlur: true,
  fullscreenGlow: true,
  fullscreenGrid: true,
  fullscreenSpace3d: true,
  fullscreenTilt3d: true,
  fullscreenProgressStyle: 'capsule',
  fullscreenTrackAnim: 'portal',
  fullscreenInfoPos: 'below'
};

function loadSettings(): AppSettings {
  const defaults: AppSettings = { ...DEFAULT_SETTINGS, followedArtists: [] };
  try {
    const raw = localStorage.getItem('norzify_settings') || localStorage.getItem('norzi_settings');
    if (raw) {
      const parsedRaw = JSON.parse(raw);
      const hadLocalFollowed = Array.isArray(parsedRaw?.followedArtists) && parsedRaw.followedArtists.length > 0;
      const parsed: AppSettings = { ...defaults, ...parsedRaw, followedArtists: [] };
      let dirty = hadLocalFollowed;
      // One-time migration from legacy 100% default to new 95% default
      if (!localStorage.getItem('norzify_scale95_migrated')) {
        if (parsed.uiScale === 1) {
          parsed.uiScale = 0.95;
          dirty = true;
        }
        localStorage.setItem('norzify_scale95_migrated', '1');
      }
      // One-time migration to new bloom defaults (coverBloomStrength 30%, bloomIntensity 200%, coverBloom true)
      if (!localStorage.getItem('norzify_bloom_v23_migrated')) {
        parsed.coverBloom = true;
        parsed.coverBloomStrength = 0.3;
        parsed.bloomIntensity = 2.0;
        dirty = true;
        localStorage.setItem('norzify_bloom_v23_migrated', '1');
      }
      // One-time migration to default 'Обычный' (pulse) progress bar
      if (!localStorage.getItem('norzify_progress_v34_migrated')) {
        if (parsed.progressStyle === 'glow') {
          parsed.progressStyle = 'pulse';
          dirty = true;
        }
        localStorage.setItem('norzify_progress_v34_migrated', '1');
      }
      // One-time migration to line-by-line ('fade-up') lyrics animation by default
      if (!localStorage.getItem('norzify_lyrics_lines_v45_migrated')) {
        if (parsed.lyricsAnim === 'kinetic' || parsed.lyricsAnim === 'words') {
          parsed.lyricsAnim = 'fade-up';
          dirty = true;
        }
        localStorage.setItem('norzify_lyrics_lines_v45_migrated', '1');
      }
      if (dirty) {
        persistSettingsToLocal(parsed);
      }
      return parsed;
    }
  } catch {
    // ignore
  }
  return defaults;
}

function loadHotkeys(): HotkeyMap {
  try {
    const raw = localStorage.getItem('norzify_hotkeys');
    if (raw) return { ...DEFAULT_HOTKEYS, ...JSON.parse(raw) };
  } catch {
    // ignore
  }
  return { ...DEFAULT_HOTKEYS };
}

function syncMediaSessionMetadata(track: Track | null): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !track) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artist,
      album: track.album || 'Norzify',
      artwork: track.coverUrl
        ? [
            { src: track.coverUrl, sizes: '256x256', type: 'image/jpeg' },
            { src: track.coverUrl, sizes: '512x512', type: 'image/jpeg' }
          ]
        : []
    });
  } catch {
    // ignore
  }
}

function syncMediaSessionPosition(currentTime: number, duration: number): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  const now = Date.now();
  if (now - lastSmtcPosUpdate < 900) return;
  lastSmtcPosUpdate = now;
  try {
    if (duration > 0 && Number.isFinite(duration) && Number.isFinite(currentTime)) {
      navigator.mediaSession.setPositionState({
        duration,
        playbackRate: 1,
        position: Math.max(0, Math.min(duration, currentTime))
      });
    }
  } catch {
    // ignore
  }
}

export const usePlayerStore = create<PlayerState>((set, get) => {
  audioEngine = new AudioEngine({
    onTimeUpdate: (currentTime, duration, buffered) => {
      const prevDur = get().duration;
      const stuckLoading = get().isLoadingTrack && currentTime > 0.12;
      set(
        stuckLoading
          ? { currentTime, duration, buffered, isLoadingTrack: false, isPlaying: !audioEngine.isPaused() }
          : { currentTime, duration, buffered }
      );
      syncMediaSessionPosition(currentTime, duration);
      if (prevDur <= 1 && duration > 1 && get().isPlaying) {
        const cur = get().currentTrack;
        if (cur && window.norzi) {
          window.norzi.discordUpdatePresence({
            title: cur.title,
            artist: cur.artist,
            album: cur.album,
            coverUrl: cur.coverUrl,
            isPlaying: true,
            currentTime,
            duration
          });
        }
      }
    },
    onEnded: () => {
      const { repeat, currentTrack, sleepTimerTrackEnd, activeRoom, isRoomHost, user } = get();
      // In a Listen Together room, only the single queue owner auto-advances on track end
      // (Host in host-only mode, or the participant who started the current track/queue in collaborative mode)
      if (activeRoom) {
        const meta = getRoomMeta(activeRoom);
        const collab = Boolean(meta.allowGuestControl);
        const isQueueOwner = collab
          ? meta.lastActorId
            ? meta.lastActorId === user?.id
            : isRoomHost
          : isRoomHost;
        if (!isQueueOwner) {
          set({ isPlaying: false });
          return;
        }
      }
      if (sleepTimerTrackEnd) {
        audioEngine.pause();
        set({ sleepTimerTrackEnd: false, sleepTimerEnd: null });
        get().setToast('Таймер сна: воспроизведение остановлено');
        return;
      }
      if (repeat === 'one' && currentTrack) {
        activeTrackListenSec = 0;
        activeTrackRecordedPlay = false;
        activeTrackUnlockedTasteMap = false;
        audioEngine.seek(0);
        audioEngine.resume().catch(() => {});
        if (activeRoom && canControlRoom({ activeRoom, isRoomHost }) && !isApplyingRemoteRoom()) {
          emitRoomControl('seek', currentTrack, true, 0);
        }
      } else {
        get().nextTrack(false);
      }
    },
    onNearEnd: () => {
      const { repeat, activeRoom, isRoomHost, user } = get();
      if (activeRoom) {
        const meta = getRoomMeta(activeRoom);
        const collab = Boolean(meta.allowGuestControl);
        const isQueueOwner = collab
          ? meta.lastActorId
            ? meta.lastActorId === user?.id
            : isRoomHost
          : isRoomHost;
        if (!isQueueOwner) return;
      }
      if (repeat !== 'one') {
        get().nextTrack(true);
      }
    },
    onPlayStateChange: (isPlaying) => {
      set(isPlaying && get().isLoadingTrack ? { isPlaying, isLoadingTrack: false } : { isPlaying });
      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
        navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      }
      const { currentTrack, currentTime, duration, user, activeRoom } = get();
      if (user) {
        updateCloudPresence(currentTrack, isPlaying, activeRoom?.id).catch(() => {});
      }
      if (currentTrack && window.norzi) {
        window.norzi.discordUpdatePresence({
          title: currentTrack.title,
          artist: currentTrack.artist,
          album: currentTrack.album,
          coverUrl: currentTrack.coverUrl,
          isPlaying,
          currentTime,
          duration
        });
      }
    },
    onError: (msg) => set({ toastMessage: msg, isLoadingTrack: false })
  });

  // Unified Listen Together broadcaster: works for Host (instant Broadcast + DB persist)
  // AND for Guests in collaborative mode (`allowGuestControl = true` -> instant Broadcast relayed & persisted by Host).
  const emitRoomControl = (
    action: RoomControlEvent['action'],
    track: Track | null,
    isPlaying: boolean,
    posSec: number,
    overrides?: {
      audioFx?: PlayerState['audioFx'];
      playbackRate?: number;
      preservePitch?: boolean;
      allowGuestControl?: boolean;
    }
  ) => {
    const s = get();
    const rm = s.activeRoom;
    const u = s.user;
    if (!rm || !u || isApplyingRemoteRoom()) return;
    if (!s.isRoomHost && !isRoomCollaborative(rm)) return;

    const allowGuestControl =
      overrides?.allowGuestControl !== undefined
        ? overrides.allowGuestControl
        : isRoomCollaborative(rm);
    const controlId = makeControlId();
    rememberControlId(controlId);

    const effFx = overrides?.audioFx ?? s.audioFx;
    const effRate = overrides?.playbackRate ?? s.playbackRate;
    const effPitch = overrides?.preservePitch ?? s.preservePitch;
    const senderName = u.displayName || u.username || 'Участник';
    const payloadTrack = buildRoomBroadcastTrack(track, effFx, effRate, effPitch, {
      allowGuestControl,
      lastControlId: controlId,
      lastActorId: u.id,
      lastActorName: senderName
    });

    const safePos = Number.isFinite(posSec) && posSec >= 0 ? posSec : 0;
    const nowServerMs = getSyncedServerNowMs();
    const ev: RoomControlEvent = {
      controlId,
      roomId: rm.id,
      senderId: u.id,
      senderName,
      action,
      track: payloadTrack,
      isPlaying,
      posSec: safePos,
      sentAt: nowServerMs,
      allowGuestControl
    };

    // Keep local activeRoom metadata immediately in sync
    set((cur) => ({
      activeRoom: cur.activeRoom
        ? {
            ...cur.activeRoom,
            track_json: payloadTrack,
            is_playing: isPlaying,
            position_sec: safePos,
            updated_at: new Date(nowServerMs).toISOString()
          }
        : null
    }));

    // 1. Instant <60ms Realtime Broadcast to everyone in the room
    roomHandle?.sendControl(ev).catch(() => {});

    // 2. Host persists to Supabase DB with 3x retry (for late joiners + 3.5s safety-net polling)
    if (s.isRoomHost) {
      updateListeningRoom(rm.id, payloadTrack, isPlaying, safePos).catch(() => {});
    }
  };

  // Unified Listen Together session binder (shared by hostListeningRoom, restoreHostedRoom & joinListeningRoom)
  const attachRoomSession = async (initialRoom: ListeningRoom, isHost: boolean) => {
    void syncServerClockOffset();
    stopHostHeartbeat();
    guestApplyFn = null;
    if (roomHandle) {
      roomHandle.unsubscribe();
      roomHandle = null;
    }

    let syncSeq = 0;
    let syncRunning = false;
    type ApplyRoomOpts = {
      forceReload?: boolean;
      isLiveBroadcast?: boolean;
      action?: RoomControlEvent['action'];
      actorToast?: string;
    };
    let pendingRoom: { r: ListeningRoom | null; opts: ApplyRoomOpts } | null = null;
    let lastLoadedTrackKey = '';

    const runApplySingle = async (r: ListeningRoom | null, opts: ApplyRoomOpts = {}) => {
      const { forceReload = false, isLiveBroadcast = false, action, actorToast } = opts;
      const mySeq = ++syncSeq;
      if (!r) {
        get().setToast('Хост закрыл комнату');
        await get().leaveListeningRoom();
        return;
      }
      if (get().activeRoom?.id !== r.id) return;

      const incomingMeta = getRoomMeta(r);
      const prevCollab = isRoomCollaborative(get().activeRoom);
      const nextCollab = Boolean(incomingMeta.allowGuestControl);

      set((s) => ({
        activeRoom: {
          ...r,
          members_count: Math.max(1, s.roomParticipants.length || r.members_count || 1)
        }
      }));

      // Notify guests if host switched control mode live
      if (!isHost && prevCollab !== nextCollab && !forceReload) {
        if (nextCollab && get().guestLocalPaused) {
          set({ guestLocalPaused: false });
        }
        get().setToast(
          nextCollab
            ? 'Хост включил общее управление — теперь любой участник может включать треки'
            : 'Хост переключил комнату в режим «Только хост»'
        );
      }

      // In host-only mode, if guest intentionally paused locally, keep their local pause until they hit Play
      if (!isHost && !nextCollab && get().guestLocalPaused) return;

      applyingRemoteRoomDepth++;
      try {
        const rFx = (r.track_json as any)?._roomFx;
        if (rFx && rFx.audioFx) {
          const rate = Math.max(0.5, Math.min(1.6, Number(rFx.playbackRate) || 1.0));
          const pitch = rFx.preservePitch !== undefined ? Boolean(rFx.preservePitch) : true;
          const normalizedFx: PlayerState['audioFx'] = {
            reverb: Boolean(rFx.audioFx.reverb),
            reverbAmount: Number(rFx.audioFx.reverbAmount) || 0.48,
            bassBoost: Boolean(rFx.audioFx.bassBoost),
            bassDb: Number(rFx.audioFx.bassDb) || 8.5,
            audio8D: Boolean(rFx.audioFx.audio8D),
            speed8D: Number(rFx.audioFx.speed8D) || 0.16,
            slowed: Boolean(rFx.audioFx.slowed),
            nightcore: Boolean(rFx.audioFx.nightcore)
          };
          audioEngine.setPlaybackRate(rate, pitch);
          audioEngine.setAudioFx({
            reverb: normalizedFx.reverb,
            reverbAmount: normalizedFx.reverbAmount,
            bassBoost: normalizedFx.bassBoost,
            bassDb: normalizedFx.bassDb,
            audio8D: normalizedFx.audio8D,
            speed8D: normalizedFx.speed8D
          });
          set({ audioFx: normalizedFx, playbackRate: rate, preservePitch: pitch });
        }

        if (isRoomPlayableTrack(r.track_json)) {
          // Local-only files on another user's PC cannot be streamed remotely
          if (r.track_json.source === 'local' && !r.track_json.sourceUrl) {
            if (actorToast) {
              get().setToast(`${actorToast} (локальный файл недоступен для стриминга)`);
            }
            return;
          }

          const sanitizedIncoming = sanitizeRoomTrackPayload(r.track_json);
          if (!sanitizedIncoming) return;

          const incomingTrack: Track = {
            ...sanitizedIncoming,
            isLiked: resolveLocalLikeState(get().library, sanitizedIncoming, false),
            localPath: null,
            isOfflineReady: false
          };
          const cur = get().currentTrack;
          const incomingKey = `${incomingTrack.id}::${incomingTrack.sourceUrl || ''}`;
          const isSameTrack = Boolean(
            cur &&
              !restoredPendingLoad &&
              (cur.id === incomingTrack.id ||
                (Boolean(cur.sourceUrl) && cur.sourceUrl === incomingTrack.sourceUrl))
          );

          // Pure FX change on the currently playing track: NEVER seek or interrupt playback!
          if (action === 'fx' && isSameTrack) {
            lastLoadedTrackKey = incomingKey;
            if (actorToast) get().setToast(actorToast);
            return;
          }

          const needsInitialLoad =
            forceReload &&
            r.is_playing &&
            audioEngine.isPaused() &&
            audioEngine.getCurrentTime() < 0.2 &&
            !get().isLoadingTrack;
          const trackChanged = !isSameTrack || (lastLoadedTrackKey === '' && needsInitialLoad) || needsInitialLoad;

          if (trackChanged) {
            lastLoadedTrackKey = incomingKey;
            restoredPendingLoad = false;
            restoredSeekSec = 0;
            if (actorToast) get().setToast(actorToast);
            await get().playTrack(incomingTrack, [incomingTrack]);
            if (pendingRoom || mySeq !== syncSeq || get().activeRoom?.id !== r.id) return;
            if (!isHost && !nextCollab && get().guestLocalPaused) return;
          } else {
            lastLoadedTrackKey = incomingKey;
            if (actorToast) get().setToast(actorToast);
          }

          const targetPos = computeLiveRoomPosition(r, isLiveBroadcast);
          const curTime = audioEngine.getCurrentTime();
          const drift = Math.abs(curTime - targetPos);

          if (action === 'seek') {
            // Explicit seek from another participant: always jump accurately to their timestamp
            if (drift > 0.35) {
              audioEngine.seek(targetPos);
              set({ currentTime: targetPos });
            }
          } else if (action === 'toggle') {
            // Pause/Resume: pause first if pausing, align cleanly, then resume if playing
            if (!r.is_playing) {
              if (!audioEngine.isPaused() || get().isPlaying) audioEngine.pause();
              if (drift > 0.8) {
                audioEngine.seek(targetPos);
                set({ currentTime: targetPos });
              }
            } else {
              if (drift > 1.2) {
                audioEngine.seek(targetPos);
                set({ currentTime: targetPos });
              }
              if (audioEngine.isPaused() || !get().isPlaying) {
                await audioEngine.resume().catch(() => {});
              }
            }
            return;
          } else if (trackChanged) {
            // Brand-new track just loaded at 0s: only seek if joining mid-song (>1.5s)
            if (targetPos > 1.5 && drift > 1.5) {
              audioEngine.seek(targetPos);
              set({ currentTime: targetPos });
            }
          } else if (drift > 2.5) {
            // Safety-net DB poll drift correction
            audioEngine.seek(targetPos);
            set({ currentTime: targetPos });
          }

          if (r.is_playing && (audioEngine.isPaused() || !get().isPlaying)) {
            await audioEngine.resume().catch(() => {});
          } else if (!r.is_playing && (!audioEngine.isPaused() || get().isPlaying)) {
            audioEngine.pause();
          }
        } else if (action === 'fx' && actorToast) {
          get().setToast(actorToast);
        }
      } finally {
        applyingRemoteRoomDepth = Math.max(0, applyingRemoteRoomDepth - 1);
      }
    };

    const applyRoomState = async (r: ListeningRoom | null, opts: ApplyRoomOpts = {}) => {
      pendingRoom = { r, opts };
      if (syncRunning) return;
      syncRunning = true;
      try {
        while (pendingRoom) {
          const next = pendingRoom;
          pendingRoom = null;
          await runApplySingle(next.r, next.opts);
        }
      } finally {
        syncRunning = false;
      }
    };

    guestApplyFn = (r, forceReload) => applyRoomState(r, { forceReload: Boolean(forceReload) });

    const handleControlEvent = async (ev: RoomControlEvent) => {
      const curState = get();
      const curRoom = curState.activeRoom;
      if (!curRoom || curRoom.id !== ev.roomId) return;
      if (ev.senderId === curState.user?.id) return;
      if (seenRoomControlIds.has(ev.controlId)) return;
      rememberControlId(ev.controlId);

      const isFromHost = ev.senderId === curRoom.host_id;
      const collaborativeNow = isRoomCollaborative(curRoom);

      // Instant room close broadcast from Host -> disconnect all guests immediately (<60ms)
      if (ev.action === 'close' && isFromHost) {
        get().setToast('Хост закрыл комнату');
        await get().leaveListeningRoom();
        return;
      }

      const safeSenderName = sanitizeText(ev.senderName, 48, 'Участник');
      const safeEvTrack = ev.track ? sanitizeRoomTrackPayload(ev.track) : null;

      // Instant participant leave broadcast -> immediately remove user from participants list
      if (ev.action === 'leave' && !isFromHost) {
        set((s) => {
          const filtered = s.roomParticipants.filter((p) => p.id !== ev.senderId);
          return {
            roomParticipants: filtered,
            activeRoom: s.activeRoom
              ? { ...s.activeRoom, members_count: Math.max(1, filtered.length) }
              : null
          };
        });
        if (safeSenderName) {
          get().setToast(`${safeSenderName} вышел из комнаты`);
        }
        void get().refreshRoomParticipants();
        return;
      }

      // Security & permission check: in host-only mode, ONLY accept control events from the room's host!
      if (!isFromHost && !collaborativeNow) return;

      // Mode change from host
      if (ev.action === 'mode' && isFromHost && ev.allowGuestControl !== undefined) {
        const nextAllow = Boolean(ev.allowGuestControl);
        set((s) => ({
          guestLocalPaused: nextAllow ? false : s.guestLocalPaused,
          activeRoom: s.activeRoom
            ? {
                ...s.activeRoom,
                track_json: buildRoomBroadcastTrack(
                  isRoomPlayableTrack(s.activeRoom.track_json) ? s.activeRoom.track_json : s.currentTrack,
                  s.audioFx,
                  s.playbackRate,
                  s.preservePitch,
                  { allowGuestControl: nextAllow, lastControlId: ev.controlId }
                )
              }
            : null
        }));
        get().setToast(
          nextAllow
            ? 'Хост включил общее управление — теперь любой участник может включать треки'
            : 'Хост переключил комнату в режим «Только хост»'
        );
        return;
      }

      // Compute safe live timestamp (never trust sender's wall-clock `sentAt` for drift!)
      const safePos =
        ev.action === 'fx'
          ? audioEngine.getCurrentTime()
          : Number.isFinite(ev.posSec) && ev.posSec >= 0
            ? ev.posSec
            : 0;
      const effectivePlaying = ev.action === 'fx' ? get().isPlaying : Boolean(ev.isPlaying);

      // If we are the Host receiving a collaborative guest action, verify sender is a room participant
      // and immediately persist to Supabase DB so late joiners + 3.5s pollers stay in sync!
      if (isHost && !isFromHost) {
        let participants = get().roomParticipants;
        if (!participants.some((p) => p.id === ev.senderId)) {
          participants = await getRoomParticipants(curRoom.id).catch(() => participants);
          set({ roomParticipants: participants });
        }
        if (participants.length > 0 && !participants.some((p) => p.id === ev.senderId)) {
          return;
        }
        hostSuppressHeartbeatUntil = Date.now() + 8000;
        const persistTrack = safeEvTrack
          ? ({
              ...safeEvTrack,
              _roomMeta: {
                ...((safeEvTrack as any)._roomMeta || {}),
                allowGuestControl: true,
                lastControlId: ev.controlId,
                lastActorId: ev.senderId,
                lastActorName: safeSenderName
              }
            } as any)
          : curRoom.track_json;
        updateListeningRoom(curRoom.id, persistTrack, effectivePlaying, safePos).catch(() => {});
      }

      const synthRoom: ListeningRoom = {
        ...curRoom,
        track_json: safeEvTrack || curRoom.track_json,
        is_playing: effectivePlaying,
        position_sec: safePos,
        updated_at: getSyncedServerIso()
      };

      let actorToast: string | undefined;
      if (ev.action === 'play' && isRoomPlayableTrack(safeEvTrack)) {
        actorToast = `${safeSenderName} включил: ${safeEvTrack.title}`;
      } else if (ev.action === 'toggle') {
        actorToast = ev.isPlaying
          ? `${safeSenderName} возобновил воспроизведение`
          : `${safeSenderName} поставил на паузу`;
      } else if (ev.action === 'seek') {
        const mins = Math.floor(safePos / 60);
        const secs = Math.floor(safePos % 60).toString().padStart(2, '0');
        actorToast = `${safeSenderName} перемотал на ${mins}:${secs}`;
      } else if (ev.action === 'fx') {
        const incomingFx = (safeEvTrack as any)?._roomFx || (ev.track as any)?._roomFx;
        if (incomingFx?.audioFx) {
          const desc = describeFxChange(
            get().audioFx,
            incomingFx.audioFx,
            Number(incomingFx.playbackRate) || 1.0
          );
          if (desc) actorToast = `${safeSenderName} ${desc}`;
        }
      }

      // In collaborative mode, a remote action clears guestLocalPaused so everyone stays synced
      if (collaborativeNow && get().guestLocalPaused) {
        set({ guestLocalPaused: false });
      }

      void applyRoomState(synthRoom, {
        forceReload: ev.action === 'play',
        isLiveBroadcast: true,
        action: ev.action,
        actorToast
      });
    };

    if (!isHost) {
      await applyRoomState(initialRoom, { forceReload: true, isLiveBroadcast: false });
    }

    const myUserId = get().user?.id || '';
    let hostEverSeenInPresence = isHost;
    let lastPresenceKey = '';

    roomHandle = subscribeToListeningRoom(
      initialRoom.id,
      (updated) => {
        if (!updated) {
          stopHostHeartbeat();
          if (isHost) {
            set({ activeRoom: null, roomParticipants: [], isRoomHost: false, guestLocalPaused: false });
            setMyActiveRoom(null);
          } else {
            void applyRoomState(null, { forceReload: false });
          }
          return;
        }
        if (isHost) {
          // Host keeps its own playback authoritative unless a guest sent a broadcast control event
          set((s) => ({
            activeRoom: s.activeRoom
              ? {
                  ...s.activeRoom,
                  members_count: Math.max(1, s.roomParticipants.length || updated.members_count || 1)
                }
              : updated
          }));
          return;
        }
        // Guest safety-net DB sync: skip if we already applied this exact controlId via instant broadcast!
        const meta = getRoomMeta(updated);
        if (meta.lastControlId && seenRoomControlIds.has(meta.lastControlId)) {
          set((s) => ({
            activeRoom: {
              ...updated,
              members_count: Math.max(1, s.roomParticipants.length || updated.members_count || 1)
            }
          }));
          return;
        }
        if (meta.lastControlId) rememberControlId(meta.lastControlId);
        void applyRoomState(updated, { forceReload: false, isLiveBroadcast: false });
      },
      (ev) => {
        void handleControlEvent(ev);
      },
      myUserId
        ? {
            userId: myUserId,
            isHost,
            onPresenceChange: (onlineUserIds) => {
              const st = get();
              if (!st.activeRoom || st.activeRoom.id !== initialRoom.id) return;
              const sortedKey = [...onlineUserIds].sort().join(',');
              const hostOnline = onlineUserIds.includes(initialRoom.host_id);
              if (hostOnline) {
                hostEverSeenInPresence = true;
                if (hostAbsentGraceTimer) {
                  clearTimeout(hostAbsentGraceTimer);
                  hostAbsentGraceTimer = null;
                }
              } else if (!isHost && hostEverSeenInPresence && !hostAbsentGraceTimer) {
                // Host dropped from Realtime Presence (closed/crashed/killed) — after 8s grace verify & close room!
                hostAbsentGraceTimer = setTimeout(async () => {
                  hostAbsentGraceTimer = null;
                  const cur = get();
                  if (!cur.activeRoom || cur.activeRoom.id !== initialRoom.id || cur.isRoomHost) return;
                  const stillAlive = await fetchListeningRoom(initialRoom.id).catch(() => null);
                  const latest = get();
                  if (!latest.activeRoom || latest.activeRoom.id !== initialRoom.id || latest.isRoomHost) return;
                  if (!stillAlive) {
                    latest.setToast('Хост вышел — комната закрыта');
                    await latest.leaveListeningRoom();
                  }
                }, 8000);
              }
              if (sortedKey !== lastPresenceKey) {
                lastPresenceKey = sortedKey;
                // Immediately prune participants who dropped out of live Presence, then reconcile with DB
                if (onlineUserIds.length > 0) {
                  const onlineSet = new Set(onlineUserIds);
                  set((s) => {
                    const filtered = s.roomParticipants.filter((p) => onlineSet.has(p.id) || p.id === myUserId);
                    return filtered.length !== s.roomParticipants.length
                      ? {
                          roomParticipants: filtered,
                          activeRoom: s.activeRoom
                            ? { ...s.activeRoom, members_count: Math.max(1, filtered.length) }
                            : null
                        }
                      : s;
                  });
                }
                void get().refreshRoomParticipants();
              }
            }
          }
        : undefined
    );

    // Keep profile `last_seen` & `active_room_id` fresh every 20s while inside a room (for both Host & Guests)
    roomPresenceHeartbeatTimer = setInterval(() => {
      const st = get();
      if (!st.activeRoom || st.activeRoom.id !== initialRoom.id || !st.user) {
        stopHostHeartbeat();
        return;
      }
      updateCloudPresence(st.currentTrack, st.isPlaying, st.activeRoom.id).catch(() => {});
    }, 20_000);

    if (isHost) {
      hostHeartbeatTimer = setInterval(() => {
        const st = get();
        if (!st.activeRoom || !st.isRoomHost || st.activeRoom.id !== initialRoom.id) {
          stopHostHeartbeat();
          return;
        }
        if (isApplyingRemoteRoom() || st.isLoadingTrack || Date.now() < hostSuppressHeartbeatUntil) return;
        const curMeta = getRoomMeta(st.activeRoom);
        const allowGuestControl = Boolean(curMeta.allowGuestControl);
        const fxTrack = buildRoomBroadcastTrack(
          st.currentTrack,
          st.audioFx,
          st.playbackRate,
          st.preservePitch,
          {
            allowGuestControl,
            lastControlId: curMeta.lastControlId,
            lastActorId: curMeta.lastActorId,
            lastActorName: curMeta.lastActorName
          }
        );
        updateListeningRoom(initialRoom.id, fxTrack, st.isPlaying, audioEngine.getCurrentTime()).catch(() => {});
      }, 12_000);
    }
  };

  return {
    appReady: false,
    activeView: 'home',
    activePlaylistId: null,
    activeFriendId: null,
    tasteMapUserId: null,
    sidebarWidth: 256,
    sidebarCollapsed: false,
    sidebarEditMode: false,
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    immersiveOpen: false,
    eqModalOpen: false,
    queueDrawerOpen: false,
    lyricsDrawerOpen: false,
    editingTrack: null,
    playlistModalOpen: false,
    editingPlaylist: null,
    spotifyImportModalOpen: false,
    authModalOpen: false,
    authModalMode: 'login',
    settingsTab: ((): 'appearance' | 'account' | 'vpn' | 'hotkeys' | 'audio' | 'about' => {
      try {
        const v = localStorage.getItem('norzify_settings_tab');
        if (v === 'appearance' || v === 'account' || v === 'vpn' || v === 'hotkeys' || v === 'audio' || v === 'about') return v;
      } catch {}
      return 'appearance';
    })(),
    settingsFocus: 'none',
    toastMessage: null,

    trackDirection: 1,
    volumeHudVisible: false,
    outputDeviceId: (() => {
      try {
        const saved = localStorage.getItem('norzi_output_device') || 'default';
        if (saved !== 'default') audioEngine.setOutputDevice(saved).catch(() => {});
        return saved;
      } catch {
        return 'default';
      }
    })(),
    coverBloomColor: '#FFFFFF',
    coverPalette: null,

    isWaveActive: false,
    waveMood: 'for-you',
    waveLanguage: (() => {
      try {
        const saved = localStorage.getItem('norzify_wave_lang');
        if (saved === 'ru' || saved === 'en' || saved === 'auto') return saved;
      } catch {}
      return 'auto';
    })(),
    waveTracks: [],
    waveSeedTrack: null,
    isWaveLoading: false,
    homeRecs: { tracks: [], albums: [] },
    isHomeRecsLoading: false,

    stats: { totalSeconds: 0, totalPlays: 0, favoriteTrack: null, topArtists: [] },
    settings: loadSettings(),
    user: null,
    hotkeys: loadHotkeys(),
    activeRoom: null,
    roomParticipants: [],
    isRoomHost: false,
    guestLocalPaused: false,

    library: [],
    offlineTracks: [],
    recentTracks: [],
    watchedFolders: [],
    playlists: [],
    sharedPlaylists: [],
    activePlaylistTracks: [],

    searchQuery: '',
    searchTab: ((): SearchTab => {
      try {
        const v = localStorage.getItem('norzify_search_tab');
        if (v === 'all' || v === 'soundcloud' || v === 'youtube' || v === 'local') return v;
      } catch {}
      return 'all';
    })(),
    searchResults: [],
    searchArtists: [],
    searchAlbums: [],
    searchPlaylists: [],
    isSearching: false,
    activeArtistProfile: null,
    isArtistLoading: false,

    currentTrack: null,
    queue: [],
    queueIndex: -1,
    isPlaying: false,
    isLoadingTrack: false,
    currentTime: 0,
    duration: 0,
    buffered: 0,
    volume: 0.85,
    muted: false,
    shuffle: false,
    repeat: 'off',

    eqBands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    eqPresets: [
      { id: 'flat', name: 'Flat', bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], isCustom: false },
      { id: 'bass-boost', name: 'Bass Boost', bands: [7, 6, 4.5, 2, 0, 0, 0, 1, 2, 2.5], isCustom: false },
      { id: 'electronic', name: 'Electronic', bands: [5, 4, 1.5, -1, -1.5, 1, 2.5, 4, 5, 4.5], isCustom: false },
      { id: 'rock', name: 'Rock', bands: [4.5, 3, 1.5, -1, -2, 0.5, 2.5, 4, 4.5, 3.5], isCustom: false },
      { id: 'vocal', name: 'Vocal', bands: [-2, -1.5, 0, 2.5, 4.5, 4.5, 3, 1.5, 0, -1], isCustom: false },
      { id: 'oled-night', name: 'Mono Studio', bands: [4, 3, 1.5, 0, -1, 0.5, 2, 3.5, 4.5, 5], isCustom: false }
    ],
    activePresetId: 'flat',
    crossfadeSec: 0,
    normalizeEnabled: true,
    playbackRate: 1.0,
    preservePitch: true,
    audioFx: {
      reverb: false,
      reverbAmount: 0.48,
      bassBoost: false,
      bassDb: 8.5,
      audio8D: false,
      speed8D: 0.16,
      slowed: false,
      nightcore: false
    },
    sleepTimerEnd: null,
    sleepTimerTrackEnd: false,
    commandPaletteOpen: false,

    downloads: {},

    initApp: async () => {
      // Register Windows SMTC (MediaSession) handlers for Wallpaper Engine, Windhawk & Windows Flyout
      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
        const ms = navigator.mediaSession;
        const safeHandle = (action: MediaSessionAction, fn: MediaSessionActionHandler) => {
          try {
            ms.setActionHandler(action, fn);
          } catch {
            // unsupported action
          }
        };
        safeHandle('play', () => {
          if (!get().isPlaying) get().togglePlay();
        });
        safeHandle('pause', () => {
          if (get().isPlaying) get().togglePlay();
        });
        safeHandle('previoustrack', () => {
          get().prevTrack();
        });
        safeHandle('nexttrack', () => {
          get().nextTrack(false);
        });
        safeHandle('stop', () => {
          audioEngine.pause();
        });
        safeHandle('seekto', (details) => {
          if (details.seekTime !== undefined) get().seek(details.seekTime);
        });
        safeHandle('seekbackward', (details) => {
          get().seek(Math.max(0, get().currentTime - (details.seekOffset || 10)));
        });
        safeHandle('seekforward', (details) => {
          get().seek(Math.min(get().duration || 0, get().currentTime + (details.seekOffset || 10)));
        });
      }

      if (!window.norzi) {
        set({ appReady: true });
        return;
      }

      // Hydrate presets & user (cloud Supabase first, local fallback) first so account playlists load cleanly
      const [presets, cloudUser, localUser] = await Promise.all([
        window.norzi.getEqPresets().catch(() => []),
        getCloudCurrentUser().catch(() => null),
        window.norzi.authGetUser().catch(() => null)
      ]);
      const resolvedUser = cloudUser || localUser;
      if (presets.length > 0) set({ eqPresets: presets });
      set({ user: resolvedUser });
      if (resolvedUser) {
        updateCloudPresence(get().currentTrack, get().isPlaying, get().activeRoom?.id).catch(() => {});
        await get().syncAccountPlaylists(resolvedUser.id).catch(() => get().refreshLibrary());
        get().refreshSharedPlaylists().catch(() => {});
        if (sharedPlUnsub) {
          sharedPlUnsub();
          sharedPlUnsub = null;
        }
        sharedPlUnsub = subscribeToSharedPlaylists(() => {
          get().refreshSharedPlaylists().catch(() => {});
        });
      } else {
        await get().refreshLibrary();
      }

      // Restore last played track & exact pause position ONLY if it belongs to the active account
      const savedPb = loadLastPlaybackState(resolvedUser?.id || null);
      if (savedPb?.track && !get().currentTrack) {
        restoredPendingLoad = true;
        restoredSeekSec = Math.max(0, Number(savedPb.currentTime) || 0);
        set({
          currentTrack: savedPb.track,
          queue: Array.isArray(savedPb.queue) && savedPb.queue.length > 0 ? savedPb.queue : [savedPb.track],
          queueIndex: typeof savedPb.queueIndex === 'number' ? savedPb.queueIndex : 0,
          currentTime: restoredSeekSec,
          duration: Math.max(0, Number(savedPb.duration) || savedPb.track.duration || 0),
          isPlaying: false
        });
        if (savedPb.track.coverUrl) {
          extractCoverPalette(savedPb.track.coverUrl)
            .then((pal) => {
              if (get().currentTrack?.id === savedPb.track.id) {
                const st = get().settings;
                const themeBloom = getThemeBloomColor(st.theme, st.customTheme);
                set({
                  coverPalette: pal,
                  coverBloomColor: themeBloom ?? pal.cssPrimary
                });
              }
            })
            .catch(() => {});
        }
      }

      // Online presence heartbeat (45s) + playback position checkpoint (3s) + immediate save on app close
      if (!(window as any).__norziPresenceBound) {
        (window as any).__norziPresenceBound = true;
        window.setInterval(() => {
          const s = get();
          if (s.user) {
            updateCloudPresence(s.currentTrack, s.isPlaying, s.activeRoom?.id).catch(() => {});
          }
        }, 45_000);
        window.setInterval(() => {
          const s = get();
          if (s.currentTrack) {
            const ct = restoredPendingLoad ? s.currentTime : audioEngine.getCurrentTime() || s.currentTime;
            saveLastPlaybackState(s.currentTrack, s.queue, s.queueIndex, ct, s.duration, s.user?.id || null);
          }
        }, 3_000);
        const flushExitBeacon = () => {
          const s = get();
          if (s.currentTrack) {
            const ct = restoredPendingLoad ? s.currentTime : audioEngine.getCurrentTime() || s.currentTime;
            saveLastPlaybackState(s.currentTrack, s.queue, s.queueIndex, ct, s.duration, s.user?.id || null);
          }
          markCloudOfflineBeacon(s.activeRoom?.id || null, Boolean(s.isRoomHost));
        };
        (window as any).__norziPrepareQuit = async () => {
          try {
            const s = get();
            if (s.currentTrack) {
              const ct = restoredPendingLoad ? s.currentTime : audioEngine.getCurrentTime() || s.currentTime;
              saveLastPlaybackState(s.currentTrack, s.queue, s.queueIndex, ct, s.duration, s.user?.id || null);
            }
            if (s.activeRoom) {
              await get().leaveListeningRoom().catch(() => {});
            }
            markCloudOfflineBeacon(null, false);
          } catch {
            // ignore
          }
        };
        window.addEventListener('beforeunload', flushExitBeacon);
        window.addEventListener('pagehide', flushExitBeacon);
      }
      set({ appReady: true });
      if (cloudUser) {
        // On fresh startup, clean up any leftover room/presence from a previous crash, restart, or update!
        if (!get().activeRoom) {
          cleanupStaleRoomSessions().catch(() => {});
        }
        syncCloudStatsWithLocal().then(() => get().refreshStats());
      } else {
        get().refreshStats();
      }

      window.norzi.onDownloadProgress((ev) => {
        set((s) => ({ downloads: { ...s.downloads, [ev.trackId]: ev } }));
        if (ev.status === 'done') {
          get().refreshLibrary();
          get().setToast('Трек сохранён в Оффлайн Музыку');
        }
      });

      window.norzi.onLibraryUpdated(() => {
        get().refreshLibrary();
      });

      window.norzi.onSearchPartial?.((ev) => {
        if (ev.searchId === searchSeq && Array.isArray(ev.tracks)) {
          set({ searchResults: ev.tracks });
        }
      });

      window.norzi.onMediaKey((key) => {
        if (key === 'play-pause') get().togglePlay();
        else if (key === 'next') get().nextTrack(false);
        else if (key === 'prev') get().prevTrack();
        else if (key === 'stop') audioEngine.pause();
      });

      // Smart real listening tracker (5s tick): counts a play ONLY after >= 15s (or >= 35% of short track) + live stats refresh
      if (!listenTicker) {
        listenTicker = setInterval(() => {
          const st = get();
          if (st.isPlaying && st.currentTrack && window.norzi) {
            window.norzi.addListeningSeconds(5, st.user?.id);
            activeTrackListenSec += 5;
            liveStatsTickCounter += 1;

            // Taste Map exploration unlock: requires >= 30s of real listening (or >= 80% for tracks < 30s)
            const tasteThreshold =
              st.duration > 0 && st.duration < 30 ? Math.max(10, Math.floor(st.duration * 0.8)) : 30;
            if (!activeTrackUnlockedTasteMap && activeTrackListenSec >= tasteThreshold) {
              activeTrackUnlockedTasteMap = true;
              const tr = st.currentTrack;
              const uid = st.user?.id || 'guest';
              const aKey = normalizeExplorationArtistKey(tr.artist || '');
              const tKey = normalizeExplorationTrackKey(tr.title || '');
              if (aKey && (tr.id || tKey)) {
                try {
                  const raw = localStorage.getItem(`norzify_artist_exploration_${uid}`);
                  const prev = raw ? JSON.parse(raw) : {};
                  const prevByArtist =
                    prev?.tracksByArtist && typeof prev.tracksByArtist === 'object' ? prev.tracksByArtist : {};
                  const prevCompleted = Array.isArray(prev?.completedArtists) ? prev.completedArtists : [];
                  const nextArtistKeys = Array.from(
                    new Set([...(prevByArtist[aKey] || []), tr.id, tKey].filter(Boolean))
                  );
                  const nextState = {
                    tracksByArtist: { ...prevByArtist, [aKey]: nextArtistKeys },
                    completedArtists: prevCompleted,
                    updatedAt: Date.now()
                  };
                  localStorage.setItem(`norzify_artist_exploration_${uid}`, JSON.stringify(nextState));
                  if (st.user?.id) {
                    saveCloudArtistExploration(nextState).catch(() => {});
                  }
                } catch {
                  // ignore storage errors
                }
              }
              window.dispatchEvent(new CustomEvent('norzify:taste-map-track-unlocked', { detail: { track: tr } }));
            }

            const threshold = Math.min(15, Math.max(5, Math.floor((st.duration || 45) * 0.35)));
            if (!activeTrackRecordedPlay && activeTrackListenSec >= threshold) {
              activeTrackRecordedPlay = true;
              const tr = st.currentTrack;
              const uid = st.user?.id;
              window.norzi
                .recordPlay(tr, uid)
                .then(() => {
                  get().refreshStats().catch(() => {});
                  get().refreshLibrary().catch(() => {});
                  if (st.user) {
                    syncCloudStatsWithLocal().catch(() => {});
                    window.norzi
                      ?.getHistoryWithTimestamps(150)
                      .then((hist) => pushCloudHistory(hist))
                      .catch(() => {});
                  }
                })
                .catch(() => {});
            } else if (liveStatsTickCounter % 3 === 0) {
              get().refreshStats().catch(() => {});
            }
          }
        }, 5000);
      }

      // Fetch online recommendations in background without blocking splash
      get().loadHomeRecs();
    },

    refreshLibrary: async () => {
      if (!window.norzi) return;
      const accountId = get().user?.id || 'guest';
      const [library, offlineTracks, recentTracks, watchedFolders, playlists] = await Promise.all([
        window.norzi.getLibrary(),
        window.norzi.getOfflineTracks(),
        window.norzi.getRecentTracks(),
        window.norzi.getWatchedFolders(),
        window.norzi.getPlaylists(accountId)
      ]);
      const { activePlaylistId } = get();
      const activePlaylistTracks =
        activePlaylistId && !activePlaylistId.startsWith('shared:')
          ? await window.norzi.getPlaylistTracks(activePlaylistId)
          : get().activePlaylistTracks;
      set({ library, offlineTracks, recentTracks, watchedFolders, playlists, activePlaylistTracks });
    },

    setOnline: (isOnline) => {
      set({ isOnline });
      if (!isOnline) {
        get().setToast('Оффлайн-режим: доступны локальные и скачанные треки');
      }
    },

    setActiveView: async (view, playlistId = null) => {
      const prevState = get();
      const returningFromSettings = prevState.activeView === 'settings' && view !== 'settings';
      const effectivePlaylistId =
        view === 'settings'
          ? prevState.activePlaylistId
          : view === 'playlist'
            ? playlistId ?? prevState.activePlaylistId
            : playlistId;
      set((s) => ({
        activeView: view,
        activePlaylistId: effectivePlaylistId,
        settingsFocus: view === 'settings' ? s.settingsFocus : 'none',
        tasteMapUserId:
          view === 'settings'
            ? s.tasteMapUserId
            : view === 'taste-map'
              ? returningFromSettings
                ? s.tasteMapUserId
                : null
              : s.tasteMapUserId
      }));
      if (view === 'playlist' && effectivePlaylistId) {
        const shared = get().sharedPlaylists.find((p) => p.id === effectivePlaylistId);
        if (shared) {
          const tracks = shared.remoteTracks || [];
          set({ activePlaylistTracks: tracks });
          if (window.norzi) {
            for (const t of tracks.slice(0, 3)) {
              if (t.sourceUrl && !t.localPath) window.norzi.prefetchStream(t.sourceUrl);
            }
          }
          return;
        }
        if (window.norzi) {
          const tracks = await window.norzi.getPlaylistTracks(effectivePlaylistId);
          set({ activePlaylistTracks: tracks });
          // Auto-prefetch top 3 online tracks in opened playlist for instant click-to-play
          for (const t of tracks.slice(0, 3)) {
            if (t.sourceUrl && !t.localPath) window.norzi.prefetchStream(t.sourceUrl);
          }
        }
      } else if (view === 'stats') {
        await get().refreshStats();
      }
    },

    setSidebarWidth: (w) => set({ sidebarWidth: Math.max(200, Math.min(360, w)) }),
    toggleSidebarCollapsed: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
    setSidebarEditMode: (editing) => set({ sidebarEditMode: editing }),
    setToast: (toastMessage) => {
      set({ toastMessage });
      if (toastMessage) {
        setTimeout(() => {
          if (get().toastMessage === toastMessage) set({ toastMessage: null });
        }, 3000);
      }
    },

    startWave: async (mood) => {
      if (!canControlRoom(get())) {
        get().setToast('Вы в комнате — треками управляет только хост');
        return;
      }
      const targetMood = mood ?? get().waveMood;
      const targetLang = get().waveLanguage || 'auto';
      if (!window.norzi) return;
      set({ isWaveLoading: true, waveMood: targetMood, isWaveActive: true, waveSeedTrack: null });
      try {
        const followedNames = (get().settings.followedArtists || []).map((a) => a.name);
        const diversity = get().settings.waveDiversity ?? 20;
        const prevWaveIds = Array.from(
          new Set([
            ...get().waveTracks.map((t) => t.id),
            ...get().queue.slice(0, 24).map((t) => t.id)
          ])
        ).slice(0, 60);
        const tracks = await window.norzi.generateWave(targetMood, prevWaveIds, targetLang, followedNames, diversity);
        set({ waveTracks: tracks, isWaveLoading: false });
        if (tracks.length > 0) {
          await get().playTrack(tracks[0], tracks, false, true);
        } else {
          get().setToast('Нет треков для Моей волны — добавьте музыку или включите интернет');
        }
      } catch {
        set({ isWaveLoading: false });
        get().setToast('Не удалось запустить Мою волну');
      }
    },

    startWaveByTrack: async (seedTrack) => {
      if (!canControlRoom(get())) {
        get().setToast('Вы в комнате — треками управляет только хост');
        return;
      }
      if (!window.norzi) return;
      set({ isWaveLoading: true, isWaveActive: true, waveSeedTrack: seedTrack, activeView: 'home' });
      get().setToast(`Запускаем волну по треку «${seedTrack.title}»...`);
      try {
        const related = await window.norzi.generateWaveByTrack(seedTrack, [seedTrack.id]);
        const fullWave = [seedTrack, ...related];
        set({ waveTracks: fullWave, isWaveLoading: false });
        await get().playTrack(seedTrack, fullWave, false, true);
      } catch {
        set({ isWaveLoading: false });
        get().setToast('Не удалось подобрать волну по треку');
      }
    },

    setWaveMood: async (mood) => {
      set({ waveMood: mood });
      if (get().isWaveActive) {
        await get().startWave(mood);
      }
    },

    setWaveLanguage: async (waveLanguage) => {
      try {
        localStorage.setItem('norzify_wave_lang', waveLanguage);
      } catch {}
      set({ waveLanguage });
      if (get().isWaveActive) {
        await get().startWave(get().waveMood);
      }
    },

    refillWaveIfNeeded: async () => {
      const { isWaveActive, queue, queueIndex, waveMood, waveLanguage, waveSeedTrack, isWaveLoading, settings } = get();
      if (!isWaveActive || !settings.waveAutoRefill || isWaveLoading || !window.norzi) return;
      if (queue.length - queueIndex > 3) return;
      set({ isWaveLoading: true });
      try {
        const followedNames = (settings.followedArtists || []).map((a) => a.name);
        const diversity = settings.waveDiversity ?? 20;
        const more = waveSeedTrack
          ? await window.norzi.generateWaveByTrack(waveSeedTrack, queue.map((t) => t.id))
          : await window.norzi.generateWave(
              waveMood,
              queue.map((t) => t.id),
              waveLanguage || 'auto',
              followedNames,
              diversity
            );
        if (more.length > 0) {
          set((s) => ({
            queue: [...s.queue, ...more],
            waveTracks: [...s.waveTracks, ...more],
            isWaveLoading: false
          }));
        } else {
          set({ isWaveLoading: false });
        }
      } catch {
        set({ isWaveLoading: false });
      }
    },

    loadHomeRecs: async (force = false) => {
      if (!window.norzi || !get().isOnline) return;
      if (!force && (get().homeRecs.tracks.length > 0 || get().isHomeRecsLoading)) return;
      set({ isHomeRecsLoading: true });
      try {
        const recs = await window.norzi.getHomeRecommendations();
        set({ homeRecs: recs, isHomeRecsLoading: false });
      } catch {
        set({ isHomeRecsLoading: false });
      }
    },

    playTrack: async (track, contextQueue, useCrossfade = false, fromWave = false) => {
      restoredPendingLoad = false;
      restoredSeekSec = 0;
      const { isOnline, crossfadeSec, activeRoom, isRoomHost } = get();
      if (!canControlRoom({ activeRoom, isRoomHost })) {
        get().setToast('Только хост может менять треки в комнате. Выйдите из комнаты, чтобы включить свой трек.');
        return;
      }
      if (!isOnline && !track.isOfflineReady && track.source !== 'local') {
        get().setToast('Нет сети: трек не сохранён для оффлайна');
        return;
      }

      const myPlaySeq = ++playSeq;
      const shouldCrossfade = useCrossfade && crossfadeSec > 0;

      // Immediately stop the previous track so it never keeps playing while the new track loads
      if (!shouldCrossfade) {
        audioEngine.stopImmediately();
      }

      const localMatch = get().library.find(
        (t) => t.id === track.id || (track.sourceUrl && t.sourceUrl === track.sourceUrl)
      );
      const resolvedTrack: Track = {
        ...track,
        isLiked: resolveLocalLikeState(get().library, track, !isApplyingRemoteRoom()),
        localPath: isApplyingRemoteRoom() ? localMatch?.localPath || null : track.localPath,
        isOfflineReady: isApplyingRemoteRoom() ? Boolean(localMatch?.isOfflineReady) : track.isOfflineReady
      };

      const nextQueue =
        contextQueue && contextQueue.length > 0
          ? contextQueue.map((t) => (t.id === resolvedTrack.id ? resolvedTrack : t))
          : get().queue.length > 0
            ? get().queue.map((t) => (t.id === resolvedTrack.id ? resolvedTrack : t))
            : [resolvedTrack];
      let idx = nextQueue.findIndex((t) => t.id === resolvedTrack.id);
      if (idx === -1) {
        nextQueue.unshift(resolvedTrack);
        idx = 0;
      }

      set({
        currentTrack: resolvedTrack,
        queue: nextQueue,
        queueIndex: idx,
        isLoadingTrack: true,
        isPlaying: false,
        currentTime: 0,
        buffered: 0,
        duration: resolvedTrack.duration || 0,
        isWaveActive: fromWave ? true : get().isWaveActive && contextQueue === get().queue
      });

      syncMediaSessionMetadata(resolvedTrack);
      // Broadcast immediately on track selection (Host OR Guest in collaborative mode) so everyone loads in parallel
      if (activeRoom && canControlRoom({ activeRoom, isRoomHost }) && !isApplyingRemoteRoom()) {
        emitRoomControl('play', resolvedTrack, true, 0);
      }
      extractCoverPalette(resolvedTrack.coverUrl).then((coverPalette) => {
        if (playSeq === myPlaySeq) {
          const st = get().settings;
          const themeBloom = getThemeBloomColor(st.theme, st.customTheme);
          set({
            coverPalette,
            coverBloomColor: themeBloom ?? coverPalette.cssPrimary
          });
        }
      });

      // Atomic 3s retry + 2s final watchdog (5s total) with attemptId guard (zero race conditions!)
      let activeAttempt = 0;
      let loadFinished = false;
      const clearLoadTimers = () => {
        loadFinished = true;
        window.clearTimeout(retryWatchdog);
        window.clearTimeout(loadWatchdog);
      };

      const finishPlaybackSuccess = () => {
        if (playSeq !== myPlaySeq || loadFinished) return;
        clearLoadTimers();
        set({ isLoadingTrack: false, isPlaying: true, duration: track.duration || get().duration });
        // Reset smart play-counting session (play is recorded only after >= 15s real listening!)
        activeTrackListenSec = 0;
        activeTrackRecordedPlay = false;
        activeTrackUnlockedTasteMap = false;
        const curUser = get().user;
        if (window.norzi) {
          if (get().settings.notifications) {
            window.norzi.notifyTrackChange(track.title, track.artist);
          }
          window.norzi.discordUpdatePresence({
            title: track.title,
            artist: track.artist,
            album: track.album,
            coverUrl: track.coverUrl,
            isPlaying: true,
            currentTime: 0,
            duration: track.duration || get().duration
          });
          // Broadcast live Now Playing + Listen Together host state to Supabase Cloud
          if (curUser) {
            const room = get().activeRoom;
            updateCloudPresence(track, true, room?.id).catch(() => {});
            if (room && get().isRoomHost && !isApplyingRemoteRoom()) {
              const s = get();
              const fxTrack = buildRoomBroadcastTrack(resolvedTrack, s.audioFx, s.playbackRate, s.preservePitch, {
                allowGuestControl: isRoomCollaborative(room),
                lastControlId: getRoomMeta(room).lastControlId,
                lastActorId: curUser.id,
                lastActorName: curUser.displayName || curUser.username
              });
              updateListeningRoom(room.id, fxTrack, true, 0).catch(() => {});
            }
          }
          // Pre-warm next 3 tracks in queue for instant skipping
          for (const offset of [1, 2, 3]) {
            const upcoming = nextQueue[idx + offset];
            if (upcoming?.sourceUrl && !upcoming.localPath) {
              window.norzi.prefetchStream(upcoming.sourceUrl);
            }
          }
        }
        get().refillWaveIfNeeded();
      };

      const runAttempt = async (allowCrossfade: boolean, isRetry = false) => {
        const myAttempt = ++activeAttempt;
        try {
          const url = window.norzi ? await window.norzi.resolvePlaybackUrl(track) : track.sourceUrl || '';
          if (playSeq !== myPlaySeq || myAttempt !== activeAttempt || loadFinished) return;

          await audioEngine.playUrl(url, track.replayGainDb || 0, allowCrossfade, track.duration || 0);
          if (playSeq !== myPlaySeq || myAttempt !== activeAttempt || loadFinished) return;

          finishPlaybackSuccess();
        } catch (err: any) {
          // If this attempt was superseded by our 3s retry or another track switch, ignore silently!
          if (playSeq !== myPlaySeq || myAttempt !== activeAttempt || loadFinished) return;
          if (err?.name === 'AbortError') return;
          if (!isRetry) {
            // Immediate single retry on real error instead of giving up
            audioEngine.stopImmediately();
            void runAttempt(false, true);
            return;
          }
          clearLoadTimers();
          set({ isLoadingTrack: false, isPlaying: false });
          get().setToast(err?.message || 'Ошибка воспроизведения');
        }
      };

      const isYoutubeTrack =
        resolvedTrack.source === 'youtube' ||
        Boolean(resolvedTrack.sourceUrl?.startsWith('ytorig://')) ||
        Boolean(resolvedTrack.sourceUrl?.startsWith('chart://'));
      const retryTimeoutMs = isYoutubeTrack ? 7500 : 3000;
      const failTimeoutMs = isYoutubeTrack ? 13000 : 5000;

      const retryWatchdog = window.setTimeout(() => {
        if (playSeq === myPlaySeq && !loadFinished && get().isLoadingTrack) {
          if (!audioEngine.isPaused() && audioEngine.getCurrentTime() > 0.1) {
            finishPlaybackSuccess();
            return;
          }
          audioEngine.stopImmediately();
          void runAttempt(false, true);
        }
      }, retryTimeoutMs);

      const loadWatchdog = window.setTimeout(() => {
        if (playSeq === myPlaySeq && !loadFinished && get().isLoadingTrack) {
          if (!audioEngine.isPaused() && audioEngine.getCurrentTime() > 0.1) {
            finishPlaybackSuccess();
            return;
          }
          activeAttempt++;
          clearLoadTimers();
          if (get().queue.length > 1) {
            get().setToast('Трек не загрузился — переключаем на следующий');
            get().nextTrack(true);
          } else {
            set({ isLoadingTrack: false, isPlaying: false });
            get().setToast('Не удалось загрузить трек');
          }
        }
      }, failTimeoutMs);

      await runAttempt(shouldCrossfade, false);
    },

    togglePlay: async () => {
      const { currentTrack, library, activeRoom, isRoomHost, guestLocalPaused } = get();

      // In a Host-Only room, a Guest can ONLY pause/resume locally for themselves!
      // In a Collaborative room (`allowGuestControl = true`), pause/resume toggles playback for EVERYONE!
      if (activeRoom && !isRoomHost && !isRoomCollaborative(activeRoom) && !isApplyingRemoteRoom()) {
        if (!guestLocalPaused && get().isPlaying) {
          audioEngine.pause();
          set({ guestLocalPaused: true });
          get().setToast('Локальная пауза (у остальных воспроизведение продолжается)');
        } else {
          set({ guestLocalPaused: false });
          // Fetch fresh room state so if host changed track or seeked while guest was paused, guest syncs immediately!
          const fresh = (await fetchListeningRoom(activeRoom.id).catch(() => null)) || activeRoom;
          if (guestApplyFn) {
            await guestApplyFn(fresh, true);
          } else if (fresh.is_playing) {
            await audioEngine.resume();
            const targetPos = computeLiveRoomPosition(fresh);
            const drift = Math.abs(audioEngine.getCurrentTime() - targetPos);
            if (drift > 2) audioEngine.seek(targetPos);
          }
          get().setToast('Синхронизация с хостом восстановлена');
        }
        return;
      }

      if (!currentTrack) {
        if (library.length > 0) await get().playTrack(library[0], library);
        else await get().startWave();
        return;
      }

      // If this track was restored paused from the previous session, load & seek to exact saved timestamp!
      if (restoredPendingLoad) {
        const resumeAt = Math.max(0, get().currentTime || restoredSeekSec);
        restoredPendingLoad = false;
        restoredSeekSec = 0;
        await get().playTrack(currentTrack, get().queue.length > 0 ? get().queue : [currentTrack], false, false);
        if (resumeAt > 0.5) {
          audioEngine.seek(resumeAt);
          set({ currentTime: resumeAt });
          const { activeRoom: rmNow, isRoomHost: hostNow } = get();
          if (rmNow && canControlRoom({ activeRoom: rmNow, isRoomHost: hostNow }) && !isApplyingRemoteRoom()) {
            emitRoomControl('seek', currentTrack, true, resumeAt);
          }
        }
        return;
      }

      const targetPlaying = !get().isPlaying;
      await audioEngine.togglePlay();
      saveLastPlaybackState(
        currentTrack,
        get().queue,
        get().queueIndex,
        audioEngine.getCurrentTime() || get().currentTime,
        get().duration,
        get().user?.id || null
      );
      const { user: u, activeRoom: rm, isRoomHost: host, currentTrack: ct } = get();
      if (u && ct) {
        updateCloudPresence(ct, targetPlaying, rm?.id).catch(() => {});
        if (rm && canControlRoom({ activeRoom: rm, isRoomHost: host }) && !isApplyingRemoteRoom()) {
          emitRoomControl('toggle', ct, targetPlaying, audioEngine.getCurrentTime());
        }
      }
    },

    nextTrack: async (fromCrossfade = false) => {
      const { queue, queueIndex, shuffle, repeat, isOnline, currentTrack, currentTime, duration, isWaveActive, activeRoom, isRoomHost } =
        get();
      if (!canControlRoom({ activeRoom, isRoomHost })) {
        get().setToast('Только хост может переключать треки в комнате');
        return;
      }

      // Record early skip (<25s) so My Wave adapts and avoids skipped tracks/artists
      if (!fromCrossfade && currentTrack && currentTime > 1 && currentTime < 25 && (duration === 0 || currentTime < duration * 0.5)) {
        window.norzi?.recordSkip(currentTrack.id, currentTrack.artist);
      }

      if (queue.length === 0) return;

      const playableIndices = queue
        .map((t, i) => ({ t, i }))
        .filter(({ t }) => isOnline || t.isOfflineReady || t.source === 'local')
        .map(({ i }) => i);

      if (playableIndices.length === 0) return;

      let nextIdx: number;
      if (shuffle && playableIndices.length > 1) {
        const pool = playableIndices.filter((i) => i !== queueIndex);
        nextIdx = pool[Math.floor(Math.random() * pool.length)];
      } else {
        const pos = playableIndices.indexOf(queueIndex);
        if (pos >= 0 && pos + 1 < playableIndices.length) {
          nextIdx = playableIndices[pos + 1];
        } else if (repeat === 'all') {
          nextIdx = playableIndices[0];
        } else {
          set({ isPlaying: false });
          return;
        }
      }

      set({ trackDirection: 1 });
      await get().playTrack(queue[nextIdx], queue, fromCrossfade, isWaveActive);
    },

    prevTrack: async () => {
      const { currentTime, queue, queueIndex, isWaveActive, activeRoom, isRoomHost } = get();
      if (!canControlRoom({ activeRoom, isRoomHost })) {
        get().setToast('Только хост может переключать треки в комнате');
        return;
      }
      if (currentTime > 3) {
        get().seek(0);
        return;
      }
      if (queue.length === 0) return;
      const prevIdx = queueIndex > 0 ? queueIndex - 1 : queue.length - 1;
      set({ trackDirection: -1 });
      await get().playTrack(queue[prevIdx], queue, false, isWaveActive);
    },

    seek: (sec) => {
      const { activeRoom: rmCheck, isRoomHost: hostCheck } = get();
      if (!canControlRoom({ activeRoom: rmCheck, isRoomHost: hostCheck })) {
        get().setToast('Перемоткой в комнате управляет только хост');
        return;
      }
      if (restoredPendingLoad) {
        restoredSeekSec = sec;
        set({ currentTime: sec });
        saveLastPlaybackState(get().currentTrack, get().queue, get().queueIndex, sec, get().duration, get().user?.id || null);
        return;
      }
      audioEngine.seek(sec);
      set({ currentTime: sec });
      saveLastPlaybackState(get().currentTrack, get().queue, get().queueIndex, sec, get().duration, get().user?.id || null);
      lastSmtcPosUpdate = 0;
      syncMediaSessionPosition(sec, get().duration);
      const { currentTrack, isPlaying, duration, user: u, activeRoom: rm, isRoomHost: host } = get();
      if (u && rm && canControlRoom({ activeRoom: rm, isRoomHost: host }) && !isApplyingRemoteRoom()) {
        emitRoomControl('seek', currentTrack, isPlaying, sec);
      }
      if (currentTrack && window.norzi) {
        window.norzi.discordUpdatePresence({
          title: currentTrack.title,
          artist: currentTrack.artist,
          album: currentTrack.album,
          coverUrl: currentTrack.coverUrl,
          isPlaying,
          currentTime: sec,
          duration
        });
      }
    },

    setVolume: (volume) => {
      audioEngine.setVolume(volume);
      set({ volume, muted: volume === 0, volumeHudVisible: true });
      if (volumeHudTimer) clearTimeout(volumeHudTimer);
      volumeHudTimer = setTimeout(() => set({ volumeHudVisible: false }), 1100);
    },

    toggleMute: () => {
      const next = !get().muted;
      audioEngine.setMuted(next);
      set({ muted: next, volumeHudVisible: true });
      if (volumeHudTimer) clearTimeout(volumeHudTimer);
      volumeHudTimer = setTimeout(() => set({ volumeHudVisible: false }), 1100);
    },

    setOutputDevice: async (deviceId: string) => {
      const target = deviceId || 'default';
      await audioEngine.setOutputDevice(target);
      try {
        localStorage.setItem('norzi_output_device', target);
      } catch {}
      set({ outputDeviceId: target });
    },

    toggleShuffle: () => set((s) => ({ shuffle: !s.shuffle })),
    cycleRepeat: () =>
      set((s) => ({ repeat: s.repeat === 'off' ? 'all' : s.repeat === 'all' ? 'one' : 'off' })),

    playNextInQueue: (track) => {
      const { queue, queueIndex } = get();
      const copy = [...queue];
      copy.splice(Math.max(0, queueIndex + 1), 0, track);
      set({ queue: copy });
      get().setToast(`«${track.title}» сыграет следующим`);
    },

    addToQueue: (track) => {
      set((s) => ({ queue: [...s.queue, track] }));
      get().setToast(`«${track.title}» добавлен в очередь`);
    },

    addManyToQueue: (tracks) => {
      if (!tracks.length) return;
      set((s) => ({ queue: [...s.queue, ...tracks] }));
      get().setToast(`Добавлено в очередь: ${tracks.length} треков`);
    },

    removeFromQueue: (index) => {
      set((s) => {
        const copy = s.queue.filter((_, i) => i !== index);
        const nextIdx = index < s.queueIndex ? s.queueIndex - 1 : s.queueIndex;
        return { queue: copy, queueIndex: nextIdx };
      });
    },

    toggleLike: async (track) => {
      if (!window.norzi) return;
      const liked = await window.norzi.toggleLike(track);
      const patch = (list: Track[]) => list.map((t) => (t.id === track.id ? { ...t, isLiked: liked } : t));
      set((s) => ({
        library: patch(s.library),
        offlineTracks: patch(s.offlineTracks),
        recentTracks: patch(s.recentTracks),
        searchResults: patch(s.searchResults),
        waveTracks: patch(s.waveTracks),
        activePlaylistTracks: patch(s.activePlaylistTracks),
        currentTrack: s.currentTrack?.id === track.id ? { ...s.currentTrack, isLiked: liked } : s.currentTrack
      }));
      get().setToast(liked ? 'Добавлено в My Likes' : 'Убрано из My Likes');
      // Sync My Likes directly to Supabase Cloud (always authoritative for this account)
      if (get().user && window.norzi) {
        window.norzi
          .getPlaylistTracks('my-likes')
          .then((likes) => pushCloudLikes(likes))
          .catch(() => {});
      }
    },

    dislikeTrack: async (track) => {
      if (!window.norzi) return;
      await window.norzi.dislikeTrack(track);
      const artistLower = (track.artist || '').trim().toLowerCase();
      set((s) => ({
        waveTracks: s.waveTracks.filter((t) => t.id !== track.id && t.artist.toLowerCase() !== artistLower),
        homeRecs: {
          ...s.homeRecs,
          tracks: s.homeRecs.tracks.filter((t) => t.id !== track.id && t.artist.toLowerCase() !== artistLower)
        },
        queue: s.queue.filter((t, i) => i <= s.queueIndex || (t.id !== track.id && t.artist.toLowerCase() !== artistLower)),
        currentTrack: s.currentTrack?.id === track.id ? { ...s.currentTrack, isLiked: false } : s.currentTrack
      }));
      if (get().user && window.norzi) {
        window.norzi.getAllDislikes().then((items) => pushCloudDislikes(items)).catch(() => {});
        window.norzi.getPlaylistTracks('my-likes').then((likes) => pushCloudLikes(likes)).catch(() => {});
      }
      get().setToast(`Дизлайк: «${track.title}» и похожее больше не попадётся в Моей волне`);
      if (get().currentTrack?.id === track.id) {
        await get().nextTrack(false);
      }
    },

    deleteTrack: async (track) => {
      if (!window.norzi) return;
      await window.norzi.deleteTrack(track.id);
      await get().refreshLibrary();
      get().setToast(`«${track.title}» удалён`);
    },

    showTrackInFolder: async (track) => {
      if (!window.norzi || !track.localPath) return;
      await window.norzi.showTrackInFolder(track.localPath);
    },

    refreshStats: async () => {
      if (!window.norzi) return;
      const stats = await window.norzi.getStats(get().user?.id);
      set({ stats });
    },

    updateSettings: (patch) => {
      const next = { ...get().settings, ...patch };
      persistSettingsToLocal(next);
      if (patch.theme !== undefined || patch.customTheme !== undefined) {
        const themeBloom = getThemeBloomColor(next.theme, next.customTheme);
        set({
          settings: next,
          coverBloomColor: isCoverDrivenTheme(next.theme)
            ? get().coverPalette?.cssPrimary || '#FFFFFF'
            : themeBloom || '#8B5CF6'
        });
      } else {
        set({ settings: next });
      }
      if (patch.followedArtists !== undefined && get().user) {
        pushCloudFollowedArtists(next.followedArtists || []).catch(() => {});
      }
    },

    resetDesignSettings: () => {
      const preservedFollowed = get().settings.followedArtists || [];
      const next = { ...DEFAULT_SETTINGS, followedArtists: preservedFollowed };
      persistSettingsToLocal(next);
      set({ settings: next });
      get().setToast('Дизайн сброшен к стандарту');
    },

    setPlaybackSpeed: (rate, preservePitch = true) => {
      if (!canControlRoom(get())) {
        get().setToast('Эффектами в комнате управляет только хост');
        return;
      }
      const clamped = Math.max(0.5, Math.min(1.6, Math.round(rate * 100) / 100));
      audioEngine.setPlaybackRate(clamped, preservePitch);
      const isSlowed = !preservePitch && clamped < 0.95;
      const isNightcore = !preservePitch && clamped > 1.05;
      const nextFx = { ...get().audioFx, slowed: isSlowed, nightcore: isNightcore };
      set({
        playbackRate: clamped,
        preservePitch,
        audioFx: nextFx
      });
      const label =
        clamped === 1
          ? 'Обычная скорость (1.0x)'
          : isSlowed
            ? `Slowed (${clamped}x)`
            : isNightcore
              ? `Nightcore (${clamped}x)`
              : `Скорость ${clamped}x`;
      get().setToast(label);
      const { activeRoom: rm, isRoomHost: host, currentTrack: ct, isPlaying: playing } = get();
      if (rm && canControlRoom({ activeRoom: rm, isRoomHost: host }) && !isApplyingRemoteRoom()) {
        emitRoomControl('fx', ct, playing, audioEngine.getCurrentTime(), {
          audioFx: nextFx,
          playbackRate: clamped,
          preservePitch
        });
      }
    },

    toggleAudioFx: (effect) => {
      if (!canControlRoom(get())) {
        get().setToast('Эффектами в комнате управляет только хост');
        return;
      }
      const cur = get().audioFx;
      const next = { ...cur };
      if (effect === 'slowed') {
        next.slowed = !cur.slowed;
        if (next.slowed) next.nightcore = false;
      } else if (effect === 'nightcore') {
        next.nightcore = !cur.nightcore;
        if (next.nightcore) next.slowed = false;
      } else {
        next[effect] = !cur[effect];
      }

      const rate = next.slowed ? 0.82 : next.nightcore ? 1.24 : 1.0;
      const pitch = !next.slowed && !next.nightcore;
      audioEngine.setPlaybackRate(rate, pitch);
      audioEngine.setAudioFx({
        reverb: next.reverb,
        reverbAmount: next.reverbAmount,
        bassBoost: next.bassBoost,
        bassDb: next.bassDb,
        audio8D: next.audio8D,
        speed8D: next.speed8D
      });
      set({ audioFx: next, playbackRate: rate, preservePitch: pitch });
      const { activeRoom: rm, isRoomHost: host, currentTrack: ct, isPlaying: playing } = get();
      if (rm && canControlRoom({ activeRoom: rm, isRoomHost: host }) && !isApplyingRemoteRoom()) {
        if (roomFxDebounceTimer) {
          clearTimeout(roomFxDebounceTimer);
          roomFxDebounceTimer = null;
        }
        emitRoomControl('fx', ct, playing, audioEngine.getCurrentTime(), {
          audioFx: next,
          playbackRate: rate,
          preservePitch: pitch
        });
      }
    },

    updateAudioFxParams: (patch) => {
      if (!canControlRoom(get())) {
        get().setToast('Эффектами в комнате управляет только хост');
        return;
      }
      const cur = get().audioFx;
      const next = { ...cur, ...patch };
      if (patch.slowed) next.nightcore = false;
      if (patch.nightcore) next.slowed = false;

      const rate = next.slowed ? 0.82 : next.nightcore ? 1.24 : 1.0;
      const pitch = !next.slowed && !next.nightcore;
      audioEngine.setPlaybackRate(rate, pitch);
      audioEngine.setAudioFx({
        reverb: next.reverb,
        reverbAmount: next.reverbAmount,
        bassBoost: next.bassBoost,
        bassDb: next.bassDb,
        audio8D: next.audio8D,
        speed8D: next.speed8D
      });
      set({ audioFx: next, playbackRate: rate, preservePitch: pitch });
      const { activeRoom: rm, isRoomHost: host } = get();
      if (rm && canControlRoom({ activeRoom: rm, isRoomHost: host }) && !isApplyingRemoteRoom()) {
        if (roomFxDebounceTimer) clearTimeout(roomFxDebounceTimer);
        roomFxDebounceTimer = setTimeout(() => {
          roomFxDebounceTimer = null;
          const st = get();
          if (st.activeRoom && canControlRoom(st) && !isApplyingRemoteRoom()) {
            emitRoomControl('fx', st.currentTrack, st.isPlaying, audioEngine.getCurrentTime(), {
              audioFx: st.audioFx,
              playbackRate: st.playbackRate,
              preservePitch: st.preservePitch
            });
          }
        }, 180);
      }
    },

    resetAudioFx: () => {
      if (!canControlRoom(get())) {
        get().setToast('Эффектами в комнате управляет только хост');
        return;
      }
      if (roomFxDebounceTimer) {
        clearTimeout(roomFxDebounceTimer);
        roomFxDebounceTimer = null;
      }
      const clean = {
        reverb: false,
        reverbAmount: 0.48,
        bassBoost: false,
        bassDb: 8.5,
        audio8D: false,
        speed8D: 0.16,
        slowed: false,
        nightcore: false
      };
      audioEngine.setPlaybackRate(1.0, true);
      audioEngine.setAudioFx({
        reverb: false,
        reverbAmount: 0.48,
        bassBoost: false,
        bassDb: 8.5,
        audio8D: false,
        speed8D: 0.16
      });
      set({ audioFx: clean, playbackRate: 1.0, preservePitch: true });
      get().setToast('Аудио-эффекты сброшены');
      const { activeRoom: rm, isRoomHost: host, currentTrack: ct, isPlaying: playing } = get();
      if (rm && canControlRoom({ activeRoom: rm, isRoomHost: host }) && !isApplyingRemoteRoom()) {
        emitRoomControl('fx', ct, playing, audioEngine.getCurrentTime(), {
          audioFx: clean,
          playbackRate: 1.0,
          preservePitch: true
        });
      }
    },

    setSleepTimer: (mode) => {
      if (sleepTimerHandle) {
        clearTimeout(sleepTimerHandle);
        sleepTimerHandle = null;
      }
      if (mode === null) {
        set({ sleepTimerEnd: null, sleepTimerTrackEnd: false });
        get().setToast('Таймер сна отключён');
        return;
      }
      if (mode === 'track-end') {
        set({ sleepTimerEnd: null, sleepTimerTrackEnd: true });
        get().setToast('Таймер сна: пауза в конце трека');
        return;
      }
      const endTs = Date.now() + mode * 60 * 1000;
      set({ sleepTimerEnd: endTs, sleepTimerTrackEnd: false });
      get().setToast(`Таймер сна установлен на ${mode} мин`);
      sleepTimerHandle = setTimeout(() => {
        audioEngine.pause();
        set({ sleepTimerEnd: null, sleepTimerTrackEnd: false });
        get().setToast('Таймер сна: воспроизведение остановлено');
      }, mode * 60 * 1000);
    },

    setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),

    setHotkey: (action, combo) => {
      const next = { ...get().hotkeys, [action]: combo };
      try {
        localStorage.setItem('norzify_hotkeys', JSON.stringify(next));
      } catch {
        // ignore
      }
      set({ hotkeys: next });
    },

    resetHotkeys: () => {
      try {
        localStorage.removeItem('norzify_hotkeys');
      } catch {
        // ignore
      }
      set({ hotkeys: { ...DEFAULT_HOTKEYS } });
      get().setToast('Горячие клавиши сброшены');
    },

    syncAccountPlaylists: async (accountId) => {
      if (!window.norzi || !accountId) return;
      // 1. STRICT ACCOUNT ISOLATION: wipe ALL previous account's SQLite personal state
      // (likes, playlists, history, dislikes, skips, play counts, streaming cache)
      // while strictly preserving local music files (source='local') & offline audio vault!
      await window.norzi.clearAccountLocalState().catch(() => {});

      // 2. Pull FULL authoritative cloud state for THIS account ONLY.
      // NEVER upload local device leftovers into another account's cloud!
      const cloud = await pullFullCloudAccountState();
      if (cloud) {
        // Playlists
        if (cloud.playlists !== null) {
          await window.norzi.replaceAccountPlaylists(
            accountId,
            cloud.playlists.map((r) => ({
              id: r.id,
              name: r.name,
              description: r.description || '',
              coverUrl: r.cover_url || null,
              updatedAt: new Date(r.updated_at).getTime() || Date.now(),
              tracks: Array.isArray(r.tracks_json) ? r.tracks_json : []
            }))
          );
        } else if (cloud.playlistError) {
          get().setToast(`Ошибка облака плейлистов: ${cloud.playlistError}`);
        }

        // My Likes (strictly cloud-authoritative)
        await window.norzi.replaceLikedTracks(cloud.likes || []);

        // Listening History (strictly cloud-authoritative)
        await window.norzi.replaceHistory(cloud.history || []);

        // Dislikes (strictly cloud-authoritative)
        await window.norzi.replaceDislikes(cloud.dislikes || []);

        // Search History (strictly cloud-authoritative)
        try {
          if (cloud.searchHistory && cloud.searchHistory.length > 0) {
            localStorage.setItem('norzify_search_history', JSON.stringify(cloud.searchHistory));
          } else {
            localStorage.removeItem('norzify_search_history');
          }
          window.dispatchEvent(new Event('norzify:search-history-updated'));
        } catch {
          // ignore
        }

        // Followed Artists (100% Cloud-only — NEVER persisted in localStorage!)
        const cloudFollowed = Array.isArray(cloud.followedArtists) ? cloud.followedArtists : [];
        set((s) => ({
          settings: { ...s.settings, followedArtists: cloudFollowed }
        }));
      } else {
        set((s) => ({
          settings: { ...s.settings, followedArtists: [] }
        }));
      }

      await syncCloudStatsWithLocal().catch(() => {});
      await get().refreshLibrary();
      await get().refreshStats();
    },

    setUser: (user) => {
      const prevId = get().user?.id || null;
      const isAccountChange = prevId !== (user?.id || null);

      if (isAccountChange) {
        // Immediately wipe in-memory & localStorage personal state so ZERO data leaks between accounts!
        try {
          localStorage.removeItem('norzify_search_history');
          localStorage.removeItem(LAST_PLAYBACK_KEY);
          localStorage.removeItem('norzify_wave_lang');
          window.dispatchEvent(new Event('norzify:search-history-updated'));
        } catch {
          // ignore
        }
        const shouldStopPlayback = Boolean(prevId);
        if (shouldStopPlayback) {
          audioEngine.pause();
        }
        set((s) => ({
          user,
          settings: { ...s.settings, followedArtists: [] },
          sharedPlaylists: [],
          activePlaylistTracks: [],
          recentTracks: [],
          homeRecs: { tracks: [], albums: [] },
          waveTracks: [],
          waveSeedTrack: null,
          isWaveActive: false,
          waveLanguage: 'auto' as WaveLanguage,
          searchResults: [],
          searchArtists: [],
          searchAlbums: [],
          searchPlaylists: [],
          activeArtistProfile: null,
          activeFriendId: null,
          tasteMapUserId: null,
          stats: { totalSeconds: 0, totalPlays: 0, favoriteTrack: null, topArtists: [] },
          ...(shouldStopPlayback
            ? {
                currentTrack: null,
                queue: [],
                queueIndex: -1,
                isPlaying: false,
                currentTime: 0,
                duration: 0
              }
            : {})
        }));
      } else {
        set({ user });
      }

      if (sharedPlUnsub) {
        sharedPlUnsub();
        sharedPlUnsub = null;
      }
      if (user) {
        saveCurrentAccountSession(user).catch(() => {});
        if (prevId !== user.id) {
          // Account changed / logged in: clear active guest playlist selection & hydrate 100% from cloud
          const curPl = get().activePlaylistId;
          if (curPl && curPl !== 'my-likes') {
            set({ activeView: get().activeView === 'playlist' ? 'home' : get().activeView, activePlaylistId: null });
          }
          get()
            .syncAccountPlaylists(user.id)
            .then(() => get().loadHomeRecs(true))
            .catch(() => get().refreshLibrary());
        } else {
          syncCloudStatsWithLocal()
            .then(() => get().refreshStats())
            .catch(() => get().refreshStats());
        }
        get().refreshSharedPlaylists().catch(() => {});
        sharedPlUnsub = subscribeToSharedPlaylists(() => {
          get().refreshSharedPlaylists().catch(() => {});
        });
      } else {
        set({ sharedPlaylists: [] });
        get().refreshLibrary().catch(() => {});
        get().refreshStats();
      }
    },

    switchAccount: async (entry) => {
      try {
        const curRoom = get().activeRoom;
        if (curRoom) {
          await get().leaveListeningRoom().catch(() => {});
        }
        const switched = await switchToSavedAccount(entry);
        get().setUser(switched);
        get().setToast(`Аккаунт: @${switched.username}`);
        return true;
      } catch {
        return false;
      }
    },

    refreshSharedPlaylists: async () => {
      if (!get().user) {
        set({ sharedPlaylists: [] });
        return;
      }
      const items = await getAcceptedSharedPlaylists();
      const mapped: Playlist[] = items.map((s) => {
        const pl = s.playlist!;
        const owner = s.owner_profile;
        const tracks = Array.isArray(pl.tracks_json) ? pl.tracks_json : [];
        return {
          id: `shared:${pl.id}`,
          name: pl.name,
          description: pl.description || '',
          coverUrl: pl.cover_url || null,
          createdAt: new Date(s.created_at).getTime() || Date.now(),
          trackCount: tracks.length,
          isSharedFromFriend: true,
          sharedByName: owner?.display_name || owner?.username || 'Друг',
          sharedByUsername: owner?.username || 'friend',
          ownerId: s.owner_id,
          remoteTracks: tracks
        };
      });
      set((state) => {
        const curShared = state.activePlaylistId
          ? mapped.find((p) => p.id === state.activePlaylistId)
          : undefined;
        return {
          sharedPlaylists: mapped,
          activePlaylistTracks: curShared ? curShared.remoteTracks || [] : state.activePlaylistTracks
        };
      });
    },

    logoutUser: async () => {
      if (sharedPlUnsub) {
        sharedPlUnsub();
        sharedPlUnsub = null;
      }
      const prevUser = get().user;
      // Save fresh encrypted tokens BEFORE local signOut so 1-click re-login works for 2 days (48h)
      if (prevUser) {
        await saveCurrentAccountSession(prevUser).catch(() => {});
      }
      try {
        await get().leaveListeningRoom();
      } catch {
        // never block logout on room network errors
      }
      audioEngine.pause();
      await Promise.allSettled([
        window.norzi?.authLogout(),
        window.norzi?.clearAccountLocalState(),
        logoutCloud()
      ]);
      try {
        localStorage.removeItem('norzify_search_history');
        localStorage.removeItem(LAST_PLAYBACK_KEY);
        localStorage.removeItem('norzify_wave_lang');
        window.dispatchEvent(new Event('norzify:search-history-updated'));
      } catch {}
      set((s) => ({
        user: null,
        settings: { ...s.settings, followedArtists: [] },
        sharedPlaylists: [],
        activePlaylistTracks: [],
        recentTracks: [],
        homeRecs: { tracks: [], albums: [] },
        waveTracks: [],
        waveSeedTrack: null,
        isWaveActive: false,
        waveLanguage: 'auto' as WaveLanguage,
        searchResults: [],
        searchArtists: [],
        searchAlbums: [],
        searchPlaylists: [],
        activeArtistProfile: null,
        activeFriendId: null,
        tasteMapUserId: null,
        stats: { totalSeconds: 0, totalPlays: 0, favoriteTrack: null, topArtists: [] },
        currentTrack: null,
        queue: [],
        queueIndex: -1,
        isPlaying: false,
        currentTime: 0,
        duration: 0,
        activeView:
          s.activeView === 'profile' || (s.activeView === 'playlist' && s.activePlaylistId !== 'my-likes')
            ? 'home'
            : s.activeView,
        activePlaylistId: s.activePlaylistId !== 'my-likes' ? null : s.activePlaylistId
      }));
      await get().refreshLibrary();
      await get().refreshStats();
      get().setToast('Вы вышли из аккаунта · гостевой режим');
    },

    hostListeningRoom: async (opts) => {
      const { user, currentTrack, isPlaying } = get();
      if (!user) {
        get().openAuthModal('login');
        return null;
      }
      await get().leaveListeningRoom();
      const s = get();
      const allowGuestControl = Boolean(opts?.allowGuestControl);
      const room = await createListeningRoom({
        hostName: user.displayName || user.username,
        title: opts?.title || `Комната ${user.displayName || user.username}`,
        maxMembers: opts?.maxMembers ?? 10,
        isPublic: opts?.isPublic ?? true,
        requireApproval: opts?.requireApproval ?? false,
        allowGuestControl,
        track: buildRoomBroadcastTrack(currentTrack, s.audioFx, s.playbackRate, s.preservePitch, {
          allowGuestControl,
          lastActorId: user.id,
          lastActorName: user.displayName || user.username
        }),
        isPlaying,
        posSec: audioEngine.getCurrentTime()
      });
      set({ activeRoom: room, isRoomHost: true, guestLocalPaused: false });
      await setMyActiveRoom(room.id);
      await get().refreshRoomParticipants();
      await attachRoomSession(room, true);
      get().setToast(
        `Комната «${room.title || room.id}» создана (${allowGuestControl ? 'общее управление' : 'только хост'}) · Код: ${room.id}`
      );
      return room;
    },

    setRoomAllowGuestControl: async (allow: boolean) => {
      const s = get();
      if (!s.activeRoom || !s.isRoomHost) return;
      emitRoomControl('mode', s.currentTrack, s.isPlaying, audioEngine.getCurrentTime(), {
        allowGuestControl: allow
      });
      get().setToast(
        allow
          ? 'Включено общее управление — любой участник может менять треки'
          : 'Включён режим «Только хост»'
      );
    },

    refreshRoomParticipants: async () => {
      const rm = get().activeRoom;
      if (!rm) {
        set({ roomParticipants: [] });
        return;
      }
      const list = await getRoomParticipants(rm.id);
      set((s) => ({
        roomParticipants: list,
        activeRoom: s.activeRoom
          ? { ...s.activeRoom, members_count: Math.max(1, list.length) }
          : null
      }));
    },

    restoreHostedRoom: async () => {
      // Disabled intentionally: rooms close when the host exits/restarts/updates instead of resurrecting zombie rooms
    },

    joinListeningRoom: async (roomId, bypassApproval = false) => {
      const room = await fetchListeningRoom(roomId);
      if (!room) {
        get().setToast('Комната не найдена или уже закрыта');
        return;
      }
      const isHost = get().user?.id === room.host_id;
      const liveParticipants = await getRoomParticipants(room.id);
      const limit = room.max_members || 25;
      const curCount = Math.max(room.members_count || 1, liveParticipants.length || 1);
      if (!isHost && limit > 0 && curCount >= limit) {
        get().setToast(`Комната заполнена (${curCount}/${limit})`);
        return;
      }
      if (!isHost && room.require_approval && !bypassApproval) {
        await sendRoomJoinRequest(room.id, room.host_id);
        get().setToast(`Запрос на вход в комнату «${room.title || room.id}» отправлен хосту`);
        return;
      }

      await get().leaveListeningRoom();
      await setMyActiveRoom(room.id);
      const updatedParticipants = await getRoomParticipants(room.id);
      const syncedRoom = {
        ...room,
        members_count: Math.max(1, updatedParticipants.length)
      };
      set({
        activeRoom: syncedRoom,
        roomParticipants: updatedParticipants,
        isRoomHost: isHost,
        guestLocalPaused: false
      });
      if (!isHost) {
        adjustRoomMembers(room.id, 1).catch(() => {});
      }

      await attachRoomSession(syncedRoom, isHost);
      const modeLabel = isRoomCollaborative(syncedRoom) ? ' · общее управление' : '';
      get().setToast(`Подключено к «${room.title || room.id}» (хост: ${room.host_name}${modeLabel})`);
    },

    leaveListeningRoom: async () => {
      const { activeRoom, isRoomHost, user } = get();
      stopHostHeartbeat();
      if (roomFxDebounceTimer) {
        clearTimeout(roomFxDebounceTimer);
        roomFxDebounceTimer = null;
      }
      guestApplyFn = null;
      seenRoomControlIds.clear();
      const prevHandle = roomHandle;
      roomHandle = null;
      set({ activeRoom: null, roomParticipants: [], isRoomHost: false, guestLocalPaused: false });

      if (activeRoom) {
        // Send instant <60ms close/leave broadcast BEFORE unsubscribing so peers react immediately
        if (prevHandle && user) {
          const ev: RoomControlEvent = {
            controlId: makeControlId(),
            roomId: activeRoom.id,
            senderId: user.id,
            senderName: user.displayName || user.username || 'Участник',
            action: isRoomHost ? 'close' : 'leave',
            track: null,
            isPlaying: false,
            posSec: 0,
            sentAt: getSyncedServerNowMs()
          };
          await Promise.race([
            prevHandle.sendControl(ev).catch(() => false),
            new Promise((r) => setTimeout(r, 250))
          ]);
        }
        prevHandle?.unsubscribe();

        await setMyActiveRoom(null);
        if (isRoomHost) {
          await closeListeningRoom(activeRoom.id).catch(() => {});
        } else {
          await adjustRoomMembers(activeRoom.id, -1).catch(() => {});
        }
      } else {
        prevHandle?.unsubscribe();
      }
    },

    clearSearchCache: async () => {
      if (!window.norzi) return;
      await window.norzi.clearSearchCache();
      get().setToast('Кэш поиска очищен');
    },

    downloadTrackOffline: async (track) => {
      if (!window.norzi) return;
      if (!get().isOnline) {
        get().setToast('Невозможно скачать в оффлайн-режиме');
        return;
      }
      try {
        const updated = await window.norzi.downloadTrackOffline(track);
        const patch = (list: Track[]) => list.map((t) => (t.id === track.id ? updated : t));
        set((s) => ({
          searchResults: patch(s.searchResults),
          activePlaylistTracks: patch(s.activePlaylistTracks),
          currentTrack: s.currentTrack?.id === track.id ? updated : s.currentTrack
        }));
      } catch (err: any) {
        get().setToast(err?.message || 'Ошибка скачивания');
      }
    },

    downloadPlaylistOffline: async (tracks) => {
      const onlineOnly = tracks.filter((t) => !t.isOfflineReady && t.source !== 'local');
      if (onlineOnly.length === 0) {
        get().setToast('Все треки уже доступны оффлайн');
        return;
      }
      get().setToast(`Скачивание ${onlineOnly.length} треков...`);
      for (const t of onlineOnly) {
        await get().downloadTrackOffline(t);
      }
    },

    setSearch: (searchQuery, tab) => {
      if (tab) {
        try { localStorage.setItem('norzify_search_tab', tab); } catch {}
      }
      set((s) => ({ searchQuery, searchTab: tab ?? s.searchTab }));
    },

    runSearch: async (query, tab) => {
      const q = (query ?? get().searchQuery).trim();
      const activeTab = tab ?? get().searchTab;
      if (tab) {
        try { localStorage.setItem('norzify_search_tab', tab); } catch {}
      }
      const mySeq = ++searchSeq;

      if (!q) {
        set({ searchResults: [], searchArtists: [], searchAlbums: [], searchPlaylists: [], isSearching: false });
        return;
      }

      const qLow = q.toLowerCase();
      if (qLow === 'luffy' || qLow === 'луффи' || qLow.startsWith('luffy ') || qLow.startsWith('луффи ')) {
        const now = Date.now();
        const last = (window as any).__norziLastLuffyAt || 0;
        if (now - last > 4300) {
          (window as any).__norziLastLuffyAt = now;
          window.dispatchEvent(new CustomEvent('norzify:easter-luffy'));
        }
      }
      if (!get().isOnline && activeTab !== 'local') {
        const localOnly = get().library.filter(
          (t) =>
            t.title.toLowerCase().includes(q.toLowerCase()) ||
            t.artist.toLowerCase().includes(q.toLowerCase())
        );
        set({ searchResults: localOnly, searchArtists: [], searchAlbums: [], searchPlaylists: [], isSearching: false });
        return;
      }
      if (!window.norzi) return;
      set({ isSearching: true });

      // Progressive decoupled search: tracks stream in immediately (0ms local -> ~200ms SC -> YT),
      // while artists, albums, and playlists populate independently without blocking tracks!
      const tracksDone = window.norzi
        .searchTracks(q, activeTab, mySeq)
        .then((results) => {
          if (mySeq !== searchSeq) return;
          set({ searchResults: results, isSearching: false });
          results
            .filter((r) => r.sourceUrl && !r.localPath)
            .slice(0, 2)
            .forEach((r) => window.norzi?.prefetchStream(r.sourceUrl!));
        })
        .catch(() => {
          if (mySeq === searchSeq) set({ isSearching: false });
        });

      if (activeTab === 'local') {
        set({ searchArtists: [], searchAlbums: [], searchPlaylists: [] });
      } else {
        window.norzi
          .searchArtists(q)
          .then((artists) => {
            if (mySeq === searchSeq) set({ searchArtists: artists });
          })
          .catch(() => {});
        window.norzi
          .searchAlbums(q)
          .then((albums) => {
            if (mySeq === searchSeq) set({ searchAlbums: albums });
          })
          .catch(() => {});
        window.norzi
          .searchPlaylists(q)
          .then((scPlaylists) => {
            if (mySeq === searchSeq) set({ searchPlaylists: scPlaylists });
          })
          .catch(() => {});
      }

      await tracksDone;
    },

    openArtistProfile: async (artistName, scUserId) => {
      if (!artistName.trim()) return;
      const mySeq = ++artistProfileSeq;
      set({ activeView: 'artist', isArtistLoading: true, activeArtistProfile: null });
      if (!window.norzi) {
        set({ isArtistLoading: false });
        return;
      }
      try {
        const profile = await window.norzi.getArtistProfile(artistName, scUserId);
        if (mySeq !== artistProfileSeq) return;
        set({ activeArtistProfile: profile, isArtistLoading: false });
      } catch {
        if (mySeq !== artistProfileSeq) return;
        set({ isArtistLoading: false });
        get().setToast('Не удалось загрузить профиль исполнителя');
      }
    },

    openFriendProfile: (friendId) => {
      if (!friendId) return;
      set({ activeFriendId: friendId, activeView: 'friend-profile' });
    },

    openUserTasteMap: (userId) => {
      set({ tasteMapUserId: userId, activeView: 'taste-map' });
    },

    setPlaylistCover: async (playlistId) => {
      if (!window.norzi) return;
      const file = await window.norzi.pickImageFile();
      if (!file) return;
      await window.norzi.setPlaylistCover(playlistId, file);
      await get().refreshLibrary();
      if (get().user) {
        const pl = get().playlists.find((p) => p.id === playlistId);
        const tracks = await window.norzi.getPlaylistTracks(playlistId);
        if (pl) {
          upsertCloudPlaylist({
            id: playlistId,
            name: pl.name,
            description: pl.description,
            coverUrl: pl.coverUrl && !pl.coverUrl.includes('127.0.0.1') ? pl.coverUrl : null,
            tracks
          }).catch(() => {});
        }
      }
      get().setToast('Обложка плейлиста обновлена');
    },

    addFolder: async () => {
      if (!window.norzi) return;
      const added = await window.norzi.pickAndAddFolder();
      await get().refreshLibrary();
      if (added.length > 0) get().setToast(`Добавлено треков: ${added.length}`);
    },

    removeFolder: async (folder) => {
      if (!window.norzi) return;
      await window.norzi.removeWatchedFolder(folder);
      await get().refreshLibrary();
    },

    importDroppedFiles: async (paths) => {
      if (!window.norzi || paths.length === 0) return;
      const imported = await window.norzi.importFiles(paths);
      await get().refreshLibrary();
      if (imported.length > 0) get().setToast(`Импортировано: ${imported.length}`);
    },

    createPlaylist: async (name, description, coverFilePath) => {
      if (!window.norzi) return;
      const accountId = get().user?.id || 'guest';
      const pl = await window.norzi.createPlaylist(name, description, coverFilePath, accountId);
      await get().refreshLibrary();
      if (get().user) {
        const res = await upsertCloudPlaylist({
          id: pl.id,
          name: pl.name,
          description: pl.description,
          coverUrl: pl.coverUrl && !pl.coverUrl.includes('127.0.0.1') ? pl.coverUrl : null,
          tracks: []
        });
        if (!res.ok && res.error) {
          get().setToast(`Не удалось сохранить плейлист в облако: ${res.error}`);
        }
      }
      await get().setActiveView('playlist', pl.id);
    },

    updatePlaylist: async (id, name, description, coverFilePath) => {
      if (!window.norzi) return;
      await window.norzi.updatePlaylist(id, name, description, coverFilePath);
      await get().refreshLibrary();
      if (get().user) {
        const pl = get().playlists.find((p) => p.id === id);
        const tracks = await window.norzi.getPlaylistTracks(id);
        if (pl) {
          upsertCloudPlaylist({ id, name: pl.name, description: pl.description, coverUrl: pl.coverUrl, tracks }).catch(() => {});
        }
      }
    },

    deletePlaylist: async (id) => {
      if (!window.norzi) return;
      await window.norzi.deletePlaylist(id);
      if (get().user) deleteCloudPlaylist(id).catch(() => {});
      if (get().activePlaylistId === id) set({ activeView: 'home', activePlaylistId: null });
      await get().refreshLibrary();
    },

    addTrackToPlaylist: async (playlistId, track) => {
      if (!window.norzi) return;
      await window.norzi.addTrackToPlaylist(playlistId, track);
      await get().refreshLibrary();
      if (get().user) {
        const pl = get().playlists.find((p) => p.id === playlistId);
        const tracks = await window.norzi.getPlaylistTracks(playlistId);
        if (pl) {
          const res = await upsertCloudPlaylist({
            id: playlistId,
            name: pl.name,
            description: pl.description,
            coverUrl: pl.coverUrl,
            tracks
          });
          if (!res.ok && res.error) {
            get().setToast(`Ошибка синхронизации плейлиста: ${res.error}`);
            return;
          }
        }
      }
      get().setToast('Добавлено в плейлист');
    },

    removeTrackFromPlaylist: async (playlistId, trackId) => {
      if (!window.norzi) return;
      await window.norzi.removeTrackFromPlaylist(playlistId, trackId);
      await get().refreshLibrary();
      if (get().user) {
        const pl = get().playlists.find((p) => p.id === playlistId);
        const tracks = await window.norzi.getPlaylistTracks(playlistId);
        if (pl) {
          upsertCloudPlaylist({ id: playlistId, name: pl.name, description: pl.description, coverUrl: pl.coverUrl, tracks }).catch(() => {});
        }
      }
    },

    reorderPlaylistTracks: async (playlistId, orderedTracks) => {
      set({ activePlaylistTracks: orderedTracks });
      if (!window.norzi) return;
      await window.norzi.reorderPlaylistTracks(
        playlistId,
        orderedTracks.map((t) => t.id)
      );
      if (get().user) {
        const pl = get().playlists.find((p) => p.id === playlistId);
        if (pl) {
          upsertCloudPlaylist({ id: playlistId, name: pl.name, description: pl.description, coverUrl: pl.coverUrl, tracks: orderedTracks }).catch(() => {});
        }
      }
    },

    updateTrackTags: async (trackId, payload) => {
      if (!window.norzi) return;
      const updated = await window.norzi.updateTrackTags(trackId, payload);
      set((s) => ({
        currentTrack: s.currentTrack?.id === trackId ? updated : s.currentTrack,
        editingTrack: null
      }));
      await get().refreshLibrary();
      get().setToast('Теги обновлены');
    },

    setEqBand: (index, gain) => {
      audioEngine.setEqBand(index, gain);
      set((s) => {
        const next = [...s.eqBands];
        next[index] = gain;
        return { eqBands: next, activePresetId: 'custom' };
      });
    },

    applyEqPreset: (preset) => {
      audioEngine.setAllEqBands(preset.bands);
      set({ eqBands: [...preset.bands], activePresetId: preset.id });
    },

    saveCustomPreset: async (name) => {
      if (!window.norzi) return;
      const preset = await window.norzi.saveEqPreset(name, get().eqBands);
      const presets = await window.norzi.getEqPresets();
      set({ eqPresets: presets, activePresetId: preset.id });
      get().setToast(`Пресет «${name}» сохранён`);
    },

    deleteCustomPreset: async (id) => {
      if (!window.norzi) return;
      await window.norzi.deleteEqPreset(id);
      const presets = await window.norzi.getEqPresets();
      set({ eqPresets: presets });
    },

    setCrossfade: (crossfadeSec) => {
      audioEngine.setCrossfade(crossfadeSec);
      set({ crossfadeSec });
    },

    toggleNormalize: () => {
      const next = !get().normalizeEnabled;
      audioEngine.setNormalization(next);
      set({ normalizeEnabled: next });
    },

    setImmersiveOpen: (immersiveOpen) => set({ immersiveOpen }),
    setEqModalOpen: (eqModalOpen) => set({ eqModalOpen }),
    setQueueDrawerOpen: (queueDrawerOpen) => set({ queueDrawerOpen }),
    setLyricsDrawerOpen: (lyricsDrawerOpen) => set({ lyricsDrawerOpen }),
    setEditingTrack: (editingTrack) => set({ editingTrack }),
    openPlaylistModal: (editingPlaylist = null) => set({ playlistModalOpen: true, editingPlaylist }),
    closePlaylistModal: () => set({ playlistModalOpen: false, editingPlaylist: null }),
    setSpotifyImportModalOpen: (spotifyImportModalOpen) => set({ spotifyImportModalOpen }),
    openAuthModal: (authModalMode = 'login') => set({ authModalOpen: true, authModalMode }),
    closeAuthModal: () => set({ authModalOpen: false }),
    setSettingsTab: (settingsTab) => {
      try { localStorage.setItem('norzify_settings_tab', settingsTab); } catch {}
      set({ settingsTab });
    },
    setSettingsFocus: (settingsFocus) => set({ settingsFocus })
  };
});
