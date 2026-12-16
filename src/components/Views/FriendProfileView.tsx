import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  User,
  Play,
  Radio,
  Send,
  Calendar,
  Hash,
  Loader2,
  Headphones,
  UserPlus,
  UserMinus,
  Check,
  Music2,
  Heart,
  Clock,
  Disc3,
  Users,
  Orbit
} from 'lucide-react';
import {
  CloudProfile,
  fetchFriendDetails,
  formatNorziTag,
  FriendDetails,
  FriendshipItem,
  getCloudFriendships,
  getCloudUserFriends,
  removeFriendship,
  sendFriendRequest,
  sendRoomInvite
} from '../../services/cloudService';
import { usePlayerStore } from '../../store/usePlayerStore';
import { Track } from '../../types';
import {
  AvatarFrameOverlay,
  ProfileCardFrameOverlay,
  decodeProfileFrames,
  isProfilePanelLight
} from '../ProfileFrames';
import { getNickGradientStyle } from '../NickGradients';
import { TasteShelfSection } from '../TasteShelfSection';
import { TiltCard3D } from '../TiltCard3D';
import { ConfirmModal } from '../Modals/ConfirmModal';

function formatDuration(sec: number): string {
  if (!sec || !isFinite(sec)) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function isOnline(lastSeen?: string | null): boolean {
  if (!lastSeen) return false;
  return Date.now() - new Date(lastSeen).getTime() < 95 * 1000;
}

function normKey(s: string | undefined | null): string {
  return (s || '')
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, '')
    .replace(/[^a-zа-яё0-9]+/gi, ' ')
    .trim();
}

function trackKey(title: string, artist: string): string {
  return `${normKey(artist)}::${normKey(title)}`;
}

function getCompatibilityStatus(pct: number): string {
  if (pct > 80) return 'Твой соулмейт';
  if (pct > 50) return 'Много общего';
  if (pct > 20) return 'Есть о чем обсудить';
  return 'Немного общего';
}

