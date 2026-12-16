import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  User,
  Calendar,
  Hash,
  LogOut,
  Headphones,
  Clock,
  Heart,
  Play,
  Pause,
  Settings,
  Music2,
  BarChart3,
  Disc3,
  ArrowUpRight,
  Pencil,
  Search,
  X,
  RotateCcw,
  Loader2,
  Eye
} from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import {
  formatNorziTag,
  getCloudFavoriteTrack,
  getCloudTasteShelf,
  setCloudFavoriteTrack,
  TasteShelf
} from '../../services/cloudService';
import { getNickGradientStyle } from '../NickGradients';
import { TasteShelfSection } from '../TasteShelfSection';
import { TiltCard3D } from '../TiltCard3D';
import { Track } from '../../types';
import {
  AvatarFrameOverlay,
  ProfileCardFrameOverlay,
  decodeProfileFrames,
  isProfilePanelLight
} from '../ProfileFrames';

function formatRegDate(ts: number): string {
  try {
    const formatted = new Intl.DateTimeFormat('ru-RU', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(new Date(ts));
    return formatted.replace(/\s*г\.?$/, '');
  } catch {
    return '';
  }
}

function formatDuration(sec: number): string {
  if (!sec || !isFinite(sec)) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

interface MiniCoverItem {
  coverUrl: string;
  title: string;
  artist: string;
}

function uniqueCoverItems(
  items: Array<{ coverUrl?: string | null; title?: string; artist?: string } | null | undefined>,
  max = 4
): MiniCoverItem[] {
  const out: MiniCoverItem[] = [];
  const seen = new Set<string>();
  for (const it of items) {
    if (it?.coverUrl && !seen.has(it.coverUrl)) {
      seen.add(it.coverUrl);
      out.push({
        coverUrl: it.coverUrl,
        title: it.title || 'Трек',
        artist: it.artist || ''
      });
      if (out.length >= max) break;
    }
  }
  return out;
}

function colorAlpha(color: string, alpha: number): string {
  const c = (color || '#ffffff').trim();
  const rgb = c.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgb) return `rgba(${rgb[1]}, ${rgb[2]}, ${rgb[3]}, ${alpha})`;
  const hex = c.replace('#', '');
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return `rgba(255, 255, 255, ${alpha})`;
}

export const ProfileView: React.FC = () => {
  const {
    user,
    stats,
    settings,
    currentTrack,
    coverBloomColor,
    isPlaying,
    recentTracks,
    playTrack,
    togglePlay,
    openArtistProfile,
    openFriendProfile,
    logoutUser,
    openAuthModal,
    setActiveView,
    setSettingsTab,
    setToast
  } = usePlayerStore();

  const [hoveredHours, setHoveredHours] = useState<MiniCoverItem | null>(null);
  const [hoveredPlays, setHoveredPlays] = useState<MiniCoverItem | null>(null);
  const [hoveredLikes, setHoveredLikes] = useState<MiniCoverItem | null>(null);

  const [likedTracks, setLikedTracks] = useState<Track[]>([]);
  const [artistAvatars, setArtistAvatars] = useState<Record<string, string | null>>({});
  const [customFavTrack, setCustomFavTrack] = useState<Track | null>(null);
  const [tasteShelf, setTasteShelf] = useState<TasteShelf | null>(null);
  const [favPickerOpen, setFavPickerOpen] = useState(false);
  const [favQuery, setFavQuery] = useState('');
  const [favOnlineRes, setFavOnlineRes] = useState<Track[]>([]);
  const [favSearching, setFavSearching] = useState(false);

  // Load persisted custom favorite track from Cloud (with localStorage cache)
  useEffect(() => {
    if (!user?.id) {
      setCustomFavTrack(null);
      return;
    }
    let cancelled = false;
    try {
      const raw = localStorage.getItem(`norzify_custom_fav_${user.id}`);
      setCustomFavTrack(raw ? (JSON.parse(raw) as Track) : null);
    } catch {
      setCustomFavTrack(null);
    }
    getCloudFavoriteTrack(user.id)
      .then((cloudFav) => {
        if (cancelled) return;
        if (cloudFav) {
          setCustomFavTrack(cloudFav);
          try {
            localStorage.setItem(`norzify_custom_fav_${user.id}`, JSON.stringify(cloudFav));
          } catch {
            // ignore
          }
        }
      })
      .catch(() => {});
    getCloudTasteShelf(user.id)
      .then((sh) => {
        if (!cancelled) setTasteShelf(sh);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  // Live online search inside Favorite Track picker when user types >= 2 chars
  useEffect(() => {
    if (!favPickerOpen) return;
    const q = favQuery.trim();
    if (q.length < 2 || !window.norzi?.searchTracks) {
      setFavOnlineRes([]);
      setFavSearching(false);
      return;
    }
    let cancelled = false;
    setFavSearching(true);
    const t = setTimeout(() => {
      window.norzi
        ?.searchTracks(q, 'soundcloud', 0)
        .then((res) => {
          if (!cancelled && Array.isArray(res)) setFavOnlineRes(res.slice(0, 12));
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setFavSearching(false);
        });
    }, 280);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [favQuery, favPickerOpen]);

  const selectCustomFav = (track: Track | null) => {
    if (!user?.id) return;
    setCustomFavTrack(track);
    try {
      if (track) {
        localStorage.setItem(`norzify_custom_fav_${user.id}`, JSON.stringify(track));
      } else {
        localStorage.removeItem(`norzify_custom_fav_${user.id}`);
      }
    } catch {
      // ignore
    }
    // Sync to Cloud so ALL friends immediately see the chosen Favorite Track
    setCloudFavoriteTrack(track).catch(() => {});
    setFavPickerOpen(false);
    setToast(track ? `Любимый трек обновлён в профиле: ${track.title}` : 'Возвращён автовыбор самого прослушиваемого трека');
  };

  useEffect(() => {
    if (!user || !window.norzi) return;
    let cancelled = false;
    window.norzi
      .getPlaylistTracks('my-likes')
      .then((list) => {
        if (!cancelled && Array.isArray(list)) setLikedTracks(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user?.id, stats.totalPlays]);

  useEffect(() => {
    if (!stats.topArtists?.length || !window.norzi?.getArtistAvatar) return;
    let cancelled = false;
    stats.topArtists.slice(0, 6).forEach((art) => {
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
  }, [user?.id, stats.topArtists?.length]);

  const hoursCovers = useMemo(
    () =>
      uniqueCoverItems([
        ...recentTracks,
        stats.favoriteTrack,
        ...likedTracks
      ]),
    [recentTracks, stats.favoriteTrack, likedTracks]
  );

  const playedCovers = useMemo(
    () =>
      uniqueCoverItems([
        stats.favoriteTrack,
        ...(stats.topTracks || []),
        ...recentTracks
      ]),
    [stats.favoriteTrack, stats.topTracks, recentTracks]
  );

  const likedCovers = useMemo(
    () => uniqueCoverItems(likedTracks),
    [likedTracks]
  );

  if (!user) {
    return (
      <div className="h-full flex items-center justify-center p-8">
        <div className="max-w-md w-full rounded-[28px] mono-surface p-8 text-center shadow-2xl space-y-5">
          <div className="w-16 h-16 rounded-full bg-white/[0.06] border border-white/10 mx-auto flex items-center justify-center">
            <User className="w-7 h-7 text-zinc-400" />
          </div>
          <div>
            <h2 className="text-xl font-bold font-display text-white">Профиль Norzify</h2>
            <p className="text-xs text-zinc-400 mt-1.5">
              Войдите или зарегистрируйтесь, чтобы видеть свой профиль, статистику и друзей.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              onClick={() => openAuthModal('login')}
              className="h-11 rounded-2xl bg-white text-black font-semibold text-xs hover:bg-zinc-200 transition-colors"
            >
              Войти
            </button>
            <button
              onClick={() => openAuthModal('register')}
              className="h-11 rounded-2xl bg-white/[0.08] border border-white/15 text-white font-semibold text-xs hover:bg-white/[0.15] transition-colors"
            >
              Регистрация
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Always use the user's chosen profile accentColor (and isolate Profile strictly to OLED!)
  const accentColor = (user.accentColor || '#FFFFFF').trim();
  const statsBloomMode = settings.profileStatsBloomMode || 'profile';
  const statsBloom =
    statsBloomMode === 'track'
      ? coverBloomColor || accentColor
      : statsBloomMode === 'custom'
        ? settings.profileStatsBloomColor || accentColor
        : accentColor;
  const isLightAccent =
    accentColor.toLowerCase() === '#ffffff' || accentColor.toLowerCase() === '#e4e4e7';
  const hoursListened = (stats.totalSeconds / 3600).toFixed(1);
  const bgDim = Math.max(0, Math.min(0.95, settings.profileBgDim ?? 0.45));
  const bgBlur = Math.max(0, Math.min(32, settings.profileBgBlur ?? 6));
  const topArtist = stats.topArtists?.[0] || null;
  const uniqueArtistsCount = stats.topArtists?.length || 0;
  const { avatarFrame, cardFrame, nickGradient, panelTheme } = decodeProfileFrames(user.badge);
  const panelIsLight = isProfilePanelLight(panelTheme);
  const hollowNumStyle: React.CSSProperties = {
    fontFamily: "'Druk Wide Bold', sans-serif",
    color: 'transparent',
    WebkitTextStroke: panelIsLight ? '1.8px rgba(9, 9, 11, 0.92)' : '1.8px rgba(255, 255, 255, 0.94)',
    paintOrder: 'stroke fill'
  };
  const customSurfaceBg =
    panelTheme.mode === 'solid'
      ? panelTheme.c1
      : panelTheme.mode === 'gradient'
        ? `linear-gradient(135deg, ${panelTheme.c1} 0%, ${panelTheme.c2} 100%)`
        : 'rgba(16, 16, 20, 0.78)';
  const showProfileBloom = panelTheme.bloom !== false;

  const copyId = () => {
    const tag = formatNorziTag(user.numericId);
    navigator.clipboard?.writeText(tag);
    setToast(`ID ${tag} скопирован`);
  };

  const openAccountSettings = () => {
    setSettingsTab('account');
    setActiveView('settings');
  };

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
      {/* Optional Custom Profile Background Image (with user-configurable dim & blur) */}
      {user.backgroundUrl && (
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <img
            src={user.backgroundUrl}
            alt=""
            style={{
              filter: bgBlur > 0 ? `blur(${bgBlur}px)` : undefined,
              transform: `scale(${1 + bgBlur * 0.004})`
            }}
            className="w-full h-full object-cover opacity-85 transition-all duration-300"
          />
          <div
            style={{
              backgroundColor: `rgba(0, 0, 0, ${bgDim})`
            }}
            className="absolute inset-0 transition-colors duration-300"
          />
          <div
            style={{
              background: `linear-gradient(to bottom, transparent 45%, var(--bg-base) 100%)`
            }}
            className="absolute inset-0"
          />
        </div>
      )}

      {/* Ambient Profile Accent Glow (strictly user's profile color, toggleable in cloud!) */}
      {showProfileBloom && (
        <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
          <div
            style={{ backgroundColor: accentColor }}
            className="absolute -top-28 left-1/4 w-[520px] h-[300px] rounded-full blur-[165px] opacity-[0.24] transition-colors duration-500"
          />
          <div
            style={{ backgroundColor: accentColor }}
            className="absolute bottom-[-80px] right-1/5 w-[400px] h-[260px] rounded-full blur-[165px] opacity-[0.16] transition-colors duration-500"
          />
        </div>
      )}

      {/* Main Content Container */}
      <div className="relative z-10 max-w-[1440px] mx-auto px-6 sm:px-8 py-6 pb-14 space-y-5">
        {/* ==================== HERO PROFILE CARD (3D TILT + 1PX BORDER RIM) ==================== */}
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.975 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 26, mass: 0.9 }}
          className={cardFrame !== 'none' ? 'mt-16 mb-3' : 'mt-2'}
        >
          <TiltCard3D
            maxTilt={4.5}
            lift={2}
            style={{
              borderColor: `${accentColor}3A`,
              boxShadow: `0 24px 70px rgba(0,0,0,0.48), 0 0 44px ${accentColor}1A`
            }}
            className="rounded-[28px] mono-surface border"
          >
          <ProfileCardFrameOverlay frameId={cardFrame} />
          {/* Gradient / Custom Banner with Subtle Noise Texture */}
          <div className="relative h-44 sm:h-52 rounded-t-[27px] overflow-hidden">
            {user.bannerUrl ? (
              <img src={user.bannerUrl} alt="Banner" className="w-full h-full object-cover" />
            ) : (
              <div
                style={{
                  background: isLightAccent
                    ? `radial-gradient(circle at 22% 20%, rgba(255,255,255,0.22) 0%, transparent 55%), radial-gradient(circle at 80% 30%, rgba(255,255,255,0.12) 0%, transparent 55%), linear-gradient(135deg, rgba(255,255,255,0.08) 0%, var(--bg-base) 100%)`
                    : `radial-gradient(circle at 20% 20%, ${accentColor}90 0%, transparent 58%), radial-gradient(circle at 82% 28%, ${accentColor}55 0%, transparent 55%), linear-gradient(135deg, ${accentColor}26 0%, var(--bg-base) 100%)`
                }}
                className="w-full h-full transition-all duration-500"
              />
            )}

            {/* Subtle Noise Overlay */}
            <div
              style={{
                backgroundImage:
                  "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.18'/%3E%3C/svg%3E\")"
              }}
              className="absolute inset-0 opacity-40 mix-blend-overlay pointer-events-none"
            />
            <div
              style={{ background: 'linear-gradient(to top, var(--bg-base), transparent)' }}
              className="absolute inset-0 opacity-85 pointer-events-none"
            />

            {/* Top-Right Actions */}
            <div className="absolute top-4 right-4 flex items-center gap-2 z-10">
              <button
                onClick={openAccountSettings}
                className="px-3.5 py-1.5 rounded-xl bg-black/55 hover:bg-black/75 backdrop-blur-xl border border-white/15 text-[11px] font-medium text-zinc-200 flex items-center gap-1.5 transition-colors"
                title="Редактировать профиль в настройках аккаунта"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Изменить профиль</span>
              </button>
              <button
                onClick={() => logoutUser()}
                className="px-3 py-1.5 rounded-xl bg-black/55 hover:bg-red-500/25 backdrop-blur-xl border border-white/15 hover:border-red-500/40 text-[11px] font-medium text-zinc-200 hover:text-red-200 flex items-center gap-1.5 transition-colors"
                title="Выйти из аккаунта"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Выйти</span>
              </button>
            </div>
          </div>

          {/* Profile Identity & Live Strip */}
          <div className="px-7 pb-6 -mt-14 relative z-10 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5">
              <div className="flex flex-col sm:flex-row sm:items-end gap-5 min-w-0">
                {/* Circular Avatar with Glowing Profile Color Ring + Optional Free Static Frame */}
                <motion.div
                  initial={{ opacity: 0, scale: 0.84, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 24, delay: 0.08 }}
                  className="relative shrink-0 w-fit"
                >
                  <div
                    style={{
                      borderColor: accentColor,
                      boxShadow: `0 0 34px ${accentColor}65, 0 12px 30px rgba(0,0,0,0.8)`
                    }}
                    className="relative w-28 h-28 rounded-full overflow-hidden bg-black/80 border-2 flex items-center justify-center transition-all duration-300"
                  >
                    {user.avatarUrl ? (
                      <img src={user.avatarUrl} alt={user.displayName} className="w-full h-full object-cover" />
                    ) : (
                      <User className="w-11 h-11 text-zinc-500" />
                    )}
                  </div>
                  <AvatarFrameOverlay frameId={avatarFrame} />
                  <span
                    style={{ boxShadow: '0 0 12px rgba(16,185,129,0.85)', borderColor: 'var(--bg-base)' }}
                    className="absolute bottom-1.5 right-1.5 z-30 w-5 h-5 rounded-full bg-emerald-400 border-[3px]"
                    title="В сети"
                  />
                </motion.div>

                {/* Status Pill + Bold Nickname + @handle + Bio (shifted slightly right by 12px) */}
                <div className="space-y-1.5 pb-1 min-w-0 sm:pl-3">
                  {user.statusText?.trim() && (
                    <div
                      style={{
                        borderColor: `${accentColor}55`,
                        backgroundColor: `${accentColor}1C`
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border backdrop-blur-md text-[11px] font-medium text-zinc-100 max-w-full"
                    >
                      <span className="truncate">{user.statusText}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1
                      style={{
                        fontFamily: "'Druk Wide Bold', sans-serif",
                        ...getNickGradientStyle(nickGradient)
                      }}
                      className="text-2xl sm:text-[28px] font-bold tracking-wide text-white leading-none truncate"
                    >
                      {user.displayName || user.username}
                    </h1>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                    <span className="font-mono">@{user.username}</span>
                    <button
                      onClick={copyId}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.09] text-[10px] font-mono font-bold text-zinc-200 transition-colors"
                      title="Нажмите, чтобы скопировать ID"
                    >
                      <Hash className="w-2.5 h-2.5" style={{ color: accentColor }} />
                      {formatNorziTag(user.numericId)}
                    </button>
                    <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400">
                      <Calendar className="w-3 h-3" style={{ color: accentColor }} />
                      с {formatRegDate(user.createdAt)}
                    </span>
                  </div>

                  {user.bio?.trim() && (
                    <p className="text-xs text-zinc-300/90 line-clamp-2 pt-0.5">{user.bio}</p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap shrink-0">
                <button
                  onClick={() => openFriendProfile(user.id)}
                  style={{
                    borderColor: `${accentColor}38`,
                    backgroundColor: 'rgba(255,255,255,0.06)'
                  }}
                  className="shrink-0 inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-semibold text-white hover:bg-white/[0.12] transition-all cursor-pointer"
                  title="Посмотреть, как ваш профиль видят другие пользователи"
                >
                  <Eye className="w-3.5 h-3.5" style={{ color: accentColor }} />
                  <span>Как видят люди</span>
                </button>

                <button
                  onClick={() => setActiveView('stats')}
                  style={{
                    borderColor: `${accentColor}45`,
                    backgroundColor: `${accentColor}16`
                  }}
                  className="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-semibold text-white hover:brightness-125 transition-all cursor-pointer"
                >
                  <BarChart3 className="w-3.5 h-3.5" style={{ color: accentColor }} />
                  <span>Статистика</span>
                  <ArrowUpRight className="w-3.5 h-3.5 opacity-70" />
                </button>
              </div>
            </div>

            {/* Live Now Playing Strip */}
            {currentTrack && (
              <div
                style={{ borderColor: `${accentColor}30` }}
                className="relative overflow-hidden p-2.5 pr-3.5 rounded-2xl bg-black/35 border flex items-center gap-3.5 backdrop-blur-xl"
              >
                {currentTrack.coverUrl && (
                  <img
                    src={currentTrack.coverUrl}
                    alt=""
                    className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-15 blur-2xl scale-125"
                  />
                )}
                <div
                  style={{ boxShadow: `0 6px 18px rgba(0,0,0,0.5), 0 0 14px ${accentColor}30` }}
                  className="relative z-10 w-11 h-11 rounded-xl overflow-hidden bg-zinc-900 border border-white/15 shrink-0 flex items-center justify-center"
                >
                  {currentTrack.coverUrl ? (
                    <img src={currentTrack.coverUrl} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <Headphones className="w-4 h-4 text-zinc-500" />
                  )}
                </div>
                <div className="relative z-10 min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider">
                    {isPlaying ? (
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
                      <span className="w-1.5 h-1.5 rounded-full bg-zinc-500" />
                    )}
                    <span className={isPlaying ? 'text-emerald-400' : 'text-zinc-400'}>
                      {isPlaying ? 'Слушаю сейчас' : 'На паузе'}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-white truncate mt-0.5">
                    {currentTrack.title}{' '}
                    <span className="font-normal text-zinc-400">— {currentTrack.artist}</span>
                  </div>
                </div>
                <button
                  onClick={() => togglePlay()}
                  style={{ backgroundColor: accentColor }}
                  className="relative z-10 w-9 h-9 rounded-full text-black flex items-center justify-center hover:scale-105 transition-transform shrink-0 shadow-lg"
                  title={isPlaying ? 'Пауза' : 'Продолжить'}
                >
                  {isPlaying ? (
                    <Pause className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  )}
                </button>
              </div>
            )}
          </div>
          </TiltCard3D>
        </motion.div>

        {/* ==================== 3 BIG HOLLOW-STROKE 3D KPI PANELS (SETTINGS BLOOM ONLY) ==================== */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* Hours */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.04 }}
          >
            <TiltCard3D
              maxTilt={11}
              style={{
                borderColor: colorAlpha(statsBloom, 0.24),
                boxShadow: `0 18px 46px rgba(0,0,0,0.34), 0 0 32px ${colorAlpha(statsBloom, 0.14)}`
              }}
              className="h-full rounded-[24px] mono-surface border p-5 overflow-hidden flex flex-col justify-between gap-4"
            >
              <div
                style={{ background: `radial-gradient(circle at 88% 15%, ${colorAlpha(statsBloom, 0.30)} 0%, transparent 65%)` }}
                className="absolute inset-0 pointer-events-none transition-[background] duration-500"
              />
              <div className="relative z-10 flex items-start justify-between gap-2">
                <div>
                  <div
                    style={hollowNumStyle}
                    className="text-4xl sm:text-[46px] font-bold leading-none tracking-tight select-none"
                  >
                    {hoursListened}
                  </div>
                  <div
                    style={{ fontFamily: "'Montserrat', sans-serif" }}
                    className="text-xs font-medium text-zinc-400 mt-2"
                  >
                    Часов музыки
                  </div>
                </div>
                <div
                  style={{
                    backgroundColor: colorAlpha(statsBloom, 0.14),
                    color: statsBloom,
                    borderColor: colorAlpha(statsBloom, 0.30)
                  }}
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
                        key={`my-hc-${i}`}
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
              style={{
                borderColor: colorAlpha(statsBloom, 0.24),
                boxShadow: `0 18px 46px rgba(0,0,0,0.34), 0 0 32px ${colorAlpha(statsBloom, 0.14)}`
              }}
              className="h-full rounded-[24px] mono-surface border p-5 overflow-hidden flex flex-col justify-between gap-4"
            >
              <div
                style={{ background: `radial-gradient(circle at 88% 15%, ${colorAlpha(statsBloom, 0.30)} 0%, transparent 65%)` }}
                className="absolute inset-0 pointer-events-none transition-[background] duration-500"
              />
              <div className="relative z-10 flex items-start justify-between gap-2">
                <div>
                  <div
                    style={hollowNumStyle}
                    className="text-4xl sm:text-[46px] font-bold leading-none tracking-tight select-none"
                  >
                    {stats.totalPlays}
                  </div>
                  <div
                    style={{ fontFamily: "'Montserrat', sans-serif" }}
                    className="text-xs font-medium text-zinc-400 mt-2"
                  >
                    Прослушиваний
                  </div>
                </div>
                <div
                  style={{
                    backgroundColor: colorAlpha(statsBloom, 0.14),
                    color: statsBloom,
                    borderColor: colorAlpha(statsBloom, 0.30)
                  }}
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
                        key={`my-pc-${i}`}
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
              style={{
                borderColor: colorAlpha(statsBloom, 0.24),
                boxShadow: `0 18px 46px rgba(0,0,0,0.34), 0 0 32px ${colorAlpha(statsBloom, 0.14)}`
              }}
              className="h-full rounded-[24px] mono-surface border p-5 overflow-hidden flex flex-col justify-between gap-4"
            >
              <div
                style={{ background: `radial-gradient(circle at 88% 15%, ${colorAlpha(statsBloom, 0.30)} 0%, transparent 65%)` }}
                className="absolute inset-0 pointer-events-none transition-[background] duration-500"
              />
              <div className="relative z-10 flex items-start justify-between gap-2">
                <div>
                  <div
                    style={hollowNumStyle}
                    className="text-4xl sm:text-[46px] font-bold leading-none tracking-tight select-none"
                  >
                    {likedTracks.length}
                  </div>
                  <div
                    style={{ fontFamily: "'Montserrat', sans-serif" }}
                    className="text-xs font-medium text-zinc-400 mt-2"
                  >
                    Любимых треков
                  </div>
                </div>
                <div
                  style={{
                    backgroundColor: colorAlpha(statsBloom, 0.14),
                    color: statsBloom,
                    borderColor: colorAlpha(statsBloom, 0.30)
                  }}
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
                        key={`my-lc-${i}`}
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

        {/* ==================== CLOUD TASTE SHELF (TRACKS / ALBUMS / ARTISTS) ==================== */}
        <TasteShelfSection
          shelf={tasteShelf}
          accentColor={statsBloom}
          onPlayTrack={(tr, list) => playTrack(tr, list)}
          onOpenArtist={(a) => openArtistProfile(a)}
        />

        {/* ==================== FAVORITE TRACK + TOP ARTIST SPOTLIGHT ==================== */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Favorite Track Hero Card (3D Tilt + 1px Border Rim) */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12 }}
            className="lg:col-span-7"
          >
            <TiltCard3D
              maxTilt={9}
              style={{
                borderColor: `${accentColor}38`,
                boxShadow: `0 20px 56px rgba(0,0,0,0.42), 0 0 36px ${accentColor}16`
              }}
              className="h-full rounded-[26px] mono-surface border p-6 flex flex-col justify-between gap-5 overflow-hidden"
            >
            {(() => {
              const displayedFav = customFavTrack || stats.favoriteTrack;
              return (
                <>
                  {displayedFav?.coverUrl ? (
                    <img
                      src={displayedFav.coverUrl}
                      alt=""
                      className="absolute inset-0 w-full h-full object-cover opacity-22 blur-3xl scale-125 pointer-events-none"
                    />
                  ) : null}
                  <div
                    style={{
                      background: `radial-gradient(circle at 15% 85%, ${accentColor}38 0%, transparent 60%)`
                    }}
                    className="absolute inset-0 pointer-events-none"
                  />

                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <div
                      style={{
                        fontFamily: "'Druk Wide Bold', sans-serif",
                        color: accentColor
                      }}
                      className="text-[11px] uppercase tracking-[0.14em]"
                    >
                      ЛЮБИМЫЙ ТРЕК
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setFavQuery('');
                          setFavOnlineRes([]);
                          setFavPickerOpen(true);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] border border-white/[0.12] text-[10px] font-semibold text-zinc-200 hover:text-white flex items-center gap-1 transition-colors"
                        title="Выбрать свой любимый трек"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Изменить</span>
                      </button>
                      <Disc3 className="w-4 h-4" style={{ color: accentColor }} />
                    </div>
                  </div>

                  {displayedFav ? (
                    <div
                      onClick={() => playTrack(displayedFav)}
                      className="relative z-10 group flex items-center gap-4 p-3 rounded-2xl bg-black/35 hover:bg-black/50 border border-white/[0.10] backdrop-blur-xl transition-all cursor-pointer"
                    >
                      <div
                        style={{
                          borderColor: `${accentColor}55`,
                          boxShadow: `0 12px 30px rgba(0,0,0,0.6), 0 0 24px ${accentColor}30`
                        }}
                        className="relative w-20 h-20 sm:w-22 sm:h-22 rounded-2xl overflow-hidden bg-zinc-900 border shrink-0 flex items-center justify-center"
                      >
                        {displayedFav.coverUrl ? (
                          <img
                            src={displayedFav.coverUrl}
                            alt={displayedFav.title}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <Music2 className="w-8 h-8 text-zinc-600" />
                        )}
                        <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                          <div
                            style={{ backgroundColor: accentColor }}
                            className="w-10 h-10 rounded-full flex items-center justify-center text-black shadow-xl"
                          >
                            <Play className="w-4 h-4 fill-current ml-0.5" />
                          </div>
                        </div>
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div
                          style={{ fontFamily: "'Druk Wide Bold', sans-serif" }}
                          className="text-lg sm:text-xl font-bold text-white leading-snug truncate"
                        >
                          {displayedFav.title}
                        </div>
                        <div
                          style={{ fontFamily: "'Montserrat', sans-serif" }}
                          className="text-xs font-medium text-zinc-300 truncate"
                        >
                          {displayedFav.artist}
                        </div>
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/[0.08] border border-white/10 text-[11px] font-mono text-zinc-200">
                          <Headphones className="w-3 h-3" style={{ color: accentColor }} />
                          <span>
                            {customFavTrack
                              ? 'Выбран вручную'
                              : `${displayedFav.playCount} прослушиваний`}
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="relative z-10 p-5 rounded-2xl bg-white/[0.04] border border-white/[0.08] text-xs text-zinc-400">
                      Нажмите «Изменить», чтобы закрепить любимый трек, или послушайте несколько треков.
                    </div>
                  )}
                </>
              );
            })()}
            </TiltCard3D>
          </motion.div>

          {/* Top Artist #1 Spotlight Card (3D Tilt + 1px Border Rim) */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="lg:col-span-5"
          >
            <TiltCard3D
              maxTilt={11}
              style={{
                borderColor: `${accentColor}38`,
                boxShadow: `0 20px 56px rgba(0,0,0,0.42), 0 0 36px ${accentColor}16`
              }}
              className="h-full rounded-[26px] mono-surface border p-6 flex flex-col justify-between gap-4 overflow-hidden"
            >
            {(topArtist && (artistAvatars[topArtist.artist] || topArtist.coverUrl)) && (
              <img
                src={(artistAvatars[topArtist.artist] || topArtist.coverUrl)!}
                alt=""
                className="absolute inset-0 w-full h-full object-cover opacity-20 blur-3xl scale-125 pointer-events-none"
              />
            )}
            <div
              style={{
                background: `radial-gradient(circle at 85% 20%, ${accentColor}40 0%, transparent 62%)`
              }}
              className="absolute inset-0 pointer-events-none"
            />

            <div className="relative z-10 flex items-center justify-between">
              <span
                style={{
                  fontFamily: "'Druk Wide Bold', sans-serif",
                  color: accentColor
                }}
                className="text-[11px] uppercase tracking-[0.14em]"
              >
                АРТИСТ №1
              </span>
              <span className="text-[11px] font-mono text-zinc-400">
                {uniqueArtistsCount} арт.
              </span>
            </div>

            {topArtist ? (
              <button
                onClick={() => openArtistProfile(topArtist.artist)}
                className="relative z-10 group flex items-center gap-4 p-3 rounded-2xl bg-black/35 hover:bg-black/50 border border-white/[0.10] backdrop-blur-xl transition-all text-left"
              >
                <div
                  style={{
                    borderColor: `${accentColor}60`,
                    boxShadow: `0 10px 26px rgba(0,0,0,0.6), 0 0 20px ${accentColor}30`
                  }}
                  className="w-18 h-18 sm:w-20 sm:h-20 rounded-full overflow-hidden bg-zinc-900 border-2 shrink-0 flex items-center justify-center"
                >
                  {artistAvatars[topArtist.artist] || topArtist.coverUrl ? (
                    <img
                      src={(artistAvatars[topArtist.artist] || topArtist.coverUrl)!}
                      alt={topArtist.artist}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <Music2 className="w-7 h-7 text-zinc-500" />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div
                    style={{ fontFamily: "'Druk Wide Bold', sans-serif" }}
                    className="text-base sm:text-lg font-bold text-white leading-snug truncate"
                  >
                    {topArtist.artist}
                  </div>
                  <div
                    style={{ fontFamily: "'Montserrat', sans-serif" }}
                    className="text-xs text-zinc-400"
                  >
                    {topArtist.plays} прослушиваний
                  </div>
                </div>
              </button>
            ) : (
              <div className="relative z-10 p-4 rounded-2xl bg-white/[0.04] border border-white/[0.08] text-xs text-zinc-400">
                Послушайте треки, чтобы увидеть своего главного артиста.
              </div>
            )}
            </TiltCard3D>
          </motion.div>
        </div>

        {/* ==================== TOP ARTISTS (BIG AVATARS WITH BOTTOM-LEFT NAME) ==================== */}
        {stats.topArtists && stats.topArtists.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-base font-extrabold font-display text-white">Твои артисты</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3.5">
              {stats.topArtists.slice(0, 6).map((art, idx) => {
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

        {/* ==================== RECENT LIKED TRACKS ==================== */}
        {likedTracks.length > 0 && (
          <section
            style={{ borderColor: `${accentColor}26` }}
            className="rounded-[26px] mono-surface border p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Heart className="w-4 h-4 fill-current" style={{ color: accentColor }} />
                <h2 className="text-base font-extrabold font-display text-white">Любимые треки</h2>
                <span className="text-xs font-mono text-zinc-400">({likedTracks.length})</span>
              </div>
              <button
                onClick={() => playTrack(likedTracks[0], likedTracks)}
                style={{ backgroundColor: accentColor }}
                className="px-3.5 py-1.5 rounded-full text-black text-[11px] font-bold flex items-center gap-1.5 hover:brightness-110 transition-all shadow-md"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>Включить все</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {likedTracks.slice(0, 10).map((t, idx) => (
                <button
                  key={`${t.id}_${idx}`}
                  onClick={() => playTrack(t, likedTracks)}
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

      {/* ==================== CUSTOM FAVORITE TRACK PICKER MODAL ==================== */}
      <AnimatePresence>
        {favPickerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setFavPickerOpen(false)}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4 sm:p-6"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ type: 'spring', stiffness: 320, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              style={{ borderColor: `${accentColor}40` }}
              className="relative w-full max-w-xl max-h-[80vh] rounded-[28px] mono-surface border overflow-hidden flex flex-col shadow-2xl"
            >
              <div className="px-6 pt-5 pb-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-druk text-white">Выбрать любимый трек</h3>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Из ваших лайков, истории или найдите любой трек в поиске
                  </p>
                </div>
                <button
                  onClick={() => setFavPickerOpen(false)}
                  className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.14] text-zinc-300 hover:text-white flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="px-6 py-3 border-b border-white/[0.06] flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    autoFocus
                    value={favQuery}
                    onChange={(e) => setFavQuery(e.target.value)}
                    placeholder="Поиск трека или исполнителя..."
                    className="w-full h-9 pl-9 pr-8 rounded-xl bg-white/[0.05] border border-white/[0.10] focus:border-white/30 focus:outline-none text-xs text-white placeholder-zinc-500"
                  />
                  {favSearching && (
                    <Loader2 className="w-3.5 h-3.5 text-zinc-300 animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
                  )}
                </div>
                {customFavTrack && (
                  <button
                    type="button"
                    onClick={() => selectCustomFav(null)}
                    className="h-9 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.10] text-[11px] font-medium text-zinc-300 hover:text-white flex items-center gap-1.5 shrink-0"
                    title="Сбросить на самый прослушиваемый трек"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Авто</span>
                  </button>
                )}
              </div>

              <div className="flex-1 overflow-y-auto px-4 py-3 space-y-1.5">
                {(() => {
                  const q = favQuery.trim().toLowerCase();
                  const localPool: Track[] = [];
                  const seen = new Set<string>();
                  for (const t of [...likedTracks, ...(stats.topTracks || []), ...recentTracks]) {
                    if (!t?.id || seen.has(t.id)) continue;
                    seen.add(t.id);
                    localPool.push(t);
                  }
                  const filteredLocal = q
                    ? localPool.filter(
                        (t) => t.title.toLowerCase().includes(q) || t.artist.toLowerCase().includes(q)
                      )
                    : localPool.slice(0, 30);

                  const combined: Track[] = [...filteredLocal];
                  for (const ot of favOnlineRes) {
                    if (!seen.has(ot.id)) {
                      seen.add(ot.id);
                      combined.push(ot);
                    }
                  }

                  if (combined.length === 0) {
                    return (
                      <div className="py-12 text-center text-xs text-zinc-500">
                        {favSearching ? 'Ищем треки...' : 'Ничего не найдено — введите название трека выше'}
                      </div>
                    );
                  }

                  return combined.map((t, idx) => (
                    <button
                      key={`pick_${t.id}_${idx}`}
                      type="button"
                      onClick={() => selectCustomFav(t)}
                      className="w-full flex items-center gap-3 p-2.5 rounded-2xl bg-white/[0.025] hover:bg-white/[0.09] border border-white/[0.05] hover:border-white/[0.15] transition-all text-left"
                    >
                      <div className="w-10 h-10 rounded-xl overflow-hidden bg-zinc-900 border border-white/10 shrink-0 flex items-center justify-center">
                        {t.coverUrl ? (
                          <img src={t.coverUrl} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <Music2 className="w-4 h-4 text-zinc-600" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-white truncate">{t.title}</div>
                        <div className="text-[11px] text-zinc-400 truncate">{t.artist}</div>
                      </div>
                      <span className="text-[10px] font-semibold px-2.5 py-1 rounded-full bg-white/[0.08] text-zinc-200 shrink-0">
                        Выбрать
                      </span>
                    </button>
                  ));
                })()}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
