import { app, BrowserWindow, dialog, globalShortcut, ipcMain, nativeImage, Notification, safeStorage, screen, shell, Tray } from 'electron';
import path from 'path';
import crypto from 'crypto';
import fs from 'fs';
import { spawn } from 'child_process';
import { NorziDatabase, DbTrack } from './database';
import { LocalAudioServer } from './audioServer';
import { YtDlpService } from './ytdlpService';
import { SoundCloudService, isDerivativeOrMashup, scoreTrackOriginality } from './soundcloudService';
import { WaveService, WaveMood } from './waveService';
import { AuthService } from './authService';
import { DiscordRpcService, DiscordPresencePayload } from './discordRpc';
import { LibraryService } from './libraryService';
import { LyricsService } from './lyricsService';
import { SpotifyImportService } from './spotifyImportService';
import { getSpotifyStyleCharts, ChartRegion, ChartPeriod } from './chartsService';
import {
  dedupAlbums,
  dedupTracksByTitle,
  fetchYandexArtistAlbums,
  fetchYandexArtistBanner,
  normalizeTrackTitle,
  resolveYandexAlbumViaSoundCloud
} from './yandexArtistService';
import { getDefaultInstallDir, InstallOptions, runInstallation, runSilentUpdate } from './installerService';
import { checkForAppUpdates, downloadAndInstallUpdate, getAppVersionInfo } from './updaterService';
import { ProxyConfig, ProxyService } from './proxyService';

// Identify cleanly as Norzify in Windows Volume Mixer, SMTC, Wallpaper Engine & Windhawk
app.setAppUserModelId('Norzify');
app.commandLine.appendSwitch('enable-features', 'HardwareMediaKeyHandling,MediaSessionService');
// Prevent Windows Chromium native occlusion from freezing frameless Electron UI after minimize/restore
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
// Keep Chromium disk & media caches lean without affecting playback or UI
app.commandLine.appendSwitch('disk-cache-size', String(50 * 1024 * 1024));
app.commandLine.appendSwitch('media-cache-size', String(30 * 1024 * 1024));

function isSafeExternalHttpUrl(rawUrl: unknown): rawUrl is string {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048 || /[\r\n\0]/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

let mainWindow: BrowserWindow | null = null;
let miniWidgetWindow: BrowserWindow | null = null;
let trayPopupWindow: BrowserWindow | null = null;
let trayPopupLastBlur = 0;
let lastMiniWidgetState: any = null;
let autoCacheOnExit = true;
let tray: Tray | null = null;
let isQuitting = false;

let db: NorziDatabase;
let audioServer: LocalAudioServer;
let ytdlp: YtDlpService;
let soundcloud: SoundCloudService;
let waveService: WaveService;
let authService: AuthService;
let discordRpc: DiscordRpcService;
let library: LibraryService;
let lyricsService: LyricsService;
let spotifyImport: SpotifyImportService;
let proxyService: ProxyService;

const isDev = !app.isPackaged;
const isInstallerMode =
  process.argv.includes('--installer') ||
  fs.existsSync(path.join(process.resourcesPath || '', 'installer.mode'));

// Enforce Single Instance for the music player: if already running (or minimized to tray), bring it to front!
if (!isInstallerMode) {
  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    app.quit();
  } else {
    app.on('second-instance', () => {
      if (mainWindow) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        if (!mainWindow.isVisible()) mainWindow.show();
        mainWindow.setAlwaysOnTop(true);
        mainWindow.focus();
        mainWindow.setAlwaysOnTop(false);
      }
    });
  }
}

function hardenWebContents(win: BrowserWindow): void {
  const devOrigin = process.env.VITE_DEV_SERVER_URL ? new URL(process.env.VITE_DEV_SERVER_URL).origin : null;
  const allowedAppIndex = path.resolve(path.join(__dirname, '../dist/index.html')).toLowerCase();
  win.webContents.on('will-attach-webview', (e) => {
    e.preventDefault();
  });
  win.webContents.on('will-navigate', (e, navUrl) => {
    try {
      if (navUrl.startsWith('file://')) {
        const filePath = decodeURIComponent(new URL(navUrl).pathname).replace(/^\/([A-Za-z]:)/, '$1');
        if (path.resolve(filePath).toLowerCase() === allowedAppIndex) return;
      }
      if (devOrigin && new URL(navUrl).origin === devOrigin) return;
    } catch {
      // block malformed URLs
    }
    e.preventDefault();
    if (/^https?:\/\//i.test(navUrl)) {
      shell.openExternal(navUrl);
    }
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });
}

function createInstallerWindow(): void {
  const iconPath = getAppIconPath();
  mainWindow = new BrowserWindow({
    width: 800,
    height: 580,
    resizable: false,
    maximizable: false,
    frame: false,
    center: true,
    icon: iconPath || undefined,
    backgroundColor: '#000000',
    title: 'Установка Norzify',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      sandbox: true
    }
  });
  hardenWebContents(mainWindow);

  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(`${process.env.VITE_DEV_SERVER_URL}?mode=installer`);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'), { query: { mode: 'installer' } });
  }

  mainWindow.on('closed', () => {
    app.quit();
  });
}

function registerInstallerHandlers(): void {
  ipcMain.handle('window:control', (_, action: 'minimize' | 'maximize' | 'close') => {
    if (!mainWindow) return;
    if (action === 'minimize') mainWindow.minimize();
    else if (action === 'close') {
      isQuitting = true;
      app.quit();
    }
  });

  ipcMain.on('shell:openExternal', (_, url: string) => {
    if (isSafeExternalHttpUrl(url)) shell.openExternal(url);
  });

  ipcMain.handle('installer:getDefaultPath', () => getDefaultInstallDir());

  ipcMain.handle('installer:pickFolder', async () => {
    if (!mainWindow) return null;
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Выберите папку для установки Norzify',
      properties: ['openDirectory', 'createDirectory']
    });
    return res.canceled ? null : res.filePaths[0] || null;
  });

  ipcMain.handle('installer:run', async (_, options: InstallOptions) => {
    return runInstallation(options, (ev) => {
      mainWindow?.webContents.send('installer:progress', ev);
    });
  });

  ipcMain.handle('installer:launchInstalled', (_, targetDir: string) => {
    if (typeof targetDir === 'string' && targetDir.trim() && !targetDir.startsWith('\\\\')) {
      const resolvedDir = path.resolve(targetDir);
      const exe = path.join(resolvedDir, 'Norzify.exe');
      try {
        if (fs.existsSync(exe) && fs.statSync(exe).isFile()) {
          const child = spawn(exe, [], {
            cwd: resolvedDir,
            detached: true,
            stdio: 'ignore'
          });
          child.unref();
        }
      } catch {
        // ignore invalid target path
      }
    }
    isQuitting = true;
    app.quit();
  });
}

function getAppIconPath(): string {
  const candidates = [
    path.join(__dirname, '../build/icon.png'),
    path.join(__dirname, '../dist/icon.png'),
    path.join(process.resourcesPath || '', 'icon.png')
  ];
  return candidates.find((p) => fs.existsSync(p)) || '';
}

function createTrayIcon(): Electron.NativeImage {
  const iconPath = getAppIconPath();
  if (iconPath) {
    const img = nativeImage.createFromPath(iconPath);
    if (!img.isEmpty()) return img;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
    <rect width="32" height="32" rx="8" fill="#FFFFFF"/>
    <path d="M12 10l11 6-11 6V10z" fill="#000000"/>
  </svg>`;
  return nativeImage.createFromDataURL(`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`);
}

function createWindow(): void {
  const iconPath = getAppIconPath();
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    frame: false,
    icon: iconPath || undefined,
    backgroundColor: '#000000',
    title: 'Norzify',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      sandbox: true
    }
  });
  hardenWebContents(mainWindow);

  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      mainWindow?.hide();
    }
  });

  // Debounced memory trim ONLY after staying hidden/minimized >= 3.5s (prevents D3D11 compositor freeze on quick minimize/restore)
  let trimHideTimer: NodeJS.Timeout | null = null;
  const scheduleTrimOnHide = () => {
    if (trimHideTimer) clearTimeout(trimHideTimer);
    trimHideTimer = setTimeout(() => {
      trimHideTimer = null;
      if (!mainWindow || mainWindow.isDestroyed()) return;
      if (!mainWindow.isMinimized() && mainWindow.isVisible()) return;
      try {
        audioServer?.trimCaches(true);
        mainWindow.webContents.send('app:trim-memory');
      } catch {
        // ignore
      }
    }, 3500);
  };
  const wakeCompositor = () => {
    if (trimHideTimer) {
      clearTimeout(trimHideTimer);
      trimHideTimer = null;
    }
    if (!mainWindow || mainWindow.isDestroyed()) return;
    try {
      mainWindow.webContents.invalidate();
      mainWindow.webContents.send('app:window-restored');
    } catch {
      // ignore
    }
  };
  mainWindow.on('hide', scheduleTrimOnHide);
  mainWindow.on('minimize', scheduleTrimOnHide);
  mainWindow.on('restore', wakeCompositor);
  mainWindow.on('show', wakeCompositor);
  mainWindow.on('focus', wakeCompositor);
}

function updateDynamicTray(state: any): void {
  if (!tray || !state) return;
  const isPlaying = Boolean(state.isPlaying);
  const title = String(state.title || 'Norzify');
  const artist = String(state.artist || '');
  const tip = title && title !== 'Norzify'
    ? `Norzify · ${isPlaying ? 'Играет' : 'Пауза'}: ${title}${artist ? ` — ${artist}` : ''}`
    : 'Norzify';
  tray.setToolTip(tip.slice(0, 120));
}

const TRAY_POPUP_W = 318;
const TRAY_POPUP_H = 228;

function ensureTrayPopupWindow(): BrowserWindow {
  if (trayPopupWindow && !trayPopupWindow.isDestroyed()) {
    return trayPopupWindow;
  }
  const win = new BrowserWindow({
    width: TRAY_POPUP_W,
    height: TRAY_POPUP_H,
    frame: false,
    transparent: true,
    thickFrame: false,
    roundedCorners: false,
    alwaysOnTop: true,
    resizable: false,
    movable: false,
    skipTaskbar: true,
    hasShadow: false,
    show: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      sandbox: true
    }
  });
  hardenWebContents(win);
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    win.loadURL(`${devUrl}#tray-popup`);
  } else {
    win.loadFile(path.join(__dirname, '../dist/index.html'), { hash: 'tray-popup' });
  }
  win.webContents.once('did-finish-load', () => {
    if (!win.isDestroyed() && lastMiniWidgetState) {
      win.webContents.send('miniwidget:state', lastMiniWidgetState);
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('miniwidget:cmd', 'sync');
    }
  });
  win.on('blur', () => {
    trayPopupLastBlur = Date.now();
    if (!win.isDestroyed() && win.isVisible()) {
      win.hide();
    }
  });
  win.on('closed', () => {
    if (trayPopupWindow === win) trayPopupWindow = null;
  });
  trayPopupWindow = win;
  return win;
}

