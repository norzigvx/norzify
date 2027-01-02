import { contextBridge, ipcRenderer, webFrame } from 'electron';

export interface NorziBridge {
  windowControl: (action: 'minimize' | 'maximize' | 'close') => Promise<void>;
  setZoom: (factor: number) => void;
  clearRendererCache: () => void;
  onTrimMemory: (cb: () => void) => () => void;
  onWindowRestored: (cb: () => void) => () => void;
  getLibrary: () => Promise<any[]>;
  getOfflineTracks: () => Promise<any[]>;
  getRecentTracks: () => Promise<any[]>;
  getWatchedFolders: () => Promise<string[]>;
  pickAndAddFolder: () => Promise<any[]>;
  pickAndAddAudioFiles: () => Promise<any[]>;
  removeWatchedFolder: (folderPath: string) => Promise<void>;
  importFiles: (filePaths: string[]) => Promise<any[]>;
  pickImageFile: () => Promise<string | null>;

  searchTracks: (query: string, tab: 'all' | 'local' | 'youtube' | 'soundcloud', searchId?: number) => Promise<any[]>;
  onSearchPartial: (cb: (ev: { searchId: number; tracks: any[] }) => void) => () => void;
  searchArtists: (query: string) => Promise<any[]>;
  searchAlbums: (query: string) => Promise<any[]>;
  searchPlaylists: (query: string) => Promise<any[]>;
  getAlbumTracks: (albumId: number | string, artistName?: string) => Promise<any[]>;
  getArtistProfile: (artistName: string, scUserId?: number) => Promise<any>;
  getArtistAvatar: (artistName: string) => Promise<string | null>;
  hydrateTrackPlays: (items: Array<{ id: string; sourceUrl: string }>) => Promise<Record<string, number>>;
  setPlaylistCover: (id: string, coverFilePath: string) => Promise<string | null>;
  resolvePlaybackUrl: (track: any) => Promise<string>;
  prefetchStream: (sourceUrl: string) => void;
  downloadTrackOffline: (track: any) => Promise<any>;

  toggleLike: (track: any) => Promise<boolean>;
  dislikeTrack: (track: any) => Promise<boolean>;
  recordPlay: (track: any, accountId?: string) => Promise<void>;
  recordSkip: (trackId: string, artist: string) => Promise<void>;
  deleteTrack: (trackId: string) => Promise<void>;
  showTrackInFolder: (localPath: string) => Promise<void>;
  getStats: (accountId?: string) => Promise<any>;
  addListeningSeconds: (seconds: number, accountId?: string) => void;
  getStatsSnapshot: (accountId?: string) => Promise<any>;
  mergeStatsSnapshot: (accountId: string, snapshot: any) => Promise<any>;
  syncAccountStats: () => Promise<{ syncedAt: number; stats: any }>;
  exportStatsBundle: () => Promise<boolean>;
  importStatsBundle: () => Promise<any | null>;
  clearSearchCache: () => Promise<void>;
  openDataDir: () => Promise<void>;
  generateWave: (
    mood: 'for-you' | 'energy' | 'calm',
    excludeIds: string[],
    language?: 'auto' | 'ru' | 'en',
    followedArtists?: string[],
    diversity?: number
  ) => Promise<any[]>;
  generateWaveByTrack: (seedTrack: any, excludeIds?: string[]) => Promise<any[]>;
  toggleMiniWidget: () => Promise<boolean>;
  closeMiniWidget: () => Promise<void>;
  sendMiniWidgetState: (state: any) => void;
  onMiniWidgetState: (cb: (state: any) => void) => () => void;
  sendMiniWidgetCommand: (cmd: 'prev' | 'toggle' | 'next' | 'close') => void;
  onMiniWidgetCommand: (cb: (cmd: 'prev' | 'toggle' | 'next' | 'close') => void) => () => void;
  trayAction: (action: 'open' | 'quit' | 'prev' | 'toggle' | 'next' | 'close') => void;
  setAutoCacheOnExit: (enabled: boolean) => void;
  setGameMode: (enabled: boolean) => void;
  getHomeRecommendations: () => Promise<{ tracks: any[]; albums: any[] }>;
  getCharts: (region: 'global' | 'ru', period: 'month' | 'year', force?: boolean) => Promise<any>;
  getViralTiktokTracks: (force?: boolean) => Promise<any[]>;
  getLyrics: (title: string, artist: string, duration: number) => Promise<any>;
  importSpotifyUrl: (url: string, accountId?: string) => Promise<{ playlistId: string; playlistName: string; total: number; matched: number }>;
  importSpotifyText: (
    playlistName: string,
    rawList: string,
    accountId?: string
  ) => Promise<{ playlistId: string; playlistName: string; total: number; matched: number }>;
  onSpotifyImportProgress: (cb: (ev: any) => void) => () => void;

