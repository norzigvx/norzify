import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  Play,
  Check,
  X,
  Copy,
  Headphones,
  User,
  Loader2,
  Trash2,
  Send,
  Plus,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import { CosmicParticlesBackdrop } from '../CosmicParticlesBackdrop';
import {
  acceptFriendRequest,
  CloudProfile,
  formatNorziTag,
  FriendshipItem,
  FriendTastePreview,
  getCloudFriendships,
  getFriendsTastePreviews,
  getIncomingPlaylistShares,
  getMyRoomRequests,
  getPublicListeningRooms,
  getSyncedServerNowMs,
  hasCloudSession,
  isRoomCollaborative,
  isRoomPlayableTrack,
  ListeningRoom,
  PlaylistShareItem,
  removeFriendship,
  respondPlaylistShare,
  respondToRoomRequest,
  RoomRequestItem,
  searchCloudUsers,
  sendFriendRequest,
  sendRoomInvite,
  supabase
} from '../../services/cloudService';
import {
  AvatarFrameOverlay,
  ProfileCardFrameOverlay,
  decodeProfileFrames,
  getProfilePanelStyle,
  isProfilePanelLight
} from '../ProfileFrames';
import { getNickGradientStyle } from '../NickGradients';
import { ConfirmModal } from '../Modals/ConfirmModal';
import { CreateRoomModal } from '../Modals/CreateRoomModal';
import { FriendTasteMapCard } from '../FriendTasteMapCard';
import { Track } from '../../types';

function isRecentlyOnline(lastSeen: string | null | undefined): boolean {
  if (!lastSeen) return false;
  const ts = Date.parse(lastSeen);
  if (!Number.isFinite(ts)) return false;
  const age = getSyncedServerNowMs() - ts;
  return age >= -120_000 && age < 95 * 1000;
}

type SocialTab = 'friends' | 'rooms';