function showTrayPopup(trayBounds?: Electron.Rectangle): void {
  if (trayPopupWindow && !trayPopupWindow.isDestroyed() && trayPopupWindow.isVisible()) {
    trayPopupWindow.hide();
    return;
  }
  if (Date.now() - trayPopupLastBlur < 160) {
    return;
  }
  const win = ensureTrayPopupWindow();
  const cursor = screen.getCursorScreenPoint();
  const anchorX =
    trayBounds && trayBounds.width > 0 ? Math.round(trayBounds.x + trayBounds.width / 2) : cursor.x;
  const anchorY =
    trayBounds && trayBounds.height > 0 ? Math.round(trayBounds.y) : cursor.y;
  const display = screen.getDisplayNearestPoint({ x: anchorX, y: anchorY });
  const work = display.workArea;

  let x = Math.round(anchorX - TRAY_POPUP_W / 2);
  let y = Math.round(anchorY - TRAY_POPUP_H - 4);
  if (y < work.y + 8) {
    y = Math.round((trayBounds ? trayBounds.y + trayBounds.height : cursor.y) + 8);
  }
  x = Math.max(work.x + 8, Math.min(work.x + work.width - TRAY_POPUP_W - 8, x));
  y = Math.max(work.y + 8, Math.min(work.y + work.height - TRAY_POPUP_H - 8, y));

  win.setBounds({ x, y, width: TRAY_POPUP_W, height: TRAY_POPUP_H });
  if (lastMiniWidgetState && !win.webContents.isLoading()) {
    win.webContents.send('miniwidget:state', lastMiniWidgetState);
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('miniwidget:cmd', 'sync');
  }
  win.show();
  win.focus();
}

