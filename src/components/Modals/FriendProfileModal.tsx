import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  User,
  ShieldCheck,
  Clock,
  Music2,
  Heart,
  Play,
  Radio,
  Send,
  Calendar,
  Hash,
  Sparkles,
  Loader2,
  Headphones,
  UserPlus,
  UserMinus,
  Check
} from 'lucide-react';
import {
  fetchFriendDetails,
  formatNorziTag,
  FriendDetails,
  FriendshipItem,
  getCloudFriendships,
  removeFriendship,
  sendFriendRequest
} from '../../services/cloudService';
import { usePlayerStore } from '../../store/usePlayerStore';
import { Track } from '../../types';

interface FriendProfileModalProps {
  friendId: string | null;
  onClose: () => void;
  onInviteToRoom?: (friendId: string, friendName: string) => void;
  onJoinFriendRoom?: (roomId: string) => void;
}

function formatDuration(sec: number): string {
  if (!sec || !isFinite(sec)) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function formatHours(sec: number): string {
  const h = sec / 3600;
  if (h < 1) return `${Math.max(0, Math.round(sec / 60))} мин`;
  return `${h.toFixed(1)} ч`;
}

function isOnline(lastSeen?: string | null): boolean {
  if (!lastSeen) return false;
  return Date.now() - new Date(lastSeen).getTime() < 3 * 60 * 1000;
}

export const FriendProfileModal: React.FC<FriendProfileModalProps> = ({
  friendId,
  onClose,
  onInviteToRoom,
  onJoinFriendRoom
}) => {
  const { user, playTrack, activeRoom, isRoomHost, setToast } = usePlayerStore();
  const [details, setDetails] = useState<FriendDetails | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<'stats' | 'likes'>('stats');
  const [friendship, setFriendship] = useState<FriendshipItem | null>(null);
  const [friendBusy, setFriendBusy] = useState(false);

  const loadFriendship = (targetId: string) => {
    getCloudFriendships()
      .then((list) => {
        const found = list.find((f) => f.friend.id === targetId) || null;
        setFriendship(found);
      })
      .catch(() => setFriendship(null));
  };

  useEffect(() => {
    if (!friendId) {
      setDetails(null);
      setFriendship(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setTab('stats');
    loadFriendship(friendId);
    fetchFriendDetails(friendId)
      .then((res) => {
        if (!cancelled) setDetails(res);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [friendId]);

  const handlePlay = (track: Track, list?: Track[]) => {
    playTrack(track, list && list.length > 0 ? list : [track]);
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {friendId && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[9998] flex items-center justify-center p-4 sm:p-6 bg-black/75 backdrop-blur-md"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--surface-border)' }}
            className="relative w-full max-w-3xl max-h-[88vh] overflow-hidden rounded-[28px] border shadow-[0_30px_100px_rgba(0,0,0,0.88)] flex flex-col"
          >
            {/* Close button */}
            <button
              onClick={onClose}
              className="absolute top-4 right-4 z-30 w-9 h-9 rounded-full bg-black/55 hover:bg-black/80 text-white border border-white/15 backdrop-blur-md flex items-center justify-center transition-colors"
              title="Закрыть"
            >
              <X className="w-4 h-4" />
            </button>

            {loading || !details ? (
              <div className="py-28 flex flex-col items-center justify-center gap-3 text-zinc-400">
                <Loader2 className="w-7 h-7 animate-spin" />
                <p className="text-xs">Загрузка профиля...</p>
              </div>
            ) : (
              <div className="overflow-y-auto flex-1">
                {/* Banner + Glow */}
                <div className="relative h-40 sm:h-44 overflow-hidden">
                  {details.profile.banner_url ? (
                    <img
                      src={details.profile.banner_url}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div
                      className="w-full h-full"
                      style={{
                        background: `radial-gradient(circle at 25% 30%, ${details.profile.accent_color || '#7c3aed'}55, transparent 60%), radial-gradient(circle at 80% 70%, ${details.profile.accent_color || '#3b82f6'}33, transparent 60%), linear-gradient(135deg, rgba(255,255,255,0.06), var(--bg-base))`
                      }}
                    />
                  )}
                  <div
                    style={{ background: 'linear-gradient(to top, var(--bg-base), transparent)' }}
                    className="absolute inset-0 opacity-90 pointer-events-none"
                  />
                </div>

                {/* Header Content */}
                <div className="px-6 sm:px-8 -mt-14 relative z-10 pb-7">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                    <div className="flex items-end gap-4 min-w-0">
                      <div className="relative shrink-0">
                        <div
                          className="w-24 h-24 rounded-full p-[2.5px] shadow-2xl"
                          style={{
                            background: `linear-gradient(135deg, ${details.profile.accent_color || '#ffffff'}, rgba(255,255,255,0.18))`
                          }}
                        >
                          <div className="w-full h-full rounded-full overflow-hidden bg-zinc-900 flex items-center justify-center">
                            {details.profile.avatar_url ? (
                              <img
                                src={details.profile.avatar_url}
                                alt=""
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <User className="w-10 h-10 text-zinc-500" />
                            )}
                          </div>
                        </div>
                        <span
                          className={`absolute bottom-1 right-1 w-4 h-4 rounded-full border-2 border-[#08080a] ${
                            isOnline(details.profile.last_seen) ? 'bg-emerald-400' : 'bg-zinc-600'
                          }`}
                        />
                      </div>

                      <div className="min-w-0 pb-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="text-xl sm:text-2xl font-druk text-white truncate">
                            {details.profile.display_name}
                          </h2>
                          <ShieldCheck
                            className="w-5 h-5 shrink-0"
                            style={{ color: details.profile.accent_color || '#ffffff' }}
                          />
                        </div>
                        <p className="text-xs text-zinc-400">
                          @{details.profile.username}
                        </p>
                      </div>
                    </div>

                    {/* Action buttons */}
                    <div className="flex items-center gap-2 flex-wrap">
                      {user && details.profile.id !== user.id && (
                        friendship?.status === 'accepted' ? (
                          <button
                            disabled={friendBusy}
                            onClick={async () => {
                              setFriendBusy(true);
                              try {
                                await removeFriendship(friendship.id);
                                setFriendship(null);
                                setToast(`${details.profile.display_name} удалён из друзей`);
                              } catch (err: any) {
                                setToast(err?.message || 'Ошибка удаления');
                              } finally {
                                setFriendBusy(false);
                              }
                            }}
                            className="px-3.5 py-2 rounded-xl border border-rose-500/35 bg-rose-500/15 text-rose-300 text-xs font-semibold flex items-center gap-1.5 hover:bg-rose-500/25 transition-colors disabled:opacity-50"
                          >
                            <UserMinus className="w-3.5 h-3.5" />
                            Удалить из друзей
                          </button>
                        ) : friendship?.status === 'pending' ? (
                          <span className="px-3.5 py-2 rounded-xl border border-white/15 bg-white/[0.06] text-zinc-300 text-xs font-semibold flex items-center gap-1.5">
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            Запрос отправлен
                          </span>
                        ) : (
                          <button
                            disabled={friendBusy}
                            onClick={async () => {
                              setFriendBusy(true);
                              try {
                                await sendFriendRequest(details.profile.id);
                                loadFriendship(details.profile.id);
                                setToast(`Запрос в друзья отправлен: ${details.profile.display_name}`);
                              } catch (err: any) {
                                setToast(err?.message || 'Ошибка отправки запроса');
                              } finally {
                                setFriendBusy(false);
                              }
                            }}
                            className="px-3.5 py-2 rounded-xl bg-white text-black text-xs font-semibold flex items-center gap-1.5 hover:bg-zinc-200 transition-colors disabled:opacity-50"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            Добавить в друзья
                          </button>
                        )
                      )}
                      {activeRoom && isRoomHost && onInviteToRoom && (
                        <button
                          onClick={() => onInviteToRoom(details.profile.id, details.profile.display_name)}
                          className="px-3.5 py-2 rounded-xl bg-white text-black text-xs font-semibold flex items-center gap-1.5 hover:bg-zinc-200 transition-colors"
                        >
                          <Send className="w-3.5 h-3.5" />
                          Пригласить в комнату
                        </button>
                      )}
                      {details.profile.active_room_id && onJoinFriendRoom && (
                        <button
                          onClick={() => onJoinFriendRoom(details.profile.active_room_id!)}
                          className="px-3.5 py-2 rounded-xl border border-emerald-400/35 bg-emerald-500/15 text-emerald-300 text-xs font-semibold flex items-center gap-1.5 hover:bg-emerald-500/25 transition-colors"
                        >
                          <Radio className="w-3.5 h-3.5 animate-pulse" />
                          В комнату
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Status + Info Tags */}
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {details.profile.status_text && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.06] border border-white/10 text-xs text-white">
                        <Sparkles className="w-3 h-3 text-zinc-400" />
                        {details.profile.status_text}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.05] border border-white/10 text-[11px] font-mono text-zinc-300">
                      <Hash className="w-3 h-3 text-zinc-500" />
                      {formatNorziTag(details.profile.numeric_id)}
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.05] border border-white/10 text-[11px] text-zinc-400">
                      <Calendar className="w-3 h-3 text-zinc-500" />
                      с {new Date(details.profile.created_at).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })}
                    </span>
                  </div>

                  {/* Live Now Playing */}
                  {details.profile.current_track && (
                    <div className="mt-4 p-3 rounded-2xl border border-white/10 bg-white/[0.04] flex items-center gap-3">
                      <div className="w-11 h-11 rounded-xl overflow-hidden bg-white/5 shrink-0 flex items-center justify-center">
                        {details.profile.current_track.coverUrl ? (
                          <img
                            src={details.profile.current_track.coverUrl}
                            alt=""
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Headphones className="w-5 h-5 text-zinc-500" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] uppercase tracking-wider text-emerald-400 font-semibold flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                          {details.profile.is_playing ? 'Слушает сейчас' : 'Последний трек'}
                        </p>
                        <p className="text-xs font-semibold text-white truncate">
                          {details.profile.current_track.title}
                        </p>
                        <p className="text-[11px] text-zinc-400 truncate">
                          {details.profile.current_track.artist}
                        </p>
                      </div>
                      <button
                        onClick={() => handlePlay(details.profile.current_track as Track)}
                        className="w-9 h-9 rounded-full bg-white text-black flex items-center justify-center hover:scale-105 transition-transform shrink-0"
                        title="Включить этот трек"
                      >
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      </button>
                    </div>
                  )}

                  {/* Tabs: Статистика / Лайки */}
                  <div className="mt-5 flex items-center gap-2 border-b border-white/10 pb-3">
                    <button
                      onClick={() => setTab('stats')}
                      className={`px-4 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                        tab === 'stats'
                          ? 'bg-white text-black'
                          : 'bg-white/[0.05] text-zinc-400 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      Статистика
                    </button>
                    <button
                      onClick={() => setTab('likes')}
                      className={`px-4 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all ${
                        tab === 'likes'
                          ? 'bg-white text-black'
                          : 'bg-white/[0.05] text-zinc-400 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      <Heart className="w-3.5 h-3.5" />
                      Лайки ({details.likedTracks.length})
                    </button>
                  </div>

                  {tab === 'stats' ? (
                    <div className="mt-5 space-y-5">
                      {/* KPI Grid */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        <div className="p-4 rounded-2xl border border-white/[0.08] bg-white/[0.03]">
                          <div className="flex items-center gap-2 text-zinc-400 text-[11px]">
                            <Clock className="w-3.5 h-3.5" />
                            Время в плеере
                          </div>
                          <p className="mt-1.5 text-xl font-druk text-white">
                            {formatHours(details.totalSeconds)}
                          </p>
                        </div>
                        <div className="p-4 rounded-2xl border border-white/[0.08] bg-white/[0.03]">
                          <div className="flex items-center gap-2 text-zinc-400 text-[11px]">
                            <Music2 className="w-3.5 h-3.5" />
                            Прослушиваний
                          </div>
                          <p className="mt-1.5 text-xl font-druk text-white">
                            {details.totalPlays}
                          </p>
                        </div>
                        <div className="p-4 rounded-2xl border border-white/[0.08] bg-white/[0.03] col-span-2 sm:col-span-1">
                          <div className="flex items-center gap-2 text-zinc-400 text-[11px]">
                            <Heart className="w-3.5 h-3.5" />
                            В «My Likes»
                          </div>
                          <p className="mt-1.5 text-xl font-druk text-white">
                            {details.likedTracks.length}
                          </p>
                        </div>
                      </div>

                      {/* Favorite Track */}
                      {details.favoriteTrack && (
                        <div>
                          <p className="text-[11px] uppercase tracking-wider text-zinc-500 mb-2">
                            Любимый трек
                          </p>
                          <div className="p-3.5 rounded-2xl border border-white/[0.08] bg-white/[0.04] flex items-center gap-3.5">
                            <div className="w-14 h-14 rounded-xl overflow-hidden bg-white/5 shrink-0 flex items-center justify-center">
                              {details.favoriteTrack.coverUrl ? (
                                <img
                                  src={details.favoriteTrack.coverUrl}
                                  alt=""
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Music2 className="w-6 h-6 text-zinc-500" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold text-white truncate">
                                {details.favoriteTrack.title}
                              </p>
                              <p className="text-xs text-zinc-400 truncate">
                                {details.favoriteTrack.artist}
                              </p>
                              <p className="text-[11px] text-zinc-500 mt-0.5">
                                {details.favoriteTrack.playCount} прослуш.
                              </p>
                            </div>
                            <button
                              onClick={() => handlePlay(details.favoriteTrack!)}
                              className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center hover:scale-105 transition-transform shrink-0"
                            >
                              <Play className="w-4 h-4 fill-current ml-0.5" />
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Top Artists */}
                      {details.topArtists.length > 0 && (
                        <div>
                          <p className="text-[11px] uppercase tracking-wider text-zinc-500 mb-2.5">
                            Топ исполнители
                          </p>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                            {details.topArtists.map((a) => (
                              <div
                                key={a.artist}
                                className="p-2.5 rounded-2xl border border-white/[0.08] bg-white/[0.03] flex items-center gap-2.5"
                              >
                                <div className="w-10 h-10 rounded-full overflow-hidden bg-white/5 shrink-0 flex items-center justify-center">
                                  {a.coverUrl ? (
                                    <img src={a.coverUrl} alt="" className="w-full h-full object-cover" />
                                  ) : (
                                    <User className="w-4 h-4 text-zinc-500" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-white truncate">
                                    {a.artist}
                                  </p>
                                  <p className="text-[10px] text-zinc-500">
                                    {a.plays} просл.
                                  </p>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {details.totalPlays === 0 && !details.favoriteTrack && (
                        <p className="text-xs text-zinc-500 text-center py-6">
                          Пользователь ещё не успел синхронизировать статистику прослушиваний.
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="mt-4 space-y-1">
                      {details.likedTracks.length === 0 ? (
                        <p className="text-xs text-zinc-500 text-center py-10">
                          У пользователя пока нет синхронизированных лайков.
                        </p>
                      ) : (
                        details.likedTracks.map((t, idx) => (
                          <div
                            key={`${t.id}-${idx}`}
                            onClick={() => handlePlay(t, details.likedTracks)}
                            className="group flex items-center gap-3 p-2 rounded-xl hover:bg-white/[0.06] cursor-pointer transition-colors"
                          >
                            <span className="w-5 text-center text-[11px] text-zinc-500">
                              {idx + 1}
                            </span>
                            <div className="relative w-10 h-10 rounded-lg overflow-hidden bg-white/5 shrink-0 flex items-center justify-center">
                              {t.coverUrl ? (
                                <img src={t.coverUrl} alt="" className="w-full h-full object-cover" />
                              ) : (
                                <Music2 className="w-4 h-4 text-zinc-500" />
                              )}
                              <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                <Play className="w-4 h-4 text-white fill-current" />
                              </div>
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-white truncate">{t.title}</p>
                              <p className="text-[11px] text-zinc-400 truncate">{t.artist}</p>
                            </div>
                            <span className="text-[11px] font-mono text-zinc-500 pr-2">
                              {formatDuration(t.duration)}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