  authGetUser: () => Promise<any>;
  authRegisterEmail: (email: string, password: string, displayName?: string) => Promise<any>;
  authLoginEmail: (email: string, password: string) => Promise<any>;
  authSendCode: (email: string) => Promise<{ sent: boolean; previewCode?: string; message: string }>;
  authVerifyCode: (email: string, code: string, displayName?: string) => Promise<any>;
  authGoogleSignIn: (mode?: 'login' | 'register') => Promise<any>;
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
  }) => Promise<any>;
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
  ) => Promise<any>;

  getPlaylists: (accountId?: string) => Promise<any[]>;
  createPlaylist: (name: string, description: string, coverFilePath?: string | null, accountId?: string) => Promise<any>;
  updatePlaylist: (id: string, name: string, description: string, coverFilePath?: string | null) => Promise<void>;
  deletePlaylist: (id: string) => Promise<void>;
  clearGuestPlaylists: () => Promise<void>;
  replaceAccountPlaylists: (accountId: string, cloudPlaylists: any[]) => Promise<void>;
  claimLegacyPlaylists: (accountId: string) => Promise<any[]>;
  replaceLikedTracks: (tracks: any[]) => Promise<void>;
  getHistoryWithTimestamps: (limit?: number) => Promise<Array<{ track: any; playedAt: number }>>;
  replaceHistory: (entries: Array<{ track: any; playedAt: number }>) => Promise<void>;
  getAllDislikes: () => Promise<Array<{ trackId: string; artist: string; title: string; tokens: string; dislikedAt: number }>>;
  replaceDislikes: (items: any[]) => Promise<void>;
  clearAccountLocalState: () => Promise<void>;
  encryptSecret: (plaintext: string) => Promise<string>;
  decryptSecret: (ciphertext: string) => Promise<string>;
  getPlaylistTracks: (playlistId: string) => Promise<any[]>;
  addTrackToPlaylist: (playlistId: string, track: any) => Promise<void>;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  reorderPlaylistTracks: (playlistId: string, orderedTrackIds: string[]) => Promise<void>;

  getEqPresets: () => Promise<any[]>;
  saveEqPreset: (name: string, bands: number[]) => Promise<any>;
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
  updaterCheck: () => Promise<any>;
  updaterInstall: (downloadUrl: string) => Promise<void>;
  onUpdaterProgress: (cb: (ev: { percent: number; stage: string }) => void) => () => void;

  notifyTrackChange: (title: string, artist: string) => void;
  getAutoLaunch: () => Promise<boolean>;
  setAutoLaunch: (enabled: boolean) => Promise<boolean>;

  proxyGetConfig: () => Promise<any>;
  proxySetConfig: (patch: any) => Promise<any>;
  proxyAutoDetect: () => Promise<any>;
  proxyTest: (override?: any) => Promise<any>;
  proxyGetIpInfo: (override?: any) => Promise<any>;

  onDownloadProgress: (cb: (ev: any) => void) => () => void;
  onMediaKey: (cb: (key: 'play-pause' | 'next' | 'prev' | 'stop') => void) => () => void;
  onLibraryUpdated: (cb: () => void) => () => void;
}

