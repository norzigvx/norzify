import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Users,
  UserPlus,
  Search,
  Radio,
  Play,
  Check,
  X,
  Copy,
  LogOut,
  Headphones,
  User,
  Loader2,
  Trash2,
  Globe,
  Lock,
  Shield,
  Send,
  Crown,
  PauseCircle,
  Hash,
  Plus,
  Clock,
  ListMusic,
  Orbit
} from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import { CosmicParticlesBackdrop } from '../CosmicParticlesBackdrop';
import {
  acceptFriendRequest,
  CloudProfile,
  formatNorziTag,
  FriendshipItem,
  getCloudFriendships,
  getIncomingPlaylistShares,
  getMyRoomRequests,
  getPublicListeningRooms,
  hasCloudSession,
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
  getProfilePanelStyle
} from '../ProfileFrames';
import { getNickGradientStyle } from '../NickGradients';
import { ConfirmModal } from '../Modals/ConfirmModal';
import { TiltCard3D } from '../TiltCard3D';

function isRecentlyOnline(lastSeen: string | null | undefined): boolean {
  if (!lastSeen) return false;
  return Date.now() - new Date(lastSeen).getTime() < 95 * 1000;
}

const MAX_MEMBERS_OPTIONS = [
  { label: '2', value: 2 },
  { label: '4', value: 4 },
  { label: '6', value: 6 },
  { label: '10', value: 10 },
  { label: '25', value: 25 },
  { label: '∞', value: 999 }
];

type SocialTab = 'friends' | 'rooms';

