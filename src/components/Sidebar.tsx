import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import {
  Home,
  Search,
  Library,
  HardDriveDownload,
  Plus,
  Orbit,
  PanelLeftClose,
  PanelLeftOpen,
  Music2,
  Heart,
  Wifi,
  WifiOff,
  Radio,
  BarChart3,
  Settings,
  ImagePlus,
  Pencil,
  Trash2,
  User,
  Users,
  Download,
  Compass,
  Share2,
  Lock,
  Sparkles,
  RefreshCw,
  ArrowLeftRight,
  Check
} from 'lucide-react';
import { usePlayerStore } from '../store/usePlayerStore';
import { NavView, Playlist } from '../types';
import { SharePlaylistModal } from './Modals/SharePlaylistModal';
import { AvatarFrameOverlay, decodeProfileFrames } from './ProfileFrames';
import { getSavedAccounts, removeSavedAccount, SavedAccountEntry } from '../services/cloudService';

export const Sidebar: React.FC = () => {
  const {
    activeView,
    activePlaylistId,
    setActiveView,
    sidebarWidth,
    setSidebarWidth,
    sidebarCollapsed,
    toggleSidebarCollapsed,
    playlists,
    sharedPlaylists,
    offlineTracks,
    isOnline,
    isWaveActive,
    settings,
    user,
    openPlaylistModal,
    openAuthModal,
    switchAccount,
    setSpotifyImportModalOpen,
    setPlaylistCover,
    deletePlaylist
  } = usePlayerStore();

  const dragging = useRef(false);
  const [plMenu, setPlMenu] = useState<{ pl: Playlist; x: number; y: number } | null>(null);
  const [shareTargetPl, setShareTargetPl] = useState<Playlist | null>(null);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [savedAccounts, setSavedAccounts] = useState<SavedAccountEntry[]>(() => getSavedAccounts());

  useEffect(() => {
    const syncSaved = () => setSavedAccounts(getSavedAccounts());
    syncSaved();
    window.addEventListener('norzify:saved-accounts-updated', syncSaved);
    return () => window.removeEventListener('norzify:saved-accounts-updated', syncSaved);
  }, [user?.id]);

  useEffect(() => {
    if (!switcherOpen) return;
    const close = () => setSwitcherOpen(false);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [switcherOpen]);
  const [updateInfo, setUpdateInfo] = useState<{
    available: boolean;
    latestVersion?: string;
    latestBuild?: number;
    downloadUrl?: string;
  } | null>(null);
  const [updatingApp, setUpdatingApp] = useState(false);
  const [updateProg, setUpdateProg] = useState<{ percent: number; stage: string } | null>(null);

  useEffect(() => {
    if (!window.norzi?.updaterCheck) return;
    const t = setTimeout(() => {
      window.norzi
        ?.updaterCheck()
        .then((res) => {
          if (res?.available && res.downloadUrl) setUpdateInfo(res);
        })
        .catch(() => {});
    }, 2500);
    const unsub = window.norzi.onUpdaterProgress?.((ev) => setUpdateProg(ev));
    return () => {
      clearTimeout(t);
      unsub?.();
    };
  }, []);

  const handleInstallAppUpdate = async () => {
    if (!updateInfo?.downloadUrl || !window.norzi?.updaterInstall || updatingApp) return;
    setUpdatingApp(true);
    try {
      await window.norzi.updaterInstall(updateInfo.downloadUrl);
    } catch {
      setUpdatingApp(false);
      setUpdateProg(null);
    }
  };

  useEffect(() => {
    if (!plMenu) return;
    const close = () => setPlMenu(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [plMenu]);

  const isRight = settings.sidebarPosition === 'right';
  const isTop = settings.sidebarPosition === 'top';

  const onMouseDownResize = (e: React.MouseEvent) => {
    e.preventDefault();
    dragging.current = true;
    const onMove = (ev: MouseEvent) => {
      if (dragging.current) {
        const nextW = isRight ? window.innerWidth - ev.clientX : ev.clientX;
        setSidebarWidth(nextW);
      }
    };
    const onUp = () => {
      dragging.current = false;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const rawNavItems: Array<{ id: NavView; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'home', label: 'Главная', icon: <Home className="w-4 h-4" /> },
    { id: 'discover', label: 'Обзор', icon: <Compass className="w-4 h-4" /> },
    ...(settings.searchPosition === 'sidebar'
      ? [{ id: 'search' as NavView, label: 'Поиск', icon: <Search className="w-4 h-4" /> }]
      : []),
    { id: 'taste-map', label: 'Карта вкуса', icon: <Orbit className="w-4 h-4" /> },
    {
      id: 'library',
      label: 'Медиатека',
      icon: <Library className="w-4 h-4" />,
      badge: offlineTracks.length > 0 ? offlineTracks.length : undefined
    },
    { id: 'friends', label: 'Друзья', icon: <Users className="w-4 h-4" /> }
  ];

  const orderList = settings.sidebarOrder?.length
    ? settings.sidebarOrder
    : ['home', 'discover', 'search', 'taste-map', 'library', 'friends'];
  const hiddenSet = new Set(settings.hiddenSidebarTabs || []);
  const navItems = [...rawNavItems]
    .filter((item) => item.id === 'home' || !hiddenSet.has(item.id))
    .sort((a, b) => {
      const ia = orderList.indexOf(a.id);
      const ib = orderList.indexOf(b.id);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });

  const width = sidebarCollapsed ? 76 : sidebarWidth;
  const sidebarOpacity = settings.sidebarOpacity ?? 0.85;
  const sidebarStyle = settings.sidebarStyle || 'classic';
  const coverBloomColor = usePlayerStore((s) => s.coverBloomColor);

  const playlistContextMenu =
    plMenu &&
    createPortal(
      <div
        style={{ left: plMenu.x, top: plMenu.y }}
        onClick={(e) => e.stopPropagation()}
        className="fixed w-56 rounded-2xl bg-[#09090B]/95 backdrop-blur-2xl border border-white/15 shadow-[0_20px_60px_rgba(0,0,0,0.85)] py-1.5 z-[9999] text-xs"
      >
        <div className="px-3 py-1.5 border-b border-white/[0.08] mb-1 font-semibold text-white truncate">
          {plMenu.pl.name}
        </div>
        {plMenu.pl.isSharedFromFriend ? (
          <div className="px-3 py-2 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-cyan-300">
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Плейлист друга @{plMenu.pl.sharedByUsername}</span>
            </div>
            <div className="flex items-center gap-1.5 text-[10px] text-zinc-400">
              <Lock className="w-3 h-3 shrink-0" />
              <span>Только прослушивание · удаление запрещено</span>
            </div>
          </div>
        ) : (
          <>
            {user && plMenu.pl.id !== 'my-likes' && (
              <button
                onClick={() => {
                  setShareTargetPl(plMenu.pl);
                  setPlMenu(null);
                }}
                className="w-full px-3 py-2 flex items-center gap-2.5 hover:bg-white/[0.08] text-left text-cyan-200"
              >
                <Share2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span>Поделиться с другом</span>
              </button>
            )}
            <button
              onClick={() => {
                setPlaylistCover(plMenu.pl.id);
                setPlMenu(null);
              }}
              className="w-full px-3 py-2 flex items-center gap-2.5 hover:bg-white/[0.08] text-left text-zinc-200"
            >
              <ImagePlus className="w-3.5 h-3.5 text-white shrink-0" />
              <span>Установить обложку</span>
            </button>
            {plMenu.pl.id !== 'my-likes' && (
              <>
                <button
                  onClick={() => {
                    openPlaylistModal(plMenu.pl);
                    setPlMenu(null);
                  }}
                  className="w-full px-3 py-2 flex items-center gap-2.5 hover:bg-white/[0.08] text-left text-zinc-200"
                >
                  <Pencil className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <span>Редактировать</span>
                </button>
                <button
                  onClick={() => {
                    deletePlaylist(plMenu.pl.id);
                    setPlMenu(null);
                  }}
                  className="w-full px-3 py-2 flex items-center gap-2.5 hover:bg-white/[0.10] text-left text-zinc-300 border-t border-white/[0.08] mt-1"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Удалить плейлист</span>
                </button>
              </>
            )}
          </>
        )}
      </div>,
      document.body
    );

  // ==================== TOP ICON-ONLY DOCK MODE ====================
  if (isTop) {
    return (
      <nav
        style={{ borderBottom: '1px solid var(--surface-border)' }}
        className="relative w-full h-14 px-4 backdrop-blur-2xl flex items-center justify-between gap-3 shrink-0 select-none z-20 overflow-hidden"
      >
        <div
          style={{ background: 'var(--sidebar-bg)', opacity: sidebarOpacity }}
          className="absolute inset-0 pointer-events-none z-0 transition-opacity duration-300"
        />

        {/* Left: Primary Navigation Icon Buttons (no text!) */}
        <div className="relative z-10 flex items-center gap-1.5 shrink-0">
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <motion.button
                key={item.id}
                whileTap={{ scale: 0.92 }}
                onClick={() => setActiveView(item.id)}
                data-active-tab={isActive && settings.tabStyle === 'pill' ? 'true' : undefined}
                title={item.label}
                className={`relative w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
                  isActive
                    ? settings.tabStyle === 'pill'
                      ? 'text-black'
                      : 'text-white'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.07]'
                }`}
              >
                {isActive && settings.tabStyle === 'pill' && (
                  <motion.div
                    layoutId="topbar-active-bg"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 bg-white rounded-xl"
                  />
                )}
                {isActive && settings.tabStyle !== 'pill' && (
                  <motion.div
                    layoutId="topbar-active-bg"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 bg-white/[0.14] border border-white/25 rounded-xl"
                  />
                )}
                <span className="relative z-10">{item.icon}</span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-1 rounded-full bg-white text-black text-[9px] font-mono font-bold flex items-center justify-center z-20">
                    {item.badge}
                  </span>
                )}
              </motion.button>
            );
          })}
        </div>

        <div className="relative z-10 h-6 w-px bg-white/[0.10] shrink-0" />

        {/* Center: Playlists Icon Strip + Create & Spotify Import Icons */}
        <div className="relative z-10 flex-1 flex items-center gap-1.5 overflow-x-auto min-w-0 py-1">
          {playlists.map((pl) => {
            const isActive = activeView === 'playlist' && activePlaylistId === pl.id;
            const isLikes = pl.id === 'my-likes';
            return (
              <motion.button
                key={pl.id}
                whileTap={{ scale: 0.92 }}
                onClick={() => setActiveView('playlist', pl.id)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setPlMenu({
                    pl,
                    x: Math.min(e.clientX, window.innerWidth - 220),
                    y: Math.min(e.clientY, window.innerHeight - 160)
                  });
                }}
                title={`${pl.name} (${pl.trackCount}) · ПКМ — обложка`}
                className={`w-9 h-9 rounded-xl overflow-hidden shrink-0 flex items-center justify-center border transition-all ${
                  isActive
                    ? 'ring-2 ring-white border-white scale-105'
                    : isLikes && !pl.coverUrl
                      ? 'bg-white text-black border-white/80 hover:scale-105'
                      : 'bg-zinc-950/80 border-white/[0.12] hover:border-white/35'
                }`}
              >
                {pl.coverUrl ? (
                  <img src={pl.coverUrl} alt={pl.name} className="w-full h-full object-cover" />
                ) : isLikes ? (
                  <Heart className="w-4 h-4 fill-black text-black" />
                ) : (
                  <Music2 className="w-4 h-4 text-zinc-400" />
                )}
              </motion.button>
            );
          })}

          <motion.button
            whileTap={{ scale: 0.92 }}
            onClick={() => openPlaylistModal(null)}
            title="Создать плейлист"
            className="w-9 h-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.10] flex items-center justify-center text-white shrink-0 transition-colors"
          >
            <Plus className="w-4 h-4" />
          </motion.button>

          <motion.button
            whileTap={{ scale: 0.92 }}
            onClick={() => setSpotifyImportModalOpen(true)}
            title="Импорт плейлиста Spotify"
            className="w-9 h-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.10] flex items-center justify-center text-white shrink-0 transition-colors"
          >
            <Download className="w-4 h-4" />
          </motion.button>
        </div>

        {/* Right: Wave Indicator + User Profile Avatar Icon */}
        <div className="relative z-10 flex items-center gap-2 shrink-0">
          {isWaveActive && (
            <div
              title="Моя волна активна"
              className="w-9 h-9 rounded-xl bg-white/[0.10] border border-white/20 flex items-center justify-center text-white"
            >
              <Radio className="w-4 h-4 animate-pulse" />
            </div>
          )}

          <motion.button
            whileTap={{ scale: 0.92 }}
            onClick={() => {
              if (!user) openAuthModal('login');
              else setActiveView('profile');
            }}
            title={user ? `${user.displayName} (@${user.username})` : 'Войти в аккаунт'}
            style={
              user && activeView === 'profile'
                ? { borderColor: user.accentColor || '#FFFFFF', boxShadow: `0 0 16px ${user.accentColor || '#FFFFFF'}50` }
                : undefined
            }
            className={`w-9 h-9 rounded-full overflow-hidden bg-zinc-950 border flex items-center justify-center transition-all ${
              activeView === 'profile' ? 'border-white ring-2 ring-white/30' : 'border-white/20 hover:border-white/50'
            }`}
          >
            {user?.avatarUrl ? (
              <img src={user.avatarUrl} alt={user.displayName} className="w-full h-full object-cover" />
            ) : (
              <User className="w-4 h-4 text-zinc-400" />
            )}
          </motion.button>
        </div>

        {playlistContextMenu}
      </nav>
    );
  }

  const asideStyleClass =
    sidebarStyle === 'floating'
      ? 'm-2.5 h-[calc(100%-20px)] rounded-[24px] border border-white/[0.12] shadow-[0_18px_50px_rgba(0,0,0,0.65)]'
      : sidebarStyle === 'glass-bloom'
        ? 'h-full border-white/[0.12]'
        : sidebarStyle === 'neon-rail'
          ? 'h-full'
          : sidebarStyle === 'archive'
            ? 'h-full tracking-wide'
            : sidebarStyle === 'cards'
              ? 'h-full'
              : 'h-full';

  return (
    <aside
      data-sidebar-style={sidebarStyle}
      style={{
        width,
        ...(sidebarStyle === 'floating'
          ? {}
          : isRight
            ? { borderLeft: '1px solid var(--surface-border)' }
            : { borderRight: '1px solid var(--surface-border)' })
      }}
      className={`relative backdrop-blur-2xl flex flex-col shrink-0 transition-[width] duration-300 select-none z-20 overflow-hidden ${asideStyleClass}`}
    >
      {/* Theme-Adaptive Opacity Background Layer (keeps text/icons 100% crisp at any opacity) */}
      <div
        style={{
          background:
            sidebarStyle === 'archive'
              ? '#050507'
              : sidebarStyle === 'glass-bloom'
                ? 'rgba(10, 10, 16, 0.58)'
                : 'var(--sidebar-bg)',
          opacity: sidebarOpacity
        }}
        className="absolute inset-0 pointer-events-none z-0 transition-opacity duration-300"
      />
      {/* Glass-Bloom Live Cover Glow inside Sidebar */}
      {sidebarStyle === 'glass-bloom' && (
        <div
          aria-hidden="true"
          style={{
            background: `radial-gradient(circle at 20% 15%, ${coverBloomColor || '#8B5CF6'}44 0%, transparent 60%), radial-gradient(circle at 80% 85%, ${coverBloomColor || '#8B5CF6'}33 0%, transparent 60%)`
          }}
          className="absolute inset-0 pointer-events-none z-0 transition-[background] duration-700"
        />
      )}
      {/* Neon-Rail Luminous Vertical Edge Accent */}
      {sidebarStyle === 'neon-rail' && (
        <div
          aria-hidden="true"
          style={{
            background: `linear-gradient(180deg, transparent 5%, ${coverBloomColor || '#ffffff'} 50%, transparent 95%)`,
            boxShadow: `0 0 18px ${coverBloomColor || '#ffffff'}`
          }}
          className={`absolute top-0 bottom-0 w-[2px] pointer-events-none z-30 opacity-85 ${
            isRight ? 'left-0' : 'right-0'
          }`}
        />
      )}
      {/* Soft Bloom Glow inside Sidebar */}
      {settings.bloom !== 'off' && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden z-0">
          <div
            style={{ backgroundColor: 'var(--bloom-a)' }}
            className="absolute -top-20 -left-16 w-52 h-52 rounded-full blur-[78px] opacity-65"
          />
          <div
            style={{ backgroundColor: 'var(--bloom-b)' }}
            className="absolute bottom-10 -right-20 w-48 h-48 rounded-full blur-[82px] opacity-55"
          />
        </div>
      )}

      {/* Collapse toggle header (+ Vice City neon header above "Главная" in GTA 6 theme) */}
      <div className="relative z-10 px-3 pt-3 pb-2 flex items-center justify-between gap-2">
        {settings.theme === 'gta6' && !sidebarCollapsed ? (
          <div className="flex flex-col leading-none select-none pl-1 animate-vice-neon min-w-0">
            <span
              style={{
                backgroundImage: 'linear-gradient(90deg, #ff7eb6 0%, #fbbf24 55%, #67e8f9 100%)',
                WebkitBackgroundClip: 'text',
                color: 'transparent',
                fontFamily: "'Druk Wide Bold', sans-serif"
              }}
              className="text-[8px] uppercase tracking-[0.28em] font-bold truncate"
            >
              WELCOME TO
            </span>
            <span
              style={{
                backgroundImage: 'linear-gradient(135deg, #ff2e93 0%, #c084fc 52%, #22d3ee 100%)',
                WebkitBackgroundClip: 'text',
                color: 'transparent',
                fontFamily: "'Brush Script MT', 'Segoe Script', 'Druk Wide Bold', cursive"
              }}
              className="text-[20px] font-black italic tracking-tight leading-[1.05] pr-1 truncate"
            >
              Vice City
            </span>
          </div>
        ) : (
          <div />
        )}
        <button
          onClick={toggleSidebarCollapsed}
          className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.07] transition-colors shrink-0"
          title={sidebarCollapsed ? 'Развернуть панель' : 'Свернуть панель'}
        >
          {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>
      </div>

      {/* Primary Navigation with Fluid Liquid Indicator */}
      <nav className="relative z-10 px-2.5 space-y-1">
        {navItems.map((item) => {
          const isActive = activeView === item.id;
          return (
            <motion.button
              key={item.id}
              whileTap={{ scale: 0.97 }}
              onClick={() => setActiveView(item.id)}
              data-active-tab={isActive && settings.tabStyle === 'pill' ? 'true' : undefined}
              className={`relative w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors overflow-hidden ${
                isActive
                  ? settings.tabStyle === 'pill'
                    ? 'text-black'
                    : 'text-white'
                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
              }`}
              title={sidebarCollapsed ? item.label : undefined}
            >
              {isActive && settings.tabStyle === 'pill' && (
                <motion.div
                  layoutId="sidebar-active-bg"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 bg-white rounded-xl"
                />
              )}
              {isActive && settings.tabStyle === 'glass' && (
                <motion.div
                  layoutId="sidebar-active-bg"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 bg-white/[0.12] border border-white/20 rounded-xl"
                />
              )}
              {isActive && settings.tabStyle === 'minimal' && (
                <motion.div
                  layoutId="sidebar-active-bg"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute left-0 top-2 bottom-2 w-1 bg-white rounded-full"
                />
              )}

              <span className="relative z-10">{item.icon}</span>
              {!sidebarCollapsed && (
                <>
                  <span className="relative z-10 truncate flex-1 text-left">{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`relative z-10 text-[10px] font-mono px-1.5 py-0.5 rounded-md ${
                        isActive && settings.tabStyle === 'pill'
                          ? 'bg-black/15 text-black'
                          : 'bg-white/[0.08] text-zinc-300'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </>
              )}
            </motion.button>
          );
        })}
      </nav>

      {/* Playlists section (Right-click for custom cover PNG/JPG/WEBP!) */}
      <div className="relative z-10 mt-5 px-3 flex items-center justify-between gap-1">
        {!sidebarCollapsed && (
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[11px] font-semibold uppercase tracking-widest text-zinc-500">
              Плейлисты
            </span>
            {!user && (
              <span
                title="Временные гостевые плейлисты — войдите в аккаунт для облачного хранения"
                className="px-1.5 py-0.5 rounded-md bg-white/[0.06] border border-white/[0.08] text-[9px] font-medium text-zinc-400"
              >
                врем.
              </span>
            )}
          </div>
        )}
        <div className={`flex items-center gap-1 ${sidebarCollapsed ? 'mx-auto flex-col' : ''}`}>
          <motion.button
            whileTap={{ scale: 0.92 }}
            onClick={() => setSpotifyImportModalOpen(true)}
            className="flex items-center gap-1 text-xs font-medium text-zinc-400 hover:text-white hover:bg-white/[0.07] p-1.5 rounded-lg transition-colors"
            title="Импорт плейлиста Spotify"
          >
            <Download className="w-3.5 h-3.5 text-white" />
          </motion.button>
          <motion.button
            whileTap={{ scale: 0.92 }}
            onClick={() => openPlaylistModal(null)}
            className="flex items-center gap-1 text-xs font-medium text-zinc-400 hover:text-white hover:bg-white/[0.07] px-2 py-1.5 rounded-lg transition-colors"
            title="Создать плейлист"
          >
            <Plus className="w-4 h-4 text-white" />
            {!sidebarCollapsed && <span>Создать</span>}
          </motion.button>
        </div>
      </div>

      <div className="relative z-10 flex-1 overflow-y-auto px-2.5 mt-2 space-y-1 scroll-fade-y py-1">
        {playlists.map((pl) => {
          const isActive = activeView === 'playlist' && activePlaylistId === pl.id;
          const isLikes = pl.id === 'my-likes';
          return (
            <button
              key={pl.id}
              onClick={() => setActiveView('playlist', pl.id)}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setPlMenu({
                  pl,
                  x: Math.min(e.clientX, window.innerWidth - 220),
                  y: Math.min(e.clientY, window.innerHeight - 160)
                });
              }}
              className={`w-full flex items-center gap-2.5 p-2 rounded-xl transition-colors border ${
                isActive
                  ? 'bg-white/[0.11] text-white border-white/[0.18]'
                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.05] border-transparent'
              }`}
              title={`${pl.name} (ПКМ — обложка)`}
            >
              <div
                className={`w-9 h-9 rounded-lg overflow-hidden shrink-0 flex items-center justify-center border ${
                  isLikes && !pl.coverUrl
                    ? 'bg-white text-black border-white'
                    : 'bg-zinc-950 border-white/[0.08]'
                }`}
              >
                {pl.coverUrl ? (
                  <img src={pl.coverUrl} alt={pl.name} className="w-full h-full object-cover" />
                ) : isLikes ? (
                  <Heart className="w-4 h-4 fill-black text-black" />
                ) : (
                  <Music2 className="w-4 h-4 text-zinc-500" />
                )}
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0 text-left">
                  <div className="text-xs font-semibold truncate">{pl.name}</div>
                  <div className="text-[11px] text-zinc-500 truncate">{pl.trackCount} треков</div>
                </div>
              )}
            </button>
          );
        })}

        {sharedPlaylists.length > 0 && (
          <div className="pt-2 mt-2 border-t border-cyan-400/20 space-y-1">
            {!sidebarCollapsed && (
              <div className="px-2 pb-1 flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-cyan-300/80">
                <Users className="w-3 h-3" />
                <span>Плейлисты друзей</span>
              </div>
            )}
            {sharedPlaylists.map((pl) => {
              const isActive = activeView === 'playlist' && activePlaylistId === pl.id;
              return (
                <button
                  key={pl.id}
                  onClick={() => setActiveView('playlist', pl.id)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const x = Math.min(e.clientX, window.innerWidth - 235);
                    const y = Math.min(e.clientY, window.innerHeight - 170);
                    setPlMenu({ pl, x, y });
                  }}
                  className={`w-full flex items-center gap-2.5 p-2 rounded-xl border-l-2 transition-all ${
                    isActive
                      ? 'bg-cyan-500/15 border-l-cyan-400 border border-cyan-400/35 text-white'
                      : 'bg-cyan-500/[0.05] hover:bg-cyan-500/[0.12] border-l-cyan-400/60 border border-transparent text-zinc-200'
                  }`}
                  title={`Плейлист друга @${pl.sharedByUsername}: ${pl.name}`}
                >
                  <div className="relative w-9 h-9 rounded-lg overflow-hidden shrink-0 flex items-center justify-center bg-zinc-950 border border-cyan-400/30">
                    {pl.coverUrl ? (
                      <img src={pl.coverUrl} alt={pl.name} className="w-full h-full object-cover" />
                    ) : (
                      <Users className="w-4 h-4 text-cyan-300" />
                    )}
                  </div>
                  {!sidebarCollapsed && (
                    <div className="min-w-0 text-left flex-1">
                      <div className="text-xs font-semibold truncate">{pl.name}</div>
                      <div className="text-[10px] text-cyan-300/80 truncate">
                        @{pl.sharedByUsername} · {pl.trackCount} тр.
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Profile + Status */}
      <div className="relative z-10 p-3 border-t border-white/[0.08] space-y-2">
        {updateInfo?.available && (
          <button
            onClick={handleInstallAppUpdate}
            disabled={updatingApp}
            className="w-full p-2.5 rounded-xl bg-white text-black hover:bg-zinc-200 disabled:opacity-75 transition-all text-left shadow-[0_0_24px_rgba(255,255,255,0.22)] space-y-1.5"
            title={`Обновить Norzify до ${updateInfo.latestVersion} (#${updateInfo.latestBuild})`}
          >
            <div className="flex items-center justify-center sm:justify-start gap-2">
              {updatingApp ? (
                <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <Sparkles className="w-4 h-4 shrink-0" />
              )}
              {!sidebarCollapsed && (
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-bold leading-tight truncate">
                    {updatingApp ? 'Обновление...' : 'Обновить приложение'}
                  </div>
                  <div className="text-[10px] opacity-70 font-mono truncate">
                    {updatingApp && updateProg
                      ? `${updateProg.percent}% · ${updateProg.stage}`
                      : `v${updateInfo.latestVersion} · #${updateInfo.latestBuild}`}
                  </div>
                </div>
              )}
            </div>
            {updatingApp && updateProg && !sidebarCollapsed && (
              <div className="h-1 w-full rounded-full bg-black/20 overflow-hidden">
                <div
                  style={{ width: `${Math.max(6, updateProg.percent)}%` }}
                  className="h-full bg-black rounded-full transition-all duration-200"
                />
              </div>
            )}
          </button>
        )}

        <div className="relative">
          {/* Fast Account Switcher Popover */}
          {switcherOpen && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute bottom-full left-0 right-0 mb-2 rounded-2xl bg-[#0a0a10]/96 backdrop-blur-2xl border border-white/15 shadow-[0_20px_60px_rgba(0,0,0,0.85)] p-2 z-50 space-y-1.5 min-w-[215px]"
            >
              <div className="px-2 pt-0.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Быстрая смена аккаунта
              </div>
              <div className="space-y-1 max-h-48 overflow-y-auto">
                {savedAccounts.map((acc) => {
                  const isCurrent = user?.id === acc.id;
                  const isBusy = switchingId === acc.id;
                  return (
                    <div
                      key={acc.id}
                      className={`group flex items-center gap-2 p-1.5 rounded-xl border transition-all ${
                        isCurrent
                          ? 'bg-white/[0.10] border-white/20'
                          : 'bg-white/[0.02] hover:bg-white/[0.08] border-transparent'
                      }`}
                    >
                      <button
                        type="button"
                        disabled={isCurrent || Boolean(switchingId)}
                        onClick={async () => {
                          setSwitchingId(acc.id);
                          try {
                            const ok = await switchAccount(acc);
                            if (ok) {
                              setSwitcherOpen(false);
                            } else {
                              setSwitcherOpen(false);
                              openAuthModal('login');
                            }
                          } finally {
                            setSwitchingId(null);
                          }
                        }}
                        className="flex items-center gap-2 flex-1 min-w-0 text-left cursor-pointer disabled:cursor-default"
                      >
                        <div className="w-7 h-7 rounded-full overflow-hidden bg-zinc-900 border border-white/15 shrink-0 flex items-center justify-center">
                          {acc.avatarUrl ? (
                            <img src={acc.avatarUrl} alt={acc.displayName} className="w-full h-full object-cover" />
                          ) : (
                            <User className="w-3.5 h-3.5 text-zinc-400" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] font-semibold text-white truncate">{acc.displayName}</div>
                          <div className="text-[9.5px] text-zinc-400 truncate">@{acc.username}</div>
                        </div>
                        {isBusy ? (
                          <RefreshCw className="w-3 h-3 text-white animate-spin shrink-0" />
                        ) : isCurrent ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : null}
                      </button>
                      {!isCurrent && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSavedAccounts(removeSavedAccount(acc.id));
                          }}
                          title="Забыть аккаунт"
                          className="w-5 h-5 rounded-full hover:bg-white/10 text-zinc-500 hover:text-rose-400 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                        >
                          <Trash2 className="w-2.5 h-2.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => {
                  setSwitcherOpen(false);
                  openAuthModal('login');
                }}
                className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.13] border border-white/[0.08] text-[11px] font-semibold text-white transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Добавить аккаунт</span>
              </button>
            </div>
          )}

          <div
            style={
              user && activeView === 'profile'
                ? {
                    borderColor: `${user.accentColor || '#FFFFFF'}65`,
                    boxShadow: `0 0 20px ${user.accentColor || '#FFFFFF'}25`
                  }
                : undefined
            }
            className={`w-full flex items-center gap-1.5 p-2 rounded-xl border transition-all ${
              activeView === 'profile'
                ? 'bg-white/[0.10] border-white/25'
                : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/[0.06]'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                if (!user) {
                  openAuthModal('login');
                } else {
                  setActiveView('profile');
                }
              }}
              className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
              title={user ? 'Открыть профиль' : 'Войти или зарегистрироваться'}
            >
              <div className="relative shrink-0">
                <div
                  style={
                    user?.accentColor
                      ? { borderColor: `${user.accentColor}90` }
                      : undefined
                  }
                  className="w-9 h-9 rounded-full overflow-hidden bg-zinc-950 border border-white/15 flex items-center justify-center"
                >
                  {user?.avatarUrl ? (
                    <img src={user.avatarUrl} alt={user.displayName} className="w-full h-full object-cover" />
                  ) : (
                    <User className="w-4 h-4 text-zinc-400" />
                  )}
                </div>
                {user && <AvatarFrameOverlay frameId={decodeProfileFrames(user.badge).avatarFrame} />}
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-white truncate">
                    {user ? user.displayName : 'Войти в аккаунт'}
                  </div>
                  <div className="text-[10px] text-zinc-400 truncate">
                    {user ? `@${user.username}` : 'Email или Google'}
                  </div>
                </div>
              )}
            </button>

            {!sidebarCollapsed && (user || savedAccounts.length > 0) && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSavedAccounts(getSavedAccounts());
                  setSwitcherOpen((v) => !v);
                }}
                title="Сменить или добавить аккаунт"
                className="w-7 h-7 rounded-lg hover:bg-white/[0.12] text-zinc-400 hover:text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {isWaveActive && !sidebarCollapsed && (
          <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white/[0.08] text-[11px] text-white font-medium">
            <Radio className="w-3.5 h-3.5 animate-pulse" />
            <span>Моя волна активна</span>
          </div>
        )}
        <div className="flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs bg-white/[0.03] text-zinc-400">
          {isOnline ? (
            <Wifi className="w-3.5 h-3.5 text-white shrink-0" />
          ) : (
            <WifiOff className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
          )}
          {!sidebarCollapsed && (
            <span className="truncate">{isOnline ? 'SMTC · Стриминг' : 'Оффлайн-режим'}</span>
          )}
        </div>
      </div>

      {/* Playlist Right-Click Context Menu (portaled to document.body) */}
      {playlistContextMenu}
      <SharePlaylistModal playlist={shareTargetPl} onClose={() => setShareTargetPl(null)} />

      {/* Resize handle */}
      {!sidebarCollapsed && (
        <div
          onMouseDown={onMouseDownResize}
          className={`absolute top-0 ${isRight ? 'left-0' : 'right-0'} w-1 h-full cursor-col-resize hover:bg-white/30 transition-colors z-30`}
        />
      )}
    </aside>
  );
};
