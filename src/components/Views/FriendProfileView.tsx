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
  getProfilePanelSurfaceBg,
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

function getContrastInk(hex: string): string {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec((hex || '').trim());
  if (!m) return '#09090B';
  const r = parseInt(m[1], 16) / 255;
  const g = parseInt(m[2], 16) / 255;
  const b = parseInt(m[3], 16) / 255;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.52 ? '#09090B' : '#FFFFFF';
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
    currentTrack,
    isPlaying,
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

  const [ownPreviewRole, setOwnPreviewRole] = useState<'public' | 'friend'>('public');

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
    setOwnPreviewRole('public');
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

  const [bgParallax, setBgParallax] = useState({ x: 0, y: 0 });
  useEffect(() => {
    if (!details?.profile?.background_url || settings.gameMode) {
      setBgParallax({ x: 0, y: 0 });
      return;
    }
    const onMove = (e: MouseEvent) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 16;
      const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 12;
      setBgParallax({ x: nx, y: ny });
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => window.removeEventListener('mousemove', onMove);
  }, [details?.profile?.background_url, settings.gameMode]);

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
  const isOwnPreview = Boolean(user && profile.id === user.id);
  const previewAsFriend = isOwnPreview && ownPreviewRole === 'friend';
  const friendOnline = previewAsFriend ? true : isOnline(profile.last_seen);
  const { avatarFrame, cardFrame, nickGradient, panelTheme, appearance: cloudApp } = decodeProfileFrames(profile.badge);
  const isTransparentStatsBloom = cloudApp.statsBloomMode === 'transparent';
  const glassOpacity = Math.max(0.04, Math.min(0.85, cloudApp.glassOpacity ?? 0.16));
  const bgDim = Math.max(0, Math.min(0.95, cloudApp.bgDim ?? 0.5));
  const bgBlur = Math.max(0, Math.min(32, cloudApp.bgBlur ?? 6));
  const resolvedBloomColor =
    cloudApp.statsBloomMode === 'custom' && cloudApp.statsBloomColor
      ? cloudApp.statsBloomColor
      : accentColor;
  const panelIsLight = !isTransparentStatsBloom && isProfilePanelLight(panelTheme);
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
  const customSurfaceBg = isTransparentStatsBloom
    ? `rgba(18, 18, 24, ${glassOpacity.toFixed(2)})`
    : getProfilePanelSurfaceBg(panelTheme);
  const showProfileBloom = !isTransparentStatsBloom && panelTheme.bloom !== false;
  const displayTopArtists = (() => {
    const base = details.topArtists || [];
    if (!cloudApp.topArtistName) return base;
    const targetLow = cloudApp.topArtistName.toLowerCase();
    const existing = base.find((a) => a.artist.toLowerCase() === targetLow);
    const pinned = {
      artist: cloudApp.topArtistName,
      plays: existing?.plays ?? 0,
      coverUrl: cloudApp.topArtistAvatarUrl || existing?.coverUrl || null
    };
    return [pinned, ...base.filter((a) => a.artist.toLowerCase() !== targetLow)];
  })();
  const effectiveLiveTrack = previewAsFriend
    ? profile.current_track || currentTrack || null
    : profile.current_track;
  const effectiveIsPlaying = previewAsFriend
    ? profile.current_track
      ? profile.is_playing
      : isPlaying
    : profile.is_playing;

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
      data-profile-panel-glass={!isTransparentStatsBloom && panelTheme.mode === 'glass' ? 'true' : 'false'}
      data-profile-panel-transparent={isTransparentStatsBloom ? 'true' : 'false'}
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
      {/* Friend's Custom Profile Background (aspect-preserving parallax + cloud dim & blur, visible to everyone!) */}
      {profile.background_url && (
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <img
            src={profile.background_url}
            alt=""
            style={{
              filter: bgBlur > 0 ? `blur(${bgBlur}px)` : undefined,
              transform: `translate3d(${(-bgParallax.x).toFixed(1)}px, ${(-bgParallax.y).toFixed(1)}px, 0) scale(${(1.06 + bgBlur * 0.004).toFixed(3)})`
            }}
            className="w-full h-full object-cover opacity-80 transition-transform duration-300 ease-out"
          />
          <div
            style={{ backgroundColor: `rgba(0, 0, 0, ${bgDim})` }}
            className="absolute inset-0 transition-colors duration-300"
          />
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
            style={{ backgroundColor: resolvedBloomColor }}
            className="absolute -top-24 left-1/4 w-[460px] h-[260px] rounded-full blur-[150px] opacity-[0.22]"
          />
          <div
            style={{ backgroundColor: resolvedBloomColor }}
            className="absolute bottom-[-80px] right-1/5 w-[360px] h-[220px] rounded-full blur-[155px] opacity-[0.16]"
          />
        </div>
      )}

      {/* Wide Full-Screen Page Container */}
      <div className="relative z-10 max-w-[1320px] mx-auto px-5 sm:px-8 py-6 pb-14 space-y-6">
        {/* Back button + Public Visitor Preview Banner */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={() => setActiveView(profile.id === user?.id ? 'profile' : 'friends')}
            className="h-9 inline-flex items-center gap-2 px-3.5 rounded-xl bg-black/55 hover:bg-white/[0.12] backdrop-blur-xl border border-white/[0.12] text-xs font-medium text-zinc-200 hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>{profile.id === user?.id ? 'Назад в свой профиль' : 'Назад к друзьям'}</span>
          </button>

          {profile.id === user?.id && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="h-9 inline-flex items-center gap-2 px-3.5 rounded-xl bg-white/[0.08] backdrop-blur-xl border border-white/[0.15] text-xs font-medium text-zinc-200">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                <span>
                  {previewAsFriend
                    ? 'Предпросмотр: так ваш профиль видят ваши друзья'
                    : 'Предпросмотр: так ваш профиль видят другие пользователи'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setOwnPreviewRole((r) => (r === 'friend' ? 'public' : 'friend'))}
                style={
                  previewAsFriend
                    ? {
                        backgroundColor: accentColor,
                        color: getContrastInk(accentColor),
                        borderColor: accentColor
                      }
                    : undefined
                }
                className={`h-9 inline-flex items-center gap-1.5 px-3.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                  previewAsFriend
                    ? 'shadow-lg'
                    : 'bg-white/[0.08] hover:bg-white/[0.15] border-white/[0.16] text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5 shrink-0" />
                <span>{previewAsFriend ? 'Как видят люди' : 'Как видят мои друзья'}</span>
              </button>
            </div>
          )}
        </div>

        {/* ==================== HERO PROFILE CARD ==================== */}
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 280, damping: 28, mass: 0.9 }}
          className={cardFrame !== 'none' ? 'mt-16 mb-2' : 'mt-1'}
        >
          <TiltCard3D
            maxTilt={3.5}
            lift={2}
            glowColor={friendGlow}
            borderGlowColor={friendBorderGlow}
            style={{
              borderColor: isTransparentStatsBloom ? 'rgba(255,255,255,0.14)' : `${accentColor}30`,
              boxShadow: isTransparentStatsBloom ? 'none' : `0 20px 60px rgba(0,0,0,0.45)`
            }}
            className="rounded-3xl mono-surface border"
          >
          <ProfileCardFrameOverlay frameId={cardFrame} />
          {/* Banner */}
          <div className="relative h-40 sm:h-48 rounded-t-[23px] overflow-hidden">
            {profile.banner_url ? (
              <img src={profile.banner_url} alt="" className="w-full h-full object-cover" />
            ) : (
              <div
                style={{
                  background: `radial-gradient(circle at 20% 20%, ${accentColor}75 0%, transparent 58%), radial-gradient(circle at 82% 30%, ${accentColor}40 0%, transparent 55%), linear-gradient(135deg, ${accentColor}20 0%, var(--bg-base) 100%)`
                }}
                className="w-full h-full"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/15 pointer-events-none" />
          </div>

          <div className="px-5 sm:px-6 pb-6 -mt-12 sm:-mt-14 relative z-10 space-y-5">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="flex flex-col sm:flex-row sm:items-end gap-4 sm:gap-5 min-w-0 flex-1">
                <motion.div
                  initial={{ opacity: 0, scale: 0.88, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 24, delay: 0.06 }}
                  className="relative shrink-0 w-fit"
                >
                  <div
                    style={{
                      borderColor: accentColor,
                      boxShadow: `0 0 28px ${accentColor}50, 0 12px 28px rgba(0,0,0,0.75)`
                    }}
                    className="w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden bg-black/85 border-2 flex items-center justify-center"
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
                    className={`absolute bottom-1 right-1 z-30 w-4 h-4 sm:w-5 sm:h-5 rounded-full border-[3px] ${
                      friendOnline ? 'bg-emerald-400 shadow-[0_0_10px_#34d399]' : 'bg-zinc-600'
                    }`}
                    title={friendOnline ? 'В сети' : 'Не в сети'}
                  />
                </motion.div>

                <div className="min-w-0 flex-1 pb-0.5 space-y-1.5">
                  {profile.status_text?.trim() && (
                    <div
                      style={{ borderColor: `${accentColor}48`, backgroundColor: `${accentColor}18` }}
                      className="inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-medium text-zinc-100 max-w-full"
                    >
                      <span className="truncate">{profile.status_text}</span>
                    </div>
                  )}
                  <h1
                    style={getNickGradientStyle(nickGradient)}
                    className="text-2xl sm:text-[28px] font-druk text-white leading-[1.15] py-0.5 truncate max-w-full"
                  >
                    {profile.display_name}
                  </h1>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-zinc-400">
                    <span className="font-mono text-zinc-300">@{profile.username}</span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/[0.10] text-[11px] font-mono font-semibold text-zinc-200">
                      <Hash className="w-2.5 h-2.5 shrink-0" style={{ color: accentColor }} />
                      {formatNorziTag(profile.numeric_id)}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs text-zinc-400">
                      <Calendar className="w-3 h-3 shrink-0" style={{ color: accentColor }} />
                      с {new Date(profile.created_at).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </span>
                    {(details.totalRoomSeconds || 0) > 0 && (
                      <span
                        style={{
                          borderColor: `${accentColor}42`,
                          backgroundColor: `${accentColor}16`
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-medium text-zinc-100"
                      >
                        <Radio className="w-2.5 h-2.5 shrink-0" style={{ color: accentColor }} />
                        В комнатах: {Math.max(0.1, (details.totalRoomSeconds || 0) / 3600).toFixed(1)} ч
                      </span>
                    )}
                  </div>
                  {profile.bio?.trim() && (
                    <p className="text-xs leading-relaxed text-zinc-300 line-clamp-2 max-w-2xl pt-0.5">{profile.bio}</p>
                  )}
                </div>
              </div>

              {/* Friend & Room Actions */}
              <div className="flex items-center gap-2 flex-wrap shrink-0">
                <button
                  type="button"
                  onClick={() => openUserTasteMap(profile.id)}
                  style={{
                    background: `radial-gradient(circle at 22% 24%, ${accentColor}3A 0%, rgba(10, 11, 22, 0.92) 70%)`,
                    borderColor: `${accentColor}55`
                  }}
                  className="group relative h-9 overflow-hidden px-3.5 rounded-xl border text-white text-xs font-semibold flex items-center gap-1.5 hover:brightness-125 transition-all cursor-pointer"
                  title={`Открыть карту вкуса ${profile.display_name}`}
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 opacity-60 bg-pattern-stars"
                  />
                  <Orbit
                    className="relative z-10 w-3.5 h-3.5 shrink-0 transition-transform duration-500 group-hover:rotate-90"
                    style={{ color: accentColor }}
                  />
                  <span className="relative z-10">Карта вкуса</span>
                </button>

                {user && profile.id === user.id && (
                  previewAsFriend ? (
                    <>
                      <span className="h-9 px-3.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 text-emerald-200 text-xs font-semibold flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 shrink-0" />
                        В друзьях
                      </span>
                      <button
                        type="button"
                        disabled
                        className="h-9 px-3.5 rounded-xl border border-rose-500/35 bg-rose-500/15 text-rose-200 text-xs font-semibold flex items-center gap-1.5 opacity-80 cursor-default"
                        title="Так кнопку видят ваши друзья"
                      >
                        <UserMinus className="w-3.5 h-3.5 shrink-0" />
                        Удалить из друзей
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="h-9 px-3.5 rounded-xl bg-white/90 text-black text-xs font-semibold flex items-center gap-1.5 opacity-85 cursor-default"
                      title="Так кнопку видят другие пользователи"
                    >
                      <UserPlus className="w-3.5 h-3.5 shrink-0" />
                      Добавить в друзья
                    </button>
                  )
                )}

                {user && profile.id !== user.id && (
                  friendship?.status === 'accepted' ? (
                    <button
                      disabled={friendBusy}
                      onClick={() => setConfirmAction('remove')}
                      className="h-9 px-3.5 rounded-xl border border-rose-500/35 bg-rose-500/15 text-rose-200 text-xs font-semibold flex items-center gap-1.5 hover:bg-rose-500/25 transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <UserMinus className="w-3.5 h-3.5 shrink-0" />
                      Удалить из друзей
                    </button>
                  ) : friendship?.status === 'pending' ? (
                    <span className="h-9 px-3.5 rounded-xl border border-white/15 bg-white/[0.06] text-zinc-200 text-xs font-semibold flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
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
                      className="h-9 px-3.5 rounded-xl bg-white text-black text-xs font-semibold flex items-center gap-1.5 hover:bg-zinc-200 transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5 shrink-0" />
                      Добавить в друзья
                    </button>
                  )
                )}

                {activeRoom && isRoomHost && profile.id !== user?.id && (
                  <button
                    onClick={() => setConfirmAction('invite')}
                    className="h-9 px-3.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5 shrink-0" />
                    Пригласить
                  </button>
                )}

                {profile.active_room_id && (
                  <button
                    onClick={() => joinListeningRoom(profile.active_room_id!)}
                    className="h-9 px-3.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 text-emerald-200 text-xs font-semibold flex items-center gap-1.5 hover:bg-emerald-500/25 transition-colors cursor-pointer"
                  >
                    <Radio className="w-3.5 h-3.5 animate-pulse shrink-0" />
                    В комнату
                  </button>
                )}
              </div>
            </div>

            {/* Live Now Playing / Paused Strip (friends see live status; hidden in public stranger preview) */}
            {friendOnline && (!isOwnPreview || previewAsFriend) && (
              effectiveLiveTrack ? (
                <div
                  style={{ borderColor: `${accentColor}2E` }}
                  className="relative overflow-hidden p-2.5 pr-3.5 rounded-2xl bg-black/45 border flex items-center gap-3.5 backdrop-blur-xl"
                >
                  {effectiveLiveTrack.coverUrl && (
                    <img
                      src={effectiveLiveTrack.coverUrl}
                      alt=""
                      className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-15 blur-2xl scale-125"
                    />
                  )}
                  <div className="relative z-10 w-11 h-11 rounded-xl overflow-hidden bg-zinc-900 border border-white/15 shrink-0 flex items-center justify-center">
                    {effectiveLiveTrack.coverUrl ? (
                      <img src={effectiveLiveTrack.coverUrl} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <Headphones className="w-4 h-4 text-zinc-500" />
                    )}
                  </div>
                  <div className="relative z-10 min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.12em]">
                      {effectiveIsPlaying ? (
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
                      <span className={effectiveIsPlaying ? 'text-emerald-400' : 'text-zinc-400'}>
                        {effectiveIsPlaying ? 'Слушает сейчас' : 'На паузе'}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-white truncate mt-0.5">
                      {effectiveLiveTrack.title}{' '}
                      <span className="font-normal text-zinc-300">— {effectiveLiveTrack.artist}</span>
                    </div>
                  </div>
                  <button
                    onClick={() => playTrack(effectiveLiveTrack as Track, [effectiveLiveTrack as Track])}
                    style={{ backgroundColor: accentColor, color: getContrastInk(accentColor) }}
                    className="relative z-10 w-9 h-9 rounded-full flex items-center justify-center hover:scale-105 transition-transform shrink-0 shadow-md cursor-pointer"
                    title="Слушать"
                  >
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  </button>
                </div>
              ) : (
                <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-black/35 border border-white/[0.08] text-xs text-zinc-300">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  <span>В сети · На паузе</span>
                </div>
              )
            )}
          </div>
          </TiltCard3D>
        </motion.div>

        {/* ==================== 3 UNIFIED KPI PANELS ==================== */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* Hours */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.04 }}
          >
            <TiltCard3D
              maxTilt={8}
              glowColor={friendGlow}
              borderGlowColor={friendBorderGlow}
              style={{
                borderColor: `${accentColor}26`,
                boxShadow: `0 14px 36px rgba(0,0,0,0.32)`
              }}
              className="h-full rounded-3xl mono-surface border p-5 sm:p-6 overflow-hidden flex flex-col justify-between gap-4"
            >
              <div
                style={{ background: `radial-gradient(circle at 90% 12%, ${accentColor}20 0%, transparent 60%)` }}
                className="absolute inset-0 pointer-events-none"
              />
              <div className="relative z-10 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div
                    style={hollowNumStyle}
                    className="text-4xl sm:text-[44px] font-bold leading-none tracking-tight tabular-nums select-none"
                  >
                    {hoursValue}
                  </div>
                  <div className="text-xs font-medium text-zinc-400 mt-2">
                    Часов музыки
                  </div>
                </div>
                <div
                  style={{ backgroundColor: `${accentColor}16`, color: accentColor, borderColor: `${accentColor}30` }}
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
                        className="w-8 h-8 rounded-lg overflow-hidden border border-white/20 shadow-md bg-zinc-900 shrink-0 cursor-pointer transition-transform duration-200 hover:scale-110 hover:z-20"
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
                      <div className="text-[11px] text-zinc-400 truncate leading-tight mt-0.5">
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
              maxTilt={8}
              glowColor={friendGlow}
              borderGlowColor={friendBorderGlow}
              style={{
                borderColor: `${accentColor}26`,
                boxShadow: `0 14px 36px rgba(0,0,0,0.32)`
              }}
              className="h-full rounded-3xl mono-surface border p-5 sm:p-6 overflow-hidden flex flex-col justify-between gap-4"
            >
              <div
                style={{ background: `radial-gradient(circle at 90% 12%, ${accentColor}20 0%, transparent 60%)` }}
                className="absolute inset-0 pointer-events-none"
              />
              <div className="relative z-10 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div
                    style={hollowNumStyle}
                    className="text-4xl sm:text-[44px] font-bold leading-none tracking-tight tabular-nums select-none"
                  >
                    {details.totalPlays}
                  </div>
                  <div className="text-xs font-medium text-zinc-400 mt-2">
                    Прослушиваний
                  </div>
                </div>
                <div
                  style={{ backgroundColor: `${accentColor}16`, color: accentColor, borderColor: `${accentColor}30` }}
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
                        className="w-8 h-8 rounded-lg overflow-hidden border border-white/20 shadow-md bg-zinc-900 shrink-0 cursor-pointer transition-transform duration-200 hover:scale-110 hover:z-20"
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
                      <div className="text-[11px] text-zinc-400 truncate leading-tight mt-0.5">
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
              maxTilt={8}
              glowColor={friendGlow}
              borderGlowColor={friendBorderGlow}
              style={{
                borderColor: `${accentColor}26`,
                boxShadow: `0 14px 36px rgba(0,0,0,0.32)`
              }}
              className="h-full rounded-3xl mono-surface border p-5 sm:p-6 overflow-hidden flex flex-col justify-between gap-4"
            >
              <div
                style={{ background: `radial-gradient(circle at 90% 12%, ${accentColor}20 0%, transparent 60%)` }}
                className="absolute inset-0 pointer-events-none"
              />
              <div className="relative z-10 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div
                    style={hollowNumStyle}
                    className="text-4xl sm:text-[44px] font-bold leading-none tracking-tight tabular-nums select-none"
                  >
                    {details.likedTracks.length}
                  </div>
                  <div className="text-xs font-medium text-zinc-400 mt-2">
                    Любимых треков
                  </div>
                </div>
                <div
                  style={{ backgroundColor: `${accentColor}16`, color: accentColor, borderColor: `${accentColor}30` }}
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
                        className="w-8 h-8 rounded-lg overflow-hidden border border-white/20 shadow-md bg-zinc-900 shrink-0 cursor-pointer transition-transform duration-200 hover:scale-110 hover:z-20"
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
                      <div className="text-[11px] text-zinc-400 truncate leading-tight mt-0.5">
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

        {/* ==================== COMPATIBILITY + FAVORITE TRACK + RIGHT-SIDE FRIENDS (NO SCROLLBAR!) ==================== */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-4 items-start">
          {/* Right Side Column: Friends (ALL fit without scrollbar!) + Room Time */}
          <div className="md:col-span-2 xl:col-span-4 xl:order-last flex flex-col gap-4">
            {/* Friends Panel */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
            >
              <TiltCard3D
                maxTilt={7}
                glowColor={friendGlow}
                borderGlowColor={friendBorderGlow}
                style={{
                  borderColor: `${accentColor}28`,
                  boxShadow: `0 16px 40px rgba(0,0,0,0.34)`
                }}
                className="rounded-3xl mono-surface border p-5 sm:p-6 flex flex-col gap-3.5 overflow-hidden"
              >
                <div className="relative z-10 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
                    Друзья
                  </span>
                  <span
                    style={{ backgroundColor: `${accentColor}18`, color: accentColor, borderColor: `${accentColor}32` }}
                    className="px-2 py-0.5 rounded-full border text-[11px] font-mono font-semibold tabular-nums"
                  >
                    {userFriends.length}
                  </span>
                </div>

                {userFriends.length === 0 ? (
                  <div className="relative z-10 flex flex-col items-center justify-center py-5 text-center gap-2 text-zinc-400">
                    <Users className="w-5 h-5 opacity-60" />
                    <span className="text-xs">Список друзей пуст</span>
                  </div>
                ) : (
                  <div
                    className={`relative z-10 grid gap-2.5 ${
                      userFriends.length > 4 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
                    }`}
                  >
                    {userFriends.map((mf) => {
                      const mfOnline = isOnline(mf.last_seen);
                      const mfDec = decodeProfileFrames(mf.badge);
                      return (
                        <button
                          key={mf.id}
                          type="button"
                          onClick={() => openFriendProfile(mf.id)}
                          className="relative w-full flex items-center gap-2.5 p-2 rounded-xl bg-white/[0.03] hover:bg-white/[0.09] border border-white/[0.06] hover:border-white/[0.16] transition-all text-left cursor-pointer overflow-visible min-w-0"
                        >
                          <ProfileCardFrameOverlay frameId={mfDec.cardFrame} compact />
                          <div className="relative w-9 h-9 shrink-0">
                            <div className="w-9 h-9 rounded-full overflow-hidden bg-zinc-900 border border-white/15 flex items-center justify-center">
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

            {/* Total Room Time Card */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.14 }}
            >
              <TiltCard3D
                maxTilt={7}
                glowColor={friendGlow}
                borderGlowColor={friendBorderGlow}
                style={{
                  borderColor: `${accentColor}28`,
                  boxShadow: `0 16px 40px rgba(0,0,0,0.34)`
                }}
                className="rounded-3xl mono-surface border p-5 sm:p-6 flex flex-col justify-between gap-3 overflow-hidden"
              >
                <div className="relative z-10 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
                    В комнатах
                  </span>
                  <div
                    style={{ backgroundColor: `${accentColor}16`, color: accentColor, borderColor: `${accentColor}30` }}
                    className="w-9 h-9 rounded-xl border flex items-center justify-center shrink-0"
                  >
                    <Radio className="w-4 h-4" />
                  </div>
                </div>
                <div className="relative z-10">
                  <div className="flex items-baseline gap-2">
                    <span
                      style={hollowNumStyle}
                      className="text-3xl sm:text-4xl font-bold leading-none tracking-tight tabular-nums select-none"
                    >
                      {(details.totalRoomSeconds || 0) >= 3600
                        ? ((details.totalRoomSeconds || 0) / 3600).toFixed(1)
                        : Math.round((details.totalRoomSeconds || 0) / 60)}
                    </span>
                    <span style={{ color: accentColor }} className="text-xs font-bold uppercase">
                      {(details.totalRoomSeconds || 0) >= 3600 ? 'ч' : 'мин'}
                    </span>
                  </div>
                  <div className="text-xs text-zinc-400 mt-1.5">
                    {(details.totalRoomSeconds || 0) > 0
                      ? 'Проведено времени в комнатах'
                      : 'Пока нет времени в комнатах'}
                  </div>
                </div>
              </TiltCard3D>
            </motion.div>
          </div>

          {/* Musical Compatibility Card */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12 }}
            className="md:col-span-1 xl:col-span-3"
          >
            <TiltCard3D
              maxTilt={7}
              glowColor={friendGlow}
              borderGlowColor={friendBorderGlow}
              style={{
                borderColor: `${accentColor}30`,
                boxShadow: `0 18px 46px rgba(0,0,0,0.38)`
              }}
              className="h-full rounded-3xl mono-surface border p-5 sm:p-6 flex flex-col justify-between gap-4 overflow-hidden"
            >
            <div
              style={{
                background: `radial-gradient(circle at 85% 20%, ${accentColor}26 0%, transparent 62%)`
              }}
              className="absolute inset-0 pointer-events-none"
            />

            <div className="relative z-10 flex items-center justify-between gap-3">
              <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
                Совместимость
              </span>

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
                style={hollowPctStyle}
                className="text-4xl sm:text-5xl font-bold leading-none tracking-tight tabular-nums select-none whitespace-nowrap"
              >
                {compatibility.pct}%
              </div>
              <div
                style={{ color: accentColor }}
                className="text-sm font-semibold"
              >
                {compatLabel}
              </div>
            </div>
            </TiltCard3D>
          </motion.div>

          {/* Favorite Track Card — Unified with Own Profile */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="md:col-span-2 xl:col-span-5"
          >
            <TiltCard3D
              maxTilt={7}
              glowColor={friendGlow}
              borderGlowColor={friendBorderGlow}
              style={{
                borderColor: `${accentColor}30`,
                boxShadow: `0 18px 46px rgba(0,0,0,0.38)`
              }}
              className="h-full rounded-3xl mono-surface border p-5 sm:p-6 flex flex-col justify-between gap-4 overflow-hidden relative"
            >
              {details.favoriteTrack?.coverUrl && (
                <img
                  src={details.favoriteTrack.coverUrl}
                  alt=""
                  className="absolute inset-0 w-full h-full object-cover opacity-18 blur-3xl scale-125 pointer-events-none"
                />
              )}
              <div
                style={{
                  background: `radial-gradient(circle at 85% 15%, ${accentColor}24 0%, transparent 58%)`
                }}
                className="absolute inset-0 pointer-events-none"
              />

              <div className="relative z-10 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
                  Любимый трек
                </span>
                {details.favoriteTrack?.playCount ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/[0.07] border border-white/[0.10] text-[11px] font-mono text-zinc-200">
                    <Headphones className="w-3 h-3 shrink-0" style={{ color: accentColor }} />
                    {details.favoriteTrack.playCount} просл.
                  </span>
                ) : (
                  <Disc3 className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
                )}
              </div>

              {details.favoriteTrack ? (
                <div className="relative z-10 flex items-center gap-4 p-3 rounded-2xl bg-black/45 border border-white/[0.10] backdrop-blur-xl">
                  <div
                    onClick={() => playTrack(details.favoriteTrack!, [details.favoriteTrack!])}
                    style={{ borderColor: `${accentColor}45` }}
                    className="group relative w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden bg-zinc-900 border shrink-0 cursor-pointer flex items-center justify-center shadow-lg"
                  >
                    {details.favoriteTrack.coverUrl ? (
                      <img
                        src={details.favoriteTrack.coverUrl}
                        alt={details.favoriteTrack.title}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <Music2 className="w-8 h-8 text-zinc-600" />
                    )}
                    <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                      <div
                        style={{ backgroundColor: accentColor, color: getContrastInk(accentColor) }}
                        className="w-10 h-10 rounded-full flex items-center justify-center shadow-xl"
                      >
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      </div>
                    </div>
                  </div>

                  <div className="min-w-0 flex-1 flex flex-col justify-between gap-2.5">
                    <div className="min-w-0 space-y-1">
                      <h3 className="text-base sm:text-lg font-bold text-white leading-snug line-clamp-2">
                        {details.favoriteTrack.title}
                      </h3>
                      <button
                        type="button"
                        onClick={() => openArtistProfile(details.favoriteTrack!.artist)}
                        className="text-xs font-medium text-zinc-300 hover:text-white hover:underline truncate block max-w-full text-left transition-colors cursor-pointer"
                      >
                        {details.favoriteTrack.artist}
                      </button>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => playTrack(details.favoriteTrack!, [details.favoriteTrack!])}
                        style={{
                          backgroundColor: accentColor,
                          color: getContrastInk(accentColor)
                        }}
                        className="h-8 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all cursor-pointer shadow-md"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        Включить
                      </button>
                      {details.favoriteTrack.duration > 0 && (
                        <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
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

        {/* ==================== TOP ARTISTS ==================== */}
        {displayTopArtists.length > 0 && (
          <section className="space-y-3.5">
            <h2 className="text-[15px] font-bold tracking-tight text-white">Артисты</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
              {displayTopArtists.slice(0, 6).map((art, idx) => {
                const imgSrc = artistAvatars[art.artist] || art.coverUrl;
                return (
                  <motion.div
                    key={art.artist}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.04 }}
                  >
                    <TiltCard3D
                      maxTilt={11}
                      lift={4}
                      glowColor={friendGlow}
                      borderGlowColor={friendBorderGlow}
                      onClick={() => openArtistProfile(art.artist)}
                      style={{
                        borderColor: `${accentColor}28`,
                        boxShadow: `0 12px 28px rgba(0,0,0,0.4)`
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
                          background: `radial-gradient(circle at 30% 30%, ${accentColor}45, transparent 70%), #121216`
                        }}
                        className="w-full h-full flex items-center justify-center"
                      >
                        <Music2 className="w-9 h-9 text-white/40" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent pointer-events-none" />
                    <div className="absolute bottom-3 left-3 right-3 z-10 keep-white">
                      <div className="text-xs font-bold text-white leading-tight truncate drop-shadow">
                        {art.artist}
                      </div>
                      <div className="text-[11px] font-medium text-white/75 mt-0.5">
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
            style={{ borderColor: `${accentColor}24` }}
            className="rounded-3xl mono-surface border p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Heart className="w-4 h-4 fill-current shrink-0" style={{ color: accentColor }} />
                <h2 className="text-[15px] font-bold tracking-tight text-white">Любимые треки</h2>
                <span className="text-xs font-mono text-zinc-400">({details.likedTracks.length})</span>
              </div>
              <button
                onClick={() => playTrack(details.likedTracks[0], details.likedTracks)}
                style={{ backgroundColor: accentColor, color: getContrastInk(accentColor) }}
                className="h-8 px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 hover:brightness-110 transition-all shadow-md cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Включить все</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {details.likedTracks.slice(0, 20).map((t, idx) => (
                <button
                  key={`${t.id}_${idx}`}
                  onClick={() => playTrack(t, details.likedTracks)}
                  className="group flex items-center gap-3 p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.06] hover:border-white/[0.12] transition-colors text-left cursor-pointer min-w-0"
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
                    <div className="text-[11px] text-zinc-400 truncate mt-0.5">{t.artist}</div>
                  </div>
                  <span className="text-[11px] font-mono text-zinc-400 shrink-0 pr-1 tabular-nums">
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