const FriendsHorizontalRail: React.FC<{
  children: React.ReactNode;
  depKey?: string | number;
}> = ({ children, depKey }) => {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  const measure = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 8);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  }, []);

  useEffect(() => {
    measure();
    const el = scrollerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    const t = window.setTimeout(measure, 120);
    return () => {
      ro.disconnect();
      window.clearTimeout(t);
    };
  }, [measure, depKey]);

  const scrollByDir = (dir: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    const step = Math.max(320, Math.round(el.clientWidth * 0.72));
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  };

  return (
    <div className="relative group/rail">
      <div
        ref={scrollerRef}
        onScroll={measure}
        className="flex items-stretch gap-5 overflow-x-auto pb-3 pt-1 -mx-1 px-1 scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </div>

      {/* Left Scroll Back Arrow (shown smoothly when scrolled right) */}
      <AnimatePresence>
        {canLeft && (
          <motion.button
            key="rail-left"
            type="button"
            initial={{ opacity: 0, x: -10, scale: 0.88 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: -10, scale: 0.88 }}
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.92 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onClick={() => scrollByDir(-1)}
            aria-label="Прокрутить назад"
            title="Назад"
            className="absolute left-2 top-1/2 -translate-y-1/2 z-30 w-11 h-11 rounded-full bg-white text-black shadow-[0_10px_30px_rgba(0,0,0,0.45)] flex items-center justify-center cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5 stroke-[2.4]" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Right Scroll Forward Arrow (shown smoothly when more items exist off-screen) */}
      <AnimatePresence>
        {canRight && (
          <motion.button
            key="rail-right"
            type="button"
            initial={{ opacity: 0, x: 10, scale: 0.88 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 10, scale: 0.88 }}
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.92 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onClick={() => scrollByDir(1)}
            aria-label="Прокрутить дальше"
            title="Дальше"
            className="absolute right-2 top-1/2 -translate-y-1/2 z-30 w-11 h-11 rounded-full bg-white text-black shadow-[0_10px_30px_rgba(0,0,0,0.45)] flex items-center justify-center cursor-pointer"
          >
            <ChevronRight className="w-5 h-5 stroke-[2.4]" />
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
};

export const FriendsView: React.FC = () => {
  const {
    user,
    stats,
    settings,
    activeRoom,
    isRoomHost,
    guestLocalPaused,
    roomParticipants,
    openAuthModal,
    playTrack,
    hostListeningRoom,
    setRoomAllowGuestControl,
    joinListeningRoom,
    leaveListeningRoom,
    refreshRoomParticipants,
    refreshSharedPlaylists,
    openFriendProfile,
    openUserTasteMap,
    setToast
  } = usePlayerStore();

  const [friendFilter, setFriendFilter] = useState<'all' | 'online' | 'listening'>('all');
  const isLightTheme =
    settings.theme === 'pure-white' ||
    settings.theme === 'minimal-white' ||
    settings.theme.startsWith('white-');

  const [socialTab, setSocialTab] = useState<SocialTab>('friends');
  const [friendships, setFriendships] = useState<FriendshipItem[]>([]);
  const [tastePreviews, setTastePreviews] = useState<Record<string, FriendTastePreview>>({});
  const [publicRooms, setPublicRooms] = useState<ListeningRoom[]>([]);
  const [roomRequests, setRoomRequests] = useState<RoomRequestItem[]>([]);
  const [playlistShares, setPlaylistShares] = useState<PlaylistShareItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [cloudReady, setCloudReady] = useState<boolean | null>(null);

  const [userQuery, setUserQuery] = useState('');
  const [searchResults, setSearchResults] = useState<CloudProfile[]>([]);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [roomBusy, setRoomBusy] = useState(false);

  // Create Room Modal
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newRoomTitle, setNewRoomTitle] = useState('');
  const [newRoomMaxMembers, setNewRoomMaxMembers] = useState<number>(10);
  const [newRoomIsPublic, setNewRoomIsPublic] = useState<boolean>(true);
  const [newRoomRequireApproval, setNewRoomRequireApproval] = useState<boolean>(false);
  const [newRoomAllowGuestControl, setNewRoomAllowGuestControl] = useState<boolean>(false);
  const [pendingConfirm, setPendingConfirm] = useState<
    | { kind: 'remove'; item: FriendshipItem }
    | { kind: 'invite'; friendId: string; friendName: string; accent: string }
    | null
  >(null);

  const myArtistKeys = useMemo(() => {
    const s = new Set<string>();
    for (const a of stats?.topArtists || []) {
      const k = (a.artist || '').trim().toLowerCase();
      if (k) s.add(k);
    }
    return s;
  }, [stats?.topArtists]);

  const loadAllSocial = async (silent = false) => {
    if (!user) {
      setCloudReady(false);
      return;
    }
    const ok = await hasCloudSession();
    setCloudReady(ok);
    if (!ok) return;
    if (!silent) setLoading(true);
    try {
      const [friends, rooms, reqs, plShares] = await Promise.all([
        getCloudFriendships(),
        getPublicListeningRooms(),
        getMyRoomRequests(),
        getIncomingPlaylistShares(),
        refreshRoomParticipants()
      ]);
      setFriendships(friends);
      setPublicRooms(rooms);
      setRoomRequests(reqs);
      setPlaylistShares(plShares);

      const acceptedIds = friends
        .filter((f) => f.direction === 'accepted')
        .map((f) => f.friend.id);
      if (acceptedIds.length > 0) {
        getFriendsTastePreviews(acceptedIds)
          .then((previews) => {
            if (Object.keys(previews).length > 0) {
              setTastePreviews((prev) => ({ ...prev, ...previews }));
            }
          })
          .catch(() => {});
      }
    } finally {
      if (!silent) setLoading(false);
      setHasLoadedOnce(true);
    }
  };

  useEffect(() => {
    loadAllSocial(false);
    const { data: authSub } = supabase.auth.onAuthStateChange(() => {
      loadAllSocial(true);
    });
    if (!user) {
      return () => authSub.subscription.unsubscribe();
    }

    const iv = setInterval(() => loadAllSocial(true), 10000);

    const channel = supabase
      .channel(`social:${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'room_requests' },
        (payload: any) => {
          const rec = payload.new;
          if (
            payload.eventType === 'UPDATE' &&
            rec &&
            rec.from_user_id === user.id &&
            rec.kind === 'join_request' &&
            rec.status === 'accepted'
          ) {
            setToast('Хост одобрил ваш вход в комнату');
            joinListeningRoom(rec.room_id, true);
          }
          loadAllSocial(true);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'listening_rooms' },
        () => {
          getPublicListeningRooms().then(setPublicRooms);
        }
      )
      .subscribe();

    return () => {
      clearInterval(iv);
      authSub.subscription.unsubscribe();
      supabase.removeChannel(channel);
    };
  }, [user?.id]);

  useEffect(() => {
    if (!activeRoom?.id) return;
    refreshRoomParticipants();
    const roomChannel = supabase
      .channel(`norzify-room-participants-${activeRoom.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles' },
        () => {
          refreshRoomParticipants();
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(roomChannel);
    };
  }, [activeRoom?.id]);

  const handleSearchUsers = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = userQuery.trim();
    if (!q) {
      setSearchResults([]);
      setHasSearched(false);
      return;
    }
    setSearching(true);
    setHasSearched(true);
    try {
      const found = await searchCloudUsers(q);
      setSearchResults(found);
    } catch (err: any) {
      setToast(err?.message || 'Ошибка поиска');
    } finally {
      setSearching(false);
    }
  };

  const handleAddFriend = async (profile: CloudProfile) => {
    try {
      await sendFriendRequest(profile.id);
      setToast(`Заявка отправлена @${profile.username}`);
      loadAllSocial(true);
    } catch (err: any) {
      setToast(err?.message || 'Не удалось отправить заявку');
    }
  };

  const handleAcceptFriend = async (item: FriendshipItem) => {
    await acceptFriendRequest(item.id);
    setToast(`${item.friend.display_name} теперь в друзьях`);
    loadAllSocial(true);
  };

  const handleRemoveFriend = async (item: FriendshipItem) => {
    await removeFriendship(item.id);
    setToast('Удалено из списка друзей');
    loadAllSocial(true);
  };

  const handleCreateRoomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRoomBusy(true);
    try {
      const created = await hostListeningRoom({
        title: newRoomTitle.trim() || `Комната ${user?.displayName || 'Norzify'}`,
        maxMembers: newRoomMaxMembers,
        isPublic: newRoomIsPublic,
        requireApproval: newRoomRequireApproval,
        allowGuestControl: newRoomAllowGuestControl
      });
      if (created) {
        setCreateModalOpen(false);
        setNewRoomTitle('');
        loadAllSocial(true);
      }
    } finally {
      setRoomBusy(false);
    }
  };

  const handleJoinRoom = async (code?: string, bypassApproval = false) => {
    const target = (code || roomCodeInput).trim().toUpperCase();
    if (!target) return;
    setRoomBusy(true);
    try {
      await joinListeningRoom(target, bypassApproval);
      setRoomCodeInput('');
      loadAllSocial(true);
    } finally {
      setRoomBusy(false);
    }
  };

  const handleInviteFriend = async (friendId: string, friendName: string) => {
    if (!activeRoom || !isRoomHost) {
      setToast('Сначала создайте свою комнату');
      return;
    }
    try {
      await sendRoomInvite(activeRoom.id, friendId);
      setToast(`Приглашение отправлено ${friendName}`);
    } catch (err: any) {
      setToast(err?.message || 'Не удалось отправить приглашение');
    }
  };

  const handleAcceptRoomRequest = async (req: RoomRequestItem) => {
    await respondToRoomRequest(req.id, 'accepted');
    if (req.kind === 'invite') {
      await joinListeningRoom(req.room_id, true);
    } else {
      setToast('Запрос на вход одобрен');
    }
    loadAllSocial(true);
  };

  const handleDeclineRoomRequest = async (req: RoomRequestItem) => {
    await respondToRoomRequest(req.id, 'declined');
    setToast('Отклонено');
    loadAllSocial(true);
  };

  // Gate if not signed in to cloud
  if (!user || cloudReady === false) {
    return (
      <div className="h-full flex items-center justify-center p-8">
        <div className="max-w-md w-full rounded-3xl mono-surface p-9 text-center space-y-4">
          <h2 className="text-2xl font-druk tracking-tight text-white">Друзья и комнаты</h2>
          <p className="text-[14px] text-zinc-400 leading-relaxed">
            {user
              ? 'Перезайдите в облачный аккаунт, чтобы пользоваться друзьями, картами вкуса и совместными комнатами.'
              : 'Войдите или зарегистрируйтесь, чтобы добавлять друзей, смотреть их карты вкуса и слушать музыку вместе.'}
          </p>
          <div className="pt-2 grid grid-cols-2 gap-3">
            <button
              onClick={() => openAuthModal('login')}
              className="h-12 rounded-2xl bg-white text-black text-[14px] font-semibold hover:bg-zinc-200 transition-colors cursor-pointer"
            >
              Войти
            </button>
            <button
              onClick={() => openAuthModal('register')}
              className="h-12 rounded-2xl bg-white/[0.08] text-white text-[14px] font-semibold hover:bg-white/[0.14] transition-colors cursor-pointer"
            >
              Регистрация
            </button>
          </div>
        </div>
      </div>
    );
  }

  const accepted = friendships.filter((f) => f.direction === 'accepted');
  const incomingFriends = friendships.filter((f) => f.direction === 'incoming');
  const outgoingFriends = friendships.filter((f) => f.direction === 'outgoing');
  const incomingRoomReqs = roomRequests.filter((r) => r.to_user_id === user.id);

  const getRelationState = (profileId: string): 'friend' | 'outgoing' | 'incoming' | 'none' => {
    if (accepted.some((f) => f.friend.id === profileId)) return 'friend';
    if (outgoingFriends.some((f) => f.friend.id === profileId)) return 'outgoing';
    if (incomingFriends.some((f) => f.friend.id === profileId)) return 'incoming';
    return 'none';
  };

  // Online friends currently playing or paused on a track
  const listeningFriends = accepted
    .filter((it) => isRecentlyOnline(it.friend.last_seen) && Boolean(it.friend.current_track))
    .sort((a, b) => Number(Boolean(b.friend.is_playing)) - Number(Boolean(a.friend.is_playing)));

  // Offline friends' recent music (uses profiles.current_track OR user_stats recentTrack fallback)
  const recentFriendsMusic: Array<{ item: FriendshipItem; track: Track }> = [];
  for (const it of accepted) {
    if (isRecentlyOnline(it.friend.last_seen) && it.friend.current_track) continue;
    const tr = it.friend.current_track || tastePreviews[it.friend.id]?.recentTrack || null;
    if (tr) {
      recentFriendsMusic.push({ item: it, track: tr });
    }
  }

  const filteredFriends = accepted.filter((it) => {
    if (friendFilter === 'online') return isRecentlyOnline(it.friend.last_seen);
    if (friendFilter === 'listening') {
      return isRecentlyOnline(it.friend.last_seen) && Boolean(it.friend.current_track);
    }
    return true;
  });

  return (
    <div className="relative h-full overflow-hidden">
      <CosmicParticlesBackdrop />
      <div className="relative z-10 h-full overflow-y-auto sidebar-safe-inset">
        <div className="px-6 sm:px-10 pt-8 pb-24 max-w-6xl mx-auto space-y-10">
          {/* ==================== EDITORIAL HEADER + CLEAN TABS ==================== */}
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex items-center gap-7 sm:gap-9">
              <button
                type="button"
                onClick={() => setSocialTab('friends')}
                className={`relative pb-2.5 text-2xl sm:text-3xl font-druk tracking-tight transition-opacity cursor-pointer flex items-baseline gap-2.5 ${
                  socialTab === 'friends' ? 'text-white opacity-100' : 'text-white opacity-35 hover:opacity-75'
                }`}
              >
                <span>Друзья</span>
                {accepted.length > 0 && (
                  <span className="text-[14px] font-sans font-semibold text-zinc-400">
                    {accepted.length}
                  </span>
                )}
                {incomingFriends.length > 0 && (
                  <span className="w-2 h-2 rounded-full bg-rose-500 self-center" />
                )}
                {socialTab === 'friends' && (
                  <motion.span
                    layoutId="social-tab-underline"
                    className="absolute left-0 right-0 bottom-0 h-[2.5px] rounded-full bg-white"
                  />
                )}
              </button>

              <button
                type="button"
                onClick={() => setSocialTab('rooms')}
                className={`relative pb-2.5 text-2xl sm:text-3xl font-druk tracking-tight transition-opacity cursor-pointer flex items-baseline gap-2.5 ${
                  socialTab === 'rooms' ? 'text-white opacity-100' : 'text-white opacity-35 hover:opacity-75'
                }`}
              >
                <span>Комнаты</span>
                {publicRooms.length > 0 && (
                  <span className="text-[14px] font-sans font-semibold text-zinc-400">
                    {publicRooms.length}
                  </span>
                )}
                {incomingRoomReqs.length > 0 && (
                  <span className="w-2 h-2 rounded-full bg-rose-500 self-center" />
                )}
                {socialTab === 'rooms' && (
                  <motion.span
                    layoutId="social-tab-underline"
                    className="absolute left-0 right-0 bottom-0 h-[2.5px] rounded-full bg-white"
                  />
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(formatNorziTag(user.numericId));
                setToast(`ID ${formatNorziTag(user.numericId)} скопирован`);
              }}
              className="group h-10 px-4 rounded-2xl mono-surface hover:bg-white/[0.08] flex items-center gap-2.5 transition-colors cursor-pointer"
              title="Скопировать ваш Norzify ID"
            >
              <span className="text-[13px] font-mono font-semibold text-white">
                {formatNorziTag(user.numericId)}
              </span>
              <span className="text-[13px] text-zinc-400">@{user.username}</span>
              <Copy className="w-3.5 h-3.5 text-zinc-500 group-hover:text-white transition-colors" />
            </button>
          </div>

          {/* ==================== TAB 1: ДРУЗЬЯ ==================== */}
          {socialTab === 'friends' && (
            <motion.div
              key="tab-friends"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="space-y-10"
            >
              {/* Clean Borderless Friend Search */}
              <section className="space-y-4">
                <form
                  onSubmit={handleSearchUsers}
                  className="flex items-center h-14 rounded-2xl mono-surface pl-4 pr-2 gap-3"
                >
                  <Search className="w-5 h-5 text-zinc-400 shrink-0" />
                  <input
                    type="text"
                    value={userQuery}
                    onChange={(e) => {
                      setUserQuery(e.target.value);
                      if (!e.target.value.trim()) {
                        setSearchResults([]);
                        setHasSearched(false);
                      }
                    }}
                    placeholder="Найти пользователя по @username, имени или ID..."
                    className="flex-1 h-full bg-transparent text-[15px] text-white placeholder-zinc-500 focus:outline-none"
                  />
                  {userQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setUserQuery('');
                        setSearchResults([]);
                        setHasSearched(false);
                      }}
                      className="p-2 text-zinc-400 hover:text-white transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={searching || !userQuery.trim()}
                    className="h-10 px-5 rounded-xl bg-white text-black hover:bg-zinc-200 disabled:opacity-35 text-[14px] font-semibold flex items-center gap-2 transition-all cursor-pointer"
                  >
                    {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Найти'}
                  </button>
                </form>

                {/* Search Results (overflow-visible so AvatarFrameOverlay never clips!) */}
                <AnimatePresence>
                  {hasSearched && (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                    >
                      {searchResults.length === 0 && !searching ? (
                        <div className="py-8 text-center text-[14px] text-zinc-400 rounded-3xl mono-surface">
                          По запросу «{userQuery}» никого не найдено
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                          {searchResults.map((prof) => {
                            const rel = getRelationState(prof.id);
                            const { avatarFrame, nickGradient } = decodeProfileFrames(prof.badge);
                            return (
                              <div
                                key={prof.id}
                                onClick={() => openFriendProfile(prof.id)}
                                className="group flex items-center justify-between gap-4 p-4 rounded-3xl mono-surface hover:bg-white/[0.07] cursor-pointer overflow-visible transition-colors"
                              >
                                <div className="flex items-center gap-4 min-w-0">
                                  <div className="relative w-14 h-14 shrink-0">
                                    <div className="w-14 h-14 rounded-full overflow-hidden bg-white/[0.08] flex items-center justify-center">
                                      {prof.avatar_url ? (
                                        <img
                                          src={prof.avatar_url}
                                          alt={prof.display_name}
                                          className="w-full h-full object-cover"
                                        />
                                      ) : (
                                        <User className="w-6 h-6 text-zinc-400" />
                                      )}
                                    </div>
                                    <AvatarFrameOverlay frameId={avatarFrame} />
                                  </div>
                                  <div className="min-w-0">
                                    <div
                                      style={getNickGradientStyle(nickGradient)}
                                      className="text-[16px] font-bold text-white truncate"
                                    >
                                      {prof.display_name}
                                    </div>
                                    <div className="text-[13px] text-zinc-400 truncate mt-0.5">
                                      @{prof.username} · {formatNorziTag(prof.numeric_id)}
                                    </div>
                                  </div>
                                </div>

                                <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                                  {rel === 'friend' ? (
                                    <span className="px-3.5 py-2 rounded-xl text-[13px] font-semibold bg-white/[0.07] text-zinc-300">
                                      В друзьях
                                    </span>
                                  ) : rel === 'outgoing' ? (
                                    <span className="px-3.5 py-2 rounded-xl text-[13px] font-semibold bg-white/[0.06] text-zinc-400">
                                      Заявка отправлена
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleAddFriend(prof)}
                                      className="h-10 px-4 rounded-xl bg-white text-black hover:bg-zinc-200 text-[13px] font-semibold transition-colors cursor-pointer"
                                    >
                                      Добавить
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </section>

              {/* Incoming Playlist Shares */}
              {playlistShares.length > 0 && (
                <section className="space-y-4">
                  <h2 className="text-xl sm:text-2xl font-druk tracking-tight text-white">
                    Входящие плейлисты
                  </h2>
                  <div className="space-y-3">
                    {playlistShares.map((sh) => (
                      <div
                        key={sh.id}
                        className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5 rounded-3xl mono-surface"
                      >
                        <div className="min-w-0">
                          <div className="text-[15px] font-semibold text-white truncate">
                            {sh.owner_profile?.display_name || 'Друг'} поделился плейлистом «
                            {sh.playlist?.name || 'Плейлист'}»
                          </div>
                          <div className="text-[13px] text-zinc-400 mt-0.5">
                            @{sh.owner_profile?.username || 'user'} ·{' '}
                            {Array.isArray(sh.playlist?.tracks_json) ? sh.playlist.tracks_json.length : 0}{' '}
                            треков
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={async () => {
                              await respondPlaylistShare(sh.id, true);
                              await refreshSharedPlaylists();
                              setToast(`Плейлист «${sh.playlist?.name || ''}» добавлен`);
                              loadAllSocial(true);
                            }}
                            className="h-10 px-4 rounded-xl bg-white text-black hover:bg-zinc-200 text-[13px] font-semibold transition-colors cursor-pointer"
                          >
                            Принять
                          </button>
                          <button
                            onClick={async () => {
                              await respondPlaylistShare(sh.id, false);
                              loadAllSocial(true);
                            }}
                            className="w-10 h-10 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Incoming Friend Requests */}
              {incomingFriends.length > 0 && (
                <section className="space-y-4">
                  <h2 className="text-xl sm:text-2xl font-druk tracking-tight text-white">
                    Заявки в друзья
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {incomingFriends.map((item) => {
                      const { avatarFrame } = decodeProfileFrames(item.friend.badge);
                      return (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-4 p-4 rounded-3xl mono-surface overflow-visible"
                        >
                          <div
                            onClick={() => openFriendProfile(item.friend.id)}
                            className="flex items-center gap-3.5 min-w-0 cursor-pointer"
                          >
                            <div className="relative w-12 h-12 shrink-0">
                              <div className="w-12 h-12 rounded-full overflow-hidden bg-white/[0.08] flex items-center justify-center">
                                {item.friend.avatar_url ? (
                                  <img
                                    src={item.friend.avatar_url}
                                    alt=""
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <User className="w-5 h-5 text-zinc-400" />
                                )}
                              </div>
                              <AvatarFrameOverlay frameId={avatarFrame} />
                            </div>
                            <div className="min-w-0">
                              <div className="text-[15px] font-bold text-white truncate">
                                {item.friend.display_name}
                              </div>
                              <div className="text-[13px] text-zinc-400 truncate">
                                @{item.friend.username}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              onClick={() => handleAcceptFriend(item)}
                              className="h-10 px-4 rounded-xl bg-white text-black hover:bg-zinc-200 text-[13px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <Check className="w-4 h-4" />
                              Принять
                            </button>
                            <button
                              onClick={() => handleRemoveFriend(item)}
                              className="w-10 h-10 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* ==================== СЕЙЧАС СЛУШАЮТ ==================== */}
              {listeningFriends.length > 0 && (() => {
                const liveQueue = listeningFriends
                  .map((it) => it.friend.current_track)
                  .filter((t): t is NonNullable<typeof t> => Boolean(t));
                return (
                  <section className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h2 className="text-2xl sm:text-3xl font-druk tracking-tight text-white">
                        Сейчас слушают
                      </h2>
                      {liveQueue.length > 0 && (
                        <button
                          type="button"
                          onClick={() => playTrack(liveQueue[0], liveQueue)}
                          className="h-10 px-5 rounded-2xl bg-white text-black hover:bg-zinc-200 text-[13px] font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Слушать всё</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                      {listeningFriends.map((item) => {
                        const fr = item.friend;
                        const tr = fr.current_track!;
                        return (
                          <div
                            key={`fl-${item.id}`}
                            onClick={() => playTrack(tr, liveQueue)}
                            className="group relative rounded-3xl mono-surface p-4 flex items-center gap-4 cursor-pointer transition-transform duration-300 hover:-translate-y-0.5 overflow-hidden"
                          >
                            <div className="relative w-20 h-20 rounded-2xl overflow-hidden bg-white/[0.06] shrink-0 flex items-center justify-center">
                              {tr.coverUrl ? (
                                <img
                                  src={tr.coverUrl}
                                  alt={tr.title}
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                />
                              ) : (
                                <Headphones className="w-6 h-6 text-zinc-500" />
                              )}
                              <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                <Play className="w-6 h-6 fill-white text-white ml-0.5" />
                              </div>
                            </div>

                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="text-[16px] font-bold text-white truncate leading-snug">
                                {tr.title}
                              </div>
                              <div className="text-[13px] text-zinc-400 truncate">{tr.artist}</div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openFriendProfile(fr.id);
                                }}
                                className="pt-1.5 flex items-center gap-2 text-left group/fr cursor-pointer"
                              >
                                <div className="w-5 h-5 rounded-full overflow-hidden bg-white/[0.08] shrink-0 flex items-center justify-center">
                                  {fr.avatar_url ? (
                                    <img
                                      src={fr.avatar_url}
                                      alt={fr.display_name}
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <User className="w-3 h-3 text-zinc-400" />
                                  )}
                                </div>
                                <span className="text-[13px] font-medium text-zinc-300 group-hover/fr:text-white truncate transition-colors">
                                  {fr.display_name}
                                  {fr.is_playing ? '' : ' · пауза'}
                                </span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })()}

              {/* ==================== КАРТЫ ВКУСА ДРУЗЕЙ (REAL MINI CONSTELLATIONS) ==================== */}
              {accepted.length > 0 && (
                <section className="space-y-4">
                  <div className="flex items-baseline justify-between gap-4">
                    <h2 className="text-2xl sm:text-3xl font-druk tracking-tight text-white">
                      Карты вкуса друзей
                    </h2>
                    <span className="text-[13px] text-zinc-400">
                      Нажмите на карту, чтобы открыть в 3D
                    </span>
                  </div>
                  <FriendsHorizontalRail depKey={accepted.length}>
                    {accepted.map((item, idx) => (
                      <motion.div
                        key={`tm-${item.id}`}
                        initial={{ opacity: 0, x: 20, scale: 0.96 }}
                        whileInView={{ opacity: 1, x: 0, scale: 1 }}
                        viewport={{ once: false, amount: 0.2 }}
                        transition={{
                          duration: 0.34,
                          delay: Math.min(idx * 0.04, 0.2),
                          ease: [0.22, 1, 0.36, 1]
                        }}
                        className="shrink-0"
                      >
                        <FriendTasteMapCard
                          friend={item.friend}
                          preview={tastePreviews[item.friend.id]}
                          myArtistKeys={myArtistKeys}
                          onOpen={() => openUserTasteMap(item.friend.id)}
                        />
                      </motion.div>
                    ))}
                  </FriendsHorizontalRail>
                </section>
              )}

              {/* ==================== НЕДАВНЯЯ МУЗЫКА ДРУЗЕЙ ==================== */}
              {recentFriendsMusic.length > 0 && (() => {
                const recentQueue = recentFriendsMusic.map((x) => x.track);
                return (
                  <section className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h2 className="text-2xl sm:text-3xl font-druk tracking-tight text-white">
                        Недавняя музыка друзей
                      </h2>
                      <button
                        type="button"
                        onClick={() => playTrack(recentQueue[0], recentQueue)}
                        className="h-10 px-5 rounded-2xl bg-white/[0.07] hover:bg-white/[0.13] text-[13px] font-semibold text-white inline-flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Слушать всё</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
                      {recentFriendsMusic.slice(0, 8).map(({ item, track }) => {
                        const fr = item.friend;
                        return (
                          <div
                            key={`rec-${item.id}`}
                            onClick={() => playTrack(track, recentQueue)}
                            className="group rounded-3xl mono-surface p-3.5 cursor-pointer transition-transform duration-300 hover:-translate-y-1 flex flex-col gap-3"
                          >
                            <div className="relative aspect-square w-full rounded-2xl overflow-hidden bg-white/[0.05] flex items-center justify-center">
                              {track.coverUrl ? (
                                <img
                                  src={track.coverUrl}
                                  alt={track.title}
                                  loading="lazy"
                                  decoding="async"
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                />
                              ) : (
                                <Headphones className="w-8 h-8 text-zinc-500" />
                              )}
                              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                <div className="w-12 h-12 rounded-full bg-white text-black flex items-center justify-center shadow-xl scale-95 group-hover:scale-100 transition-transform">
                                  <Play className="w-5 h-5 fill-current ml-0.5" />
                                </div>
                              </div>
                            </div>

                            <div className="px-1 min-w-0 space-y-1">
                              <div className="text-[15px] font-bold text-white truncate leading-snug">
                                {track.title}
                              </div>
                              <div className="text-[13px] text-zinc-400 truncate">
                                {track.artist}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openFriendProfile(fr.id);
                              }}
                              className="px-1 pt-1 flex items-center gap-2 text-left group/u cursor-pointer"
                            >
                              <div className="w-5 h-5 rounded-full overflow-hidden bg-white/[0.08] shrink-0 flex items-center justify-center">
                                {fr.avatar_url ? (
                                  <img
                                    src={fr.avatar_url}
                                    alt={fr.display_name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <User className="w-3 h-3 text-zinc-400" />
                                )}
                              </div>
                              <span className="text-[12.5px] font-medium text-zinc-400 group-hover/u:text-white truncate transition-colors">
                                {fr.display_name}
                              </span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })()}

              {/* ==================== ВАШИ ДРУЗЬЯ ==================== */}
              <section className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-2xl sm:text-3xl font-druk tracking-tight text-white">
                    Ваши друзья
                  </h2>
                  <div className="flex items-center gap-2">
                    {loading && <Loader2 className="w-4 h-4 animate-spin text-zinc-400 mr-1" />}
                    {accepted.length > 0 &&
                      (
                        [
                          { id: 'all', label: 'Все' },
                          { id: 'online', label: 'Онлайн' },
                          { id: 'listening', label: 'Слушают' }
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setFriendFilter(f.id)}
                          className={`h-9 px-4 rounded-xl text-[13px] font-semibold transition-colors cursor-pointer ${
                            friendFilter === f.id
                              ? 'bg-white text-black'
                              : 'bg-white/[0.06] hover:bg-white/[0.11] text-zinc-300'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                  </div>
                </div>

                {(!hasLoadedOnce || loading) && accepted.length === 0 ? (
                  <div className="rounded-3xl mono-surface p-14 flex flex-col items-center justify-center gap-3 text-zinc-400">
                    <Loader2 className="w-6 h-6 animate-spin text-white" />
                    <span className="text-[14px]">Загружаем друзей...</span>
                  </div>
                ) : accepted.length === 0 ? (
                  <div className="rounded-3xl mono-surface p-14 text-center space-y-2">
                    <div className="text-[17px] font-bold text-white">Список друзей пока пуст</div>
                    <p className="text-[14px] text-zinc-400">
                      Воспользуйтесь поиском выше, чтобы найти друзей по @username или ID
                    </p>
                  </div>
                ) : filteredFriends.length === 0 ? (
                  <div className="rounded-3xl mono-surface p-10 text-center text-[14px] text-zinc-400">
                    Нет друзей по выбранному фильтру
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2 items-start">
                    {filteredFriends.map((item) => {
                      const fr = item.friend;
                      const online = isRecentlyOnline(fr.last_seen);
                      const liveTrack = online && fr.is_playing && fr.current_track ? fr.current_track : null;
                      const { avatarFrame, cardFrame, nickGradient, panelTheme } = decodeProfileFrames(
                        fr.badge
                      );
                      const friendAccent = (fr.accent_color || '#ffffff').trim();
                      const hasCustomPanel = panelTheme.mode !== 'default';
                      const hasCardFrame = cardFrame !== 'none';
                      const panelBgStyle = hasCustomPanel ? getProfilePanelStyle(panelTheme) : undefined;
                      const panelIsLight = hasCustomPanel ? isProfilePanelLight(panelTheme) : isLightTheme;
                      const allowBloom = hasCustomPanel && panelTheme.bloom !== false;

                      return (
                        <div
                          key={item.id}
                          onClick={() => openFriendProfile(fr.id)}
                          data-keep-gradient={hasCustomPanel || hasCardFrame ? 'true' : undefined}
                          data-theme={hasCustomPanel ? 'oled' : undefined}
                          style={panelBgStyle}
                          className={`group relative rounded-3xl p-5 sm:p-6 cursor-pointer flex flex-col gap-4 overflow-visible transition-transform duration-300 hover:-translate-y-0.5 ${
                            hasCustomPanel
                              ? panelIsLight
                                ? ''
                                : 'keep-white'
                              : 'mono-surface hover:bg-white/[0.06]'
                          }`}
                        >
                          <ProfileCardFrameOverlay frameId={cardFrame} compact />

                          {allowBloom && (
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 rounded-[inherit] overflow-hidden"
                            >
                              <div
                                style={{
                                  background: `radial-gradient(circle at 92% 14%, ${friendAccent}2a 0%, transparent 60%)`
                                }}
                                className="absolute inset-0"
                              />
                            </div>
                          )}

                          <div className="relative z-10 flex items-center justify-between gap-4">
                            <div className="flex items-center gap-5 min-w-0">
                              <div className="relative w-16 h-16 shrink-0">
                                <div className="w-16 h-16 rounded-full overflow-hidden bg-white/[0.08] flex items-center justify-center">
                                  {fr.avatar_url ? (
                                    <img
                                      src={fr.avatar_url}
                                      alt={fr.display_name}
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <User className="w-7 h-7 text-zinc-400" />
                                  )}
                                </div>
                                <AvatarFrameOverlay frameId={avatarFrame} />
                                {online && (
                                  <span
                                    title="В сети"
                                    className={`absolute bottom-0 right-0 z-30 w-3.5 h-3.5 rounded-full ring-[3px] ${
                                      panelIsLight
                                        ? 'bg-zinc-900 ring-white'
                                        : 'bg-white ring-[#0b0b0e]'
                                    }`}
                                  />
                                )}
                              </div>

                              <div className="min-w-0 space-y-0.5">
                                <div
                                  style={getNickGradientStyle(nickGradient)}
                                  className={`text-[18px] font-bold truncate leading-snug ${
                                    hasCustomPanel
                                      ? panelIsLight
                                        ? 'text-zinc-950'
                                        : 'text-white'
                                      : 'text-white'
                                  }`}
                                >
                                  {fr.display_name}
                                </div>
                                <div
                                  className={`text-[13.5px] truncate ${
                                    hasCustomPanel
                                      ? panelIsLight
                                        ? 'text-zinc-700'
                                        : 'text-zinc-300'
                                      : 'text-zinc-400'
                                  }`}
                                >
                                  @{fr.username} ·{' '}
                                  {online ? (liveTrack ? 'Слушает сейчас' : 'В сети') : 'Не в сети'}
                                </div>
                              </div>
                            </div>

                            <div
                              className="flex items-center gap-1.5 shrink-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {activeRoom && isRoomHost && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPendingConfirm({
                                      kind: 'invite',
                                      friendId: fr.id,
                                      friendName: fr.display_name,
                                      accent: friendAccent
                                    })
                                  }
                                  className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                                    hasCustomPanel && panelIsLight
                                      ? 'bg-black/[0.08] hover:bg-black/[0.15] text-zinc-900'
                                      : 'bg-white/[0.07] hover:bg-white/[0.15] text-zinc-200 hover:text-white'
                                  }`}
                                  title="Пригласить в комнату"
                                >
                                  <Send className="w-4 h-4" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setPendingConfirm({ kind: 'remove', item })}
                                className={`w-10 h-10 rounded-xl flex items-center justify-center hover:text-rose-500 hover:bg-rose-500/12 opacity-0 group-hover:opacity-100 transition-all cursor-pointer ${
                                  hasCustomPanel && panelIsLight ? 'text-zinc-600' : 'text-zinc-400'
                                }`}
                                title="Удалить из друзей"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          {/* Embedded Live Track Strip (clean, borderless, large) */}
                          {liveTrack && (
                            <div
                              onClick={(e) => {
                                e.stopPropagation();
                                playTrack(liveTrack);
                              }}
                              className={`relative z-10 flex items-center gap-3.5 p-3 rounded-2xl transition-colors ${
                                hasCustomPanel && panelIsLight
                                  ? 'bg-black/[0.07] hover:bg-black/[0.12]'
                                  : 'bg-white/[0.05] hover:bg-white/[0.10]'
                              }`}
                            >
                              <div className="w-12 h-12 rounded-xl overflow-hidden bg-zinc-900 shrink-0 flex items-center justify-center">
                                {liveTrack.coverUrl ? (
                                  <img
                                    src={liveTrack.coverUrl}
                                    alt=""
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <Headphones className="w-5 h-5 text-zinc-500" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div
                                  className={`text-[14.5px] font-semibold truncate ${
                                    hasCustomPanel
                                      ? panelIsLight
                                        ? 'text-zinc-950'
                                        : 'text-white'
                                      : 'text-white'
                                  }`}
                                >
                                  {liveTrack.title}
                                </div>
                                <div
                                  className={`text-[13px] truncate ${
                                    hasCustomPanel
                                      ? panelIsLight
                                        ? 'text-zinc-700'
                                        : 'text-zinc-300'
                                      : 'text-zinc-400'
                                  }`}
                                >
                                  {liveTrack.artist}
                                </div>
                              </div>
                              <div
                                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                                  hasCustomPanel && panelIsLight
                                    ? 'bg-zinc-950 text-white'
                                    : 'bg-white text-black'
                                }`}
                              >
                                <Play className="w-4 h-4 fill-current ml-0.5" />
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Outgoing Friend Requests */}
              {outgoingFriends.length > 0 && (
                <section className="space-y-4">
                  <h2 className="text-xl sm:text-2xl font-druk tracking-tight text-white">
                    Отправленные заявки
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {outgoingFriends.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 p-4 rounded-2xl mono-surface"
                      >
                        <div
                          onClick={() => openFriendProfile(item.friend.id)}
                          className="flex items-center gap-3 min-w-0 cursor-pointer"
                        >
                          <div className="w-10 h-10 rounded-full overflow-hidden bg-white/[0.08] shrink-0 flex items-center justify-center">
                            {item.friend.avatar_url ? (
                              <img
                                src={item.friend.avatar_url}
                                alt=""
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <User className="w-4 h-4 text-zinc-400" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="text-[14px] font-semibold text-white truncate">
                              {item.friend.display_name}
                            </div>
                            <div className="text-[12.5px] text-zinc-400 truncate">
                              @{item.friend.username}
                            </div>
                          </div>
                        </div>
                        <button
                          onClick={() => handleRemoveFriend(item)}
                          className="h-9 px-3 rounded-xl text-[12.5px] font-semibold text-zinc-300 hover:text-white bg-white/[0.06] hover:bg-white/[0.12] transition-colors shrink-0 cursor-pointer"
                        >
                          Отменить
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </motion.div>
          )}

          {/* ==================== TAB 2: КОМНАТЫ ==================== */}
          {socialTab === 'rooms' && (
            <motion.div
              key="tab-rooms"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="space-y-10"
            >
              {/* Active Room Editorial Stage OR Create/Join Strip */}
              {activeRoom ? (
                <section className="rounded-3xl mono-surface p-6 sm:p-8 space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6">
                    <div className="flex items-start gap-5 min-w-0 flex-1">
                      {isRoomPlayableTrack(activeRoom.track_json) && (
                        <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden bg-white/[0.06] shrink-0 flex items-center justify-center">
                          {activeRoom.track_json.coverUrl ? (
                            <img
                              src={activeRoom.track_json.coverUrl}
                              alt={activeRoom.track_json.title}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Headphones className="w-8 h-8 text-zinc-500" />
                          )}
                        </div>
                      )}

                      <div className="min-w-0 space-y-2">
                        <div className="text-[13px] font-medium text-zinc-400">
                          {isRoomHost ? 'Вы хост комнаты' : 'Вы в комнате'} ·{' '}
                          {activeRoom.is_public ? 'Публичная' : 'По коду'} ·{' '}
                          {Math.max(1, roomParticipants.length)} из{' '}
                          {(activeRoom.max_members ?? 10) >= 999 ? '∞' : activeRoom.max_members ?? 10}
                        </div>

                        <h2 className="text-2xl sm:text-3xl font-druk tracking-tight text-white truncate">
                          {activeRoom.title}
                        </h2>

                        {isRoomPlayableTrack(activeRoom.track_json) && (
                          <div className="text-[14px] text-zinc-300 truncate">
                            {activeRoom.track_json.title}{' '}
                            <span className="text-zinc-400">— {activeRoom.track_json.artist}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => leaveListeningRoom()}
                      className="h-11 px-5 rounded-2xl bg-white/[0.08] hover:bg-rose-500/15 text-zinc-200 hover:text-rose-400 text-[14px] font-semibold transition-colors shrink-0 cursor-pointer"
                    >
                      {isRoomHost ? 'Закрыть комнату' : 'Покинуть комнату'}
                    </button>
                  </div>

                  {/* Clean Monochrome Controls Row */}
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(activeRoom.id);
                        setToast(`Код комнаты ${activeRoom.id} скопирован`);
                      }}
                      className="h-10 px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.13] text-white font-mono text-[13px] font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <span>{activeRoom.id}</span>
                      <Copy className="w-3.5 h-3.5 text-zinc-400" />
                    </button>

                    {isRoomHost ? (
                      <button
                        type="button"
                        onClick={() => setRoomAllowGuestControl(!isRoomCollaborative(activeRoom))}
                        title={
                          isRoomCollaborative(activeRoom)
                            ? 'Нажмите, чтобы переключить на «Только хост»'
                            : 'Нажмите, чтобы разрешить управление всем участникам'
                        }
                        className={`h-10 px-4 rounded-xl text-[13px] font-semibold transition-colors cursor-pointer ${
                          isRoomCollaborative(activeRoom)
                            ? 'bg-white text-black hover:bg-zinc-200'
                            : 'bg-white/[0.07] hover:bg-white/[0.13] text-white'
                        }`}
                      >
                        {isRoomCollaborative(activeRoom)
                          ? 'Общее управление'
                          : 'Управление: только хост'}
                      </button>
                    ) : (
                      <span className="h-10 px-4 rounded-xl bg-white/[0.06] text-[13px] font-medium text-zinc-300 inline-flex items-center">
                        {isRoomCollaborative(activeRoom)
                          ? 'Общее управление · вы можете менять треки'
                          : 'Управляет только хост'}
                      </span>
                    )}
                  </div>

                  {guestLocalPaused && !isRoomHost && !isRoomCollaborative(activeRoom) && (
                    <div className="px-4 py-3 rounded-2xl bg-white/[0.06] text-[13.5px] text-zinc-200">
                      Включена локальная пауза — нажмите Play, чтобы вернуться к синхронизации с
                      хостом
                    </div>
                  )}

                  {/* Participants Row (with centered AvatarFrameOverlay!) */}
                  {roomParticipants.length > 0 && (
                    <div className="space-y-3 pt-1">
                      <div className="text-[13px] font-medium text-zinc-400">Участники</div>
                      <div className="flex flex-wrap items-center gap-3">
                        {roomParticipants.map((p) => {
                          const isHostUser = p.id === activeRoom.host_id;
                          const { avatarFrame, nickGradient } = decodeProfileFrames(p.badge);
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => openFriendProfile(p.id)}
                              className="flex items-center gap-3 pl-2 pr-4 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] transition-colors overflow-visible cursor-pointer"
                            >
                              <div className="relative w-9 h-9 shrink-0">
                                <div className="w-9 h-9 rounded-full overflow-hidden bg-white/[0.08] flex items-center justify-center">
                                  {p.avatar_url ? (
                                    <img
                                      src={p.avatar_url}
                                      alt=""
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <User className="w-4 h-4 text-zinc-400" />
                                  )}
                                </div>
                                <AvatarFrameOverlay frameId={avatarFrame} />
                              </div>
                              <span
                                style={getNickGradientStyle(nickGradient)}
                                className="text-[14px] font-semibold text-white"
                              >
                                {p.display_name}
                              </span>
                              {isHostUser && (
                                <span className="text-[12px] text-zinc-400">Хост</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </section>
              ) : (
                <section className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5">
                  <button
                    type="button"
                    onClick={() => setCreateModalOpen(true)}
                    className="h-14 px-7 rounded-2xl bg-white text-black hover:bg-zinc-200 text-[15px] font-semibold flex items-center justify-center gap-2 shrink-0 transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                    <span>Создать комнату</span>
                  </button>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleJoinRoom();
                    }}
                    className="flex-1 flex items-center h-14 rounded-2xl mono-surface pl-5 pr-2 gap-3"
                  >
                    <input
                      type="text"
                      value={roomCodeInput}
                      onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                      placeholder="Войти по коду комнаты..."
                      className="flex-1 h-full bg-transparent text-[15px] font-mono tracking-wider text-white placeholder-zinc-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={roomBusy || !roomCodeInput.trim()}
                      className="h-10 px-5 rounded-xl bg-white/[0.10] hover:bg-white/[0.18] disabled:opacity-35 text-[14px] font-semibold text-white transition-colors cursor-pointer"
                    >
                      {roomBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Войти'}
                    </button>
                  </form>
                </section>
              )}

              {/* Incoming Room Invites / Join Requests */}
              {incomingRoomReqs.length > 0 && (
                <section className="space-y-4">
                  <h2 className="text-xl sm:text-2xl font-druk tracking-tight text-white">
                    Приглашения и запросы
                  </h2>
                  <div className="space-y-3">
                    {incomingRoomReqs.map((req) => (
                      <div
                        key={req.id}
                        className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5 rounded-3xl mono-surface"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="w-11 h-11 rounded-full overflow-hidden bg-white/[0.08] shrink-0 flex items-center justify-center">
                            {req.from_profile?.avatar_url ? (
                              <img
                                src={req.from_profile.avatar_url}
                                alt=""
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <User className="w-5 h-5 text-zinc-400" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="text-[15px] font-semibold text-white truncate">
                              {req.kind === 'invite'
                                ? `${req.from_profile?.display_name || 'Друг'} приглашает в «${req.room?.title || 'Комнату'}»`
                                : `${req.from_profile?.display_name || 'Пользователь'} просит вход в комнату`}
                            </div>
                            <div className="text-[13px] text-zinc-400">
                              @{req.from_profile?.username || 'user'}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleAcceptRoomRequest(req)}
                            className="h-10 px-5 rounded-xl bg-white text-black hover:bg-zinc-200 text-[13px] font-semibold transition-colors cursor-pointer"
                          >
                            {req.kind === 'invite' ? 'Войти' : 'Одобрить'}
                          </button>
                          <button
                            onClick={() => handleDeclineRoomRequest(req)}
                            className="w-10 h-10 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Open Rooms List */}
              {publicRooms.length > 0 && (
                <section className="space-y-5">
                  <h2 className="text-2xl sm:text-3xl font-druk tracking-tight text-white">
                    Открытые комнаты
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {publicRooms.map((room) => {
                      const isMine = activeRoom?.id === room.id;
                      const count = Math.max(1, room.participants?.length || room.members_count || 1);
                      const cap = (room.max_members ?? 10) >= 999 ? '∞' : room.max_members ?? 10;
                      const collab = isRoomCollaborative(room);

                      return (
                        <div
                          key={room.id}
                          className="rounded-3xl mono-surface p-5 sm:p-6 flex flex-col justify-between gap-5 transition-transform duration-300 hover:-translate-y-0.5"
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div className="min-w-0 space-y-1">
                              <div className="text-[18px] font-bold text-white truncate leading-snug">
                                {room.title || `Комната ${room.host_name}`}
                              </div>
                              <div className="text-[13px] text-zinc-400 truncate">
                                {room.host_name || 'Хост'} ·{' '}
                                {collab ? 'Общее управление' : 'Только хост'}
                                {room.require_approval ? ' · по заявке' : ''}
                              </div>
                            </div>

                            <div className="flex items-center gap-2.5 shrink-0">
                              {room.participants && room.participants.length > 0 && (
                                <div className="flex items-center -space-x-2">
                                  {room.participants.slice(0, 4).map((p) => (
                                    <div
                                      key={p.id}
                                      className={`relative w-8 h-8 rounded-full overflow-hidden bg-zinc-800 ring-2 ${
                                        isLightTheme ? 'ring-white' : 'ring-[#0b0b0e]'
                                      }`}
                                      title={p.display_name}
                                    >
                                      {p.avatar_url ? (
                                        <img
                                          src={p.avatar_url}
                                          alt=""
                                          className="w-full h-full object-cover"
                                        />
                                      ) : (
                                        <User className="w-4 h-4 m-2 text-zinc-400" />
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                              <span className="text-[13px] font-medium text-zinc-400">
                                {count}/{cap}
                              </span>
                            </div>
                          </div>

                          {isRoomPlayableTrack(room.track_json) && (
                            <div className="flex items-center gap-3.5 p-3 rounded-2xl bg-white/[0.04]">
                              <div className="w-14 h-14 rounded-xl overflow-hidden bg-zinc-900 shrink-0 flex items-center justify-center">
                                {room.track_json.coverUrl ? (
                                  <img
                                    src={room.track_json.coverUrl}
                                    alt=""
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <Headphones className="w-5 h-5 text-zinc-500" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-[15px] font-semibold text-white truncate">
                                  {room.track_json.title}
                                </div>
                                <div className="text-[13px] text-zinc-400 truncate mt-0.5">
                                  {room.track_json.artist}
                                </div>
                              </div>
                            </div>
                          )}

                          <button
                            type="button"
                            disabled={roomBusy || isMine}
                            onClick={() => handleJoinRoom(room.id)}
                            className={`w-full h-11 rounded-2xl text-[14px] font-semibold transition-colors cursor-pointer ${
                              isMine
                                ? 'bg-white/[0.08] text-zinc-300 cursor-default'
                                : 'bg-white text-black hover:bg-zinc-200'
                            }`}
                          >
                            {isMine
                              ? 'Вы в этой комнате'
                              : room.require_approval
                                ? 'Запросить вход'
                                : 'Войти'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </motion.div>
          )}
        </div>

        {/* ==================== CREATE ROOM MODAL ==================== */}
        <CreateRoomModal
          open={createModalOpen}
          isLightTheme={isLightTheme}
          defaultTitlePlaceholder={`Комната ${user.displayName}`}
          title={newRoomTitle}
          onTitleChange={setNewRoomTitle}
          maxMembers={newRoomMaxMembers}
          onMaxMembersChange={setNewRoomMaxMembers}
          isPublic={newRoomIsPublic}
          onIsPublicChange={setNewRoomIsPublic}
          allowGuestControl={newRoomAllowGuestControl}
          onAllowGuestControlChange={setNewRoomAllowGuestControl}
          requireApproval={newRoomRequireApproval}
          onRequireApprovalChange={setNewRoomRequireApproval}
          busy={roomBusy}
          onClose={() => setCreateModalOpen(false)}
          onSubmit={handleCreateRoomSubmit}
        />

        {/* Confirmation Modal for Removing Friend / Inviting to Room */}
        <ConfirmModal
          open={Boolean(pendingConfirm)}
          title={
            pendingConfirm?.kind === 'remove'
              ? `Удалить ${pendingConfirm.item.friend.display_name} из друзей?`
              : pendingConfirm?.kind === 'invite'
                ? `Пригласить ${pendingConfirm.friendName} в комнату?`
                : ''
          }
          description={
            pendingConfirm?.kind === 'remove'
              ? 'Пользователь будет удалён из вашего списка друзей.'
              : `Отправить приглашение в «${activeRoom?.title || 'Комнату'}»?`
          }
          confirmLabel={pendingConfirm?.kind === 'remove' ? 'Удалить' : 'Пригласить'}
          danger={pendingConfirm?.kind === 'remove'}
          accentColor={pendingConfirm?.kind === 'invite' ? pendingConfirm.accent : '#f43f5e'}
          onCancel={() => setPendingConfirm(null)}
          onConfirm={() => {
            if (pendingConfirm?.kind === 'remove') {
              handleRemoveFriend(pendingConfirm.item);
            } else if (pendingConfirm?.kind === 'invite') {
              handleInviteFriend(pendingConfirm.friendId, pendingConfirm.friendName);
            }
            setPendingConfirm(null);
          }}
        />
      </div>
    </div>
  );
};