const api: NorziBridge = {
  windowControl: (action) => ipcRenderer.invoke('window:control', action),
  setZoom: (factor) => webFrame.setZoomFactor(Math.max(0.8, Math.min(1.25, factor))),
  clearRendererCache: () => {
    try {
      webFrame.clearCache();
    } catch {
      // ignore
    }
  },
  onTrimMemory: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('app:trim-memory', listener);
    return () => ipcRenderer.removeListener('app:trim-memory', listener);
  },
  onWindowRestored: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('app:window-restored', listener);
    return () => ipcRenderer.removeListener('app:window-restored', listener);
  },
  getLibrary: () => ipcRenderer.invoke('library:getAll'),
  getOfflineTracks: () => ipcRenderer.invoke('library:getOffline'),
  getRecentTracks: () => ipcRenderer.invoke('library:getRecent'),
  getWatchedFolders: () => ipcRenderer.invoke('library:getFolders'),
  pickAndAddFolder: () => ipcRenderer.invoke('library:pickFolder'),
  pickAndAddAudioFiles: () => ipcRenderer.invoke('library:pickAudioFiles'),
  removeWatchedFolder: (folderPath) => ipcRenderer.invoke('library:removeFolder', folderPath),
  importFiles: (filePaths) => ipcRenderer.invoke('library:importFiles', filePaths),
  pickImageFile: () => ipcRenderer.invoke('dialog:pickImage'),

  searchTracks: (query, tab, searchId) => ipcRenderer.invoke('search:query', query, tab, searchId),
  onSearchPartial: (cb) => {
    const listener = (_: Electron.IpcRendererEvent, data: { searchId: number; tracks: any[] }) => cb(data);
    ipcRenderer.on('search:partial', listener);
    return () => ipcRenderer.removeListener('search:partial', listener);
  },
  searchArtists: (query) => ipcRenderer.invoke('search:artists', query),
  searchAlbums: (query) => ipcRenderer.invoke('search:albums', query),
  searchPlaylists: (query) => ipcRenderer.invoke('search:playlists', query),
  getAlbumTracks: (albumId, artistName) => ipcRenderer.invoke('album:tracks', albumId, artistName),
  getArtistProfile: (artistName, scUserId) => ipcRenderer.invoke('artist:profile', artistName, scUserId),
  getArtistAvatar: (artistName) => ipcRenderer.invoke('artist:avatar', artistName),
  hydrateTrackPlays: (items) => ipcRenderer.invoke('tracks:hydratePlays', items),
  setPlaylistCover: (id, coverFilePath) => ipcRenderer.invoke('playlist:setCover', id, coverFilePath),
  resolvePlaybackUrl: (track) => ipcRenderer.invoke('stream:resolve', track),
  prefetchStream: (sourceUrl) => ipcRenderer.send('stream:prefetch', sourceUrl),
  downloadTrackOffline: (track) => ipcRenderer.invoke('stream:download', track),

  toggleLike: (track) => ipcRenderer.invoke('track:toggleLike', track),
  dislikeTrack: (track) => ipcRenderer.invoke('track:dislike', track),
  recordPlay: (track, accountId) => ipcRenderer.invoke('track:recordPlay', track, accountId),
  recordSkip: (trackId, artist) => ipcRenderer.invoke('track:recordSkip', trackId, artist),
  deleteTrack: (trackId) => ipcRenderer.invoke('track:delete', trackId),
  showTrackInFolder: (localPath) => ipcRenderer.invoke('track:showInFolder', localPath),
  getStats: (accountId) => ipcRenderer.invoke('stats:get', accountId),
  addListeningSeconds: (seconds, accountId) => ipcRenderer.send('stats:addSeconds', seconds, accountId),
  getStatsSnapshot: (accountId) => ipcRenderer.invoke('stats:getSnapshot', accountId),
  mergeStatsSnapshot: (accountId, snapshot) => ipcRenderer.invoke('stats:mergeSnapshot', accountId, snapshot),
  syncAccountStats: () => ipcRenderer.invoke('stats:syncNow'),
  exportStatsBundle: () => ipcRenderer.invoke('stats:exportBundle'),
  importStatsBundle: () => ipcRenderer.invoke('stats:importBundle'),
  clearSearchCache: () => ipcRenderer.invoke('settings:clearCache'),
  openDataDir: () => ipcRenderer.invoke('settings:openDataDir'),
  generateWave: (mood, excludeIds, language = 'auto', followedArtists = [], diversity = 20) =>
    ipcRenderer.invoke('wave:generate', mood, excludeIds, language, followedArtists, diversity),
  generateWaveByTrack: (seedTrack, excludeIds = []) => ipcRenderer.invoke('wave:generateByTrack', seedTrack, excludeIds),
  toggleMiniWidget: () => ipcRenderer.invoke('miniwidget:toggle'),
  closeMiniWidget: () => ipcRenderer.invoke('miniwidget:close'),
  sendMiniWidgetState: (state) => ipcRenderer.send('miniwidget:state', state),
  onMiniWidgetState: (cb) => {
    const listener = (_: Electron.IpcRendererEvent, data: any) => cb(data);
    ipcRenderer.on('miniwidget:state', listener);
    return () => ipcRenderer.removeListener('miniwidget:state', listener);
  },
  sendMiniWidgetCommand: (cmd) => ipcRenderer.send('miniwidget:cmd', cmd),
  onMiniWidgetCommand: (cb) => {
    const listener = (_: Electron.IpcRendererEvent, cmd: any) => cb(cmd);
    ipcRenderer.on('miniwidget:cmd', listener);
    return () => ipcRenderer.removeListener('miniwidget:cmd', listener);
  },
  trayAction: (action) => ipcRenderer.send('tray:action', action),
  setAutoCacheOnExit: (enabled) => ipcRenderer.send('settings:setAutoCacheOnExit', enabled),
  setGameMode: (enabled) => ipcRenderer.send('settings:setGameMode', enabled),
  getHomeRecommendations: () => ipcRenderer.invoke('home:recommendations'),
  getCharts: (region, period, force = false) => ipcRenderer.invoke('charts:get', region, period, force),
  getViralTiktokTracks: (force = false) => ipcRenderer.invoke('charts:viral-tiktok', force),
  getLyrics: (title, artist, duration) => ipcRenderer.invoke('lyrics:get', title, artist, duration),
  importSpotifyUrl: (url, accountId) => ipcRenderer.invoke('spotify:importUrl', url, accountId),
  importSpotifyText: (playlistName, rawList, accountId) =>
    ipcRenderer.invoke('spotify:importText', playlistName, rawList, accountId),
  onSpotifyImportProgress: (cb) => {
    const listener = (_: Electron.IpcRendererEvent, data: any) => cb(data);
    ipcRenderer.on('spotify:importProgress', listener);
    return () => ipcRenderer.removeListener('spotify:importProgress', listener);
  },

  authGetUser: () => ipcRenderer.invoke('auth:getUser'),
  authRegisterEmail: (email, password, displayName) =>
    ipcRenderer.invoke('auth:registerEmail', email, password, displayName),
  authLoginEmail: (email, password) => ipcRenderer.invoke('auth:loginEmail', email, password),
  authSendCode: (email) => ipcRenderer.invoke('auth:sendCode', email),
  authVerifyCode: (email, code, displayName) => ipcRenderer.invoke('auth:verifyCode', email, code, displayName),
  authGoogleSignIn: (mode = 'login') => ipcRenderer.invoke('auth:googleSignIn', mode),
  authGetGoogleConfig: () => ipcRenderer.invoke('auth:getGoogleConfig'),
  authSaveGoogleConfig: (clientId, clientSecret) => ipcRenderer.invoke('auth:saveGoogleConfig', clientId, clientSecret),
  authUpdateProfile: (payload) => ipcRenderer.invoke('auth:updateProfile', payload),
  authLogout: () => ipcRenderer.invoke('auth:logout'),
  encryptSecret: (plaintext) => ipcRenderer.invoke('auth:encryptSecret', plaintext),
  decryptSecret: (ciphertext) => ipcRenderer.invoke('auth:decryptSecret', ciphertext),

  discordGetStatus: () => ipcRenderer.invoke('discord:status'),
  discordSetConfig: (enabled, clientId) => ipcRenderer.invoke('discord:setConfig', enabled, clientId),
  discordUpdatePresence: (payload) => ipcRenderer.send('discord:update', payload),
  updateTrackTags: (trackId, payload) => ipcRenderer.invoke('track:updateTags', trackId, payload),

  getPlaylists: (accountId) => ipcRenderer.invoke('playlist:list', accountId),
  createPlaylist: (name, description, coverFilePath, accountId) =>
    ipcRenderer.invoke('playlist:create', name, description, coverFilePath, accountId),
  updatePlaylist: (id, name, description, coverFilePath) =>
    ipcRenderer.invoke('playlist:update', id, name, description, coverFilePath),
  deletePlaylist: (id) => ipcRenderer.invoke('playlist:delete', id),
  clearGuestPlaylists: () => ipcRenderer.invoke('playlist:clearGuest'),
  replaceAccountPlaylists: (accountId, cloudPlaylists) =>
    ipcRenderer.invoke('playlist:replaceAccount', accountId, cloudPlaylists),
  claimLegacyPlaylists: (accountId) => ipcRenderer.invoke('playlist:claimLegacy', accountId),
  replaceLikedTracks: (tracks) => ipcRenderer.invoke('cloud:replaceLikes', tracks),
  getHistoryWithTimestamps: (limit) => ipcRenderer.invoke('cloud:getHistory', limit),
  replaceHistory: (entries) => ipcRenderer.invoke('cloud:replaceHistory', entries),
  getAllDislikes: () => ipcRenderer.invoke('cloud:getDislikes'),
  replaceDislikes: (items) => ipcRenderer.invoke('cloud:replaceDislikes', items),
  clearAccountLocalState: () => ipcRenderer.invoke('cloud:clearLocalAccountState'),
  getPlaylistTracks: (playlistId) => ipcRenderer.invoke('playlist:tracks', playlistId),
  addTrackToPlaylist: (playlistId, track) => ipcRenderer.invoke('playlist:addTrack', playlistId, track),
  removeTrackFromPlaylist: (playlistId, trackId) => ipcRenderer.invoke('playlist:removeTrack', playlistId, trackId),
  reorderPlaylistTracks: (playlistId, orderedTrackIds) =>
    ipcRenderer.invoke('playlist:reorder', playlistId, orderedTrackIds),

  getEqPresets: () => ipcRenderer.invoke('eq:list'),
  saveEqPreset: (name, bands) => ipcRenderer.invoke('eq:save', name, bands),
  deleteEqPreset: (id) => ipcRenderer.invoke('eq:delete', id),

  installerGetDefaultPath: () => ipcRenderer.invoke('installer:getDefaultPath'),
  installerPickFolder: () => ipcRenderer.invoke('installer:pickFolder'),
  installerRun: (options) => ipcRenderer.invoke('installer:run', options),
  installerLaunchInstalled: (targetDir) => ipcRenderer.invoke('installer:launchInstalled', targetDir),
  onInstallerProgress: (cb) => {
    const listener = (_: Electron.IpcRendererEvent, data: any) => cb(data);
    ipcRenderer.on('installer:progress', listener);
    return () => ipcRenderer.removeListener('installer:progress', listener);
  },
  openExternalUrl: (url) => ipcRenderer.send('shell:openExternal', url),

  updaterGetInfo: () => ipcRenderer.invoke('updater:info'),
  updaterCheck: () => ipcRenderer.invoke('updater:check'),
  updaterInstall: (downloadUrl) => ipcRenderer.invoke('updater:install', downloadUrl),
  onUpdaterProgress: (cb) => {
    const listener = (_: Electron.IpcRendererEvent, data: any) => cb(data);
    ipcRenderer.on('updater:progress', listener);
    return () => ipcRenderer.removeListener('updater:progress', listener);
  },

  notifyTrackChange: (title, artist) => ipcRenderer.send('notify:track', title, artist),
  getAutoLaunch: () => ipcRenderer.invoke('system:getAutoLaunch'),
  setAutoLaunch: (enabled) => ipcRenderer.invoke('system:setAutoLaunch', enabled),

  proxyGetConfig: () => ipcRenderer.invoke('proxy:getConfig'),
  proxySetConfig: (patch) => ipcRenderer.invoke('proxy:setConfig', patch),
  proxyAutoDetect: () => ipcRenderer.invoke('proxy:autoDetect'),
  proxyTest: (override) => ipcRenderer.invoke('proxy:test', override),
  proxyGetIpInfo: (override) => ipcRenderer.invoke('proxy:getIpInfo', override),

  onDownloadProgress: (cb) => {
    const listener = (_: Electron.IpcRendererEvent, data: any) => cb(data);
    ipcRenderer.on('download:progress', listener);
    return () => ipcRenderer.removeListener('download:progress', listener);
  },
  onMediaKey: (cb) => {
    const listener = (_: Electron.IpcRendererEvent, key: any) => cb(key);
    ipcRenderer.on('media:key', listener);
    return () => ipcRenderer.removeListener('media:key', listener);
  },
  onLibraryUpdated: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('library:updated', listener);
    return () => ipcRenderer.removeListener('library:updated', listener);
  }
};

contextBridge.exposeInMainWorld('norzi', api);