function setupTray(): void {
  tray = new Tray(createTrayIcon());
  tray.setToolTip('Norzify');
  tray.on('right-click', (_event, bounds) => {
    showTrayPopup(bounds);
  });
  tray.on('click', () => {
    if (trayPopupWindow && !trayPopupWindow.isDestroyed() && trayPopupWindow.isVisible()) {
      trayPopupWindow.hide();
      return;
    }
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
  tray.on('double-click', () => {
    if (trayPopupWindow && !trayPopupWindow.isDestroyed()) trayPopupWindow.hide();
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

function registerMediaShortcuts(): void {
  const bindings: Array<[string, 'play-pause' | 'next' | 'prev' | 'stop']> = [
    ['MediaPlayPause', 'play-pause'],
    ['MediaNextTrack', 'next'],
    ['MediaPreviousTrack', 'prev'],
    ['MediaStop', 'stop']
  ];
  for (const [accel, action] of bindings) {
    try {
      globalShortcut.register(accel, () => mainWindow?.webContents.send('media:key', action));
    } catch {
      // ignore if another media app claimed shortcut
    }
  }
}

function getAutoLaunchExePath(): string {
  return (process.env.PORTABLE_EXECUTABLE_FILE || process.execPath).trim();
}

function readAutoLaunchPref(userDataDir: string): boolean {
  try {
    const p = path.join(userDataDir, 'norzify-autolaunch.json');
    if (fs.existsSync(p)) {
      const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
      if (typeof parsed?.enabled === 'boolean') return parsed.enabled;
    }
  } catch {
    // ignore
  }
  return true;
}

function applyAutoLaunch(userDataDir: string, enabled: boolean): boolean {
  try {
    fs.writeFileSync(
      path.join(userDataDir, 'norzify-autolaunch.json'),
      JSON.stringify({ enabled }, null, 2),
      'utf8'
    );
  } catch {
    // ignore
  }
  if (app.isPackaged) {
    try {
      app.setLoginItemSettings({
        openAtLogin: enabled,
        path: getAutoLaunchExePath()
      });
    } catch {
      // ignore
    }
  }
  return enabled;
}

function registerIpcHandlers(): void {
  ipcMain.handle('window:control', (_, action: 'minimize' | 'maximize' | 'close') => {
    if (!mainWindow) return;
    if (action === 'minimize') mainWindow.minimize();
    else if (action === 'maximize') mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize();
    else if (action === 'close') mainWindow.hide();
  });

  ipcMain.on('shell:openExternal', (_, url: string) => {
    if (isSafeExternalHttpUrl(url)) shell.openExternal(url);
  });

  ipcMain.handle('library:getAll', () => db.getAllTracks());
  ipcMain.handle('library:getOffline', () => db.getOfflineTracks());
  ipcMain.handle('library:getRecent', () => db.getRecentTracks(24));
  ipcMain.handle('library:getFolders', () => db.getWatchedFolders());

  ipcMain.handle('library:pickFolder', async () => {
    if (!mainWindow) return [];
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Выберите папку с музыкой',
      properties: ['openDirectory']
    });
    if (res.canceled || !res.filePaths[0]) return [];
    return library.addFolder(res.filePaths[0]);
  });

  ipcMain.handle('library:pickAudioFiles', async () => {
    if (!mainWindow) return [];
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Выберите аудиофайлы',
      filters: [
        { name: 'Аудиофайлы', extensions: ['mp3', 'flac', 'wav', 'ogg', 'm4a', 'opus', 'aac', 'wma', 'alac'] },
        { name: 'Все файлы', extensions: ['*'] }
      ],
      properties: ['openFile', 'multiSelections']
    });
    if (res.canceled || !res.filePaths.length) return [];
    return library.importFiles(res.filePaths);
  });

  ipcMain.handle('library:removeFolder', (_, folderPath: string) => {
    library.removeFolder(folderPath);
  });

  ipcMain.handle('library:importFiles', (_, filePaths: string[]) => library.importFiles(filePaths));

  ipcMain.handle('dialog:pickImage', async () => {
    if (!mainWindow) return null;
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Выберите изображение или GIF',
      filters: [{ name: 'Images & GIF', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }],
      properties: ['openFile']
    });
    return res.canceled ? null : res.filePaths[0] || null;
  });

  ipcMain.handle(
    'search:query',
    async (_, query: string, tab: 'all' | 'local' | 'youtube' | 'soundcloud', searchId = 0) => {
      const q = query.trim();
      if (!q) return [];
      const cacheKey = `v2:${tab}:${q.toLowerCase()}`;
      if (tab !== 'local') {
        const cached = db.getCachedSearch(cacheKey);
        if (cached) return cached;
      }

      const enrich = (items: DbTrack[]) =>
        items.map((item) => {
          const existing = db.getTrackById(item.id);
          return existing
            ? {
                ...item,
                ...existing,
                playbackCount: Math.max(Number(item.playbackCount) || 0, Number(existing.playbackCount) || 0)
              }
            : item;
        });

      const sortCombined = (items: DbTrack[]) =>
        items.sort((a, b) => {
          const sa = scoreTrackOriginality(a, q, Boolean(a.sourceUrl && soundcloud.isUrlKnownSnipped(a.sourceUrl)));
          const sb = scoreTrackOriginality(b, q, Boolean(b.sourceUrl && soundcloud.isUrlKnownSnipped(b.sourceUrl)));
          return sb - sa;
        });

      const emitPartial = (tracks: DbTrack[]) => {
        if (searchId && tracks.length > 0) {
          mainWindow?.webContents.send('search:partial', { searchId, tracks });
        }
      };

      const localResults = tab === 'all' || tab === 'local' ? db.searchLocalTracks(q) : [];
      if (localResults.length > 0 && tab !== 'local') {
        emitPartial(sortCombined([...localResults]));
      }
      if (tab === 'local') {
        return sortCombined([...localResults]);
      }

      let scDone: DbTrack[] = [];
      let ytDone: DbTrack[] = [];

      const scPromise =
        tab === 'all' || tab === 'soundcloud'
          ? soundcloud
              .search(q, tab === 'all' ? 10 : 16)
              .then((res) => {
                scDone = enrich(res);
                // Immediately push SoundCloud + local results (~200ms) without waiting for YouTube!
                emitPartial(sortCombined([...scDone, ...ytDone, ...localResults]));
                // Pre-warm top 3 SoundCloud tracks immediately
                for (const t of scDone.filter((x) => x.sourceUrl && !x.localPath).slice(0, 3)) {
                  soundcloud
                    .resolveStream(t.sourceUrl!, { title: t.title, artist: t.artist })
                    .then((info) => {
                      if (info.isHls) audioServer.warmHlsStream(info).catch(() => {});
                    })
                    .catch(() => {});
                }
                return scDone;
              })
              .catch(() => [])
          : Promise.resolve([]);

      const ytPromise =
        tab === 'all' || tab === 'youtube'
          ? ytdlp
              .search(q, 'youtube', tab === 'all' ? 8 : 16)
              .then((res) => {
                ytDone = enrich(res);
                emitPartial(sortCombined([...scDone, ...ytDone, ...localResults]));
                return ytDone;
              })
              .catch(() => [])
          : Promise.resolve([]);

      await Promise.all([scPromise, ytPromise]);

      const combined = sortCombined([...scDone, ...ytDone, ...localResults]);
      if (combined.length > 0) {
        db.setCachedSearch(cacheKey, combined);
      }
      return combined;
    }
  );

  const chartResolvedUrlCache = new Map<string, string>();

  ipcMain.handle('charts:get', async (_, region: ChartRegion, period: ChartPeriod, force?: boolean) => {
    return getSpotifyStyleCharts(region, period, Boolean(force));
  });

  let viralTiktokCache: { at: number; sig: string; tracks: DbTrack[] } | null = null;
  const viralHistoryPath = path.join(app.getPath('userData'), 'viral_shown_history.json');
  const readViralHistory = (): string[] => {
    try {
      if (!fs.existsSync(viralHistoryPath)) return [];
      const arr = JSON.parse(fs.readFileSync(viralHistoryPath, 'utf-8'));
      return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  };
  const writeViralHistory = (ids: string[]) => {
    try {
      fs.writeFileSync(viralHistoryPath, JSON.stringify(ids.slice(0, 90)), 'utf-8');
    } catch {
      // ignore disk write error
    }
  };

  ipcMain.handle('charts:viral-tiktok', async (_, force?: boolean) => {
    const now = Date.now();
    // Build user's taste profile (just like My Wave) from recent + liked tracks
    const splitCollab = (raw: string): string[] =>
      (raw || '')
        .split(/\s*(?:,|;|&|\s+feat\.?\s+|\s+ft\.?\s+|\s+featuring\s+|\s+[x×х]\s+|\s+при\s+уч\.?\s+|\s+\+\s+)\s*/i)
        .map((s) => s.trim())
        .filter((s) => s.length >= 2 && !/^(various artists|unknown artist)$/i.test(s));

    const recent = db.getRecentTracks(35);
    const liked = db.getPlaylistTracks('my-likes').slice(0, 40);
    const artistWeight = new Map<string, { name: string; score: number }>();
    const bumpArtist = (raw: string, w: number) => {
      for (const a of splitCollab(raw)) {
        const k = a.toLowerCase();
        const prev = artistWeight.get(k);
        artistWeight.set(k, { name: prev?.name || a, score: (prev?.score || 0) + w });
      }
    };
    for (const t of liked) bumpArtist(t.artist, 3);
    for (const t of recent) bumpArtist(t.artist, 2);

    const topUserArtists = [...artistWeight.values()]
      .sort((a, b) => b.score - a.score)
      .slice(0, 8)
      .map((x) => x.name);
    const tasteSig = topUserArtists.slice(0, 3).join('|').toLowerCase();

    // Only reuse short-lived cache within the same session (2.5 min) — app restarts & manual refresh always bring fresh picks!
    if (
      !force &&
      viralTiktokCache &&
      viralTiktokCache.sig === tasteSig &&
      now - viralTiktokCache.at < 2.5 * 60 * 1000 &&
      viralTiktokCache.tracks.length >= 8
    ) {
      return viralTiktokCache.tracks;
    }

    const persistedHistory = readViralHistory();
    const prevShownIds = new Set<string>([
      ...persistedHistory,
      ...(viralTiktokCache ? viralTiktokCache.tracks.map((t) => t.id) : [])
    ]);

    // Large rotating pool of diverse queries so every restart & refresh discovers genuinely new tracks
    const allBaseQueries: string[] = [
      'русские хиты тикток 2025',
      'тикток тренды россия',
      'русский рэп тикток хиты',
      'популярные русские треки тикток',
      'зафоршенные русские треки тикток',
      'саундклауд тикток хиты',
      'тикток музыка 2026 россия',
      'форс тикток саундклауд',
      'русский андеграунд тикток',
      'тренды тикток рэп',
      'russian soundcloud underground 2025',
      'русский трэп новинки 2026',
      'ночной драйв русский рэп',
      'russian hyperpop cloud rap',
      'вирусные треки саундклауд',
      'новый русский хип хоп 2025',
      'грустный русский рэп тикток',
      'фонк тренды тикток',
      'тикток эдит музыка россия',
      'russian plugg rage soundcloud',
      'альтернативный русский рэп 2025',
      'русский инди поп тикток',
      'саундклауд релизы 2026',
      'хиты рунета 2025'
    ];
    const shuffledBase = [...allBaseQueries].sort(() => Math.random() - 0.5);
    const queries: string[] = shuffledBase.slice(0, 5);

    const shuffledArtists = [...topUserArtists].sort(() => Math.random() - 0.5);
    const suffixes = ['тикток', 'soundcloud', 'хит', 'type', '2025', '2026'];
    for (const a of shuffledArtists.slice(0, 3)) {
      const s1 = suffixes[Math.floor(Math.random() * suffixes.length)];
      const s2 = suffixes[Math.floor(Math.random() * suffixes.length)];
      queries.push(`${a} ${s1}`);
      if (s2 !== s1) queries.push(`${a} ${s2}`);
    }

    // Also pull SoundCloud related tracks from 2 random liked/recent SC tracks for genuine personalized discovery
    const scSeeds = [...liked, ...recent]
      .filter((t) => t.source === 'soundcloud' && t.sourceUrl && /^https?:\/\//.test(t.sourceUrl))
      .sort(() => Math.random() - 0.5)
      .slice(0, 2);

    const userArtistSet = new Set(topUserArtists.map((a) => a.toLowerCase()));
    const hasCyrillic = (s: string) => /[а-яё]/i.test(s || '');

    try {
      const [searchResults, relatedResults] = await Promise.all([
        Promise.all(queries.map((q) => soundcloud.search(q, 16).catch(() => [] as DbTrack[]))),
        Promise.all(scSeeds.map((seed) => soundcloud.getRelatedTracks(seed.sourceUrl!, 14).catch(() => [] as DbTrack[])))
      ]);

      const allLists: Array<{ list: DbTrack[]; isTaste: boolean }> = [
        ...searchResults.map((list, idx) => ({ list, isTaste: idx >= 5 })),
        ...relatedResults.map((list) => ({ list, isTaste: true }))
      ];

      const seen = new Set<string>();
      const artistCount = new Map<string, number>();
      const freshPool: Array<{ track: DbTrack; score: number }> = [];
      const repeatPool: Array<{ track: DbTrack; score: number }> = [];

      for (const { list, isTaste } of allLists) {
        for (const t of list) {
          if (!t || !t.sourceUrl || !t.title) continue;
          if ((t.duration || 0) < 45 || (t.duration || 0) > 420) continue;
          if (soundcloud.isUrlKnownSnipped(t.sourceUrl)) continue;
          if (/\b(8d audio|bass boosted|earrape|1 hour|10 hours)\b/i.test(t.title)) continue;

          const normTitle = t.title.toLowerCase().replace(/[^a-zа-яё0-9]+/gi, '').slice(0, 26);
          const primaryArtist = splitCollab(t.artist)[0] || t.artist || '';
          const normArtist = primaryArtist.toLowerCase().replace(/[^a-zа-яё0-9]+/gi, '').slice(0, 20);
          const key = `${normArtist}::${normTitle}`;
          if (!normTitle || seen.has(key)) continue;
          if ((artistCount.get(normArtist) || 0) >= 2) continue;

          const trackArtists = splitCollab(t.artist).map((x) => x.toLowerCase());
          const matchesTaste = trackArtists.some((a) => userArtistSet.has(a));
          const ruBonus = hasCyrillic(t.title) || hasCyrillic(t.artist) ? 900_000 : 0;
          if (!ruBonus && !matchesTaste && !isTaste) continue;

          seen.add(key);
          artistCount.set(normArtist, (artistCount.get(normArtist) || 0) + 1);

          const plays = t.playbackCount || t.popularity || 0;
          const jitter = Math.random() * 5_500_000;
          const score =
            (t.coverUrl ? 1_200_000 : 0) +
            ruBonus +
            (matchesTaste ? 1_100_000 : isTaste ? 850_000 : 0) +
            Math.min(plays, 2_500_000) +
            jitter;

          if (prevShownIds.has(t.id)) {
            repeatPool.push({ track: t, score: score - 10_000_000 });
          } else {
            freshPool.push({ track: t, score });
          }
        }
      }

      freshPool.sort((a, b) => b.score - a.score);
      repeatPool.sort((a, b) => b.score - a.score);

      // Pick fresh tracks first (with slight top-bucket shuffle so order stays lively), only fall back to repeats if < 20 fresh
      const topFresh = freshPool.slice(0, 32).sort(() => Math.random() - 0.5);
      const picked = [...topFresh.slice(0, 20), ...repeatPool].slice(0, 20).map((p) => p.track);

      if (picked.length > 0) {
        viralTiktokCache = { at: now, sig: tasteSig, tracks: picked };
        const nextHistory = [
          ...picked.map((t) => t.id),
          ...persistedHistory.filter((id) => !picked.some((t) => t.id === id))
        ].slice(0, 90);
        writeViralHistory(nextHistory);
      }
      return picked;
    } catch {
      return viralTiktokCache?.tracks || [];
    }
  });

  ipcMain.handle('stream:resolve', async (_, track: DbTrack) => {
    const stored = db.getTrackById(track.id);
    const localPath = stored?.localPath || track.localPath;
    if (localPath && fs.existsSync(localPath)) {
      return audioServer.getLocalFileUrl(localPath);
    }
    if (!track.sourceUrl) {
      throw new Error('Track has no local file or stream URL');
    }

    // On-the-fly ORIGINAL YouTube studio-audio resolver in a SINGLE fast yt-dlp call (~3-4s)
    if (track.sourceUrl.startsWith('ytorig://')) {
      let parsed: { artist?: string; title?: string; duration?: number } = {};
      try {
        parsed = JSON.parse(decodeURIComponent(track.sourceUrl.slice('ytorig://'.length)));
      } catch {
        parsed = { artist: track.artist, title: track.title, duration: track.duration };
      }
      const reqArtist = String(parsed.artist || track.artist || '').trim();
      const reqTitle = String(parsed.title || track.title || '').trim();
      const cleanQ = `${reqArtist} ${reqTitle}`.replace(/\(.*?\)|\[.*?\]/g, '').trim();

      const ytInfo = await ytdlp.resolveYoutubeSearchDirect(cleanQ);
      return audioServer.registerStream(ytInfo);
    }

    // On-the-fly full-track resolver for Top 50 Chart tracks (SoundCloud full -> YouTube fallback)
    if (track.sourceUrl.startsWith('chart://')) {
      const query = track.sourceUrl.slice('chart://'.length).trim() || `${track.artist} ${track.title}`;
      let resolvedTarget = chartResolvedUrlCache.get(track.sourceUrl) || chartResolvedUrlCache.get(track.id);
      if (!resolvedTarget) {
        try {
          const scFound = await soundcloud.search(query, 6);
          const fullSc =
            scFound.find((t) => t.sourceUrl && !soundcloud.isUrlKnownSnipped(t.sourceUrl) && (t.duration || 0) >= 60) ||
            scFound[0];
          if (fullSc?.sourceUrl) {
            resolvedTarget = fullSc.sourceUrl;
          }
        } catch {
          // fallback to YouTube
        }
        if (!resolvedTarget) {
          const ytFound = await ytdlp.search(query, 'youtube', 3).catch(() => []);
          if (ytFound[0]?.sourceUrl) {
            resolvedTarget = ytFound[0].sourceUrl;
          }
        }
        if (!resolvedTarget) {
          throw new Error('Не удалось найти полную аудиодорожку для трека');
        }
        chartResolvedUrlCache.set(track.sourceUrl, resolvedTarget);
        chartResolvedUrlCache.set(track.id, resolvedTarget);
      }

      if (resolvedTarget.includes('soundcloud.com')) {
        try {
          const info = await soundcloud.resolveStream(resolvedTarget, {
            title: track.title,
            artist: track.artist
          });
          return audioServer.registerStream(info);
        } catch {
          // Any SoundCloud failure (HTTP 404, geo-block, Go+ 30s preview) -> instant YouTube fallback
          const ytMatches = await ytdlp.search(query, 'youtube', 3).catch(() => []);
          if (ytMatches[0]?.sourceUrl) {
            chartResolvedUrlCache.set(track.id, ytMatches[0].sourceUrl);
            const ytInfo = await ytdlp.getStreamInfo(ytMatches[0].sourceUrl);
            return audioServer.registerStream(ytInfo);
          }
          throw new Error('Не удалось загрузить аудиопоток трека');
        }
      }
      const ytInfo = await ytdlp.getStreamInfo(resolvedTarget);
      return audioServer.registerStream(ytInfo);
    }
  const isYtFallbackMatch = (cand: DbTrack, reqTitle: string, reqArtist: string, expectedDurSec = 0): boolean => {
    const clean = (s: string) =>
      s
        .toLowerCase()
        .replace(/ё/g, 'е')
        .replace(/\(prod\.?[^)]*\)|\[prod\.?[^\]]*\]|\(feat\.?[^)]*\)|\(ft\.?[^)]*\)|\(official[^)]*\)|\[official[^\]]*\]/gi, ' ')
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (isDerivativeOrMashup(cand.title, reqTitle, reqArtist)) return false;
    const titleWords = clean(reqTitle)
      .split(' ')
      .filter((w) => w.length >= 2);
    if (titleWords.length === 0) return false;
    const hay = clean(`${cand.title} ${cand.artist}`);
    const matched = titleWords.filter((w) => hay.includes(w)).length;
    if (titleWords.length <= 2 ? matched < titleWords.length : matched / titleWords.length < 0.65) {
      return false;
    }
    const artistWords = clean(reqArtist)
      .split(' ')
      .filter((w) => w.length >= 2 && w !== 'artist' && w !== 'unknown');
    if (artistWords.length > 0) {
      const hasArtist = artistWords.some((w) => hay.includes(w));
      if (!hasArtist && titleWords.length < 2 && matched < titleWords.length) return false;
    }
    if (expectedDurSec > 45 && cand.duration && cand.duration > 30) {
      if (Math.abs(cand.duration - expectedDurSec) > Math.max(30, expectedDurSec * 0.25)) return false;
    }
    return true;
  };

  if (track.source === 'soundcloud' || track.sourceUrl.includes('soundcloud.com')) {
      try {
        const info = await soundcloud.resolveStream(track.sourceUrl, {
          title: track.title,
          artist: track.artist
        });
        return audioServer.registerStream(info);
      } catch (err: any) {
        // SoundCloud Go+ 30s preview or geo-blocked official track -> fetch exact ORIGINAL full studio audio from YouTube!
        const cleanQ = `${track.artist} ${track.title}`.replace(/\(.*?\)|\[.*?\]/g, '').trim();
        const [officialMatches, generalMatches] = await Promise.all([
          ytdlp.search(`${cleanQ} official audio`, 'youtube', 5).catch(() => []),
          ytdlp.search(cleanQ, 'youtube', 6).catch(() => [])
        ]);
        const seen = new Set<string>();
        const ytPool: DbTrack[] = [];
        for (const m of [...officialMatches, ...generalMatches]) {
          if (!m?.sourceUrl || seen.has(m.sourceUrl)) continue;
          seen.add(m.sourceUrl);
          ytPool.push(m);
        }
        const expectedDur = track.duration && track.duration > 45 ? track.duration : 0;
        const strictCandidates = ytPool
          .filter((m) => isYtFallbackMatch(m, track.title, track.artist, expectedDur))
          .sort((a, b) => scoreTrackOriginality(b, cleanQ, false) - scoreTrackOriginality(a, cleanQ, false));
        const orderedYt = strictCandidates.length > 0 ? strictCandidates : ytPool.slice(0, 2);
        for (const cand of orderedYt.slice(0, 3)) {
          if (!cand?.sourceUrl) continue;
          try {
            const ytInfo = await ytdlp.getStreamInfo(cand.sourceUrl);
            return audioServer.registerStream(ytInfo);
          } catch {
            // try next candidate
          }
        }
        throw new Error(
          err?.message === 'SC_SNIPPED_ONLY'
            ? 'Трек ограничен SoundCloud Go+ (30с) и не найден на YouTube'
            : err?.message || 'Не удалось загрузить аудиопоток трека'
        );
      }
    }
    const info = await ytdlp.getStreamInfo(track.sourceUrl);
    return audioServer.registerStream(info);
  });

  ipcMain.on('stream:prefetch', (_, sourceUrl: string) => {
    if (!sourceUrl) return;
    if (sourceUrl.startsWith('ytorig://')) {
      try {
        const parsed = JSON.parse(decodeURIComponent(sourceUrl.slice('ytorig://'.length)));
        const cleanQ = `${parsed.artist || ''} ${parsed.title || ''}`.replace(/\(.*?\)|\[.*?\]/g, '').trim();
        if (cleanQ) {
          ytdlp.resolveYoutubeSearchDirect(cleanQ).catch(() => {});
        }
      } catch {
        // ignore
      }
      return;
    }
    if (sourceUrl.startsWith('chart://')) {
      const query = sourceUrl.slice('chart://'.length).trim();
      if (!query || chartResolvedUrlCache.has(sourceUrl)) return;
      // Pre-resolve chart:// query into SoundCloud or YouTube URL and warm stream cache!
      soundcloud
        .search(query, 5)
        .then(async (scFound) => {
          const fullSc =
            scFound.find((t) => t.sourceUrl && !soundcloud.isUrlKnownSnipped(t.sourceUrl) && (t.duration || 0) >= 60) ||
            scFound[0];
          if (fullSc?.sourceUrl) {
            chartResolvedUrlCache.set(sourceUrl, fullSc.sourceUrl);
            const info = await soundcloud.resolveStream(fullSc.sourceUrl).catch(() => null);
            if (info?.isHls) audioServer.warmHlsStream(info).catch(() => {});
          }
        })
        .catch(() => {});
      return;
    }
    if (sourceUrl.includes('soundcloud.com')) {
      soundcloud
        .resolveStream(sourceUrl)
        .then((info) => {
          if (info.isHls) audioServer.warmHlsStream(info).catch(() => {});
        })
        .catch(() => {});
    } else {
      ytdlp.prefetch(sourceUrl);
    }
  });

  ipcMain.handle('stream:download', async (_, track: DbTrack) => {
    db.upsertTrack(track);
    let downloadTrackObj = track;
    if (track.sourceUrl?.startsWith('ytorig://')) {
      let parsed: { artist?: string; title?: string } = {};
      try {
        parsed = JSON.parse(decodeURIComponent(track.sourceUrl.slice('ytorig://'.length)));
      } catch {
        parsed = { artist: track.artist, title: track.title };
      }
      const cleanQ = `${parsed.artist || track.artist} ${parsed.title || track.title}`.replace(/\(.*?\)|\[.*?\]/g, '').trim();
      const cachedYt = chartResolvedUrlCache.get(track.sourceUrl) || chartResolvedUrlCache.get(track.id);
      if (cachedYt) {
        downloadTrackObj = { ...track, sourceUrl: cachedYt, source: 'youtube' };
      } else {
        const ytFound = await ytdlp.search(`${cleanQ} official audio`, 'youtube', 4).catch(() => []);
        const best =
          ytFound.find((m) => m.sourceUrl && !isDerivativeOrMashup(m.title, track.title, track.artist)) || ytFound[0];
        if (best?.sourceUrl) {
          chartResolvedUrlCache.set(track.sourceUrl, best.sourceUrl);
          downloadTrackObj = { ...track, sourceUrl: best.sourceUrl, source: 'youtube' };
        }
      }
    } else if (track.sourceUrl?.startsWith('chart://') || (track.sourceUrl && track.sourceUrl.includes('soundcloud.com'))) {
      let needsFullResolve = track.sourceUrl.startsWith('chart://');
      if (!needsFullResolve && soundcloud.isUrlKnownSnipped(track.sourceUrl)) {
        needsFullResolve = true;
      } else if (!needsFullResolve) {
        try {
          await soundcloud.resolveStream(track.sourceUrl, { title: track.title, artist: track.artist });
        } catch (err: any) {
          if (err?.message === 'SC_SNIPPED_ONLY') needsFullResolve = true;
        }
      }
      if (needsFullResolve) {
        const ytMatches = await ytdlp.search(`${track.artist} ${track.title}`, 'youtube', 3).catch(() => []);
        if (ytMatches[0]?.sourceUrl) {
          downloadTrackObj = { ...track, sourceUrl: ytMatches[0].sourceUrl };
        }
      }
    }
    const savedPath = await ytdlp.downloadTrack(downloadTrackObj, (ev) => {
      mainWindow?.webContents.send('download:progress', ev);
    });
    const updated = db.markOfflineReady(track.id, savedPath, track.coverUrl);
    mainWindow?.webContents.send('library:updated');
    return updated;
  });

  ipcMain.handle('track:toggleLike', (_, track: DbTrack) => {
    const liked = db.toggleLikeTrack(track);
    mainWindow?.webContents.send('library:updated');
    return liked;
  });

  ipcMain.handle('track:dislike', (_, track: DbTrack) => {
    db.recordDislike(track);
    mainWindow?.webContents.send('library:updated');
    return true;
  });
  const getActiveAccountId = () => authService.getCurrentUser()?.id || 'guest';

  const syncAccountStats = () => {
    const u = authService.getCurrentUser();
    if (!u) return { syncedAt: 0, stats: db.getListeningStats('guest') };
    const savedSnap = authService.getCurrentUserStatsSnapshot();
    if (savedSnap) {
      db.mergeAccountStatsSnapshot(u.id, savedSnap);
    }
    const mergedSnap = db.exportAccountStatsSnapshot(u.id);
    const syncedAt = authService.saveCurrentUserStatsSnapshot(mergedSnap);
    return { syncedAt, stats: db.getListeningStats(u.id) };
  };

  ipcMain.handle('track:recordPlay', (_, track: DbTrack, accountId?: string) => {
    const accId = accountId || getActiveAccountId();
    db.recordPlay(track, accId);
    if (accId !== 'guest' && !accountId) {
      authService.saveCurrentUserStatsSnapshot(db.exportAccountStatsSnapshot(accId));
    }
  });
  ipcMain.handle('track:recordSkip', (_, trackId: string, artist: string) => db.recordSkip(trackId, artist));
  ipcMain.handle('track:delete', (_, trackId: string) => {
    db.deleteTrackById(trackId);
    mainWindow?.webContents.send('library:updated');
  });
  ipcMain.handle('track:showInFolder', (_, localPath: string) => {
    if (typeof localPath !== 'string' || !localPath.trim()) return;
    try {
      const real = fs.realpathSync(localPath);
      const ext = path.extname(real).toLowerCase();
      const allowedAudio = new Set(['.mp3', '.flac', '.wav', '.ogg', '.m4a', '.aac', '.opus', '.wma', '.webm', '.alac', '.aiff']);
      if (allowedAudio.has(ext) && fs.statSync(real).isFile()) {
        shell.showItemInFolder(real);
      }
    } catch {
      // ignore invalid path
    }
  });
  ipcMain.handle('stats:get', (_, accountId?: string) => db.getListeningStats(accountId || getActiveAccountId()));
  ipcMain.on('stats:addSeconds', (_, seconds: number, accountId?: string) => {
    db.addListeningSeconds(seconds, accountId || getActiveAccountId());
  });
  ipcMain.handle('stats:getSnapshot', (_, accountId?: string) =>
    db.exportAccountStatsSnapshot(accountId || getActiveAccountId())
  );
  ipcMain.handle('stats:mergeSnapshot', (_, accountId: string, snapshot: any) => {
    db.mergeAccountStatsSnapshot(accountId, snapshot);
    return db.getListeningStats(accountId);
  });
  ipcMain.handle('stats:syncNow', () => syncAccountStats());
  ipcMain.handle('stats:exportBundle', async () => {
    if (!mainWindow) return false;
    const accId = getActiveAccountId();
    const snap = db.exportAccountStatsSnapshot(accId);
    const res = await dialog.showSaveDialog(mainWindow, {
      title: 'Экспорт аккаунта и статистики Norzify',
      defaultPath: `norzify-sync-${authService.getCurrentUser()?.username || 'guest'}.norzify`,
      filters: [{ name: 'Norzify Sync Bundle', extensions: ['norzify', 'json'] }]
    });
    if (res.canceled || !res.filePath) return false;
    fs.writeFileSync(res.filePath, authService.exportSyncBundle(snap), 'utf8');
    return true;
  });
  ipcMain.handle('stats:importBundle', async () => {
    if (!mainWindow) return null;
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Импорт статистики Norzify',
      filters: [{ name: 'Norzify Sync Bundle', extensions: ['norzify', 'json'] }],
      properties: ['openFile']
    });
    if (res.canceled || !res.filePaths[0]) return null;
    const raw = fs.readFileSync(res.filePaths[0], 'utf8');
    const parsed = authService.parseSyncBundle(raw);
    const accId = getActiveAccountId();
    db.mergeAccountStatsSnapshot(accId, parsed.stats);
    if (accId !== 'guest') {
      authService.saveCurrentUserStatsSnapshot(db.exportAccountStatsSnapshot(accId));
    }
    return db.getListeningStats(accId);
  });
  ipcMain.handle('settings:clearCache', () => db.clearSearchCache());
  ipcMain.handle('settings:openDataDir', () => {
    shell.openPath(app.getPath('userData'));
  });
  ipcMain.handle('search:artists', async (_, query: string) => {
    const q = query.trim();
    if (!q) return [];
    return soundcloud.searchArtists(q, 8).catch(() => []);
  });

  ipcMain.handle('search:albums', async (_, query: string) => {
    const q = query.trim();
    if (!q) return [];
    return soundcloud.searchAlbums(q, 8).catch(() => []);
  });

  ipcMain.handle('search:playlists', async (_, query: string) => {
    const q = query.trim();
    if (!q) return [];
    return soundcloud.searchPlaylists(q, 8).catch(() => []);
  });

  ipcMain.handle('album:tracks', async (_, albumId: number | string, artistName?: string) => {
    const rawId = String(albumId ?? '');
    if (rawId.startsWith('ym_alb_')) {
      return resolveYandexAlbumViaSoundCloud(soundcloud, rawId, artistName || '').catch(() => []);
    }
    const numericId = Number(rawId.replace(/^sc_(?:alb|pl)_/, ''));
    return Number.isFinite(numericId) && numericId > 0
      ? soundcloud.getAlbumTracks(numericId).catch(() => [])
      : [];
  });

  ipcMain.handle('artist:profile', async (_, artistName: string, scUserId?: number) => {
    const cleanName = (artistName || '').trim();
    const normTarget = cleanName.toLowerCase();
    const [profile, featSearch] = await Promise.all([
      soundcloud.getArtistProfile(cleanName, scUserId),
      cleanName.length >= 2
        ? soundcloud.search(`${cleanName} feat`, 18).catch(() => [] as DbTrack[])
        : Promise.resolve([] as DbTrack[])
    ]);

    const seen = new Set(profile.tracks.map((t) => t.id));
    const seenTitleArtist = new Set(
      profile.tracks.map((t) => `${(t.artist || '').toLowerCase()}::${(t.title || '').toLowerCase()}`)
    );

    const includesArtist = (t: DbTrack): boolean => {
      const aLow = (t.artist || '').toLowerCase();
      const tLow = (t.title || '').toLowerCase();
      return aLow.includes(normTarget) || tLow.includes(normTarget);
    };

    const appendUnique = (list: DbTrack[]) => {
      for (const lt of list) {
        if (!lt || !lt.id) continue;
        const sig = `${(lt.artist || '').toLowerCase()}::${(lt.title || '').toLowerCase()}`;
        if (!seen.has(lt.id) && !seenTitleArtist.has(sig) && includesArtist(lt)) {
          seen.add(lt.id);
          seenTitleArtist.add(sig);
          profile.tracks.push(lt);
        }
      }
    };

    // Include local/library tracks AND clean featured/collab tracks (filter out remixes/mashups)
    appendUnique(db.getTracksByArtist(cleanName));
    appendUnique(featSearch.filter((t) => !isDerivativeOrMashup(t.title, '', cleanName)));

    // Sort all tracks with popular tracks first and deduplicate by normalized title
    profile.tracks.sort(
      (a, b) => (Number(b.playbackCount || b.playCount || 0) || 0) - (Number(a.playbackCount || a.playCount || 0) || 0)
    );
    profile.tracks = dedupTracksByTitle(profile.tracks, cleanName);

    // Deduplicate tracks inside SC albums and compute exact sum of track plays
    for (const alb of profile.albums || []) {
      if (Array.isArray(alb.tracks) && alb.tracks.length > 0) {
        alb.tracks = dedupTracksByTitle(alb.tracks, cleanName);
        alb.playbackCount = alb.tracks.reduce((acc, t) => acc + (Number(t.playbackCount) || 0), 0);
      }
    }

    // Strict dedup of SoundCloud albums + Yandex Music fallback when SC lacks albums/releases or banner
    let mergedAlbums = dedupAlbums(profile.albums || [], 0.85);
    const scAlbumCount = mergedAlbums.filter((a) => (a.kind || (a.trackCount <= 1 ? 'release' : 'album')) === 'album').length;
    const scReleaseCount = mergedAlbums.filter((a) => (a.kind || (a.trackCount <= 1 ? 'release' : 'album')) === 'release').length;
    const needYmAlbums = (scAlbumCount < 2 || scReleaseCount < 2) && cleanName.length >= 2;
    const needYmBanner = !profile.bannerUrl && cleanName.length >= 2;

    if (needYmAlbums || needYmBanner) {
      const [ymAlbums, ymBanner] = await Promise.all([
        needYmAlbums ? fetchYandexArtistAlbums(cleanName, 36).catch(() => [] as any[]) : Promise.resolve([] as any[]),
        needYmBanner ? fetchYandexArtistBanner(cleanName).catch(() => null) : Promise.resolve(null)
      ]);
      if (ymAlbums.length > 0) {
        mergedAlbums = dedupAlbums([...mergedAlbums, ...ymAlbums], 0.85);
      }
      if (ymBanner && !profile.bannerUrl) {
        profile.bannerUrl = ymBanner;
      }
    }

    // For Yandex singles (releases) without hydrated tracks yet, match instantly against already-loaded artist tracks
    // so they immediately show the EXACT track playbackCount instead of 0 or bogus Yandex likesCount
    const profileTrackByTitle = new Map<string, DbTrack>();
    for (const tr of profile.tracks) {
      const key = normalizeTrackTitle(tr.title, cleanName);
      if (!key) continue;
      const existing = profileTrackByTitle.get(key);
      if (!existing || (Number(tr.playbackCount) || 0) > (Number(existing.playbackCount) || 0)) {
        profileTrackByTitle.set(key, tr);
      }
    }
    for (const alb of mergedAlbums) {
      if (Array.isArray(alb.tracks) && alb.tracks.length > 0) {
        alb.playbackCount = alb.tracks.reduce((acc, t) => acc + (Number(t.playbackCount) || 0), 0);
        continue;
      }
      const isRel = alb.kind === 'release' || (alb.kind !== 'album' && (alb.trackCount || 0) <= 1);
      if (isRel) {
        const key = normalizeTrackTitle(alb.title, cleanName);
        const matched = key ? profileTrackByTitle.get(key) : undefined;
        if (matched && (Number(matched.playbackCount) || 0) > 0) {
          alb.tracks = [{ ...matched, coverUrl: alb.coverUrl || matched.coverUrl }];
          alb.playbackCount = Number(matched.playbackCount) || 0;
        }
      }
    }

    profile.albums = mergedAlbums;

    return profile;
  });

  ipcMain.handle('artist:avatar', async (_, artistName: string) => {
    return soundcloud.getArtistAvatar(artistName).catch(() => null);
  });

  ipcMain.handle('tracks:hydratePlays', async (_, items: Array<{ id: string; sourceUrl: string }>) => {
    const resolved = await soundcloud.hydrateMissingPlays(items || []).catch(() => ({} as Record<string, number>));
    for (const [trackId, plays] of Object.entries(resolved)) {
      if (plays > 0) {
        try {
          db.updateTrackPlaybackCount(trackId, plays);
        } catch {
          // ignore DB error
        }
      }
    }
    return resolved;
  });

  const isAllowedImageFile = (filePath?: string | null): boolean => {
    if (!filePath || !fs.existsSync(filePath)) return false;
    const ext = path.extname(filePath).toLowerCase();
    return ext === '.png' || ext === '.jpg' || ext === '.jpeg' || ext === '.webp' || ext === '.gif';
  };

  ipcMain.handle('playlist:setCover', (_, id: string, coverFilePath: string) => {
    if (!coverFilePath) return null;
    if (/^https?:\/\//i.test(coverFilePath)) {
      db.setPlaylistCover(id, coverFilePath);
      mainWindow?.webContents.send('library:updated');
      return coverFilePath;
    }
    if (!isAllowedImageFile(coverFilePath)) return null;
    if (fs.existsSync(coverFilePath)) {
      const coverUrl = library.saveCustomCover(id, coverFilePath);
      db.setPlaylistCover(id, coverUrl);
      mainWindow?.webContents.send('library:updated');
      return coverUrl;
    }
    return null;
  });

  ipcMain.handle(
    'wave:generate',
    (
      _,
      mood: WaveMood,
      excludeIds: string[],
      language?: 'auto' | 'ru' | 'en',
      followedArtists?: string[],
      diversity?: number
    ) => waveService.generateWave(mood, excludeIds, language || 'auto', followedArtists || [], diversity ?? 20)
  );
  ipcMain.handle('wave:generateByTrack', (_, seedTrack: any, excludeIds: string[] = []) =>
    waveService.generateWaveByTrack(seedTrack, excludeIds)
  );
  ipcMain.handle('miniwidget:toggle', () => {
    if (miniWidgetWindow && !miniWidgetWindow.isDestroyed()) {
      miniWidgetWindow.close();
      miniWidgetWindow = null;
      return false;
    }
    miniWidgetWindow = new BrowserWindow({
      width: 236,
      height: 236,
      frame: false,
      transparent: true,
      thickFrame: false,
      roundedCorners: false,
      alwaysOnTop: true,
      resizable: false,
      skipTaskbar: true,
      hasShadow: false,
      backgroundColor: '#00000000',
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        webSecurity: true,
        sandbox: true
      }
    });
    hardenWebContents(miniWidgetWindow);
    const devUrl = process.env.VITE_DEV_SERVER_URL;
    if (devUrl) {
      miniWidgetWindow.loadURL(`${devUrl}#mini-widget`);
    } else {
      miniWidgetWindow.loadFile(path.join(__dirname, '../dist/index.html'), { hash: 'mini-widget' });
    }
    miniWidgetWindow.webContents.once('did-finish-load', () => {
      if (miniWidgetWindow && !miniWidgetWindow.isDestroyed() && lastMiniWidgetState) {
        miniWidgetWindow.webContents.send('miniwidget:state', lastMiniWidgetState);
      }
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('miniwidget:cmd', 'sync');
      }
    });
    miniWidgetWindow.on('closed', () => {
      miniWidgetWindow = null;
    });
    return true;
  });
  ipcMain.handle('miniwidget:close', () => {
    if (miniWidgetWindow && !miniWidgetWindow.isDestroyed()) {
      miniWidgetWindow.close();
    }
    miniWidgetWindow = null;
  });
  ipcMain.on('miniwidget:state', (_, state: any) => {
    lastMiniWidgetState = state;
    updateDynamicTray(state);
    if (miniWidgetWindow && !miniWidgetWindow.isDestroyed()) {
      miniWidgetWindow.webContents.send('miniwidget:state', state);
    }
    if (trayPopupWindow && !trayPopupWindow.isDestroyed()) {
      trayPopupWindow.webContents.send('miniwidget:state', state);
    }
  });
  ipcMain.on('miniwidget:cmd', (_, cmd: string) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('miniwidget:cmd', cmd);
    }
  });
  ipcMain.on('tray:action', (_, action: string) => {
    if (action === 'open') {
      if (trayPopupWindow && !trayPopupWindow.isDestroyed()) trayPopupWindow.hide();
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
      }
    } else if (action === 'quit') {
      if (trayPopupWindow && !trayPopupWindow.isDestroyed()) {
        trayPopupWindow.destroy();
        trayPopupWindow = null;
      }
      isQuitting = true;
      app.quit();
    } else if (action === 'close') {
      if (trayPopupWindow && !trayPopupWindow.isDestroyed()) trayPopupWindow.hide();
    } else if (action === 'prev' || action === 'toggle' || action === 'next') {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('miniwidget:cmd', action);
      }
    }
  });
  ipcMain.on('settings:setAutoCacheOnExit', (_, enabled: boolean) => {
    autoCacheOnExit = Boolean(enabled);
  });
  ipcMain.on('settings:setGameMode', (_, enabled: boolean) => {
    try {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.setFrameRate(enabled ? 20 : 60);
        mainWindow.webContents.setBackgroundThrottling(true);
      }
    } catch {
      // ignore
    }
  });
  ipcMain.handle('home:recommendations', () => waveService.getHomeRecommendations());
  ipcMain.handle('lyrics:get', (_, title: string, artist: string, duration: number) =>
    lyricsService.getLyrics(title, artist, duration)
  );
  ipcMain.handle('spotify:importUrl', async (_, url: string, accountId?: string) => {
    const res = await spotifyImport.importFromSpotifyUrl(
      url,
      (ev) => {
        mainWindow?.webContents.send('spotify:importProgress', ev);
      },
      accountId || getActiveAccountId()
    );
    mainWindow?.webContents.send('library:updated');
    return res;
  });
  ipcMain.handle('spotify:importText', async (_, playlistName: string, rawList: string, accountId?: string) => {
    const res = await spotifyImport.importFromTextList(
      playlistName,
      rawList,
      (ev) => {
        mainWindow?.webContents.send('spotify:importProgress', ev);
      },
      accountId || getActiveAccountId()
    );
    mainWindow?.webContents.send('library:updated');
    return res;
  });

  // ==================== AUTH & PROFILE ====================
  ipcMain.handle('auth:getUser', () => authService.getCurrentUser());
  ipcMain.handle('auth:registerEmail', (_, email: string, password: string, displayName?: string) => {
    const u = authService.registerWithEmail(email, password, displayName);
    syncAccountStats();
    return u;
  });
  ipcMain.handle('auth:loginEmail', (_, email: string, password: string) => {
    const u = authService.loginWithEmail(email, password);
    syncAccountStats();
    return u;
  });
  ipcMain.handle('auth:sendCode', (_, email: string) => authService.sendEmailCode(email));
  ipcMain.handle('auth:verifyCode', (_, email: string, code: string, displayName?: string) => {
    const u = authService.verifyEmailCode(email, code, displayName);
    syncAccountStats();
    return u;
  });
  ipcMain.handle('auth:googleSignIn', async (_, mode: 'login' | 'register' = 'login') => {
    const u = await authService.signInWithGoogle(mode);
    syncAccountStats();
    return u;
  });
  ipcMain.handle('auth:getGoogleConfig', () => authService.getGoogleConfig());
  ipcMain.handle('auth:saveGoogleConfig', (_, clientId: string, clientSecret: string) =>
    authService.saveGoogleConfig(clientId, clientSecret)
  );
  ipcMain.handle(
    'auth:updateProfile',
    (
      _,
      payload: {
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
      }
    ) => {
      const patch: any = {};
      if (payload.displayName !== undefined) patch.displayName = payload.displayName;
      if (payload.username !== undefined) patch.username = payload.username;
      if (payload.bio !== undefined) patch.bio = payload.bio;
      if (payload.statusText !== undefined) patch.statusText = payload.statusText;
      if (payload.badge !== undefined) patch.badge = payload.badge;
      if (payload.accentColor !== undefined) patch.accentColor = payload.accentColor;
      if (payload.avatarUrl !== undefined) patch.avatarUrl = payload.avatarUrl;
      if (payload.bannerUrl !== undefined) patch.bannerUrl = payload.bannerUrl;
      if (payload.backgroundUrl !== undefined) patch.backgroundUrl = payload.backgroundUrl;
      if (isAllowedImageFile(payload.avatarFilePath)) {
        patch.avatarUrl = library.saveCustomCover('user_avatar', payload.avatarFilePath!);
      }
      if (isAllowedImageFile(payload.bannerFilePath)) {
        patch.bannerUrl = library.saveCustomCover('user_banner', payload.bannerFilePath!);
      }
      if (isAllowedImageFile(payload.backgroundFilePath)) {
        patch.backgroundUrl = library.saveCustomCover('user_bg', payload.backgroundFilePath!);
      }
      return authService.updateProfile(patch);
    }
  );
  const getFallbackSecretKey = (): Buffer => {
    const keyPath = path.join(app.getPath('userData'), '.norzify-secret.key');
    try {
      if (fs.existsSync(keyPath)) {
        const raw = fs.readFileSync(keyPath);
        if (raw.length === 32) return raw;
      }
      const generated = crypto.randomBytes(32);
      fs.writeFileSync(keyPath, generated, { mode: 0o600 });
      return generated;
    } catch {
      return crypto.createHash('sha256').update(`${app.getPath('userData')}::norzify-fallback-kdf`).digest();
    }
  };

  ipcMain.handle('auth:logout', () => authService.logout());
  ipcMain.handle('auth:encryptSecret', (_, plaintext: string) => {
    try {
      if (typeof plaintext !== 'string' || !plaintext || plaintext.length > 16384) return '';
      if (safeStorage.isEncryptionAvailable()) {
        return `dpapi:${safeStorage.encryptString(plaintext).toString('base64')}`;
      }
      const key = getFallbackSecretKey();
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
      const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
      const tag = cipher.getAuthTag();
      return `aesgcm:${Buffer.concat([iv, tag, enc]).toString('base64')}`;
    } catch {
      return '';
    }
  });
  ipcMain.handle('auth:decryptSecret', (_, ciphertext: string) => {
    try {
      if (typeof ciphertext !== 'string' || !ciphertext) return '';
      if (ciphertext.startsWith('dpapi:')) {
        if (!safeStorage.isEncryptionAvailable()) return '';
        const buf = Buffer.from(ciphertext.slice('dpapi:'.length), 'base64');
        return safeStorage.decryptString(buf);
      }
      if (ciphertext.startsWith('aesgcm:')) {
        const raw = Buffer.from(ciphertext.slice('aesgcm:'.length), 'base64');
        if (raw.length < 29) return '';
        const iv = raw.subarray(0, 12);
        const tag = raw.subarray(12, 28);
        const enc = raw.subarray(28);
        const decipher = crypto.createDecipheriv('aes-256-gcm', getFallbackSecretKey(), iv);
        decipher.setAuthTag(tag);
        return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
      }
      return ciphertext;
    } catch {
      return '';
    }
  });

  // ==================== DISCORD RICH PRESENCE ====================
  ipcMain.handle('discord:status', () => discordRpc.getStatus());
  ipcMain.handle('discord:setConfig', (_, enabled: boolean, clientId?: string) =>
    discordRpc.setConfig(enabled, clientId)
  );
  ipcMain.on('discord:update', (_, payload: DiscordPresencePayload) => {
    discordRpc.updateActivity(payload);
  });

  ipcMain.handle(
    'track:updateTags',
    (_, trackId: string, payload: { title: string; artist: string; album: string; coverFilePath?: string | null }) => {
      let coverUrl: string | null = null;
      if (payload.coverFilePath && fs.existsSync(payload.coverFilePath)) {
        coverUrl = library.saveCustomCover(trackId, payload.coverFilePath);
      }
      const updated = db.updateTrackMetadata(trackId, {
        title: payload.title,
        artist: payload.artist,
        album: payload.album,
        coverUrl
      });
      mainWindow?.webContents.send('library:updated');
      return updated;
    }
  );

  ipcMain.handle('playlist:list', (_, accountId?: string) => db.getPlaylists(accountId || 'guest'));
  ipcMain.handle(
    'playlist:create',
    (_, name: string, description: string, coverFilePath?: string | null, accountId?: string) => {
      const id = `pl_${crypto.randomBytes(6).toString('hex')}`;
      const coverUrl =
        coverFilePath && /^https?:\/\//i.test(coverFilePath)
          ? coverFilePath
          : coverFilePath && fs.existsSync(coverFilePath)
            ? library.saveCustomCover(id, coverFilePath)
            : null;
      return db.createPlaylist(id, name, description, coverUrl, accountId || 'guest');
    }
  );
  ipcMain.handle('playlist:update', (_, id: string, name: string, description: string, coverFilePath?: string | null) => {
    const coverUrl =
      coverFilePath && /^https?:\/\//i.test(coverFilePath)
        ? coverFilePath
        : coverFilePath && fs.existsSync(coverFilePath)
          ? library.saveCustomCover(id, coverFilePath)
          : null;
    db.updatePlaylist(id, name, description, coverUrl);
  });
  ipcMain.handle('playlist:delete', (_, id: string) => db.deletePlaylist(id));
  ipcMain.handle('playlist:clearGuest', () => db.clearGuestPlaylists());
  ipcMain.handle('playlist:replaceAccount', (_, accountId: string, cloudPlaylists: any[]) => {
    db.replaceAccountPlaylists(accountId, cloudPlaylists);
  });
  ipcMain.handle('playlist:claimLegacy', (_, accountId: string) => db.claimLegacyPlaylists(accountId));
  ipcMain.handle('cloud:replaceLikes', (_, tracks: DbTrack[]) => {
    db.replaceLikedTracks(tracks || []);
  });
  ipcMain.handle('cloud:getHistory', (_, limit?: number) => db.getHistoryWithTimestamps(limit || 150));
  ipcMain.handle('cloud:replaceHistory', (_, entries: Array<{ track: DbTrack; playedAt: number }>) => {
    db.replaceHistory(entries || []);
  });
  ipcMain.handle('cloud:getDislikes', () => db.getAllDislikes());
  ipcMain.handle('cloud:replaceDislikes', (_, items: any[]) => {
    db.replaceDislikes(items || []);
  });
  ipcMain.handle('cloud:clearLocalAccountState', () => {
    db.clearAccountLocalState();
  });
  ipcMain.handle('playlist:tracks', (_, playlistId: string) => db.getPlaylistTracks(playlistId));
  ipcMain.handle('playlist:addTrack', (_, playlistId: string, track: DbTrack) => {
    db.upsertTrack(track);
    db.addTrackToPlaylist(playlistId, track.id);
  });
  ipcMain.handle('playlist:removeTrack', (_, playlistId: string, trackId: string) =>
    db.removeTrackFromPlaylist(playlistId, trackId)
  );
  ipcMain.handle('playlist:reorder', (_, playlistId: string, orderedTrackIds: string[]) =>
    db.reorderPlaylistTracks(playlistId, orderedTrackIds)
  );

  ipcMain.handle('eq:list', () => db.getEqPresets());
  ipcMain.handle('eq:save', (_, name: string, bands: number[]) => {
    const id = `eq_${crypto.randomBytes(4).toString('hex')}`;
    return db.saveEqPreset(id, name, bands);
  });
  ipcMain.handle('eq:delete', (_, id: string) => db.deleteEqPreset(id));

  ipcMain.handle('updater:info', () => getAppVersionInfo());
  ipcMain.handle('updater:check', () => checkForAppUpdates());
  ipcMain.handle('updater:install', async (_, downloadUrl: string) => {
    await downloadAndInstallUpdate(
      downloadUrl,
      (ev) => mainWindow?.webContents.send('updater:progress', ev),
      () => {
        isQuitting = true;
      }
    );
  });

  ipcMain.on('notify:track', (_, title: string, artist: string) => {
    if (Notification.isSupported() && mainWindow && !mainWindow.isFocused()) {
      new Notification({ title, body: artist, silent: true }).show();
    }
  });

  ipcMain.handle('system:getAutoLaunch', () => readAutoLaunchPref(app.getPath('userData')));
  ipcMain.handle('system:setAutoLaunch', (_, enabled: boolean) =>
    applyAutoLaunch(app.getPath('userData'), Boolean(enabled))
  );

  ipcMain.handle('proxy:getConfig', () => proxyService.getConfig());
  ipcMain.handle('proxy:setConfig', async (_, patch: Partial<ProxyConfig>) => {
    const cfg = await proxyService.setConfig(patch || {});
    audioServer?.trimCaches(true);
    return cfg;
  });
  ipcMain.handle('proxy:autoDetect', () => proxyService.autoDetect());
  ipcMain.handle('proxy:test', (_, override?: Partial<ProxyConfig>) => proxyService.testConnection(override));
  ipcMain.handle('proxy:getIpInfo', (_, override?: Partial<ProxyConfig>) => proxyService.getIpInfo(override));
}

