import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Minus,
  Square,
  X,
  Wifi,
  WifiOff,
  Search,
  Settings,
  BarChart3,
  Bell,
  UserPlus,
  Radio,
  ListMusic,
  Check,
  User,
  PictureInPicture2,
  Gamepad2
} from 'lucide-react';
import { usePlayerStore } from '../store/usePlayerStore';
import { TiltCard3D } from './TiltCard3D';
import {
  acceptFriendRequest,
  FriendshipItem,
  getCloudFriendships,
  getIncomingPlaylistShares,
  getMyRoomRequests,
  hasCloudSession,
  PlaylistShareItem,
  removeFriendship,
  respondPlaylistShare,
  respondToRoomRequest,
  RoomRequestItem,
  supabase
} from '../services/cloudService';

interface LiveNotifBanner {
  id: string;
  kind: 'friend' | 'room' | 'playlist' | 'milestone';
  title: string;
  subtitle: string;
  coverUrl?: string | null;
  accentColor?: string;
}

export const TitleBar: React.FC = () => {
  const {
    isOnline,
    settings,
    activeView,
    searchQuery,
    user,
    setSearch,
    setActiveView,
    updateSettings,
    joinListeningRoom,
    refreshSharedPlaylists,
    setToast
  } = usePlayerStore();

  const isLightTheme = settings.theme === 'pure-white' || settings.theme.startsWith('white-');

  const [notifOpen, setNotifOpen] = useState(false);
  const [incomingFriends, setIncomingFriends] = useState<FriendshipItem[]>([]);
  const [incomingRoomReqs, setIncomingRoomReqs] = useState<RoomRequestItem[]>([]);
  const [playlistShares, setPlaylistShares] = useState<PlaylistShareItem[]>([]);
  const [liveBanner, setLiveBanner] = useState<LiveNotifBanner | null>(null);

  const seenIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showLiveBanner = (banner: LiveNotifBanner) => {
    setLiveBanner(banner);
    if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = setTimeout(() => setLiveBanner(null), 6500);
  };

  const fetchNotifications = async () => {
    if (!user) {
      setIncomingFriends([]);
      setIncomingRoomReqs([]);
      setPlaylistShares([]);
      return;
    }
    try {
      const ok = await hasCloudSession();
      if (!ok) return;
      const [friends, rooms, shares] = await Promise.all([
        getCloudFriendships(),
        getMyRoomRequests(),
        getIncomingPlaylistShares()
      ]);

      const incF = friends.filter((f) => f.direction === 'incoming');
      const incR = rooms.filter((r) => r.to_user_id === user.id);
      const incP = shares;

      if (initializedRef.current) {
        for (const f of incF) {
          const key = `f:${f.id}`;
          if (!seenIdsRef.current.has(key)) {
            seenIdsRef.current.add(key);
            showLiveBanner({
              id: key,
              kind: 'friend',
              title: 'Новая заявка в друзья',
              subtitle: `${f.friend.display_name} (@${f.friend.username}) хочет добавить вас`
            });
          }
        }
        for (const r of incR) {
          const key = `r:${r.id}`;
          if (!seenIdsRef.current.has(key)) {
            seenIdsRef.current.add(key);
            showLiveBanner({
              id: key,
              kind: 'room',
              title: r.kind === 'invite' ? 'Приглашение в комнату' : 'Запрос на вход в комнату',
              subtitle: `${r.from_profile?.display_name || 'Друг'} · «${r.room?.title || 'Комната'}»`
            });
          }
        }
        for (const p of incP) {
          const key = `p:${p.id}`;
          if (!seenIdsRef.current.has(key)) {
            seenIdsRef.current.add(key);
            showLiveBanner({
              id: key,
              kind: 'playlist',
              title: 'С вами поделились плейлистом',
              subtitle: `${p.owner_profile?.display_name || 'Друг'} · «${p.playlist?.name || 'Плейлист'}»`
            });
          }
        }
      } else {
        for (const f of incF) seenIdsRef.current.add(`f:${f.id}`);
        for (const r of incR) seenIdsRef.current.add(`r:${r.id}`);
        for (const p of incP) seenIdsRef.current.add(`p:${p.id}`);
        initializedRef.current = true;
      }

      setIncomingFriends(incF);
      setIncomingRoomReqs(incR);
      setPlaylistShares(incP);
    } catch {
      // ignore network blip
    }
  };

  useEffect(() => {
    initializedRef.current = false;
    seenIdsRef.current.clear();
    fetchNotifications();

    if (!user) return;
    const iv = setInterval(fetchNotifications, 15000);
    const ch = supabase
      .channel(`topbar-notifs:${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships' }, () => fetchNotifications())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'room_requests' }, () => fetchNotifications())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'playlist_shares' }, () => fetchNotifications())
      .subscribe();

    return () => {
      clearInterval(iv);
      supabase.removeChannel(ch);
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    };
  }, [user?.id]);

  useEffect(() => {
    const onRich = (e: Event) => {
      const detail = (e as CustomEvent<Partial<LiveNotifBanner>>).detail;
      if (!detail?.title) return;
      showLiveBanner({
        id: detail.id || `rich:${Date.now()}`,
        kind: detail.kind || 'milestone',
        title: detail.title,
        subtitle: detail.subtitle || '',
        coverUrl: detail.coverUrl || null,
        accentColor: detail.accentColor
      });
    };
    window.addEventListener('norzify:rich-notification', onRich);
    return () => window.removeEventListener('norzify:rich-notification', onRich);
  }, []);

  useEffect(() => {
    if (!notifOpen) return;
    const close = () => setNotifOpen(false);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [notifOpen]);

  const totalNotifs = incomingFriends.length + incomingRoomReqs.length + playlistShares.length;

  return (
    <>
      <header
        style={{
          background: 'var(--titlebar-bg)',
          borderBottom: '1px solid var(--surface-border)'
        }}
        className="h-11 flex items-center justify-between px-4 backdrop-blur-2xl app-drag shrink-0 z-30 gap-4 transition-colors duration-300 relative"
      >
        {/* Clean Druk Wide Bold Norzify Brand Wordmark (no icon) */}
        <div className="flex items-center shrink-0">
          <span
            style={{ fontFamily: "'Druk Wide Bold', sans-serif" }}
            className="text-[14px] font-bold tracking-wider uppercase text-white leading-none"
          >
            NORZIFY
          </span>
        </div>

        {/* Optional Top-Bar Quick Search (with 3D Tilt + 1px Border Rim) */}
        {settings.searchPosition === 'topbar' && (
          <div className="flex-1 max-w-md app-no-drag">
            <TiltCard3D maxTilt={6} lift={1} className="rounded-full overflow-hidden">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 z-10" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setActiveView('search')}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setActiveView('search');
                }}
                placeholder="Быстрый поиск треков и исполнителей..."
                className="relative z-10 w-full h-7 pl-8 pr-3 rounded-full bg-white/[0.07] border border-white/[0.10] focus:border-white/35 focus:outline-none text-xs text-white placeholder-zinc-400 transition-colors"
              />
            </TiltCard3D>
          </div>
        )}

        <div className="flex items-center gap-2 app-no-drag shrink-0">
          {/* Online Pill */}
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border bg-white/[0.04] text-zinc-300 border-white/[0.10]">
            {isOnline ? <Wifi className="w-3 h-3 text-white" /> : <WifiOff className="w-3 h-3 text-zinc-500" />}
            <span>{isOnline ? 'Онлайн' : 'Оффлайн'}</span>
          </div>

          {/* Minimalist Top-Right Notifications Bell */}
          {user && (
            <div className="relative" onClick={(e) => e.stopPropagation()}>
              <motion.button
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.9 }}
                transition={{ duration: 0.16 }}
                onClick={() => {
                  setNotifOpen((v) => !v);
                  fetchNotifications();
                }}
                className={`relative w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                  notifOpen
                    ? 'bg-white text-black'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.09]'
                }`}
                title="Уведомления"
              >
                <Bell className="w-3.5 h-3.5" />
                {totalNotifs > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center leading-none shadow">
                    {totalNotifs > 9 ? '9+' : totalNotifs}
                  </span>
                )}
              </motion.button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.96 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    className={`absolute right-0 top-9 w-80 max-h-[420px] overflow-y-auto rounded-2xl border shadow-2xl p-3 z-[80] space-y-2.5 overflow-x-hidden ${
                      isLightTheme
                        ? 'bg-white/75 border-black/[0.12] text-black'
                        : 'bg-black/55 border-white/[0.14] text-white'
                    }`}
                    style={{
                      backdropFilter: 'blur(28px)',
                      boxShadow: isLightTheme
                        ? '0 22px 60px rgba(0,0,0,0.18)'
                        : '0 24px 64px rgba(0,0,0,0.75), 0 0 42px rgba(255,255,255,0.08)'
                    }}
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-10 -right-10 w-36 h-36 rounded-full blur-[46px] opacity-30 bg-white/30"
                    />
                    <div className="flex items-center justify-between px-1 pb-1 border-b border-white/[0.08]">
                      <span className="text-xs font-semibold">Уведомления</span>
                      {totalNotifs > 0 && (
                        <span className="text-[10px] text-zinc-400">{totalNotifs} новых</span>
                      )}
                    </div>

                    {totalNotifs === 0 ? (
                      <div className="py-7 text-center text-xs text-zinc-400">
                        Пока нет новых уведомлений
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {/* Friend Requests */}
                        {incomingFriends.map((item) => (
                          <div
                            key={`nf-${item.id}`}
                            className={`p-2.5 rounded-xl border space-y-2 ${
                              isLightTheme
                                ? 'bg-black/[0.03] border-black/[0.07]'
                                : 'bg-white/[0.04] border-white/[0.08]'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-full overflow-hidden bg-white/10 shrink-0 flex items-center justify-center">
                                {item.friend.avatar_url ? (
                                  <img src={item.friend.avatar_url} alt="" className="w-full h-full object-cover" />
                                ) : (
                                  <User className="w-4 h-4 text-zinc-400" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-[11px] font-semibold truncate">{item.friend.display_name}</div>
                                <div className="text-[10px] text-zinc-400 truncate">Заявка в друзья · @{item.friend.username}</div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={async () => {
                                  await acceptFriendRequest(item.id);
                                  setToast(`${item.friend.display_name} добавлен в друзья`);
                                  fetchNotifications();
                                }}
                                className={`flex-1 py-1.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors ${
                                  isLightTheme ? 'bg-black text-white hover:bg-zinc-800' : 'bg-white text-black hover:bg-zinc-200'
                                }`}
                              >
                                <Check className="w-3 h-3" />
                                Принять
                              </button>
                              <button
                                onClick={async () => {
                                  await removeFriendship(item.id);
                                  fetchNotifications();
                                }}
                                className="px-2.5 py-1.5 rounded-lg text-[11px] text-zinc-400 hover:text-white bg-white/[0.06] hover:bg-white/[0.12] transition-colors"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))}

                        {/* Room Invites / Requests */}
                        {incomingRoomReqs.map((req) => (
                          <div
                            key={`nr-${req.id}`}
                            className={`p-2.5 rounded-xl border space-y-2 ${
                              isLightTheme
                                ? 'bg-black/[0.03] border-black/[0.07]'
                                : 'bg-white/[0.04] border-white/[0.08]'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-full bg-white/10 shrink-0 flex items-center justify-center">
                                <Radio className="w-4 h-4 text-zinc-300" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-[11px] font-semibold truncate">
                                  {req.kind === 'invite' ? 'Приглашение в комнату' : 'Запрос в вашу комнату'}
                                </div>
                                <div className="text-[10px] text-zinc-400 truncate">
                                  {req.from_profile?.display_name || 'Друг'} · «{req.room?.title || 'Комната'}»
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={async () => {
                                  await respondToRoomRequest(req.id, 'accepted');
                                  if (req.kind === 'invite') {
                                    await joinListeningRoom(req.room_id, true);
                                    setActiveView('friends');
                                  } else {
                                    setToast('Вход в комнату одобрен');
                                  }
                                  setNotifOpen(false);
                                  fetchNotifications();
                                }}
                                className={`flex-1 py-1.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors ${
                                  isLightTheme ? 'bg-black text-white hover:bg-zinc-800' : 'bg-white text-black hover:bg-zinc-200'
                                }`}
                              >
                                <Check className="w-3 h-3" />
                                {req.kind === 'invite' ? 'Войти' : 'Одобрить'}
                              </button>
                              <button
                                onClick={async () => {
                                  await respondToRoomRequest(req.id, 'declined');
                                  fetchNotifications();
                                }}
                                className="px-2.5 py-1.5 rounded-lg text-[11px] text-zinc-400 hover:text-white bg-white/[0.06] hover:bg-white/[0.12] transition-colors"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))}

                        {/* Shared Playlist Invites */}
                        {playlistShares.map((sh) => (
                          <div
                            key={`np-${sh.id}`}
                            className={`p-2.5 rounded-xl border space-y-2 ${
                              isLightTheme
                                ? 'bg-black/[0.03] border-black/[0.07]'
                                : 'bg-white/[0.04] border-white/[0.08]'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-full bg-white/10 shrink-0 flex items-center justify-center">
                                <ListMusic className="w-4 h-4 text-zinc-300" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-[11px] font-semibold truncate">
                                  Плейлист «{sh.playlist?.name || 'Плейлист'}»
                                </div>
                                <div className="text-[10px] text-zinc-400 truncate">
                                  от {sh.owner_profile?.display_name || 'Друг'}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={async () => {
                                  await respondPlaylistShare(sh.id, true);
                                  await refreshSharedPlaylists();
                                  setToast(`Плейлист «${sh.playlist?.name || ''}» добавлен`);
                                  fetchNotifications();
                                }}
                                className={`flex-1 py-1.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors ${
                                  isLightTheme ? 'bg-black text-white hover:bg-zinc-800' : 'bg-white text-black hover:bg-zinc-200'
                                }`}
                              >
                                <Check className="w-3 h-3" />
                                Добавить
                              </button>
                              <button
                                onClick={async () => {
                                  await respondPlaylistShare(sh.id, false);
                                  fetchNotifications();
                                }}
                                className="px-2.5 py-1.5 rounded-lg text-[11px] text-zinc-400 hover:text-white bg-white/[0.06] hover:bg-white/[0.12] transition-colors"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {/* Game Mode (FPS Boost) Icon Button */}
          <motion.button
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.9 }}
            transition={{ duration: 0.16 }}
            onClick={() => {
              const next = !settings.gameMode;
              updateSettings({ gameMode: next });
              setToast(next ? 'Игровой режим включён (макс. FPS)' : 'Игровой режим выключен');
            }}
            className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
              settings.gameMode
                ? 'bg-emerald-400/20 text-emerald-300 border border-emerald-400/40 shadow-[0_0_14px_rgba(52,211,153,0.35)]'
                : 'text-zinc-400 hover:text-white hover:bg-white/[0.09]'
            }`}
            title={settings.gameMode ? 'Игровой режим: ВКЛ (макс. FPS)' : 'Игровой режим (FPS Boost для игр)'}
          >
            <Gamepad2 className="w-3.5 h-3.5" />
          </motion.button>

          {/* Always-on-Top Mini-Widget Toggle Button */}
          <motion.button
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.9 }}
            transition={{ duration: 0.16 }}
            onClick={() => window.norzi?.toggleMiniWidget?.()}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.09] transition-colors"
            title="Мини-виджет поверх окон"
          >
            <PictureInPicture2 className="w-3.5 h-3.5" />
          </motion.button>

          {/* Stats Icon Button */}
          <motion.button
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.9 }}
            transition={{ duration: 0.16 }}
            onClick={() => setActiveView(activeView === 'stats' ? 'home' : 'stats')}
            className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
              activeView === 'stats'
                ? 'bg-white text-black'
                : 'text-zinc-400 hover:text-white hover:bg-white/[0.09]'
            }`}
            title="Статистика"
          >
            <BarChart3 className="w-3.5 h-3.5" />
          </motion.button>

          {/* Settings Icon Button */}
          <motion.button
            whileHover={{ rotate: 45 }}
            whileTap={{ scale: 0.9 }}
            transition={{ duration: 0.2 }}
            onClick={() => setActiveView(activeView === 'settings' ? 'home' : 'settings')}
            className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors mr-1.5 ${
              activeView === 'settings'
                ? 'bg-white text-black'
                : 'text-zinc-400 hover:text-white hover:bg-white/[0.09]'
            }`}
            title="Настройки"
          >
            <Settings className="w-3.5 h-3.5" />
          </motion.button>

          <div className="flex items-center gap-1">
            <button
              onClick={() => window.norzi?.windowControl('minimize')}
              className="w-7 h-7 rounded-md flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors"
              title="Свернуть"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => window.norzi?.windowControl('maximize')}
              className="w-7 h-7 rounded-md flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors"
              title="Развернуть"
            >
              <Square className="w-3 h-3" />
            </button>
            <button
              onClick={() => window.norzi?.windowControl('close')}
              className="w-7 h-7 rounded-md flex items-center justify-center text-zinc-400 hover:text-black hover:bg-white transition-colors"
              title="Свернуть в трей"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Transparent Bloom Live Notification Toast (Friend Request / Room Invite / Playlist Share / 100% Milestone) */}
      <AnimatePresence>
        {liveBanner && (
          <motion.div
            key={liveBanner.id}
            initial={{ opacity: 0, y: -16, x: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, x: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, x: 18, scale: 0.96 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            onClick={() => {
              setLiveBanner(null);
              if (liveBanner.kind !== 'milestone') setNotifOpen(true);
            }}
            className={`fixed top-14 right-4 z-[95] w-84 max-w-[340px] p-3.5 rounded-2xl border shadow-2xl cursor-pointer flex items-center gap-3 overflow-hidden ${
              isLightTheme
                ? 'bg-white/75 border-black/[0.12] text-black'
                : 'bg-black/55 border-white/[0.15] text-white'
            }`}
            style={{
              backdropFilter: 'blur(26px)',
              boxShadow: `0 20px 55px rgba(0,0,0,0.65), 0 0 36px ${
                liveBanner.accentColor ? `${liveBanner.accentColor}40` : 'rgba(255,255,255,0.12)'
              }`
            }}
          >
            {/* Soft Inner Bloom */}
            <div
              aria-hidden="true"
              style={{
                background: `radial-gradient(circle at 15% 50%, ${
                  liveBanner.accentColor || 'rgba(255,255,255,0.35)'
                } 0%, transparent 70%)`
              }}
              className="pointer-events-none absolute inset-0 opacity-30"
            />
            {liveBanner.coverUrl ? (
              <div className="relative z-10 w-10 h-10 rounded-xl overflow-hidden bg-zinc-900 border border-white/20 shrink-0 shadow-lg">
                <img src={liveBanner.coverUrl} alt="" className="w-full h-full object-cover" />
              </div>
            ) : (
              <div
                className={`relative z-10 w-9 h-9 rounded-xl shrink-0 flex items-center justify-center border ${
                  isLightTheme
                    ? 'bg-black/[0.06] border-black/10 text-black'
                    : 'bg-white/[0.08] border-white/15 text-white'
                }`}
              >
                {liveBanner.kind === 'friend' ? (
                  <UserPlus className="w-4 h-4" />
                ) : liveBanner.kind === 'room' ? (
                  <Radio className="w-4 h-4" />
                ) : (
                  <ListMusic className="w-4 h-4" />
                )}
              </div>
            )}
            <div className="relative z-10 min-w-0 flex-1">
              <div className="text-xs font-semibold truncate">{liveBanner.title}</div>
              <div className={`text-[11px] truncate mt-0.5 ${isLightTheme ? 'text-zinc-600' : 'text-zinc-300'}`}>
                {liveBanner.subtitle}
              </div>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setLiveBanner(null);
              }}
              className="relative z-10 p-1 rounded-lg text-zinc-400 hover:text-white transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
