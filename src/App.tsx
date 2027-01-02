import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { usePlayerStore } from './store/usePlayerStore';
import {
  getSolidThemePalette,
  getThemeBloomColor,
  isBrandTheme,
  isCoverDrivenTheme,
  isLightThemeId,
  isMinimalTheme,
  isNoBloomTheme
} from './utils/themeColors';
import { AnimatedBackground } from './components/AnimatedBackground';
import { CosmicParticlesBackdrop } from './components/CosmicParticlesBackdrop';
import { SplashScreen } from './components/SplashScreen';
import { TitleBar } from './components/TitleBar';
import { Sidebar } from './components/Sidebar';
import { PlayerBar } from './components/PlayerBar';
import { HomeView } from './components/Views/HomeView';
import { QueueDrawer } from './components/Modals/QueueDrawer';
import { LyricsDrawer } from './components/Modals/LyricsDrawer';
import { UpdateBanner } from './components/UpdateBanner';
import { addCloudRoomTimeTogether } from './services/cloudService';
import { keyboardEventToCombo } from './utils/hotkeys';

// Lazy-load secondary views, heavy 3D/profile views, modals & mini-widget to cut startup RAM
const SearchView = lazy(() => import('./components/Views/SearchView').then((m) => ({ default: m.SearchView })));
const TasteMapView = lazy(() => import('./components/Views/TasteMapView').then((m) => ({ default: m.TasteMapView })));
const LibraryView = lazy(() => import('./components/Views/LibraryView').then((m) => ({ default: m.LibraryView })));
const OfflineVaultView = lazy(() => import('./components/Views/OfflineVaultView').then((m) => ({ default: m.OfflineVaultView })));
const PlaylistView = lazy(() => import('./components/Views/PlaylistView').then((m) => ({ default: m.PlaylistView })));
const PlaylistsHubView = lazy(() => import('./components/Views/PlaylistsHubView').then((m) => ({ default: m.PlaylistsHubView })));
const StatsView = lazy(() => import('./components/Views/StatsView').then((m) => ({ default: m.StatsView })));
const SettingsView = lazy(() => import('./components/Views/SettingsView').then((m) => ({ default: m.SettingsView })));
const ArtistView = lazy(() => import('./components/Views/ArtistView').then((m) => ({ default: m.ArtistView })));
const ProfileView = lazy(() => import('./components/Views/ProfileView').then((m) => ({ default: m.ProfileView })));
const FriendsView = lazy(() => import('./components/Views/FriendsView').then((m) => ({ default: m.FriendsView })));
const FriendProfileView = lazy(() => import('./components/Views/FriendProfileView').then((m) => ({ default: m.FriendProfileView })));
const DiscoverView = lazy(() => import('./components/Views/DiscoverView').then((m) => ({ default: m.DiscoverView })));
const EqualizerModal = lazy(() => import('./components/Modals/EqualizerModal').then((m) => ({ default: m.EqualizerModal })));
const TagEditorModal = lazy(() => import('./components/Modals/TagEditorModal').then((m) => ({ default: m.TagEditorModal })));
const PlaylistModal = lazy(() => import('./components/Modals/PlaylistModal').then((m) => ({ default: m.PlaylistModal })));
const SpotifyImportModal = lazy(() => import('./components/Modals/SpotifyImportModal').then((m) => ({ default: m.SpotifyImportModal })));
const AuthModal = lazy(() => import('./components/Modals/AuthModal').then((m) => ({ default: m.AuthModal })));
const CommandPaletteModal = lazy(() => import('./components/Modals/CommandPaletteModal').then((m) => ({ default: m.CommandPaletteModal })));
const ImmersiveMode = lazy(() => import('./components/ImmersiveMode').then((m) => ({ default: m.ImmersiveMode })));
const AmbientScreensaver = lazy(() => import('./components/AmbientScreensaver').then((m) => ({ default: m.AmbientScreensaver })));
const LuffyEasterEgg = lazy(() => import('./components/LuffyEasterEgg').then((m) => ({ default: m.LuffyEasterEgg })));
const MiniWidgetView = lazy(() => import('./components/MiniWidgetView').then((m) => ({ default: m.MiniWidgetView })));
const TrayPopupView = lazy(() => import('./components/TrayPopupView').then((m) => ({ default: m.TrayPopupView })));