export const FriendProfileView: React.FC = () => {
  const {
    user,
    settings,
    activeFriendId,
    activeRoom,
    isRoomHost,
    recentTracks,
    playTrack,
    joinListeningRoom,
    openArtistProfile,
    openFriendProfile,
    openUserTasteMap,
    setActiveView,
    setToast
  } = usePlayerStore();

  const [hoveredHours, setHoveredHours] = useState<{ coverUrl: string; title: string; artist: string } | null>(null);
  const [hoveredPlays, setHoveredPlays] = useState<{ coverUrl: string; title: string; artist: string } | null>(null);
  const [hoveredLikes, setHoveredLikes] = useState<{ coverUrl: string; title: string; artist: string } | null>(null);
  const [confirmAction, setConfirmAction] = useState<'remove' | 'invite' | null>(null);

  const [details, setDetails] = useState<FriendDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [friendship, setFriendship] = useState<FriendshipItem | null>(null);
  const [userFriends, setUserFriends] = useState<CloudProfile[]>([]);
  const [friendBusy, setFriendBusy] = useState(false);

  // My local likes & play history for real compatibility calculation
  const [myLikedTracks, setMyLikedTracks] = useState<Track[]>([]);
  const [myPlayedTracks, setMyPlayedTracks] = useState<Array<{ id: string; title: string; artist: string }>>([]);

  // Resolved high-res artist avatars for the friend's top artists
  const [artistAvatars, setArtistAvatars] = useState<Record<string, string | null>>({});

  const loadFriendship = (targetId: string) => {
    getCloudFriendships()
      .then((list) => {
        const found = list.find((f) => f.friend.id === targetId) || null;
        setFriendship(found);
      })
      .catch(() => setFriendship(null));
  };

  useEffect(() => {
    if (!activeFriendId) {
      setDetails(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setArtistAvatars({});
    setUserFriends([]);
    loadFriendship(activeFriendId);

    Promise.all([
      fetchFriendDetails(activeFriendId),
      window.norzi?.getPlaylistTracks('my-likes').catch(() => []) ?? Promise.resolve([]),
      window.norzi?.getStatsSnapshot(user?.id).catch(() => null) ?? Promise.resolve(null),
      getCloudUserFriends(activeFriendId).catch(() => [])
    ])
      .then(([res, likes, snap, friendsList]) => {
        if (cancelled) return;
        setDetails(res);
        setUserFriends(Array.isArray(friendsList) ? friendsList : []);
        setMyLikedTracks(Array.isArray(likes) ? likes : []);
        const snapTracks = Array.isArray(snap?.tracks) ? snap.tracks : [];
        setMyPlayedTracks(
          snapTracks.map((t: any) => ({
            id: String(t.id || ''),
            title: String(t.title || ''),
            artist: String(t.artist || '')
          }))
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeFriendId, user?.id]);

  // Fetch clean artist avatars for the big artist cards
  useEffect(() => {
    if (!details?.topArtists?.length || !window.norzi?.getArtistAvatar) return;
    let cancelled = false;
    details.topArtists.slice(0, 6).forEach((art) => {
      window.norzi
        ?.getArtistAvatar(art.artist)
        .then((url) => {
          if (!cancelled && url) {
            setArtistAvatars((prev) => ({ ...prev, [art.artist]: url }));
          }
        })
        .catch(() => {});
    });
    return () => {
      cancelled = true;
    };
  }, [details?.profile?.id, details?.topArtists?.length]);

  const compatibility = useMemo(() => {
    if (!details) {
      return { pct: 0, sharedLikes: 0, sharedTracks: 0, sharedArtists: 0 };
    }

    const myLikeKeys = new Set<string>();
    const myLikeIds = new Set<string>();
    const myTrackKeys = new Set<string>();
    const myTrackIds = new Set<string>();
    const myArtists = new Set<string>();

    for (const t of myLikedTracks) {
      if (t.id) myLikeIds.add(t.id);
      const tk = trackKey(t.title, t.artist);
      if (tk !== '::') {
        myLikeKeys.add(tk);
        myTrackKeys.add(tk);
      }
      const ak = normKey(t.artist);
      if (ak && ak !== 'unknown artist') myArtists.add(ak);
    }

    for (const t of [...myPlayedTracks, ...recentTracks]) {
      if (t.id) myTrackIds.add(t.id);
      const tk = trackKey(t.title, t.artist);
      if (tk !== '::') myTrackKeys.add(tk);
      const ak = normKey(t.artist);
      if (ak && ak !== 'unknown artist') myArtists.add(ak);
    }

    const friendLikeKeys = new Set<string>();
    let sharedLikes = 0;
    for (const t of details.likedTracks) {
      const tk = trackKey(t.title, t.artist);
      if (tk !== '::') friendLikeKeys.add(tk);
      if ((t.id && myLikeIds.has(t.id)) || (tk !== '::' && myLikeKeys.has(tk))) {
        sharedLikes++;
      }
    }

    const friendAllTrackKeys = new Set<string>(friendLikeKeys);
    const friendAllTrackIds = new Set<string>(details.likedTracks.map((t) => t.id).filter(Boolean));
    for (const t of details.playedTracks || []) {
      const tk = trackKey(t.title, t.artist);
      if (tk !== '::') friendAllTrackKeys.add(tk);
      if (t.id) friendAllTrackIds.add(t.id);
    }

    let sharedTracks = 0;
    for (const tk of friendAllTrackKeys) {
      if (myTrackKeys.has(tk)) sharedTracks++;
    }
    // Also count ID matches not caught by normalized title/artist
    if (sharedTracks === 0) {
      for (const id of friendAllTrackIds) {
        if (myTrackIds.has(id) || myLikeIds.has(id)) sharedTracks++;
      }
    }

    const friendArtists = new Set<string>();
    for (const a of details.topArtists) {
      const ak = normKey(a.artist);
      if (ak && ak !== 'unknown artist') friendArtists.add(ak);
    }
    for (const t of [...details.likedTracks, ...(details.playedTracks || [])]) {
      const ak = normKey(t.artist);
      if (ak && ak !== 'unknown artist') friendArtists.add(ak);
    }

    let sharedArtists = 0;
    for (const ak of friendArtists) {
      if (myArtists.has(ak)) sharedArtists++;
    }

    // Weighted overlap score: artists (50%) + tracks/history (30%) + likes (20%)
    const artistDenom = Math.max(1, Math.min(myArtists.size, friendArtists.size, 14));
    const trackDenom = Math.max(1, Math.min(myTrackKeys.size, friendAllTrackKeys.size, 25));
    const likeDenom = Math.max(1, Math.min(myLikeKeys.size, friendLikeKeys.size, 15));

    const artistScore = Math.min(1, sharedArtists / artistDenom);
    const trackScore = Math.min(1, sharedTracks / trackDenom);
    const likeScore = Math.min(1, sharedLikes / likeDenom);

    const hasFriendData = friendArtists.size > 0 || friendAllTrackKeys.size > 0;
    const hasMyData = myArtists.size > 0 || myTrackKeys.size > 0;
    const rawPct =
      hasFriendData && hasMyData
        ? Math.round((artistScore * 0.5 + trackScore * 0.3 + likeScore * 0.2) * 100)
        : 0;

    return {
      pct: Math.max(0, Math.min(100, rawPct)),
      sharedLikes,
      sharedTracks,
      sharedArtists
    };
  }, [details, myLikedTracks, myPlayedTracks, recentTracks]);

  const handleInvite = async () => {
    if (!details || !activeRoom || !isRoomHost) return;
    try {
      await sendRoomInvite(activeRoom.id, details.profile.id);
      setToast(`Приглашение отправлено ${details.profile.display_name}`);
    } catch (err: any) {
      setToast(err?.message || 'Не удалось отправить приглашение');
    }
  };

  if (loading) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-3 text-zinc-400">
        <Loader2 className="w-7 h-7 animate-spin text-white" />
        <span className="text-xs">Загрузка профиля...</span>
      </div>
    );
  }

  if (!details) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-3 text-zinc-400 p-8">
        <p className="text-sm">Профиль пользователя не найден</p>
        <button
          onClick={() => setActiveView('friends')}
          className="px-4 py-2 rounded-xl bg-white text-black text-xs font-semibold flex items-center gap-1.5"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Назад к друзьям
        </button>
      </div>
    );
  }

  const { profile } = details;
  const accentColor = (profile.accent_color || '#8B5CF6').trim();
  const friendGlow = `${accentColor}3D`;
  const friendBorderGlow = `${accentColor}E8`;
  // Friend profiles are strictly isolated to OLED so app theme never tints them
  const isLightTheme = false;
  const hoursValue = (details.totalSeconds / 3600).toFixed(1);
  const compatLabel = getCompatibilityStatus(compatibility.pct);
  const friendOnline = isOnline(profile.last_seen);
  const { avatarFrame, cardFrame, nickGradient, panelTheme } = decodeProfileFrames(profile.badge);
  const panelIsLight = isProfilePanelLight(panelTheme);
  const hollowNumStyle: React.CSSProperties = {
    fontFamily: "'Druk Wide Bold', sans-serif",
    color: 'transparent',
    WebkitTextStroke: panelIsLight ? '1.8px rgba(9, 9, 11, 0.92)' : '1.8px rgba(255, 255, 255, 0.94)',
    paintOrder: 'stroke fill'
  };
  const hollowPctStyle: React.CSSProperties = {
    fontFamily: "'Druk Wide Bold', sans-serif",
    color: 'transparent',
    WebkitTextStroke: panelIsLight ? '2.4px rgba(9, 9, 11, 0.94)' : '2.4px rgba(255, 255, 255, 0.96)',
    paintOrder: 'stroke fill'
  };
  const customSurfaceBg =
    panelTheme.mode === 'solid'
      ? panelTheme.c1
      : panelTheme.mode === 'gradient'
        ? `linear-gradient(135deg, ${panelTheme.c1} 0%, ${panelTheme.c2} 100%)`
        : 'rgba(16, 16, 20, 0.78)';
  const showProfileBloom = panelTheme.bloom !== false;

  const uniqueCoverItems = (
    items: Array<{ coverUrl?: string | null; title?: string; artist?: string } | null | undefined>,
    max = 4
  ) => {
    const out: Array<{ coverUrl: string; title: string; artist: string }> = [];
    const seen = new Set<string>();
    for (const it of items) {
      if (it?.coverUrl && !seen.has(it.coverUrl)) {
        seen.add(it.coverUrl);
        out.push({ coverUrl: it.coverUrl, title: it.title || 'Трек', artist: it.artist || '' });
        if (out.length >= max) break;
      }
    }
    return out;
  };
  const playedCovers = uniqueCoverItems(
    [
      details.favoriteTrack,
      ...(details.playedTracks || [])
    ],
    4
  );
  const hoursCovers = uniqueCoverItems(
    [
      ...(details.playedTracks || []).slice(1),
      details.favoriteTrack,
      ...details.likedTracks
    ],
    4
  );
  const likedCovers = uniqueCoverItems(details.likedTracks, 4);

  return (
    <div
      data-theme="oled"
      data-profile-bloom={showProfileBloom ? 'on' : 'off'}
      data-profile-panel-light={panelIsLight ? 'true' : 'false'}
      className="relative h-full overflow-y-auto text-white sidebar-safe-inset"
      style={
        {
          backgroundColor: '#000000',
          '--bg-base': '#000000',
          '--surface-bg': customSurfaceBg,
          '--surface-border': 'rgba(255, 255, 255, 0.10)',
          '--bloom-a': 'transparent',
          '--bloom-b': 'transparent'
        } as React.CSSProperties
      }
    >
      {/* Friend's Custom Profile Background (visible to everyone!) */}
      {profile.background_url && (
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <img
            src={profile.background_url}
            alt=""
            style={{ filter: 'blur(6px)', transform: 'scale(1.04)' }}
            className="w-full h-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-black/50" />
          <div
            style={{ background: 'linear-gradient(to bottom, transparent 40%, var(--bg-base) 100%)' }}
            className="absolute inset-0"
          />
        </div>
      )}

      {/* Ambient Friend Accent Bloom (respects friend's cloud bloom setting!) */}
      {showProfileBloom && (
        <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
          <div
            style={{ backgroundColor: accentColor }}
            className="absolute -top-24 left-1/4 w-[460px] h-[260px] rounded-full blur-[150px] opacity-[0.22]"
          />
          <div
            style={{ backgroundColor: accentColor }}
            className="absolute bottom-[-80px] right-1/5 w-[360px] h-[220px] rounded-full blur-[155px] opacity-[0.16]"
          />
        </div>
      )}

      {/* Wide Full-Screen Page Container */}
      <div className="relative z-10 max-w-[1440px] mx-auto px-6 sm:px-8 py-5 pb-14 space-y-5">
        {/* Back button + Public Visitor Preview Banner */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={() => setActiveView(profile.id === user?.id ? 'profile' : 'friends')}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-black/45 hover:bg-white/[0.12] backdrop-blur-xl border border-white/[0.12] text-xs font-medium text-zinc-200 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{profile.id === user?.id ? 'Назад в свой профиль' : 'Назад к друзьям'}</span>
          </button>

          {profile.id === user?.id && (
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white/[0.08] backdrop-blur-xl border border-white/[0.15] text-[11px] font-medium text-zinc-200">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Предпросмотр: так ваш профиль видят другие пользователи</span>
            </div>
          )}
        </div>

        {/* ==================== COMPACT HERO PROFILE CARD (3D TILT + 1PX BORDER RIM) ==================== */}
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.975 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 26, mass: 0.9 }}
          className={cardFrame !== 'none' ? 'mt-16 mb-3' : 'mt-2'}
        >
          <TiltCard3D
            maxTilt={4.5}
            lift={2}
            glowColor={friendGlow}
            borderGlowColor={friendBorderGlow}
            style={{
              borderColor: `${accentColor}38`,
              boxShadow: `0 20px 60px rgba(0,0,0,0.45), 0 0 36px ${accentColor}18`
            }}
            className="rounded-[26px] mono-surface border"
          >
          <ProfileCardFrameOverlay frameId={cardFrame} />
          {/* Banner */}
          <div className="relative h-36 sm:h-40 rounded-t-[25px] overflow-hidden">
            {profile.banner_url ? (
              <img src={profile.banner_url} alt="" className="w-full h-full object-cover" />
            ) : (
              <div
                style={{
                  background: `radial-gradient(circle at 20% 20%, ${accentColor}88 0%, transparent 58%), radial-gradient(circle at 82% 30%, ${accentColor}45 0%, transparent 55%), linear-gradient(135deg, ${accentColor}22 0%, var(--bg-base) 100%)`
                }}
                className="w-full h-full"
              />
            )}
            <div
              style={{ background: 'linear-gradient(to top, var(--bg-base), transparent)' }}
              className="absolute inset-0 opacity-80 pointer-events-none"
            />
          </div>

          <div className="px-6 pb-5 -mt-12 relative z-10 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="flex items-end gap-4 min-w-0">
                <motion.div
                  initial={{ opacity: 0, scale: 0.84, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 24, delay: 0.08 }}
                  className="relative shrink-0"
                >
                  <div
                    style={{
                      borderColor: accentColor,
                      boxShadow: `0 0 26px ${accentColor}60, 0 10px 26px rgba(0,0,0,0.75)`
                    }}
                    className="w-24 h-24 rounded-full overflow-hidden bg-black/80 border-2 flex items-center justify-center"
                  >
                    {profile.avatar_url ? (
                      <img src={profile.avatar_url} alt={profile.display_name} className="w-full h-full object-cover" />
                    ) : (
                      <User className="w-10 h-10 text-zinc-500" />
                    )}
                  </div>
                  <AvatarFrameOverlay frameId={avatarFrame} />
                  <span
                    style={{ borderColor: 'var(--bg-base)' }}
                    className={`absolute bottom-1 right-1 z-30 w-4 h-4 rounded-full border-2 ${
                      friendOnline ? 'bg-emerald-400 shadow-[0_0_10px_#34d399]' : 'bg-zinc-600'
                    }`}
                    title={friendOnline ? 'В сети' : 'Не в сети'}
                  />
                </motion.div>

                <div className="min-w-0 pb-0.5 space-y-1 sm:pl-3">
                  {profile.status_text?.trim() && (
                    <div
                      style={{ borderColor: `${accentColor}50`, backgroundColor: `${accentColor}1C` }}
                      className="inline-flex items-center px-3 py-0.5 rounded-full border text-[11px] font-medium text-zinc-100 max-w-full"
                    >
                      <span className="truncate">{profile.status_text}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1
                      style={getNickGradientStyle(nickGradient)}
                      className="text-xl sm:text-2xl font-druk text-white leading-none truncate"
                    >
                      {profile.display_name}
                    </h1>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                    <span>@{profile.username}</span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/[0.08] text-[10px] text-zinc-300">
                      <Hash className="w-2.5 h-2.5" style={{ color: accentColor }} />
                      {formatNorziTag(profile.numeric_id)}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400">
                      <Calendar className="w-3 h-3" style={{ color: accentColor }} />
                      с {new Date(profile.created_at).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </span>
                    {(details.totalRoomSeconds || 0) > 0 && (
                      <span
                        style={{
                          borderColor: `${accentColor}45`,
                          backgroundColor: `${accentColor}16`,
                          fontFamily: "'Montserrat', sans-serif"
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10.5px] font-semibold text-zinc-100"
                      >
                        <Radio className="w-2.5 h-2.5" style={{ color: accentColor }} />
                        В комнатах: {Math.max(0.1, (details.totalRoomSeconds || 0) / 3600).toFixed(1)} ч
                      </span>
                    )}
                  </div>
                  {profile.bio?.trim() && (
                    <p className="text-xs text-zinc-400 line-clamp-2 pt-0.5">{profile.bio}</p>
                  )}
                </div>
              </div>

              {/* Friend & Room Actions */}
              <div className="flex items-center gap-2 flex-wrap shrink-0">
                {/* Cosmic Taste Map Button (available for ANY user, left of Add/Remove Friend!) */}
                <button
                  type="button"
                  onClick={() => openUserTasteMap(profile.id)}
                  style={{
                    background: `radial-gradient(circle at 22% 24%, ${accentColor}44 0%, rgba(10, 11, 22, 0.92) 68%)`,
                    borderColor: `${accentColor}60`,
                    boxShadow: `0 0 22px ${accentColor}26, inset 0 1px 0 rgba(255,255,255,0.14)`
                  }}
                  className="group relative overflow-hidden px-3.5 py-2 rounded-xl border text-white text-xs font-semibold flex items-center gap-1.5 hover:brightness-125 transition-all cursor-pointer"
                  title={`Открыть карту вкуса ${profile.display_name}`}
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 opacity-65 bg-pattern-stars"
                  />
                  <Orbit
                    className="relative z-10 w-3.5 h-3.5 transition-transform duration-500 group-hover:rotate-90"
                    style={{ color: accentColor }}
                  />
                  <span className="relative z-10">Карта вкуса</span>
                </button>

                {user && profile.id === user.id && (
                  <button
                    type="button"
                    disabled
                    className="px-3.5 py-2 rounded-xl bg-white/90 text-black text-xs font-semibold flex items-center gap-1.5 opacity-85 cursor-default"
                    title="Так кнопку видят другие пользователи"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Добавить в друзья
                  </button>
                )}

                {user && profile.id !== user.id && (
                  friendship?.status === 'accepted' ? (
                    <button
                      disabled={friendBusy}
                      onClick={() => setConfirmAction('remove')}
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
                          await sendFriendRequest(profile.id);
                          loadFriendship(profile.id);
                          setToast(`Запрос в друзья отправлен: ${profile.display_name}`);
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

                {activeRoom && isRoomHost && profile.id !== user?.id && (
                  <button
                    onClick={() => setConfirmAction('invite')}
                    className="px-3.5 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Пригласить
                  </button>
                )}

                {profile.active_room_id && (
                  <button
                    onClick={() => joinListeningRoom(profile.active_room_id!)}
                    className="px-3.5 py-2 rounded-xl border border-emerald-400/35 bg-emerald-500/15 text-emerald-300 text-xs font-semibold flex items-center gap-1.5 hover:bg-emerald-500/25 transition-colors"
                  >
                    <Radio className="w-3.5 h-3.5 animate-pulse" />
                    В комнату
                  </button>
                )}
              </div>
            </div>

            {/* Live Now Playing / Paused Strip (COMPLETELY HIDDEN when friend is offline!) */}
            {friendOnline && (
              profile.current_track ? (
                <div
                  style={{ borderColor: `${accentColor}30` }}
                  className="relative overflow-hidden p-2.5 pr-3.5 rounded-2xl bg-black/35 border flex items-center gap-3.5 backdrop-blur-xl"
                >
                  {profile.current_track.coverUrl && (
                    <img
                      src={profile.current_track.coverUrl}
                      alt=""
                      className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-15 blur-2xl scale-125"
                    />
                  )}
                  <div
                    style={{ boxShadow: `0 6px 18px rgba(0,0,0,0.5), 0 0 14px ${accentColor}30` }}
                    className="relative z-10 w-11 h-11 rounded-xl overflow-hidden bg-zinc-900 border border-white/15 shrink-0 flex items-center justify-center"
                  >
                    {profile.current_track.coverUrl ? (
                      <img src={profile.current_track.coverUrl} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <Headphones className="w-4 h-4 text-zinc-500" />
                    )}
                  </div>
                  <div className="relative z-10 min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider">
                      {profile.is_playing ? (
                        <span className="inline-flex items-end gap-[2px] h-2.5">
                          <span className="w-[2px] h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                          <span
                            className="w-[2px] h-1.5 rounded-full bg-emerald-400 animate-pulse"
                            style={{ animationDelay: '150ms' }}
                          />
                          <span
                            className="w-[2px] h-2 rounded-full bg-emerald-400 animate-pulse"
                            style={{ animationDelay: '300ms' }}
                          />
                        </span>
                      ) : (
                        <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
                      )}
                      <span className={profile.is_playing ? 'text-emerald-400' : 'text-zinc-400'}>
                        {profile.is_playing ? 'Слушает сейчас' : 'На паузе'}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-white truncate mt-0.5">
                      {profile.current_track.title}{' '}
                      <span className="font-normal text-zinc-400">— {profile.current_track.artist}</span>
                    </div>
                  </div>
                  <button
                    onClick={() => playTrack(profile.current_track as Track, [profile.current_track as Track])}
                    style={{ backgroundColor: accentColor }}
                    className="relative z-10 w-9 h-9 rounded-full text-black flex items-center justify-center hover:scale-105 transition-transform shrink-0 shadow-lg"
                    title="Слушать"
                  >
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  </button>
                </div>
              ) : (
                <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-black/30 border border-white/[0.08] text-xs text-zinc-300">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  <span>В сети · На паузе</span>
                </div>
              )
            )}
          </div>
          </TiltCard3D>
        </motion.div>

        {/* ==================== 3 BIG HOLLOW-STROKE 3D KPI PANELS (PROFILE BLOOM ONLY) ==================== */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* Hours */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.04 }}
          >
            <TiltCard3D
              maxTilt={11}
              glowColor={friendGlow}
              borderGlowColor={friendBorderGlow}
              style={{
                borderColor: `${accentColor}32`,
                boxShadow: `0 16px 40px rgba(0,0,0,0.32), 0 0 28px ${accentColor}14`
              }}
              className="h-full rounded-[24px] mono-surface border p-5 overflow-hidden flex flex-col justify-between gap-4"
            >
              <div
                style={{ background: `radial-gradient(circle at 88% 15%, ${accentColor}38 0%, transparent 65%)` }}
                className="absolute inset-0 pointer-events-none"
              />
              <div className="relative z-10 flex items-start justify-between gap-2">
                <div>
                  <div
                    style={hollowNumStyle}
                    className="text-4xl sm:text-[46px] leading-none tracking-tight select-none"
                  >
                    {hoursValue}
                  </div>
                  <div
                    style={{ fontFamily: "'Montserrat', sans-serif" }}
                    className="text-xs font-medium text-zinc-400 mt-2"
                  >
                    Часов музыки
                  </div>
                </div>
                <div
                  style={{ backgroundColor: `${accentColor}20`, color: accentColor, borderColor: `${accentColor}40` }}
                  className="w-9 h-9 rounded-xl border flex items-center justify-center shrink-0"
                >
                  <Clock className="w-4 h-4" />
                </div>
              </div>
              {hoursCovers.length > 0 && (
                <div className="relative z-10 flex items-center gap-3 min-h-[34px]">
                  <div className="flex items-center -space-x-2 shrink-0">
                    {hoursCovers.map((item, i) => (
                      <div
                        key={`hc-${i}`}
                        onMouseEnter={() => setHoveredHours(item)}
                        onMouseLeave={() => setHoveredHours(null)}
                        className="w-8 h-8 rounded-lg overflow-hidden border border-white/20 shadow-md bg-zinc-900 shrink-0 cursor-pointer transition-transform duration-200 hover:scale-115 hover:z-20"
                      >
                        <img src={item.coverUrl} alt={item.title} className="w-full h-full object-cover" />
                      </div>
                    ))}
                  </div>
                  {hoveredHours && (
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-semibold text-white truncate leading-tight">
                        {hoveredHours.title}
                      </div>
                      <div className="text-[10px] text-zinc-400 truncate leading-tight mt-0.5">
                        {hoveredHours.artist}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </TiltCard3D>
          </motion.div>

          {/* Plays */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.07 }}
          >
            <TiltCard3D
              maxTilt={11}
              glowColor={friendGlow}
              borderGlowColor={friendBorderGlow}
              style={{
                borderColor: `${accentColor}32`,
                boxShadow: `0 16px 40px rgba(0,0,0,0.32), 0 0 28px ${accentColor}14`
              }}
              className="h-full rounded-[24px] mono-surface border p-5 overflow-hidden flex flex-col justify-between gap-4"
            >
              <div
                style={{ background: `radial-gradient(circle at 88% 15%, ${accentColor}38 0%, transparent 65%)` }}
                className="absolute inset-0 pointer-events-none"
              />
              <div className="relative z-10 flex items-start justify-between gap-2">
                <div>
                  <div
                    style={hollowNumStyle}
                    className="text-4xl sm:text-[46px] leading-none tracking-tight select-none"
                  >
                    {details.totalPlays}
                  </div>
                  <div
                    style={{ fontFamily: "'Montserrat', sans-serif" }}
                    className="text-xs font-medium text-zinc-400 mt-2"
                  >
                    Прослушиваний
                  </div>
                </div>
                <div
                  style={{ backgroundColor: `${accentColor}20`, color: accentColor, borderColor: `${accentColor}40` }}
                  className="w-9 h-9 rounded-xl border flex items-center justify-center shrink-0"
                >
                  <Headphones className="w-4 h-4" />
                </div>
              </div>
              {playedCovers.length > 0 && (
                <div className="relative z-10 flex items-center gap-3 min-h-[34px]">
                  <div className="flex items-center -space-x-2 shrink-0">
                    {playedCovers.map((item, i) => (
                      <div
                        key={`pc-${i}`}
                        onMouseEnter={() => setHoveredPlays(item)}
                        onMouseLeave={() => setHoveredPlays(null)}
                        className="w-8 h-8 rounded-lg overflow-hidden border border-white/20 shadow-md bg-zinc-900 shrink-0 cursor-pointer transition-transform duration-200 hover:scale-115 hover:z-20"
                      >
                        <img src={item.coverUrl} alt={item.title} className="w-full h-full object-cover" />
                      </div>
                    ))}
                  </div>
                  {hoveredPlays && (
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-semibold text-white truncate leading-tight">
                        {hoveredPlays.title}
                      </div>
                      <div className="text-[10px] text-zinc-400 truncate leading-tight mt-0.5">
                        {hoveredPlays.artist}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </TiltCard3D>
          </motion.div>

          {/* Liked Tracks */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
          >
            <TiltCard3D
              maxTilt={11}
              glowColor={friendGlow}
              borderGlowColor={friendBorderGlow}
              style={{
                borderColor: `${accentColor}32`,
                boxShadow: `0 16px 40px rgba(0,0,0,0.32), 0 0 28px ${accentColor}14`
              }}
              className="h-full rounded-[24px] mono-surface border p-5 overflow-hidden flex flex-col justify-between gap-4"
            >
              <div
                style={{ background: `radial-gradient(circle at 88% 15%, ${accentColor}38 0%, transparent 65%)` }}
                className="absolute inset-0 pointer-events-none"
              />
              <div className="relative z-10 flex items-start justify-between gap-2">
                <div>
                  <div
                    style={hollowNumStyle}
                    className="text-4xl sm:text-[46px] leading-none tracking-tight select-none"
                  >
                    {details.likedTracks.length}
                  </div>
                  <div
                    style={{ fontFamily: "'Montserrat', sans-serif" }}
                    className="text-xs font-medium text-zinc-400 mt-2"
                  >
                    Любимых треков
                  </div>
                </div>
                <div
                  style={{ backgroundColor: `${accentColor}20`, color: accentColor, borderColor: `${accentColor}40` }}
                  className="w-9 h-9 rounded-xl border flex items-center justify-center shrink-0"
                >
                  <Heart className="w-4 h-4 fill-current" />
                </div>
              </div>
              {likedCovers.length > 0 && (
                <div className="relative z-10 flex items-center gap-3 min-h-[34px]">
                  <div className="flex items-center -space-x-2 shrink-0">
                    {likedCovers.map((item, i) => (
                      <div
                        key={`lc-${i}`}
                        onMouseEnter={() => setHoveredLikes(item)}
                        onMouseLeave={() => setHoveredLikes(null)}
                        className="w-8 h-8 rounded-lg overflow-hidden border border-white/20 shadow-md bg-zinc-900 shrink-0 cursor-pointer transition-transform duration-200 hover:scale-115 hover:z-20"
                      >
                        <img src={item.coverUrl} alt={item.title} className="w-full h-full object-cover" />
                      </div>
                    ))}
                  </div>
                  {hoveredLikes && (
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-semibold text-white truncate leading-tight">
                        {hoveredLikes.title}
                      </div>
                      <div className="text-[10px] text-zinc-400 truncate leading-tight mt-0.5">
                        {hoveredLikes.artist}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </TiltCard3D>
          </motion.div>
        </div>

        {/* ==================== FRIEND CLOUD TASTE SHELF ==================== */}
        <TasteShelfSection
          shelf={details.tasteShelf}
          accentColor={accentColor}
          onPlayTrack={(tr, list) => playTrack(tr, list)}
          onOpenArtist={(a) => openArtistProfile(a)}
        />

        {/* ==================== SIDE PANELS (MUTUAL FRIENDS + ROOM STATS) + COMPATIBILITY + FAVORITE TRACK ==================== */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
          {/* Left Side Column: Mutual Friends (left of Compatibility) + Room Time Together below */}
          <div className="xl:col-span-3 flex flex-col gap-4">
            {/* Mutual Friends Panel */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="flex-1"
            >
              <TiltCard3D
                maxTilt={10}
                glowColor={friendGlow}
                borderGlowColor={friendBorderGlow}
                style={{
                  borderColor: `${accentColor}34`,
                  boxShadow: `0 18px 46px rgba(0,0,0,0.36), 0 0 30px ${accentColor}16`
                }}
                className="h-full rounded-[26px] mono-surface border p-5 flex flex-col gap-3.5 overflow-hidden"
              >
                <div
                  style={{
                    background: `radial-gradient(circle at 86% 12%, ${accentColor}34 0%, transparent 62%)`
                  }}
                  className="absolute inset-0 pointer-events-none"
                />
                <div className="relative z-10 flex items-center justify-between gap-2">
                  <span
                    style={{ fontFamily: "'Montserrat', sans-serif" }}
                    className="text-xs font-bold uppercase tracking-widest text-zinc-300"
                  >
                    Друзья
                  </span>
                  <span
                    style={{ backgroundColor: `${accentColor}20`, color: accentColor, borderColor: `${accentColor}38` }}
                    className="px-2 py-0.5 rounded-full border text-[10.5px] font-mono font-semibold"
                  >
                    {userFriends.length}
                  </span>
                </div>

                {userFriends.length === 0 ? (
                  <div className="relative z-10 flex-1 flex flex-col items-center justify-center py-5 text-center gap-2 text-zinc-500">
                    <Users className="w-5 h-5 opacity-60" />
                    <span className="text-xs">Список друзей пуст</span>
                  </div>
                ) : (
                  <div className="relative z-10 space-y-3 max-h-[240px] overflow-y-auto px-1.5 py-1.5">
                    {userFriends.map((mf) => {
                      const mfOnline = isOnline(mf.last_seen);
                      const mfDec = decodeProfileFrames(mf.badge);
                      return (
                        <button
                          key={mf.id}
                          type="button"
                          onClick={() => openFriendProfile(mf.id)}
                          className="relative w-full flex items-center gap-3 p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.09] border border-white/[0.06] hover:border-white/[0.16] transition-all text-left cursor-pointer overflow-visible"
                        >
                          <ProfileCardFrameOverlay frameId={mfDec.cardFrame} compact />
                          <div className="relative w-10 h-10 shrink-0">
                            <div className="w-10 h-10 rounded-full overflow-hidden bg-zinc-900 border border-white/15 flex items-center justify-center">
                              {mf.avatar_url ? (
                                <img src={mf.avatar_url} alt={mf.display_name} className="w-full h-full object-cover" />
                              ) : (
                                <User className="w-4 h-4 text-zinc-500" />
                              )}
                            </div>
                            <AvatarFrameOverlay frameId={mfDec.avatarFrame} />
                            <span
                              className={`absolute -bottom-0.5 -right-0.5 z-30 w-2.5 h-2.5 rounded-full border-2 border-black ${
                                mfOnline ? 'bg-emerald-400' : 'bg-zinc-600'
                              }`}
                            />
                          </div>
                          <div className="relative z-10 min-w-0 flex-1">
                            <div
                              style={getNickGradientStyle(mfDec.nickGradient)}
                              className="text-xs font-semibold text-white truncate"
                            >
                              {mf.display_name}
                            </div>
                            <div className="text-[10.5px] text-zinc-400 truncate">@{mf.username}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </TiltCard3D>
            </motion.div>

            {/* Total Room Time Card (visible for any user) */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.14 }}
            >
              <TiltCard3D
                maxTilt={10}
                glowColor={friendGlow}
                borderGlowColor={friendBorderGlow}
                style={{
                  borderColor: `${accentColor}34`,
                  boxShadow: `0 18px 46px rgba(0,0,0,0.36), 0 0 30px ${accentColor}16`
                }}
                className="rounded-[26px] mono-surface border p-5 flex flex-col justify-between gap-3 overflow-hidden"
              >
                <div
                  style={{
                    background: `radial-gradient(circle at 86% 14%, ${accentColor}36 0%, transparent 64%)`
                  }}
                  className="absolute inset-0 pointer-events-none"
                />
                <div className="relative z-10 flex items-center justify-between gap-2">
                  <span
                    style={{ fontFamily: "'Montserrat', sans-serif" }}
                    className="text-xs font-bold uppercase tracking-widest text-zinc-300"
                  >
                    В комнатах
                  </span>
                  <div
                    style={{ backgroundColor: `${accentColor}20`, color: accentColor, borderColor: `${accentColor}38` }}
                    className="w-8 h-8 rounded-xl border flex items-center justify-center shrink-0"
                  >
                    <Radio className="w-3.5 h-3.5" />
                  </div>
                </div>
                <div className="relative z-10">
                  <div className="flex items-baseline gap-2">
                    <span
                      style={hollowNumStyle}
                      className="text-3xl sm:text-4xl leading-none tracking-tight select-none"
                    >
                      {(details.totalRoomSeconds || 0) >= 3600
                        ? ((details.totalRoomSeconds || 0) / 3600).toFixed(1)
                        : Math.round((details.totalRoomSeconds || 0) / 60)}
                    </span>
                    <span style={{ color: accentColor }} className="text-xs font-druk uppercase">
                      {(details.totalRoomSeconds || 0) >= 3600 ? 'ч' : 'мин'}
                    </span>
                  </div>
                  <div
                    style={{ fontFamily: "'Montserrat', sans-serif" }}
                    className="text-[11px] font-medium text-zinc-400 mt-1.5"
                  >
                    {(details.totalRoomSeconds || 0) > 0
                      ? 'Проведено времени в комнатах'
                      : 'Пока нет времени в комнатах'}
                  </div>
                </div>
              </TiltCard3D>
            </motion.div>
          </div>

          {/* Musical Compatibility Card (3D Tilt + Crisp Vector Ring + Large Hollow Outlined %) */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12 }}
            className="xl:col-span-4"
          >
            <TiltCard3D
              maxTilt={10}
              glowColor={friendGlow}
              borderGlowColor={friendBorderGlow}
              style={{
                borderColor: `${accentColor}40`,
                boxShadow: `0 18px 50px rgba(0,0,0,0.35), 0 0 36px ${accentColor}18`
              }}
              className="h-full rounded-[26px] mono-surface border p-6 flex flex-col justify-between gap-4 overflow-hidden"
            >
            <div
              style={{
                background: `radial-gradient(circle at 85% 20%, ${accentColor}42 0%, transparent 62%), radial-gradient(circle at 10% 90%, ${accentColor}26 0%, transparent 55%)`
              }}
              className="absolute inset-0 pointer-events-none"
            />

            <div className="relative z-10 flex items-center justify-between gap-3">
              <span
                style={{ fontFamily: "'Montserrat', sans-serif" }}
                className="text-xs font-bold uppercase tracking-widest text-zinc-300"
              >
                Совместимость
              </span>

              {/* Crisp, Zero-Blur Vector Circular Progress Ring + Headphones Icon (Top-Right — never overlaps %!) */}
              <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
                <svg
                  className="w-14 h-14 -rotate-90"
                  viewBox="0 0 64 64"
                  shapeRendering="geometricPrecision"
                >
                  <circle
                    cx="32"
                    cy="32"
                    r="26"
                    fill="none"
                    stroke={isLightTheme ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.12)'}
                    strokeWidth="4.5"
                  />
                  <circle
                    cx="32"
                    cy="32"
                    r="26"
                    fill="none"
                    stroke={accentColor}
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    strokeDasharray={`${2 * Math.PI * 26}`}
                    strokeDashoffset={`${2 * Math.PI * 26 * (1 - compatibility.pct / 100)}`}
                    style={{
                      transition: 'stroke-dashoffset 0.7s cubic-bezier(0.22, 1, 0.36, 1)'
                    }}
                  />
                </svg>
                <Headphones className="w-4 h-4 absolute" style={{ color: accentColor }} strokeWidth={2.2} />
              </div>
            </div>

            <div className="relative z-10 space-y-2 min-w-0 pt-1">
              <div
                style={{
                  ...hollowPctStyle,
                  fontSize: 'clamp(2.8rem, 4.6vw, 4.1rem)'
                }}
                className="leading-none tracking-tight select-none whitespace-nowrap"
              >
                {compatibility.pct}%
              </div>
              <div
                style={{ color: accentColor, fontFamily: "'Montserrat', sans-serif" }}
                className="text-sm font-bold"
              >
                {compatLabel}
              </div>
            </div>
            </TiltCard3D>
          </motion.div>

          {/* Favorite Track Card — Redesigned Editorial Showcase */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="xl:col-span-5"
          >
            <TiltCard3D
              maxTilt={9}
              glowColor={friendGlow}
              borderGlowColor={friendBorderGlow}
              style={{
                borderColor: `${accentColor}38`,
                boxShadow: `0 22px 55px rgba(0,0,0,0.5), 0 0 36px ${accentColor}1A`
              }}
              className="h-full rounded-[26px] mono-surface border p-6 flex flex-col justify-between gap-5 overflow-hidden relative"
            >
              {/* Soft artwork backdrop + gradient scrim */}
              {details.favoriteTrack?.coverUrl && (
                <img
                  src={details.favoriteTrack.coverUrl}
                  alt=""
                  className="absolute inset-0 w-full h-full object-cover opacity-25 blur-3xl scale-125 pointer-events-none"
                />
              )}
              <div
                style={{
                  background: `linear-gradient(145deg, rgba(0,0,0,0.28) 0%, rgba(0,0,0,0.78) 100%)`
                }}
                className="absolute inset-0 pointer-events-none"
              />
              <div
                style={{ background: `radial-gradient(circle at 85% 15%, ${accentColor}36 0%, transparent 58%)` }}
                className="absolute inset-0 pointer-events-none"
              />

              <div className="relative z-10 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    style={{ backgroundColor: accentColor }}
                    className="w-1.5 h-1.5 rounded-full shadow-[0_0_10px_currentColor]"
                  />
                  <span
                    style={{ fontFamily: "'Montserrat', sans-serif" }}
                    className="text-[11px] font-bold uppercase tracking-[0.2em] text-zinc-300"
                  >
                    Любимый трек
                  </span>
                </div>
                {details.favoriteTrack?.playCount ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/[0.09] text-[10.5px] font-mono text-zinc-300">
                    <Headphones className="w-3 h-3" style={{ color: accentColor }} />
                    {details.favoriteTrack.playCount} просл.
                  </span>
                ) : (
                  <Disc3 className="w-4 h-4" style={{ color: accentColor }} />
                )}
              </div>

              {details.favoriteTrack ? (
                <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-end gap-5 flex-1">
                  {/* Large Elevated Artwork */}
                  <div
                    onClick={() => playTrack(details.favoriteTrack!, [details.favoriteTrack!])}
                    style={{
                      borderColor: `${accentColor}55`,
                      boxShadow: `0 18px 40px rgba(0,0,0,0.72), 0 0 28px ${accentColor}30`
                    }}
                    className="group relative w-28 h-28 sm:w-32 sm:h-32 rounded-[22px] overflow-hidden bg-zinc-900 border shrink-0 cursor-pointer flex items-center justify-center"
                  >
                    {details.favoriteTrack.coverUrl ? (
                      <img
                        src={details.favoriteTrack.coverUrl}
                        alt={details.favoriteTrack.title}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <Music2 className="w-9 h-9 text-zinc-600" />
                    )}
                    <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                      <div
                        style={{ backgroundColor: accentColor }}
                        className="w-11 h-11 rounded-full flex items-center justify-center text-black shadow-2xl"
                      >
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      </div>
                    </div>
                  </div>

                  {/* Editorial Track Info & Play CTA */}
                  <div className="min-w-0 flex-1 flex flex-col justify-between gap-3 self-stretch">
                    <div className="min-w-0 space-y-1">
                      <h3 className="text-xl sm:text-2xl font-druk text-white leading-tight line-clamp-2">
                        {details.favoriteTrack.title}
                      </h3>
                      <button
                        type="button"
                        onClick={() => openArtistProfile(details.favoriteTrack!.artist)}
                        style={{ fontFamily: "'Montserrat', sans-serif" }}
                        className="text-xs sm:text-sm font-medium text-zinc-300 hover:text-white hover:underline truncate block max-w-full text-left transition-colors"
                      >
                        {details.favoriteTrack.artist}
                      </button>
                    </div>

                    <div className="flex items-center gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => playTrack(details.favoriteTrack!, [details.favoriteTrack!])}
                        style={{
                          backgroundColor: accentColor,
                          boxShadow: `0 8px 24px ${accentColor}45`
                        }}
                        className="px-4 py-2 rounded-xl text-black text-xs font-bold inline-flex items-center gap-2 hover:brightness-110 active:scale-95 transition-all cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        Включить
                      </button>
                      {details.favoriteTrack.duration > 0 && (
                        <span className="text-[11px] font-mono text-zinc-400">
                          {formatDuration(details.favoriteTrack.duration)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="relative z-10 flex-1 flex flex-col items-center justify-center py-6 rounded-2xl bg-white/[0.03] border border-white/[0.07] text-xs text-zinc-400 gap-2">
                  <Disc3 className="w-6 h-6 opacity-40" />
                  <span>Любимый трек пока не выбран</span>
                </div>
              )}
            </TiltCard3D>
          </motion.div>
        </div>

        {/* ==================== TOP ARTISTS (BIG AVATARS WITH BOTTOM-LEFT NAME) ==================== */}
        {details.topArtists.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-base font-extrabold font-display text-white">Артисты</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3.5">
              {details.topArtists.slice(0, 6).map((art, idx) => {
                const imgSrc = artistAvatars[art.artist] || art.coverUrl;
                return (
                  <motion.div
                    key={art.artist}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.04 }}
                  >
                    <TiltCard3D
                      maxTilt={15}
                      lift={5}
                      glowColor={friendGlow}
                      borderGlowColor={friendBorderGlow}
                      onClick={() => openArtistProfile(art.artist)}
                      style={{
                        borderColor: `${accentColor}30`,
                        boxShadow: `0 12px 30px rgba(0,0,0,0.45)`
                      }}
                      className="group aspect-square rounded-2xl overflow-hidden border bg-zinc-950 text-left cursor-pointer"
                    >
                    {imgSrc ? (
                      <img
                        src={imgSrc}
                        alt={art.artist}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div
                        style={{
                          background: `radial-gradient(circle at 30% 30%, ${accentColor}55, transparent 70%), #121216`
                        }}
                        className="w-full h-full flex items-center justify-center"
                      >
                        <Music2 className="w-9 h-9 text-white/40" />
                      </div>
                    )}
                    {/* Bottom gradient scrim for crisp bottom-left artist nickname */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent pointer-events-none" />
                    <div className="absolute bottom-2.5 left-3 right-2.5 z-10 keep-white">
                      <div className="text-xs font-bold text-white leading-tight truncate drop-shadow">
                        {art.artist}
                      </div>
                      <div
                        style={{ fontFamily: "'Montserrat', sans-serif" }}
                        className="text-[10px] font-medium text-white/80 mt-0.5"
                      >
                        {art.plays} просл.
                      </div>
                    </div>
                    </TiltCard3D>
                  </motion.div>
                );
              })}
            </div>
          </section>
        )}

        {/* ==================== FRIEND'S LIKED TRACKS ==================== */}
        {details.likedTracks.length > 0 && (
          <section
            style={{ borderColor: `${accentColor}26` }}
            className="rounded-[26px] mono-surface border p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Heart className="w-4 h-4 fill-current" style={{ color: accentColor }} />
                <h2 className="text-base font-extrabold font-display text-white">Любимые треки</h2>
                <span className="text-xs font-mono text-zinc-400">({details.likedTracks.length})</span>
              </div>
              <button
                onClick={() => playTrack(details.likedTracks[0], details.likedTracks)}
                style={{ backgroundColor: accentColor }}
                className="px-3.5 py-1.5 rounded-full text-black text-[11px] font-bold flex items-center gap-1.5 hover:brightness-110 transition-all shadow-md"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>Включить все</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {details.likedTracks.slice(0, 20).map((t, idx) => (
                <button
                  key={`${t.id}_${idx}`}
                  onClick={() => playTrack(t, details.likedTracks)}
                  className="group flex items-center gap-3 p-2 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.06] transition-colors text-left"
                >
                  <div className="relative w-10 h-10 rounded-lg overflow-hidden bg-zinc-900 shrink-0 flex items-center justify-center">
                    {t.coverUrl ? (
                      <img src={t.coverUrl} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <Music2 className="w-4 h-4 text-zinc-500" />
                    )}
                    <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                      <Play className="w-3.5 h-3.5 fill-white text-white ml-0.5" />
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-white truncate">{t.title}</div>
                    <div className="text-[11px] text-zinc-400 truncate">{t.artist}</div>
                  </div>
                  <span className="text-[11px] font-mono text-zinc-500 shrink-0 pr-1">
                    {formatDuration(t.duration)}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>

      <ConfirmModal
        open={Boolean(confirmAction)}
        title={
          confirmAction === 'remove'
            ? `Удалить ${profile.display_name} из друзей?`
            : `Пригласить ${profile.display_name} в комнату?`
        }
        description={
          confirmAction === 'remove'
            ? 'Пользователь будет удалён из вашего списка друзей.'
            : `Отправить приглашение в «${activeRoom?.title || 'Комнату'}»?`
        }
        confirmLabel={confirmAction === 'remove' ? 'Удалить' : 'Пригласить'}
        danger={confirmAction === 'remove'}
        accentColor={accentColor}
        onCancel={() => setConfirmAction(null)}
        onConfirm={async () => {
          const act = confirmAction;
          setConfirmAction(null);
          if (act === 'remove' && friendship) {
            setFriendBusy(true);
            try {
              await removeFriendship(friendship.id);
              setFriendship(null);
              setToast(`${profile.display_name} удалён из друзей`);
            } catch (err: any) {
              setToast(err?.message || 'Ошибка удаления');
            } finally {
              setFriendBusy(false);
            }
          } else if (act === 'invite') {
            handleInvite();
          }
        }}
      />
    </div>
  );
};