export const FriendsView: React.FC = () => {
  const {
    user,
    settings,
    activeRoom,
    isRoomHost,
    guestLocalPaused,
    roomParticipants,
    openAuthModal,
    playTrack,
    hostListeningRoom,
    joinListeningRoom,
    leaveListeningRoom,
    restoreHostedRoom,
    refreshRoomParticipants,
    refreshSharedPlaylists,
    openFriendProfile,
    openUserTasteMap,
    setToast
  } = usePlayerStore();
  const [friendFilter, setFriendFilter] = useState<'all' | 'online' | 'listening'>('all');

  const isLightTheme = settings.theme === 'pure-white' || settings.theme.startsWith('white-');

  const [socialTab, setSocialTab] = useState<SocialTab>('friends');
  const [friendships, setFriendships] = useState<FriendshipItem[]>([]);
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
  const [pendingConfirm, setPendingConfirm] = useState<
    | { kind: 'remove'; item: FriendshipItem }
    | { kind: 'invite'; friendId: string; friendName: string; accent: string }
    | null
  >(null);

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
        refreshRoomParticipants(),
        restoreHostedRoom()
      ]);
      setFriendships(friends);
      setPublicRooms(rooms);
      setRoomRequests(reqs);
      setPlaylistShares(plShares);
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
            setToast('Хост одобрил ваш вход в комнату!');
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
    setToast(`${item.friend.display_name} теперь в друзьях!`);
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
        requireApproval: newRoomRequireApproval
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
      setToast('Запрос на вход одобрен!');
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
        <div className="max-w-md w-full rounded-3xl mono-surface p-8 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl border border-white/10 bg-white/[0.05] flex items-center justify-center mb-4">
            <Users className="w-7 h-7 text-white" />
          </div>
          <h2 className="text-xl font-bold text-white">Друзья и Комнаты</h2>
          <p className="text-xs text-zinc-400 mt-2.5 leading-relaxed">
            {user
              ? 'Перезайдите в облачный аккаунт через почту+пароль или Google, чтобы пользоваться друзьями и комнатами.'
              : 'Войдите или зарегистрируйтесь, чтобы добавлять друзей, смотреть их статистику и слушать музыку синхронно.'}
          </p>
          <div className="mt-6 flex gap-2.5 justify-center">
            <button
              onClick={() => openAuthModal('login')}
              className="px-5 py-2.5 rounded-xl bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors"
            >
              Войти
            </button>
            <button
              onClick={() => openAuthModal('register')}
              className="px-5 py-2.5 rounded-xl border border-white/10 bg-white/[0.05] text-white text-xs font-semibold hover:bg-white/10 transition-colors"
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

  return (
    <div className="relative h-full overflow-hidden">
      <CosmicParticlesBackdrop />
      <div className="relative z-10 h-full overflow-y-auto sidebar-safe-inset">
      <div className="px-6 sm:px-8 pt-6 pb-20 max-w-5xl mx-auto space-y-6">
        {/* ==================== MINIMALIST HEADER + SPLIT TABS ==================== */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 p-1 rounded-2xl mono-surface">
            <button
              type="button"
              onClick={() => setSocialTab('friends')}
              data-active-tab={socialTab === 'friends' ? 'true' : undefined}
              className={`relative px-5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all ${
                socialTab === 'friends'
                  ? isLightTheme
                    ? 'bg-black text-white shadow'
                    : 'bg-white text-black shadow'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Друзья</span>
              {accepted.length > 0 && (
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                    socialTab === 'friends'
                      ? isLightTheme
                        ? 'bg-white/20 text-white'
                        : 'bg-black/15 text-black'
                      : 'bg-white/10 text-zinc-300'
                  }`}
                >
                  {accepted.length}
                </span>
              )}
              {incomingFriends.length > 0 && (
                <span className="w-2 h-2 rounded-full bg-rose-500" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setSocialTab('rooms')}
              data-active-tab={socialTab === 'rooms' ? 'true' : undefined}
              className={`relative px-5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all ${
                socialTab === 'rooms'
                  ? isLightTheme
                    ? 'bg-black text-white shadow'
                    : 'bg-white text-black shadow'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              <span>Комнаты</span>
              {publicRooms.length > 0 && (
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                    socialTab === 'rooms'
                      ? isLightTheme
                        ? 'bg-white/20 text-white'
                        : 'bg-black/15 text-black'
                      : 'bg-white/10 text-zinc-300'
                  }`}
                >
                  {publicRooms.length}
                </span>
              )}
              {incomingRoomReqs.length > 0 && (
                <span className="w-2 h-2 rounded-full bg-rose-500" />
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(formatNorziTag(user.numericId));
              setToast(`ID ${formatNorziTag(user.numericId)} скопирован`);
            }}
            className="group flex items-center gap-2 px-3.5 py-2 rounded-2xl mono-surface hover:bg-white/[0.08] transition-all"
            title="Скопировать ваш Norzify ID"
          >
            <Hash className="w-3.5 h-3.5 text-zinc-400" />
            <span className="text-xs font-mono font-bold text-white tracking-wider">
              {formatNorziTag(user.numericId)}
            </span>
            <span className="text-[11px] text-zinc-400 border-l border-white/10 pl-2">
              @{user.username}
            </span>
            <Copy className="w-3 h-3 text-zinc-500 group-hover:text-white transition-colors" />
          </button>
        </div>

        {/* ==================== TAB 1: ДРУЗЬЯ ==================== */}
        {socialTab === 'friends' && (
          <motion.div
            key="tab-friends"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22 }}
            className="space-y-6"
          >
            {/* Modern Minimalist Friend Search */}
            <section className="space-y-3">
              <form onSubmit={handleSearchUsers} className="relative">
                <TiltCard3D
                  maxTilt={5.5}
                  lift={2}
                  className="flex items-center rounded-2xl mono-surface border border-white/[0.10] focus-within:border-white/30 transition-all overflow-hidden"
                >
                  <Search className="w-4 h-4 text-zinc-400 ml-4 shrink-0 relative z-10" />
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
                    placeholder="Найти друга по @username, имени или ID (NRZ-...)..."
                    className="relative z-10 flex-1 h-12 px-3.5 bg-transparent text-sm text-white placeholder-zinc-500 focus:outline-none"
                  />
                  {userQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setUserQuery('');
                        setSearchResults([]);
                        setHasSearched(false);
                      }}
                      className="relative z-10 p-2 text-zinc-400 hover:text-white transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={searching || !userQuery.trim()}
                    className={`relative z-10 m-1.5 h-9 px-4 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all disabled:opacity-40 ${
                      isLightTheme
                        ? 'bg-black text-white hover:bg-zinc-800'
                        : 'bg-white text-black hover:bg-zinc-200'
                    }`}
                  >
                    {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <span>Найти</span>}
                  </button>
                </TiltCard3D>
              </form>

              {/* Search Results */}
              <AnimatePresence>
                {hasSearched && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="space-y-2"
                  >
                    {searchResults.length === 0 && !searching ? (
                      <div className="py-6 text-center text-xs text-zinc-500 rounded-2xl mono-surface">
                        По запросу «{userQuery}» никого не найдено
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {searchResults.map((prof) => {
                          const rel = getRelationState(prof.id);
                          const { avatarFrame } = decodeProfileFrames(prof.badge);
                          const online = isRecentlyOnline(prof.last_seen);
                          const profAccent = (prof.accent_color || '#ffffff').trim();
                          return (
                            <motion.div
                              key={prof.id}
                              initial={{ opacity: 0, scale: 0.98 }}
                              animate={{ opacity: 1, scale: 1 }}
                            >
                              <TiltCard3D
                                maxTilt={10}
                                glowColor={`${profAccent}3D`}
                                borderGlowColor={`${profAccent}E8`}
                                onClick={() => openFriendProfile(prof.id)}
                                style={{ borderColor: `${profAccent}28` }}
                                className="group flex items-center justify-between gap-3 p-3.5 rounded-2xl mono-surface border hover:bg-white/[0.07] cursor-pointer overflow-hidden"
                              >
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="relative w-11 h-11 shrink-0">
                                  <div className="w-11 h-11 rounded-full overflow-hidden bg-white/10 border border-white/15 flex items-center justify-center">
                                    {prof.avatar_url ? (
                                      <img src={prof.avatar_url} alt={prof.display_name} className="w-full h-full object-cover" />
                                    ) : (
                                      <User className="w-5 h-5 text-zinc-400" />
                                    )}
                                  </div>
                                  <AvatarFrameOverlay frameId={avatarFrame} />
                                  <span
                                    className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#0a0a0e] ${
                                      online ? 'bg-emerald-400' : 'bg-zinc-600'
                                    }`}
                                  />
                                </div>
                                <div className="min-w-0">
                                  <div className="text-sm font-semibold text-white truncate">
                                    {prof.display_name}
                                  </div>
                                  <div className="text-[11px] text-zinc-400 truncate">
                                    @{prof.username} · {formatNorziTag(prof.numeric_id)}
                                  </div>
                                </div>
                              </div>

                              <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                                {rel === 'friend' ? (
                                  <span className="px-3 py-1.5 rounded-xl text-[11px] font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
                                    В друзьях
                                  </span>
                                ) : rel === 'outgoing' ? (
                                  <span className="px-3 py-1.5 rounded-xl text-[11px] font-medium bg-white/[0.06] text-zinc-400 border border-white/[0.10]">
                                    Отправлено
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleAddFriend(prof)}
                                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all ${
                                      isLightTheme
                                        ? 'bg-black text-white hover:bg-zinc-800'
                                        : 'bg-white text-black hover:bg-zinc-200'
                                    }`}
                                  >
                                    <UserPlus className="w-3.5 h-3.5" />
                                    <span>Добавить</span>
                                  </button>
                                )}
                              </div>
                              </TiltCard3D>
                            </motion.div>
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
              <section className="space-y-2.5">
                <div className="text-xs font-semibold text-zinc-400 px-1">
                  Входящие плейлисты ({playlistShares.length})
                </div>
                <div className="space-y-2">
                  {playlistShares.map((sh) => (
                    <div
                      key={sh.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl mono-surface"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-white/[0.07] shrink-0 flex items-center justify-center">
                          <ListMusic className="w-4 h-4 text-white" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">
                            {sh.owner_profile?.display_name || 'Друг'} поделился плейлистом «{sh.playlist?.name || 'Плейлист'}»
                          </div>
                          <div className="text-[11px] text-zinc-400">
                            @{sh.owner_profile?.username || 'user'} · {Array.isArray(sh.playlist?.tracks_json) ? sh.playlist.tracks_json.length : 0} треков
                          </div>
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
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition-colors ${
                            isLightTheme ? 'bg-black text-white' : 'bg-white text-black hover:bg-zinc-200'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          Принять
                        </button>
                        <button
                          onClick={async () => {
                            await respondPlaylistShare(sh.id, false);
                            loadAllSocial(true);
                          }}
                          className="p-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-400 hover:text-white transition-colors"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Incoming Friend Requests */}
            {incomingFriends.length > 0 && (
              <section className="space-y-2.5">
                <div className="text-xs font-semibold text-zinc-400 px-1">
                  Входящие заявки ({incomingFriends.length})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {incomingFriends.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 p-3.5 rounded-2xl mono-surface"
                    >
                      <div
                        onClick={() => openFriendProfile(item.friend.id)}
                        className="flex items-center gap-3 min-w-0 cursor-pointer"
                      >
                        <div className="w-10 h-10 rounded-full overflow-hidden bg-white/10 shrink-0 flex items-center justify-center">
                          {item.friend.avatar_url ? (
                            <img src={item.friend.avatar_url} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <User className="w-4 h-4 text-zinc-400" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white truncate">{item.friend.display_name}</div>
                          <div className="text-[11px] text-zinc-400 truncate">@{item.friend.username}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => handleAcceptFriend(item)}
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition-colors ${
                            isLightTheme ? 'bg-black text-white' : 'bg-white text-black hover:bg-zinc-200'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          Принять
                        </button>
                        <button
                          onClick={() => handleRemoveFriend(item)}
                          className="p-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-400 hover:text-white transition-colors"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* ==================== ЖИВАЯ СВОДКА ДРУЗЕЙ (3 KPI-ПЛИТКИ) ==================== */}
            {accepted.length > 0 && (() => {
              const onlineList = accepted.filter((it) => isRecentlyOnline(it.friend.last_seen));
              const listeningNow = onlineList.filter((it) => Boolean(it.friend.current_track));
              const inRoomList = onlineList.filter((it) => Boolean(it.friend.active_room_id));
              const mixQueue = accepted
                .map((it) => it.friend.current_track)
                .filter((t): t is NonNullable<typeof t> => Boolean(t));
              return (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <TiltCard3D
                    maxTilt={7}
                    lift={2}
                    onClick={() => setFriendFilter((f) => (f === 'online' ? 'all' : 'online'))}
                    className={`rounded-2xl mono-surface border p-4 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                      friendFilter === 'online' ? 'border-emerald-400/50' : 'border-white/[0.08]'
                    }`}
                  >
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                        В сети сейчас
                      </div>
                      <div className="text-2xl font-bold text-white mt-1 tabular-nums">{onlineList.length}</div>
                    </div>
                    <div className="flex items-center -space-x-2">
                      {onlineList.slice(0, 4).map((it) => (
                        <div
                          key={`on-${it.id}`}
                          className="w-8 h-8 rounded-full overflow-hidden border-2 border-black bg-zinc-900 flex items-center justify-center"
                        >
                          {it.friend.avatar_url ? (
                            <img src={it.friend.avatar_url} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <User className="w-3.5 h-3.5 text-zinc-500" />
                          )}
                        </div>
                      ))}
                    </div>
                  </TiltCard3D>

                  <TiltCard3D
                    maxTilt={7}
                    lift={2}
                    onClick={() => {
                      if (mixQueue.length > 0) playTrack(mixQueue[0], mixQueue);
                      else setFriendFilter('listening');
                    }}
                    className="rounded-2xl mono-surface border border-white/[0.08] p-4 flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                        Микс друзей
                      </div>
                      <div className="text-2xl font-bold text-white mt-1 tabular-nums">
                        {listeningNow.length}{' '}
                        <span className="text-xs font-normal text-zinc-400">в эфире</span>
                      </div>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-white/[0.08] border border-white/[0.12] flex items-center justify-center text-white shrink-0">
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </div>
                  </TiltCard3D>

                  <TiltCard3D
                    maxTilt={7}
                    lift={2}
                    onClick={() => setSocialTab('rooms')}
                    className="rounded-2xl mono-surface border border-white/[0.08] p-4 flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                        В комнатах
                      </div>
                      <div className="text-2xl font-bold text-white mt-1 tabular-nums">{inRoomList.length}</div>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-white/[0.08] border border-white/[0.12] flex items-center justify-center text-emerald-400 shrink-0">
                      <Radio className="w-4 h-4" />
                    </div>
                  </TiltCard3D>
                </div>
              );
            })()}

            {/* ==================== ЧТО СЛУШАЮТ ДРУЗЬЯ ==================== */}
            {(() => {
              const listeningFriends = accepted
                .filter((it) => isRecentlyOnline(it.friend.last_seen) && Boolean(it.friend.current_track))
                .sort((a, b) => Number(Boolean(b.friend.is_playing)) - Number(Boolean(a.friend.is_playing)));
              if (listeningFriends.length === 0) return null;
              const liveQueue = listeningFriends
                .map((it) => it.friend.current_track)
                .filter((t): t is NonNullable<typeof t> => Boolean(t));
              return (
                <section className="space-y-3">
                  <div className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      <h2 className="text-base font-bold text-white">Что слушают друзья</h2>
                      <span className="text-xs font-mono text-zinc-400">({listeningFriends.length})</span>
                    </div>
                    {liveQueue.length > 0 && (
                      <button
                        type="button"
                        onClick={() => playTrack(liveQueue[0], liveQueue)}
                        className="h-7 px-3 rounded-xl bg-white text-black text-[11px] font-bold inline-flex items-center gap-1.5 hover:bg-zinc-200 transition-colors cursor-pointer"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>Слушать всё</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {listeningFriends.map((item) => {
                      const fr = item.friend;
                      const tr = fr.current_track!;
                      const frAccent = (fr.accent_color || '#ffffff').trim();
                      return (
                        <TiltCard3D
                          key={`fl-${item.id}`}
                          maxTilt={9}
                          glowColor={`${frAccent}38`}
                          borderGlowColor={`${frAccent}E0`}
                          onClick={() => playTrack(tr, liveQueue)}
                          style={{
                            borderColor: `${frAccent}32`,
                            boxShadow: `0 14px 36px rgba(0,0,0,0.34), 0 0 24px ${frAccent}16`
                          }}
                          className="group relative rounded-2xl mono-surface border p-3 overflow-hidden flex items-center gap-3.5 cursor-pointer"
                        >
                          {tr.coverUrl && (
                            <img
                              src={tr.coverUrl}
                              alt=""
                              className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-15 blur-2xl scale-125"
                            />
                          )}
                          <div
                            style={{
                              background: `radial-gradient(circle at 92% 14%, ${frAccent}28 0%, transparent 62%)`
                            }}
                            className="pointer-events-none absolute inset-0"
                          />

                          {/* Track Cover + Friend Avatar Badge on Track */}
                          <div className="relative z-10 shrink-0">
                            <div className="relative w-14 h-14 rounded-xl overflow-hidden bg-zinc-900 border border-white/15 shadow-lg flex items-center justify-center">
                              {tr.coverUrl ? (
                                <img
                                  src={tr.coverUrl}
                                  alt={tr.title}
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                />
                              ) : (
                                <Headphones className="w-5 h-5 text-zinc-500" />
                              )}
                              <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                <Play className="w-4 h-4 fill-white text-white ml-0.5" />
                              </div>
                            </div>

                            {/* Friend Avatar overlaid on the track */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openFriendProfile(fr.id);
                              }}
                              title={`${fr.display_name} (@${fr.username})`}
                              style={{ borderColor: frAccent }}
                              className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full overflow-hidden bg-zinc-950 border-2 shadow-lg flex items-center justify-center hover:scale-110 transition-transform cursor-pointer z-20"
                            >
                              {fr.avatar_url ? (
                                <img src={fr.avatar_url} alt={fr.display_name} className="w-full h-full object-cover" />
                              ) : (
                                <User className="w-3.5 h-3.5 text-zinc-400" />
                              )}
                            </button>
                          </div>

                          <div className="relative z-10 min-w-0 flex-1">
                            <div className="text-xs font-bold text-white truncate">{tr.title}</div>
                            <div className="text-[11px] text-zinc-300 truncate mt-0.5">{tr.artist}</div>
                            <div className="flex items-center gap-1.5 mt-1.5">
                              <span
                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                  fr.is_playing ? 'bg-emerald-400 animate-pulse' : 'bg-zinc-500'
                                }`}
                              />
                              <span className="text-[10px] text-zinc-400 truncate">
                                {fr.is_playing ? fr.display_name : `${fr.display_name} · пауза`}
                              </span>
                            </div>
                          </div>
                        </TiltCard3D>
                      );
                    })}
                  </div>
                </section>
              );
            })()}

            {/* ==================== КАРТЫ ВКУСА ДРУЗЕЙ ==================== */}
            {accepted.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <Orbit className="w-4 h-4 text-zinc-300" />
                    <h2 className="text-base font-bold text-white">Карты вкуса друзей</h2>
                  </div>
                  <span className="text-[11px] text-zinc-400">3D-созвездия и сравнение</span>
                </div>
                <div className="flex items-stretch gap-3.5 overflow-x-auto py-2 px-1 -mx-1">
                  {accepted.slice(0, 12).map((item) => {
                    const fr = item.friend;
                    const frAccent = (fr.accent_color || '#8B5CF6').trim();
                    const { nickGradient } = decodeProfileFrames(fr.badge);
                    return (
                      <TiltCard3D
                        key={`tm-${item.id}`}
                        maxTilt={10}
                        lift={4}
                        onClick={() => openUserTasteMap(fr.id)}
                        style={{
                          borderColor: `${frAccent}38`,
                          background: `radial-gradient(circle at 22% 20%, ${frAccent}28 0%, rgba(10,10,16,0.92) 72%)`
                        }}
                        className="group relative w-44 shrink-0 rounded-2xl border p-3.5 flex flex-col justify-between gap-3 overflow-hidden cursor-pointer"
                      >
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 opacity-40 bg-pattern-stars"
                        />
                        <div className="relative z-10 flex items-center gap-2.5 min-w-0">
                          <div
                            style={{ borderColor: frAccent }}
                            className="w-9 h-9 rounded-full overflow-hidden bg-zinc-900 border-2 shrink-0 flex items-center justify-center"
                          >
                            {fr.avatar_url ? (
                              <img src={fr.avatar_url} alt={fr.display_name} className="w-full h-full object-cover" />
                            ) : (
                              <User className="w-4 h-4 text-zinc-500" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div
                              style={getNickGradientStyle(nickGradient)}
                              className="text-xs font-bold text-white truncate"
                            >
                              {fr.display_name}
                            </div>
                            <div className="text-[10px] text-zinc-400 truncate">@{fr.username}</div>
                          </div>
                        </div>
                        <div className="relative z-10 flex items-center justify-between text-[11px] font-semibold text-zinc-200 group-hover:text-white">
                          <span>Открыть карту</span>
                          <Orbit className="w-3.5 h-3.5 transition-transform duration-500 group-hover:rotate-90" style={{ color: frAccent }} />
                        </div>
                      </TiltCard3D>
                    );
                  })}
                </div>
              </section>
            )}

            {/* ==================== НЕДАВНИЕ ТРЕКИ ДРУЗЕЙ (ОФФЛАЙН-ЛЕНТА) ==================== */}
            {(() => {
              const recentOffline = accepted.filter(
                (it) => !isRecentlyOnline(it.friend.last_seen) && Boolean(it.friend.current_track)
              );
              if (recentOffline.length === 0) return null;
              const q = recentOffline
                .map((it) => it.friend.current_track)
                .filter((t): t is NonNullable<typeof t> => Boolean(t));
              return (
                <section className="space-y-3">
                  <div className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-zinc-400" />
                      <h2 className="text-base font-bold text-white">Недавняя музыка друзей</h2>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {recentOffline.slice(0, 6).map((item) => {
                      const fr = item.friend;
                      const tr = fr.current_track!;
                      return (
                        <button
                          key={`rec-${item.id}`}
                          type="button"
                          onClick={() => playTrack(tr, q)}
                          className="group flex items-center gap-3 p-2.5 rounded-2xl mono-surface border border-white/[0.08] hover:border-white/20 text-left transition-all cursor-pointer min-w-0"
                        >
                          <div className="relative w-11 h-11 rounded-xl overflow-hidden bg-zinc-900 shrink-0 flex items-center justify-center">
                            {tr.coverUrl ? (
                              <img src={tr.coverUrl} alt="" className="w-full h-full object-cover" />
                            ) : (
                              <Headphones className="w-4 h-4 text-zinc-500" />
                            )}
                            <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                              <Play className="w-3.5 h-3.5 fill-white text-white ml-0.5" />
                            </div>
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-white truncate">{tr.title}</div>
                            <div className="text-[11px] text-zinc-400 truncate">{tr.artist}</div>
                            <div className="text-[10px] text-zinc-500 truncate mt-0.5">Слушал(а): {fr.display_name}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })()}

            {/* Accepted Friends List */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <h2 className="text-base font-bold text-white">Ваши друзья</h2>
                <div className="flex items-center gap-1.5">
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
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                          friendFilter === f.id
                            ? 'bg-white text-black border-white'
                            : 'bg-white/[0.04] hover:bg-white/[0.10] text-zinc-300 border-white/[0.08]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                </div>
              </div>

              {(!hasLoadedOnce || loading) && accepted.length === 0 ? (
                <div className="rounded-3xl mono-surface p-10 flex flex-col items-center justify-center gap-3 text-zinc-400">
                  <Loader2 className="w-6 h-6 animate-spin text-white" />
                  <span className="text-xs">Загружаем друзей...</span>
                </div>
              ) : accepted.length === 0 ? (
                <div className="rounded-3xl mono-surface p-10 text-center space-y-2">
                  <Users className="w-8 h-8 text-zinc-500 mx-auto" />
                  <div className="text-sm font-semibold text-white">Список друзей пока пуст</div>
                  <p className="text-xs text-zinc-400">
                    Воспользуйтесь поиском выше, чтобы найти друзей по @username или ID
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2">
                  {accepted
                    .filter((it) => {
                      if (friendFilter === 'online') return isRecentlyOnline(it.friend.last_seen);
                      if (friendFilter === 'listening')
                        return isRecentlyOnline(it.friend.last_seen) && Boolean(it.friend.current_track);
                      return true;
                    })
                    .map((item) => {
                    const fr = item.friend;
                    const online = isRecentlyOnline(fr.last_seen);
                    const liveTrack = online && fr.is_playing && fr.current_track ? fr.current_track : null;
                    const { avatarFrame, cardFrame, nickGradient, panelTheme } = decodeProfileFrames(fr.badge);
                    const friendAccent = (fr.accent_color || '#ffffff').trim();
                    const panelBgStyle = getProfilePanelStyle(panelTheme);
                    const allowBloom = panelTheme.bloom !== false;

                    return (
                      <TiltCard3D
                        key={item.id}
                        maxTilt={8}
                        glowColor={allowBloom ? `${friendAccent}3D` : 'transparent'}
                        borderGlowColor={`${friendAccent}E8`}
                        onClick={() => openFriendProfile(fr.id)}
                        style={{
                          ...panelBgStyle,
                          borderColor: `${friendAccent}30`,
                          boxShadow: allowBloom
                            ? `0 12px 32px rgba(0,0,0,0.28), 0 0 26px ${friendAccent}14`
                            : '0 10px 26px rgba(0,0,0,0.35)'
                        }}
                        className="group relative rounded-2xl mono-surface border hover:bg-white/[0.06] p-4 cursor-pointer flex flex-col gap-3 overflow-visible"
                      >
                        <ProfileCardFrameOverlay frameId={cardFrame} compact />
                        {/* Friend's Profile Color Bloom (clipped cleanly to card radius) */}
                        {allowBloom && (
                          <div className="pointer-events-none absolute inset-0 rounded-[inherit] overflow-hidden">
                            <div
                              style={{
                                background: `radial-gradient(circle at 90% 12%, ${friendAccent}34 0%, transparent 62%)`
                              }}
                              className="absolute inset-0"
                            />
                          </div>
                        )}
                        <div className="relative z-10 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-4 min-w-0">
                            <div className="relative w-12 h-12 shrink-0">
                              <div className="w-12 h-12 rounded-full overflow-hidden bg-white/10 border border-white/15 flex items-center justify-center">
                                {fr.avatar_url ? (
                                  <img src={fr.avatar_url} alt={fr.display_name} className="w-full h-full object-cover" />
                                ) : (
                                  <User className="w-5 h-5 text-zinc-400" />
                                )}
                              </div>
                              <AvatarFrameOverlay frameId={avatarFrame} />
                              <span
                                className={`absolute -bottom-0.5 -right-0.5 z-30 w-3.5 h-3.5 rounded-full border-2 border-[#0a0a0e] ${
                                  online ? 'bg-emerald-400' : 'bg-zinc-600'
                                }`}
                              />
                            </div>
                            <div className="min-w-0">
                              <div
                                style={getNickGradientStyle(nickGradient)}
                                className="text-sm font-bold text-white truncate"
                              >
                                {fr.display_name}
                              </div>
                              <div className="text-[11px] text-zinc-400 truncate">
                                @{fr.username} · {online ? (liveTrack ? 'Слушает сейчас' : 'В сети · На паузе') : 'Не в сети'}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                            {activeRoom && isRoomHost && (
                              <button
                                onClick={() =>
                                  setPendingConfirm({
                                    kind: 'invite',
                                    friendId: fr.id,
                                    friendName: fr.display_name,
                                    accent: friendAccent
                                  })
                                }
                                className="p-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.14] text-zinc-300 hover:text-white transition-colors"
                                title="Пригласить в комнату"
                              >
                                <Send className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              onClick={() => setPendingConfirm({ kind: 'remove', item })}
                              className="p-2 rounded-xl text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 opacity-0 group-hover:opacity-100 transition-all"
                              title="Удалить из друзей"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Show current track ONLY if online and actively playing */}
                        {liveTrack && (
                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                              playTrack(liveTrack);
                            }}
                            className="flex items-center gap-2.5 p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.07] transition-colors"
                          >
                            <div className="w-9 h-9 rounded-lg overflow-hidden bg-zinc-900 shrink-0">
                              {liveTrack.coverUrl ? (
                                <img src={liveTrack.coverUrl} alt="" className="w-full h-full object-cover" />
                              ) : (
                                <Headphones className="w-4 h-4 m-2.5 text-zinc-500" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-semibold text-white truncate">{liveTrack.title}</div>
                              <div className="text-[10px] text-zinc-400 truncate">{liveTrack.artist}</div>
                            </div>
                            <div className="w-7 h-7 rounded-full bg-white text-black flex items-center justify-center shrink-0">
                              <Play className="w-3 h-3 fill-current ml-0.5" />
                            </div>
                          </div>
                        )}
                      </TiltCard3D>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Outgoing Friend Requests (Minimalist Strip) */}
            {outgoingFriends.length > 0 && (
              <section className="space-y-2.5 pt-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-400 px-1">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Отправленные заявки ({outgoingFriends.length})</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {outgoingFriends.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl mono-surface"
                    >
                      <div
                        onClick={() => openFriendProfile(item.friend.id)}
                        className="flex items-center gap-2.5 min-w-0 cursor-pointer"
                      >
                        <div className="w-8 h-8 rounded-full overflow-hidden bg-white/10 shrink-0 flex items-center justify-center">
                          {item.friend.avatar_url ? (
                            <img src={item.friend.avatar_url} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <User className="w-4 h-4 text-zinc-400" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">{item.friend.display_name}</div>
                          <div className="text-[10px] text-zinc-400 truncate">@{item.friend.username}</div>
                        </div>
                      </div>
                      <button
                        onClick={() => handleRemoveFriend(item)}
                        className="px-2.5 py-1 rounded-lg text-[10px] font-medium text-zinc-400 hover:text-white bg-white/[0.05] hover:bg-white/[0.12] transition-colors shrink-0"
                        title="Отменить заявку"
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
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22 }}
            className="space-y-6"
          >
            {/* Room Action Strip or Active Room Card (3D Tilt + 1px Border Rim) */}
            {activeRoom ? (
              <TiltCard3D
                maxTilt={5.5}
                lift={2}
                className="rounded-3xl mono-surface border border-white/[0.10] p-6 space-y-5 overflow-hidden"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-widest text-emerald-400">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      {isRoomHost ? 'Вы хост комнаты' : 'Вы в комнате'}
                    </div>
                    <h2 className="text-xl font-bold text-white">{activeRoom.title}</h2>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                      <button
                        onClick={() => {
                          navigator.clipboard?.writeText(activeRoom.id);
                          setToast(`Код комнаты ${activeRoom.id} скопирован`);
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-white font-mono text-[11px] transition-colors"
                      >
                        <span>Код: {activeRoom.id}</span>
                        <Copy className="w-3 h-3" />
                      </button>
                      <span>· {activeRoom.is_public ? 'Публичная' : 'По коду'}</span>
                      <span>
                        · {Math.max(1, roomParticipants.length)}/
                        {(activeRoom.max_members ?? 10) >= 999 ? '∞' : (activeRoom.max_members ?? 10)}
                      </span>
                    </div>
                  </div>

                  <button
                    onClick={() => leaveListeningRoom()}
                    className="px-4 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/25 text-rose-300 text-xs font-semibold flex items-center gap-2 transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{isRoomHost ? 'Закрыть комнату' : 'Покинуть'}</span>
                  </button>
                </div>

                {guestLocalPaused && !isRoomHost && (
                  <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300">
                    <PauseCircle className="w-4 h-4 shrink-0" />
                    <span>Вы поставили локальную паузу — нажмите Play для синхронизации</span>
                  </div>
                )}

                {/* Participants Row */}
                {roomParticipants.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {roomParticipants.map((p) => {
                      const isHostUser = p.id === activeRoom.host_id;
                      return (
                        <button
                          key={p.id}
                          onClick={() => openFriendProfile(p.id)}
                          className="flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full bg-white/[0.05] hover:bg-white/[0.10] border border-white/[0.08] transition-colors"
                        >
                          <div className="relative w-6 h-6 rounded-full overflow-hidden bg-white/10 flex items-center justify-center">
                            {p.avatar_url ? (
                              <img src={p.avatar_url} alt="" className="w-full h-full object-cover" />
                            ) : (
                              <User className="w-3 h-3 text-zinc-400" />
                            )}
                          </div>
                          <span className="text-xs font-medium text-white">{p.display_name}</span>
                          {isHostUser && <Crown className="w-3 h-3 text-amber-400" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </TiltCard3D>
            ) : (
              <section className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(true)}
                  className={`h-12 px-5 rounded-2xl text-xs font-semibold flex items-center justify-center gap-2 shrink-0 transition-all ${
                    isLightTheme
                      ? 'bg-black text-white hover:bg-zinc-800'
                      : 'bg-white text-black hover:bg-zinc-200'
                  }`}
                >
                  <Plus className="w-4 h-4" />
                  <span>Создать комнату</span>
                </button>

                <TiltCard3D
                  maxTilt={5.5}
                  lift={2}
                  className="flex-1 rounded-2xl mono-surface border border-white/[0.10] focus-within:border-white/30 overflow-hidden"
                >
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleJoinRoom();
                    }}
                    className="relative z-10 flex items-center w-full"
                  >
                    <input
                      type="text"
                      value={roomCodeInput}
                      onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                      placeholder="Войти по коду комнаты..."
                      className="flex-1 h-12 px-4 bg-transparent text-xs font-mono tracking-wider text-white placeholder-zinc-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={roomBusy || !roomCodeInput.trim()}
                      className="m-1.5 h-9 px-4 rounded-xl bg-white/[0.10] hover:bg-white/[0.18] disabled:opacity-35 text-xs font-semibold text-white transition-colors"
                    >
                      {roomBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Войти'}
                    </button>
                  </form>
                </TiltCard3D>
              </section>
            )}

            {/* Incoming Room Invites / Join Requests */}
            {incomingRoomReqs.length > 0 && (
              <section className="space-y-2.5">
                <div className="text-xs font-semibold text-zinc-400 px-1">
                  Приглашения и запросы ({incomingRoomReqs.length})
                </div>
                <div className="space-y-2">
                  {incomingRoomReqs.map((req) => (
                    <div
                      key={req.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl mono-surface"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-full overflow-hidden bg-white/10 shrink-0 flex items-center justify-center">
                          {req.from_profile?.avatar_url ? (
                            <img src={req.from_profile.avatar_url} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <Radio className="w-4 h-4 text-zinc-300" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">
                            {req.kind === 'invite'
                              ? `${req.from_profile?.display_name || 'Друг'} приглашает в «${req.room?.title || 'Комнату'}»`
                              : `${req.from_profile?.display_name || 'Пользователь'} просит вход в комнату`}
                          </div>
                          <div className="text-[11px] text-zinc-400">@{req.from_profile?.username || 'user'}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => handleAcceptRoomRequest(req)}
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition-colors ${
                            isLightTheme ? 'bg-black text-white' : 'bg-white text-black hover:bg-zinc-200'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          {req.kind === 'invite' ? 'Войти' : 'Одобрить'}
                        </button>
                        <button
                          onClick={() => handleDeclineRoomRequest(req)}
                          className="p-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-400 hover:text-white transition-colors"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Rooms List — COMPLETELY HIDDEN when there are no public rooms */}
            {publicRooms.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-base font-bold text-white px-1">Комнаты</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {publicRooms.map((room) => {
                    const isMine = activeRoom?.id === room.id;
                    const count = Math.max(1, room.participants?.length || room.members_count || 1);
                    const cap = (room.max_members ?? 10) >= 999 ? '∞' : (room.max_members ?? 10);

                    return (
                      <TiltCard3D
                        key={room.id}
                        maxTilt={10}
                        lift={4}
                        className="rounded-2xl mono-surface border border-white/[0.08] p-4 flex flex-col justify-between gap-3.5 hover:bg-white/[0.06] overflow-hidden"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-white truncate">{room.title || `Комната ${room.host_name}`}</div>
                            <div className="text-[11px] text-zinc-400 mt-0.5 flex items-center gap-1.5">
                              <Crown className="w-3 h-3 text-amber-400 shrink-0" />
                              <span className="truncate">{room.host_name || 'Хост'}</span>
                              {room.require_approval && <Shield className="w-3 h-3 text-zinc-400" />}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {room.participants && room.participants.length > 0 && (
                              <div className="flex items-center -space-x-1.5">
                                {room.participants.slice(0, 4).map((p) => (
                                  <div
                                    key={p.id}
                                    className="relative w-6 h-6 rounded-full overflow-hidden bg-zinc-800 border border-[#0a0a0e]"
                                    title={p.display_name}
                                  >
                                    {p.avatar_url ? (
                                      <img src={p.avatar_url} alt="" className="w-full h-full object-cover" />
                                    ) : (
                                      <User className="w-3 h-3 m-1.5 text-zinc-400" />
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                            <span className="text-[11px] font-mono text-zinc-400">
                              {count}/{cap}
                            </span>
                          </div>
                        </div>

                        {room.track_json && (
                          <div className="flex items-center gap-2.5 p-2 rounded-xl bg-white/[0.04] border border-white/[0.06]">
                            <div className="w-8 h-8 rounded-lg overflow-hidden bg-zinc-900 shrink-0">
                              {room.track_json.coverUrl ? (
                                <img src={room.track_json.coverUrl} alt="" className="w-full h-full object-cover" />
                              ) : (
                                <Headphones className="w-3.5 h-3.5 m-2 text-zinc-500" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-semibold text-white truncate">{room.track_json.title}</div>
                              <div className="text-[10px] text-zinc-400 truncate">{room.track_json.artist}</div>
                            </div>
                          </div>
                        )}

                        <button
                          disabled={roomBusy || isMine}
                          onClick={() => handleJoinRoom(room.id)}
                          className={`w-full py-2 rounded-xl text-xs font-semibold transition-all ${
                            isMine
                              ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25 cursor-default'
                              : isLightTheme
                                ? 'bg-black text-white hover:bg-zinc-800'
                                : 'bg-white text-black hover:bg-zinc-200'
                          }`}
                        >
                          {isMine ? 'Вы в этой комнате' : room.require_approval ? 'Запросить вход' : 'Войти'}
                        </button>
                      </TiltCard3D>
                    );
                  })}
                </div>
              </section>
            )}
          </motion.div>
        )}
      </div>

      {/* ==================== CREATE ROOM MODAL ==================== */}
      {createModalOpen &&
        createPortal(
          <div
            onClick={() => setCreateModalOpen(false)}
            className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleCreateRoomSubmit}
              className="w-full max-w-md rounded-3xl mono-surface border border-white/15 p-6 space-y-5 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-white">Создать комнату</h3>
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-400">Название комнаты</label>
                <input
                  type="text"
                  value={newRoomTitle}
                  onChange={(e) => setNewRoomTitle(e.target.value)}
                  placeholder={`Комната ${user.displayName}`}
                  className="w-full h-11 px-3.5 rounded-xl bg-white/[0.06] border border-white/[0.12] text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-white/35"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-400">Максимум участников</label>
                <div className="grid grid-cols-6 gap-1.5">
                  {MAX_MEMBERS_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setNewRoomMaxMembers(opt.value)}
                      className={`py-2 rounded-xl text-xs font-semibold border transition-all ${
                        newRoomMaxMembers === opt.value
                          ? 'bg-white text-black border-white'
                          : 'bg-white/[0.04] text-zinc-300 border-white/[0.10] hover:bg-white/[0.08]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setNewRoomIsPublic(true)}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    newRoomIsPublic
                      ? 'bg-white text-black border-white'
                      : 'bg-white/[0.04] text-zinc-300 border-white/[0.10]'
                  }`}
                >
                  <Globe className="w-4 h-4 mb-1" />
                  <div className="text-xs font-semibold">Публичная</div>
                </button>
                <button
                  type="button"
                  onClick={() => setNewRoomIsPublic(false)}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    !newRoomIsPublic
                      ? 'bg-white text-black border-white'
                      : 'bg-white/[0.04] text-zinc-300 border-white/[0.10]'
                  }`}
                >
                  <Lock className="w-4 h-4 mb-1" />
                  <div className="text-xs font-semibold">По коду</div>
                </button>
              </div>

              <label className="flex items-center justify-between p-3 rounded-xl bg-white/[0.04] border border-white/[0.08] cursor-pointer">
                <div className="flex items-center gap-2 text-xs text-zinc-200">
                  <Shield className="w-4 h-4 text-zinc-400" />
                  <span>Вход только по одобрению</span>
                </div>
                <input
                  type="checkbox"
                  checked={newRoomRequireApproval}
                  onChange={(e) => setNewRoomRequireApproval(e.target.checked)}
                  className="accent-white w-4 h-4"
                />
              </label>

              <button
                type="submit"
                disabled={roomBusy}
                className="w-full h-11 rounded-xl bg-white text-black hover:bg-zinc-200 font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
              >
                {roomBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Создать и запустить'}
              </button>
            </motion.form>
          </div>,
          document.body
        )}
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