class ViewErrorBoundary extends React.Component<
  { viewKey: string; children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { viewKey: string; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(err: any) {
    return { hasError: true, message: String(err?.message || 'Ошибка отображения вкладки') };
  }
  componentDidUpdate(prevProps: { viewKey: string }) {
    if (prevProps.viewKey !== this.props.viewKey && this.state.hasError) {
      this.setState({ hasError: false, message: '' });
    }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="h-full flex flex-col items-center justify-center gap-3 p-8 text-center">
          <p className="text-sm font-semibold text-white">Не удалось отобразить страницу</p>
          <p className="text-xs text-zinc-400 max-w-md">{this.state.message}</p>
          <button
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="px-4 py-2 rounded-xl bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors"
          >
            Обновить вкладку
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

// Module-level transform template so re-renders on setting changes NEVER re-trigger stage transform jitter
const stageTransformTemplate = ({ x, scale }: { x?: string | number; scale?: string | number }) => {
  const zeroX = x === 0 || x === '0px' || x === '0';
  const unitScale = scale === undefined || Number(scale) === 1;
  if (zeroX && unitScale) return 'none';
  return `translate3d(${typeof x === 'number' ? `${x}px` : x || '0px'}, 0px, 0px) scale(${scale ?? 1})`;
};

export const App: React.FC = () => {
  if (typeof window !== 'undefined' && window.location.hash === '#mini-widget') {
    document.getElementById('boot-splash')?.remove();
    return (
      <Suspense fallback={null}>
        <MiniWidgetView />
      </Suspense>
    );
  }
  if (typeof window !== 'undefined' && window.location.hash === '#tray-popup') {
    document.getElementById('boot-splash')?.remove();
    return (
      <Suspense fallback={null}>
        <TrayPopupView />
      </Suspense>
    );
  }

  // Granular Zustand selectors so App NEVER re-renders on 4x/sec currentTime/buffered ticks!
  const appReady = usePlayerStore((s) => s.appReady);
  const activeView = usePlayerStore((s) => s.activeView);
  const settingsFocus = usePlayerStore((s) => s.settingsFocus);
  const activePlaylistId = usePlayerStore((s) => s.activePlaylistId);
  const activeFriendId = usePlayerStore((s) => s.activeFriendId);
  const activeArtistName = usePlayerStore((s) => s.activeArtistProfile?.name);
  const activeRoomId = usePlayerStore((s) => s.activeRoom?.id);
  const roomParticipants = usePlayerStore((s) => s.roomParticipants);
  const userId = usePlayerStore((s) => s.user?.id);
  const currentTrackId = usePlayerStore((s) => s.currentTrack?.id);
  const hasCurrentTrack = Boolean(currentTrackId);
  const coverBloomColor = usePlayerStore((s) => s.coverBloomColor);
  const coverPalette = usePlayerStore((s) => s.coverPalette);
  const sidebarWidth = usePlayerStore((s) => s.sidebarWidth);
  const sidebarCollapsed = usePlayerStore((s) => s.sidebarCollapsed);
  const settings = usePlayerStore((s) => s.settings);
  const toastMessage = usePlayerStore((s) => s.toastMessage);
  const initApp = usePlayerStore((s) => s.initApp);
  const setOnline = usePlayerStore((s) => s.setOnline);
  const importDroppedFiles = usePlayerStore((s) => s.importDroppedFiles);
  const setActiveView = usePlayerStore((s) => s.setActiveView);

  // Free Blink decoded image cache when hidden to tray or leaving image-heavy views
  const prevViewRef = useRef(activeView);
  useEffect(() => {
    const prev = prevViewRef.current;
    prevViewRef.current = activeView;
    const heavy = new Set(['search', 'artist', 'friends', 'friend-profile', 'profile', 'discover']);
    if (prev !== activeView && heavy.has(prev)) {
      const t = window.setTimeout(() => window.norzi?.clearRendererCache?.(), 350);
      return () => window.clearTimeout(t);
    }
  }, [activeView]);

  useEffect(() => {
    const unsubTrim = window.norzi?.onTrimMemory?.(() => {
      if (document.hidden) {
        window.norzi?.clearRendererCache?.();
      }
    });
    const wakeUi = () => {
      // Force compositor layer repaint & wake background RAF loops after Windows minimize/restore
      window.dispatchEvent(new Event('norzify:wake-canvases'));
      const root = document.documentElement;
      root.style.opacity = '0.9999';
      window.requestAnimationFrame(() => {
        root.style.opacity = '';
      });
    };
    const unsubRestored = window.norzi?.onWindowRestored?.(wakeUi);
    const onVis = () => {
      if (!document.hidden) wakeUi();
    };
    window.addEventListener('focus', wakeUi);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      unsubTrim?.();
      unsubRestored?.();
      window.removeEventListener('focus', wakeUi);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  const lastNonSettingsViewRef = useRef<typeof activeView>('home');
  if (activeView !== 'settings') {
    lastNonSettingsViewRef.current = activeView;
  }
  const isSettingsModalOpen = activeView === 'settings';
  const renderedMainView = isSettingsModalOpen ? lastNonSettingsViewRef.current : activeView;
  const activeFocus = isSettingsModalOpen ? settingsFocus : 'none';
  const effectiveMainView = activeFocus === 'wave' ? 'home' : renderedMainView;

  // Responsive width for the slide-out left Settings drawer so the live app always peeks ~36-42% on the right
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window === 'undefined' ? 1440 : window.innerWidth
  );
  const drawerWidth = Math.round(Math.max(520, Math.min(820, viewportWidth * 0.60)));

  useEffect(() => {
    const onResize = () => {
      setViewportWidth(window.innerWidth);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const closeSettingsDrawer = () => {
    const target = lastNonSettingsViewRef.current || 'home';
    setActiveView(target, target === 'playlist' ? activePlaylistId : null);
  };

  // Sync Mini-Widget state is handled by the single store-subscribed effect below

  useEffect(() => {
    window.norzi?.setAutoCacheOnExit?.(settings.autoCacheOnExit ?? true);
  }, [settings.autoCacheOnExit]);

  useEffect(() => {
    window.norzi?.setGameMode?.(Boolean(settings.gameMode));
  }, [settings.gameMode]);

  // Play soft, modern spatial chime when a new participant joins the room
  const prevRoomIdsRef = useRef<Set<string>>(new Set());
  const roomSoundInitRef = useRef<string | null>(null);
  useEffect(() => {
    if (!activeRoomId) {
      prevRoomIdsRef.current = new Set();
      roomSoundInitRef.current = null;
      return;
    }
    const currentIds = new Set((roomParticipants || []).map((p) => p.id).filter(Boolean));
    if (roomSoundInitRef.current !== activeRoomId) {
      roomSoundInitRef.current = activeRoomId;
      prevRoomIdsRef.current = currentIds;
      return;
    }
    let hasNewGuest = false;
    for (const id of currentIds) {
      if (id !== userId && !prevRoomIdsRef.current.has(id)) {
        hasNewGuest = true;
        break;
      }
    }
    prevRoomIdsRef.current = currentIds;

    if (hasNewGuest && settings.notifications !== false) {
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const now = ctx.currentTime;
          const filter = ctx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(1450, now);
          filter.connect(ctx.destination);

          const playTone = (freq: number, delay: number, peak: number, dur: number) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, now + delay);
            gain.gain.setValueAtTime(0.0001, now + delay);
            gain.gain.linearRampToValueAtTime(peak, now + delay + 0.045);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
            osc.connect(gain);
            gain.connect(filter);
            osc.start(now + delay);
            osc.stop(now + delay + dur + 0.05);
          };

          // Warm organic harmonic chime (Fmaj9 feel)
          playTone(523.25, 0, 0.055, 0.55);     // C5
          playTone(659.25, 0.09, 0.05, 0.65);   // E5
          playTone(783.99, 0.17, 0.04, 0.85);   // G5
          setTimeout(() => ctx.close().catch(() => {}), 1400);
        }
      } catch {
        // ignore audio context errors
      }
    }
  }, [activeRoomId, roomParticipants, userId, settings.notifications]);

  // Track time spent together with friends in Listen Together rooms (every 30s -> Cloud)
  useEffect(() => {
    if (!activeRoomId || !userId) return;
    const iv = setInterval(() => {
      const st = usePlayerStore.getState();
      if (!st.activeRoom?.id || !st.user?.id) return;
      const otherIds = (st.roomParticipants || [])
        .map((p) => p.id)
        .filter((id) => id && id !== st.user?.id);
      if (otherIds.length > 0) {
        addCloudRoomTimeTogether(otherIds, 30).catch(() => {});
      }
    }, 30000);
    return () => clearInterval(iv);
  }, [activeRoomId, userId]);

  const [minSplashDone, setMinSplashDone] = useState(false);

  // Seamlessly remove inline HTML #boot-splash once React SplashScreen is mounted
  useEffect(() => {
    const htmlSplash = document.getElementById('boot-splash');
    if (htmlSplash) htmlSplash.remove();
    const minMs = settings.animSpeed === 'off' ? 450 : 2450;
    const t = setTimeout(() => setMinSplashDone(true), minMs);
    return () => clearTimeout(t);
  }, []);

  const showSplash = !appReady || !minSplashDone;

  useEffect(() => {
    const html = document.documentElement;
    html.setAttribute('data-theme', settings.theme);
    html.setAttribute('data-font', settings.fontFamily || 'montserrat');
    html.setAttribute('data-radius', settings.borderRadius || 'normal');
    html.setAttribute('data-blur', settings.glassBlur || 'medium');
    html.setAttribute('data-anim', settings.animSpeed || 'normal');
    html.setAttribute('data-density', settings.trackDensity || 'comfortable');
    const isMinimal = isMinimalTheme(settings.theme);
    const isBrand = isBrandTheme(settings.theme);
    const noBloom = isNoBloomTheme(settings.theme);
    html.setAttribute('data-minimal', isMinimal ? 'true' : 'false');
    html.setAttribute('data-brand-theme', isBrand ? 'true' : 'false');
    html.setAttribute('data-no-bloom', noBloom ? 'true' : 'false');
    html.setAttribute('data-3d-tilt', !noBloom && (settings.enable3dTilt ?? true) ? 'true' : 'false');
    html.setAttribute('data-game-mode', settings.gameMode ? 'true' : 'false');
    html.removeAttribute('data-liquid-glass');
    html.style.removeProperty('--accent-glow');
    if (settings.theme === 'custom') {
      const ct = settings.customTheme;
      html.style.setProperty('--custom-bloom', ct?.bloomColor || '#8B5CF6');
      html.style.setProperty('--custom-surface-opacity', String(ct?.surfaceOpacity ?? 0.65));
    } else {
      html.style.removeProperty('--custom-bloom');
      html.style.removeProperty('--custom-surface-opacity');
    }
    if (!isCoverDrivenTheme(settings.theme)) {
      const tb = getThemeBloomColor(settings.theme, settings.customTheme);
      if (tb && usePlayerStore.getState().coverBloomColor !== tb) {
        usePlayerStore.setState({ coverBloomColor: tb });
      }
    }
    const basePx = settings.fontSize === 'sm' ? '14.5px' : settings.fontSize === 'lg' ? '17px' : '16px';
    html.style.fontSize = basePx;
  }, [
    settings.theme,
    settings.fontFamily,
    settings.borderRadius,
    settings.glassBlur,
    settings.animSpeed,
    settings.trackDensity,
    settings.fontSize,
    settings.enable3dTilt,
    settings.customTheme
  ]);

  // Dedicated zoom effect so changing theme/font/blur/bloom NEVER triggers Electron zoom relayout!
  useEffect(() => {
    window.norzi?.setZoom(settings.uiScale);
  }, [settings.uiScale]);

  // Global zero-lag 3D Tilt + 1px cursor-lit border engine for all panels, buttons & track rows
  // Tracks parent panel and child button/row independently so hovering a button inside a panel NEVER resets the panel's 3D tilt!
  useEffect(() => {
    const enabled = !isNoBloomTheme(settings.theme) && (settings.enable3dTilt ?? true);
    if (!enabled) return;

    let activePanelEl: HTMLElement | null = null;
    let activePanelRect: DOMRect | null = null;
    let activeItemEl: HTMLElement | null = null;
    let activeItemRect: DOMRect | null = null;

    const PANEL_SELECTOR =
      '[data-tilt-panel="true"]:not([data-no-3d="true"]), .mono-surface:not([data-no-3d="true"]):not([data-tilt-card="true"]):not(button):not(input):not(textarea)';
    const ITEM_SELECTOR = 'button:not([data-no-3d="true"]), [data-track-row="true"]';

    const leaveTimers = new WeakMap<HTMLElement, number>();

    const clearEl = (el: HTMLElement | null) => {
      if (!el) return;
      const prevTimer = leaveTimers.get(el);
      if (prevTimer) window.clearTimeout(prevTimer);
      el.removeAttribute('data-t3d-active');
      el.setAttribute('data-t3d-leaving', 'true');
      el.style.setProperty('--t3d-rx', '0deg');
      el.style.setProperty('--t3d-ry', '0deg');
      const t = window.setTimeout(() => {
        if (!el.hasAttribute('data-t3d-active')) {
          el.removeAttribute('data-t3d-leaving');
          el.removeAttribute('data-t3d-static');
          el.style.removeProperty('--t3d-x');
          el.style.removeProperty('--t3d-y');
          el.style.removeProperty('--t3d-rx');
          el.style.removeProperty('--t3d-ry');
        }
        leaveTimers.delete(el);
      }, 560);
      leaveTimers.set(el, t);
    };

    const clearPanel = () => {
      clearEl(activePanelEl);
      activePanelEl = null;
      activePanelRect = null;
    };

    const clearItem = () => {
      clearEl(activeItemEl);
      activeItemEl = null;
      activeItemRect = null;
    };

    const clearAll = () => {
      clearItem();
      clearPanel();
    };

    const isInsideRect = (x: number, y: number, r: DOMRect, pad = 2) =>
      x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;

    const applyTilt = (el: HTMLElement, rect: DOMRect, clientX: number, clientY: number, kind: 'panel' | 'item') => {
      const px = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const py = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
      let maxX = 6.5;
      let maxY = 7.5;
      if (kind === 'item') {
        if (el.hasAttribute('data-track-row')) {
          maxX = 1.6;
          maxY = 1.2;
        }
      } else {
        if (rect.width > 540 || rect.height > 320 || el.hasAttribute('data-glow-only')) {
          // Large panels (Search results, Settings, Stats lists): disable 3D deformation, keep edge border glow!
          maxX = 0;
          maxY = 0;
        } else if (rect.width > 280) {
          maxX = 3.2;
          maxY = 3.6;
        } else {
          maxX = 5.0;
          maxY = 5.4;
        }
      }
      const rx = ((0.5 - py) * maxX).toFixed(2);
      const ry = ((px - 0.5) * maxY).toFixed(2);

      const prevTimer = leaveTimers.get(el);
      if (prevTimer) {
        window.clearTimeout(prevTimer);
        leaveTimers.delete(el);
      }
      el.removeAttribute('data-t3d-leaving');
      el.setAttribute('data-t3d-active', 'true');
      el.style.setProperty('--t3d-x', `${(px * 100).toFixed(1)}%`);
      el.style.setProperty('--t3d-y', `${(py * 100).toFixed(1)}%`);
      el.style.setProperty('--t3d-rx', `${rx}deg`);
      el.style.setProperty('--t3d-ry', `${ry}deg`);
    };

    let tiltRaf = 0;
    let lastEvent: PointerEvent | null = null;
    const onPointerMove = (e: PointerEvent) => {
      lastEvent = e;
      if (tiltRaf) return;
      tiltRaf = requestAnimationFrame(() => {
        tiltRaf = 0;
        const ev = lastEvent;
        if (!ev) return;
        processPointerMove(ev);
      });
    };

    const processPointerMove = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) {
        clearAll();
        return;
      }

      // 1. Update Panel layer (stays active even while hovering buttons inside it!)
      const rawPanel = target.closest(PANEL_SELECTOR) as HTMLElement | null;
      const validPanel =
        rawPanel && !rawPanel.closest('[data-no-3d="true"]') && !rawPanel.closest('[data-tilt-card="true"]')
          ? rawPanel
          : null;

      if (activePanelEl && activePanelRect) {
        if (!activePanelEl.isConnected) {
          clearPanel();
        } else if (
          isInsideRect(e.clientX, e.clientY, activePanelRect, 2) &&
          (!validPanel || validPanel === activePanelEl || validPanel.contains(activePanelEl))
        ) {
          applyTilt(activePanelEl, activePanelRect, e.clientX, e.clientY, 'panel');
        } else if (validPanel && validPanel !== activePanelEl) {
          clearPanel();
          const rect = validPanel.getBoundingClientRect();
          if (rect.width >= 22 && rect.height >= 20) {
            if (window.getComputedStyle(validPanel).position === 'static') {
              validPanel.setAttribute('data-t3d-static', 'true');
            }
            activePanelEl = validPanel;
            activePanelRect = rect;
            applyTilt(activePanelEl, activePanelRect, e.clientX, e.clientY, 'panel');
          }
        } else {
          clearPanel();
        }
      } else if (validPanel) {
        const rect = validPanel.getBoundingClientRect();
        if (rect.width >= 22 && rect.height >= 20) {
          if (window.getComputedStyle(validPanel).position === 'static') {
            validPanel.setAttribute('data-t3d-static', 'true');
          }
          activePanelEl = validPanel;
          activePanelRect = rect;
          applyTilt(activePanelEl, activePanelRect, e.clientX, e.clientY, 'panel');
        }
      }

      // 2. Update Button / Track Row layer independently
      const rawItem = target.closest(ITEM_SELECTOR) as HTMLElement | null;
      const validItem = rawItem && !rawItem.closest('[data-no-3d="true"]') ? rawItem : null;

      if (activeItemEl && activeItemRect) {
        if (!activeItemEl.isConnected) {
          clearItem();
        } else if (
          isInsideRect(e.clientX, e.clientY, activeItemRect, 2) &&
          (!validItem || validItem === activeItemEl || validItem.contains(activeItemEl))
        ) {
          applyTilt(activeItemEl, activeItemRect, e.clientX, e.clientY, 'item');
          return;
        } else {
          clearItem();
        }
      }

      if (validItem && validItem !== activeItemEl) {
        const rect = validItem.getBoundingClientRect();
        if (rect.width >= 22 && rect.height >= 20) {
          if (window.getComputedStyle(validItem).position === 'static') {
            validItem.setAttribute('data-t3d-static', 'true');
          }
          activeItemEl = validItem;
          activeItemRect = rect;
          applyTilt(activeItemEl, activeItemRect, e.clientX, e.clientY, 'item');
        }
      }
    };

    document.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', clearAll, { passive: true });
    window.addEventListener('scroll', clearAll, { passive: true, capture: true });
    window.addEventListener('blur', clearAll);

    return () => {
      if (tiltRaf) cancelAnimationFrame(tiltRaf);
      clearAll();
      document.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', clearAll);
      window.removeEventListener('scroll', clearAll, true);
      window.removeEventListener('blur', clearAll);
    };
  }, [settings.enable3dTilt]);

  // Dynamic 3-second smooth Glow Theme color sync (falls back to pure OLED when no track is loaded)
  useEffect(() => {
    const root = document.documentElement.style;
    if (settings.theme === 'glow' && hasCurrentTrack && coverPalette) {
      const [r1, g1, b1] = coverPalette.primary;
      const [r2, g2, b2] = coverPalette.secondary;
      const dr1 = Math.round(r1 * 0.12);
      const dg1 = Math.round(g1 * 0.12);
      const db1 = Math.round(b1 * 0.12);
      const sr1 = Math.round(r1 * 0.22);
      const sg1 = Math.round(g1 * 0.22);
      const sb1 = Math.round(b1 * 0.22);
      const sr2 = Math.round(r2 * 0.16);
      const sg2 = Math.round(g2 * 0.16);
      const sb2 = Math.round(b2 * 0.16);

      root.setProperty('--glow-bg', `rgb(${dr1}, ${dg1}, ${db1})`);
      root.setProperty('--glow-sidebar-top', `rgba(${sr1}, ${sg1}, ${sb1}, 0.72)`);
      root.setProperty('--glow-sidebar-bot', `rgba(${sr2}, ${sg2}, ${sb2}, 0.80)`);
      root.setProperty('--glow-titlebar', `rgba(${sr1}, ${sg1}, ${sb1}, 0.70)`);
      root.setProperty('--glow-surface', `rgba(${sr1}, ${sg1}, ${sb1}, 0.48)`);
      root.setProperty('--glow-border', `rgba(${r1}, ${g1}, ${b1}, 0.28)`);
      root.setProperty('--glow-bar', `rgba(${sr2}, ${sg2}, ${sb2}, 0.76)`);
      root.setProperty('--glow-grid', `rgba(${r1}, ${g1}, ${b1}, 0.09)`);
      root.setProperty('--glow-bloom-a', `rgba(${r1}, ${g1}, ${b1}, 0.56)`);
      root.setProperty('--glow-bloom-b', `rgba(${r2}, ${g2}, ${b2}, 0.46)`);
      root.setProperty('--glow-accent', `rgba(${r1}, ${g1}, ${b1}, 0.62)`);
    } else {
      // Pure OLED black fallback when no track is active
      root.setProperty('--glow-bg', '#000000');
      root.setProperty('--glow-sidebar-top', 'rgba(7, 7, 10, 0.82)');
      root.setProperty('--glow-sidebar-bot', 'rgba(7, 7, 10, 0.86)');
      root.setProperty('--glow-titlebar', 'rgba(5, 5, 7, 0.82)');
      root.setProperty('--glow-surface', 'rgba(10, 10, 13, 0.72)');
      root.setProperty('--glow-border', 'rgba(255, 255, 255, 0.085)');
      root.setProperty('--glow-bar', 'rgba(6, 6, 8, 0.8)');
      root.setProperty('--glow-grid', 'rgba(255, 255, 255, 0.045)');
      root.setProperty('--glow-bloom-a', 'rgba(255, 255, 255, 0.11)');
      root.setProperty('--glow-bloom-b', 'rgba(212, 212, 216, 0.08)');
      root.setProperty('--glow-accent', 'rgba(255, 255, 255, 0.22)');
    }
  }, [settings.theme, currentTrackId, coverPalette]);

  useEffect(() => {
    initApp();

    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') {
        e.preventDefault();
        const s = usePlayerStore.getState();
        s.setCommandPaletteOpen(!s.commandPaletteOpen);
        return;
      }
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const combo = keyboardEventToCombo(e);
      if (!combo) return;

      const s = usePlayerStore.getState();
      const hk = s.hotkeys;
      const match = (action: keyof typeof hk) => hk[action] === combo;

      if (match('playPause')) { e.preventDefault(); s.togglePlay(); }
      else if (match('nextTrack')) { e.preventDefault(); s.nextTrack(false); }
      else if (match('prevTrack')) { e.preventDefault(); s.prevTrack(); }
      else if (match('seekForward')) { e.preventDefault(); s.seek(Math.min(s.duration || 0, s.currentTime + 10)); }
      else if (match('seekBackward')) { e.preventDefault(); s.seek(Math.max(0, s.currentTime - 10)); }
      else if (match('volumeUp')) { e.preventDefault(); s.setVolume(Math.min(1, s.volume + 0.08)); }
      else if (match('volumeDown')) { e.preventDefault(); s.setVolume(Math.max(0, s.volume - 0.08)); }
      else if (match('mute')) { e.preventDefault(); s.toggleMute(); }
      else if (match('toggleLike') && s.currentTrack) { e.preventDefault(); s.toggleLike(s.currentTrack); }
      else if (match('toggleShuffle')) { e.preventDefault(); s.toggleShuffle(); }
      else if (match('cycleRepeat')) { e.preventDefault(); s.cycleRepeat(); }
      else if (match('openSearch')) { e.preventDefault(); s.setActiveView('search'); }
      else if (match('toggleImmersive') && s.currentTrack) { e.preventDefault(); s.setImmersiveOpen(!s.immersiveOpen); }
      else if (match('toggleQueue')) { e.preventDefault(); s.setQueueDrawerOpen(!s.queueDrawerOpen); }
      else if (match('toggleEq')) { e.preventDefault(); s.setEqModalOpen(!s.eqModalOpen); }
      else if (match('startWave')) { e.preventDefault(); s.startWave(); }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  // Sync live player state to Always-on-Top Mini-Widget & handle Mini-Widget controls
  useEffect(() => {
    if (!window.norzi?.sendMiniWidgetState) return;
    let lastSent = 0;
    const pushState = (force = false) => {
      const now = Date.now();
      if (!force && now - lastSent < 250) return;
      lastSent = now;
      const s = usePlayerStore.getState();
      window.norzi?.sendMiniWidgetState({
        title: s.currentTrack?.title || 'Norzify',
        artist: s.currentTrack?.artist || 'Нет активного трека',
        coverUrl: s.currentTrack?.coverUrl || null,
        hasTrack: Boolean(s.currentTrack),
        isPlaying: s.isPlaying,
        bloomColor: s.coverBloomColor || 'rgb(148, 163, 255)',
        currentTime: s.currentTime || 0,
        duration: s.duration || s.currentTrack?.duration || 0,
        theme: s.settings.theme,
        noBloom: isNoBloomTheme(s.settings.theme),
        isLight: isLightThemeId(s.settings.theme)
      });
    };
    pushState(true);
    const unsubStore = usePlayerStore.subscribe((next, prev) => {
      const importantChange =
        next.currentTrack?.id !== prev.currentTrack?.id ||
        next.isPlaying !== prev.isPlaying ||
        next.coverBloomColor !== prev.coverBloomColor ||
        next.settings.theme !== prev.settings.theme;
      if (importantChange) {
        pushState(true);
      } else if (Math.abs((next.currentTime || 0) - (prev.currentTime || 0)) >= 0.8) {
        pushState(false);
      }
    });
    const unsubCmd = window.norzi.onMiniWidgetCommand?.((cmd: any) => {
      const s = usePlayerStore.getState();
      if (cmd === 'sync') pushState(true);
      else if (cmd === 'toggle') s.togglePlay();
      else if (cmd === 'next') s.nextTrack(false);
      else if (cmd === 'prev') s.prevTrack();
      else if (cmd === 'close') window.norzi?.closeMiniWidget?.();
      else if (typeof cmd === 'string' && cmd.startsWith('seek:')) {
        const sec = parseFloat(cmd.slice(5));
        if (Number.isFinite(sec) && sec >= 0) {
          s.seek(sec);
          pushState(true);
        }
      }
    });
    return () => {
      unsubStore();
      unsubCmd?.();
    };
  }, []);

  const handleGlobalDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    const paths = Array.from(e.dataTransfer.files)
      .map((f: any) => f.path as string)
      .filter(Boolean);
    if (paths.length > 0) {
      await importDroppedFiles(paths);
    }
  };

  const viewKey =
    effectiveMainView === 'playlist'
      ? `playlist_${activePlaylistId}`
      : effectiveMainView === 'artist'
        ? `artist_${activeArtistName || 'loading'}`
        : effectiveMainView === 'friend-profile'
          ? `friend_${activeFriendId || 'none'}`
          : effectiveMainView;

  const isLightStage = isLightThemeId(settings.theme);
  const stageBackdropBg = isNoBloomTheme(settings.theme)
    ? getSolidThemePalette(settings.theme).bg
    : isLightStage
      ? '#ECEFF4'
      : '#050507';

  const isEffectsFocus = activeFocus === 'effects';
  const isNavFocus = activeFocus === 'navigation';
  const isWaveFocus = activeFocus === 'wave';
  const isMiniPlayerFocus = activeFocus === 'miniplayer';
  const isFullscreenFocus = activeFocus === 'fullscreen';
  const showPlayerBarNow = hasCurrentTrack || isMiniPlayerFocus;
  const embeddedFullscreenWidth = Math.max(420, Math.round((viewportWidth - drawerWidth - 18) / 0.945));

  return (
    <div
      data-theme={settings.theme}
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleGlobalDrop}
      style={{ backgroundColor: isSettingsModalOpen ? stageBackdropBg : undefined }}
      className="h-screen w-screen flex flex-col overflow-hidden relative"
    >
      <SplashScreen visible={showSplash} />

      <div
        className={`shrink-0 z-50 transition-opacity duration-300 ${showSplash ? 'opacity-0' : 'opacity-100'}`}
      >
        <TitleBar />
      </div>

      {/* ==================== SPLIT STAGE: LEFT SLIDE-OUT SETTINGS + LIVE APP SHIFTED RIGHT ==================== */}
      <div className="relative flex-1 min-h-0 overflow-hidden">
        {/* Left Slide-Out Settings Panel (NEVER dimmed; stays open until user clicks X!) */}
        <Suspense fallback={null}>
          <AnimatePresence>
            {isSettingsModalOpen && (
              <motion.div
                key="settings-slide-drawer"
                initial={{ x: -drawerWidth - 28, opacity: 0.45 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: -drawerWidth - 28, opacity: 0.25 }}
                transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                style={{ width: drawerWidth }}
                className="absolute inset-y-0 left-0 z-30 h-full will-change-transform"
              >
                <SettingsView minimalModal onClose={closeSettingsDrawer} />
              </motion.div>
            )}
          </AnimatePresence>
        </Suspense>

        {/* Live Application Stage (ALL views + Sidebar + PlayerBar slide right smoothly & update in real time!) */}
        <motion.div
          data-live-app-stage={isSettingsModalOpen ? 'shifted' : 'normal'}
          data-settings-focus={activeFocus}
          animate={
            isSettingsModalOpen
              ? { x: drawerWidth + 16, scale: 0.945, borderRadius: 24 }
              : { x: 0, scale: 1, borderRadius: 0 }
          }
          transition={{ duration: 0.44, ease: [0.22, 1, 0.36, 1] }}
          transformTemplate={stageTransformTemplate}
          style={{
            transformOrigin: '0% 50%',
            backgroundColor: 'var(--bg-base)',
            boxShadow: isSettingsModalOpen
              ? isLightStage
                ? '-18px 0 60px rgba(0,0,0,0.14), 0 0 0 1px rgba(0,0,0,0.08)'
                : '-22px 0 80px rgba(0,0,0,0.78), 0 0 0 1px rgba(255,255,255,0.09)'
              : 'none'
          }}
          className="relative w-full h-full flex flex-col overflow-hidden z-20 will-change-transform"
        >
          {/* Hide global theme background on profiles so app theme never tints user/friend profiles */}
          {effectiveMainView !== 'profile' && effectiveMainView !== 'friend-profile' && <AnimatedBackground />}

          {/* Pure Background & Particles Showcase Layer during "Фон и эффекты" (stays 100% crisp while foreground UI fades!) */}
          <AnimatePresence>
            {isEffectsFocus && (
              <motion.div
                key="effects-particles-layer"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                className="pointer-events-none absolute inset-0 z-[5]"
              >
                <CosmicParticlesBackdrop starCount={115} dustCount={38} />
              </motion.div>
            )}
          </AnimatePresence>

          <div
            style={(() => {
              const st = settings.sidebarStyle || 'classic';
              const isTop = settings.sidebarPosition === 'top';
              const isRight = settings.sidebarPosition === 'right';
              const effW = isTop
                ? 0
                : st === 'zen-rail'
                  ? 84
                  : st === 'floating'
                    ? (sidebarCollapsed ? 76 : sidebarWidth) + 20
                    : sidebarCollapsed
                      ? 76
                      : sidebarWidth;
              return {
                '--sidebar-inset-left': !isTop && !isRight ? `${effW}px` : '0px',
                '--sidebar-inset-right': !isTop && isRight ? `${effW}px` : '0px'
              } as React.CSSProperties;
            })()}
            className={`flex-1 flex min-h-0 relative overflow-hidden ${
              settings.sidebarPosition === 'top' ? 'flex-col' : 'flex-row'
            }`}
          >
            {/* Sidebar Wrapper — zero splash/re-render jitter; bright on Навигация, smoothly dimmed on Волна/Мини-плеер, faded out on Фон */}
            <div
              style={{
                opacity: showSplash
                  ? 0
                  : isEffectsFocus
                    ? 0
                    : isWaveFocus || isMiniPlayerFocus
                      ? 0.14
                      : 1,
                pointerEvents: isEffectsFocus || isWaveFocus || isMiniPlayerFocus ? 'none' : undefined
              }}
              className={`transition-opacity duration-300 ${
                settings.sidebarPosition === 'top'
                  ? `w-full shrink-0 ${isNavFocus ? 'z-[35]' : 'z-20'}`
                  : `absolute top-0 bottom-0 ${isNavFocus ? 'z-[35]' : 'z-20'} ${
                      settings.sidebarPosition === 'right' ? 'right-0' : 'left-0'
                    }`
              }`}
            >
              <Sidebar />
            </div>

            <main
              style={{
                opacity: showSplash
                  ? 0
                  : isEffectsFocus
                    ? 0
                    : isNavFocus || isMiniPlayerFocus
                      ? 0.14
                      : 1,
                pointerEvents: isEffectsFocus || isNavFocus || isMiniPlayerFocus ? 'none' : undefined
              }}
              className="flex-1 w-full min-w-0 relative overflow-hidden flex flex-col z-10 transition-opacity duration-300"
            >
              <motion.div
                key={viewKey}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="relative z-10 flex-1 min-h-0 h-full"
              >
                <ViewErrorBoundary viewKey={viewKey}>
                  <Suspense fallback={null}>
                    {effectiveMainView === 'home' && <HomeView />}
                    {effectiveMainView === 'discover' && <DiscoverView />}
                    {effectiveMainView === 'search' && <SearchView />}
                    {effectiveMainView === 'taste-map' && <TasteMapView />}
                    {effectiveMainView === 'library' && <LibraryView />}
                    {effectiveMainView === 'offline' && <OfflineVaultView />}
                    {effectiveMainView === 'playlist' && <PlaylistView />}
                    {effectiveMainView === 'playlists-hub' && <PlaylistsHubView />}
                    {effectiveMainView === 'stats' && <StatsView />}
                    {effectiveMainView === 'settings' && <SettingsView />}
                    {effectiveMainView === 'artist' && <ArtistView />}
                    {effectiveMainView === 'profile' && <ProfileView />}
                    {effectiveMainView === 'friends' && <FriendsView />}
                    {effectiveMainView === 'friend-profile' && <FriendProfileView />}
                  </Suspense>
                </ViewErrorBoundary>
              </motion.div>
            </main>
          </div>

          {/* Bottom PlayerBar — bright on Мини-плеер, smoothly dimmed on Навигация/Волна, faded out on Фон */}
          <AnimatePresence>
            {showPlayerBarNow && (
              <motion.div
                key="player-bar-wrap"
                initial={{ y: 96, opacity: 0 }}
                animate={{
                  y: 0,
                  opacity: isEffectsFocus ? 0 : isNavFocus || isWaveFocus ? 0.14 : 1
                }}
                exit={{ y: 96, opacity: 0 }}
                transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                style={{
                  pointerEvents: isEffectsFocus || isNavFocus || isWaveFocus ? 'none' : undefined
                }}
                className={`shrink-0 ${isMiniPlayerFocus ? 'z-[35]' : 'z-20'}`}
              >
                <PlayerBar />
              </motion.div>
            )}
          </AnimatePresence>

          {/* Live Embedded Fullscreen Mode Preview centered perfectly inside the visible right stage */}
          <Suspense fallback={null}>
            {isFullscreenFocus && (
              <ImmersiveMode embeddedPreview previewWidth={embeddedFullscreenWidth} />
            )}
          </Suspense>
        </motion.div>
      </div>

      {/* Overlays, Drawers & Modals (outside shifted stage so they always span full window) */}
      <Suspense fallback={null}>
        <QueueDrawer />
        <LyricsDrawer />
        <EqualizerModal />
        <TagEditorModal />
        <PlaylistModal />
        <SpotifyImportModal />
        <AuthModal />
        <CommandPaletteModal />
        <UpdateBanner />
        <ImmersiveMode />
        <AmbientScreensaver />
        <LuffyEasterEgg />
      </Suspense>

      {/* Transparent Bloom Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            style={{
              backdropFilter: isNoBloomTheme(settings.theme) ? 'none' : 'blur(26px)',
              backgroundColor: isNoBloomTheme(settings.theme)
                ? getSolidThemePalette(settings.theme).modalCard
                : undefined,
              borderColor: isNoBloomTheme(settings.theme)
                ? getSolidThemePalette(settings.theme).border
                : undefined,
              boxShadow:
                isNoBloomTheme(settings.theme)
                  ? '0 10px 28px rgba(0,0,0,0.65)'
                  : `0 18px 50px rgba(0,0,0,0.72), 0 0 34px ${
                      coverBloomColor ? `${coverBloomColor}` : 'rgba(255,255,255,0.14)'
                    }`
            }}
            className={`fixed bottom-28 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-2xl text-white text-xs font-semibold overflow-hidden border ${
              isNoBloomTheme(settings.theme)
                ? ''
                : 'bg-black/55 border-white/[0.16]'
            }`}
          >
            {!isNoBloomTheme(settings.theme) && (
              <span
                aria-hidden="true"
                style={{
                  background: `radial-gradient(circle at 50% 50%, ${
                    coverBloomColor || 'rgba(255,255,255,0.28)'
                  } 0%, transparent 72%)`
                }}
                className="pointer-events-none absolute inset-0 opacity-35"
              />
            )}
            <span className="relative z-10">{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default App;