app.whenReady().then(async () => {
  const silentIdx = process.argv.indexOf('--silent-update');
  if (silentIdx !== -1 && process.argv[silentIdx + 1]) {
    await runSilentUpdate(process.argv[silentIdx + 1]);
    isQuitting = true;
    app.quit();
    return;
  }

  if (isInstallerMode) {
    registerInstallerHandlers();
    createInstallerWindow();
    return;
  }

  const userDataDir = app.getPath('userData');
  proxyService = new ProxyService(userDataDir);
  await proxyService.applyToElectronSession();
  db = new NorziDatabase(userDataDir);
  audioServer = new LocalAudioServer();
  audioServer.setProxyService(proxyService);
  audioServer.allowRootDir(userDataDir);
  try {
    audioServer.allowRootDir(app.getPath('music'));
  } catch {
    // ignore if music dir unavailable
  }

  // Initialize DB and local audio server in parallel for fastest possible startup
  await Promise.all([db.init(), audioServer.start()]);

  ytdlp = new YtDlpService(userDataDir);
  ytdlp.setProxyService(proxyService);
  soundcloud = new SoundCloudService();
  soundcloud.setProxyService(proxyService);
  audioServer.setOnStreamInvalidated((sourceUrl) => {
    soundcloud.invalidateStream(sourceUrl);
    ytdlp.invalidateStream(sourceUrl);
  });
  waveService = new WaveService(db, soundcloud, ytdlp, userDataDir);
  authService = new AuthService(userDataDir);
  discordRpc = new DiscordRpcService(userDataDir);
  lyricsService = new LyricsService();
  spotifyImport = new SpotifyImportService(db, soundcloud, ytdlp);
  library = new LibraryService(db, audioServer, userDataDir, () => {
    mainWindow?.webContents.send('library:updated');
  });

  registerIpcHandlers();
  createWindow();

  // Defer non-critical background services until after the window is created and painting
  setImmediate(() => {
    setupTray();
    applyAutoLaunch(userDataDir, readAutoLaunchPref(userDataDir));
    soundcloud.warmup();
    discordRpc.connect().catch(() => {});
    library.initWatchers().catch(() => {});
  });
});

let quitCleanupDone = false;

app.on('before-quit', (e) => {
  if (quitCleanupDone || !mainWindow || mainWindow.isDestroyed()) return;
  quitCleanupDone = true;
  e.preventDefault();
  Promise.race([
    mainWindow.webContents.executeJavaScript(
      'typeof window.__norziPrepareQuit === "function" ? window.__norziPrepareQuit() : Promise.resolve()'
    ),
    new Promise((r) => setTimeout(r, 900))
  ])
    .catch(() => {})
    .finally(() => {
      isQuitting = true;
      app.quit();
    });
});

app.on('will-quit', () => {
  if (autoCacheOnExit) {
    try {
      db?.clearSearchCache();
    } catch {
      // ignore
    }
  }
  try {
    db?.flush();
  } catch {
    // ignore
  }
  if (miniWidgetWindow && !miniWidgetWindow.isDestroyed()) {
    miniWidgetWindow.close();
    miniWidgetWindow = null;
  }
  if (trayPopupWindow && !trayPopupWindow.isDestroyed()) {
    trayPopupWindow.destroy();
    trayPopupWindow = null;
  }
  globalShortcut.unregisterAll();
  discordRpc?.disconnect();
  library?.dispose();
  audioServer?.stop();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
  else mainWindow?.show();
});
