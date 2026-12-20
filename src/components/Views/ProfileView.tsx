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
  Eye,
  Share2
} from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import {
  formatNorziTag,
  getCloudFavoriteTrack,
  getCloudTasteShelf,
  hasCloudSession,
  setCloudFavoriteTrack,
  TasteShelf,
  updateCloudProfile
} from '../../services/cloudService';
import { getNickGradientStyle } from '../NickGradients';
import { TasteShelfSection } from '../TasteShelfSection';
import { TiltCard3D } from '../TiltCard3D';
import { Track } from '../../types';
import {
  AvatarFrameOverlay,
  ProfileCardFrameOverlay,
  decodeProfileFrames,
  encodeProfileFrames,
  getProfilePanelSurfaceBg,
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

function getContrastInk(hex: string): string {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec((hex || '').trim());
  if (!m) return '#09090B';
  const r = parseInt(m[1], 16) / 255;
  const g = parseInt(m[2], 16) / 255;
  const b = parseInt(m[3], 16) / 255;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.52 ? '#09090B' : '#FFFFFF';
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
    setUser,
    updateSettings,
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
  const [topArtistPickerOpen, setTopArtistPickerOpen] = useState(false);
  const [topArtistQuery, setTopArtistQuery] = useState('');
  const [topArtistOnlineRes, setTopArtistOnlineRes] = useState<Array<{ name: string; avatarUrl: string | null }>>([]);
  const [topArtistSearching, setTopArtistSearching] = useState(false);
  const [savingTopArtist, setSavingTopArtist] = useState(false);

  // Full cloud sync & one-time migration of profile appearance settings (dim, blur, transparency, bloom mode)
  useEffect(() => {
    if (!user?.id) return;
    const dec = decodeProfileFrames(user.badge);
    if (dec.hasCloudAppearance) {
      const ca = dec.appearance;
      const patch: Record<string, any> = {};
      if (ca.bgDim !== undefined && ca.bgDim !== settings.profileBgDim) patch.profileBgDim = ca.bgDim;
      if (ca.bgBlur !== undefined && ca.bgBlur !== settings.profileBgBlur) patch.profileBgBlur = ca.bgBlur;
      if (ca.statsBloomMode && ca.statsBloomMode !== settings.profileStatsBloomMode) {
        patch.profileStatsBloomMode = ca.statsBloomMode;
      }
      if (ca.statsBloomColor && ca.statsBloomColor !== settings.profileStatsBloomColor) {
        patch.profileStatsBloomColor = ca.statsBloomColor;
      }
      if (ca.glassOpacity !== undefined && ca.glassOpacity !== settings.profileGlassOpacity) {
        patch.profileGlassOpacity = ca.glassOpacity;
      }
      if (Object.keys(patch).length > 0) updateSettings(patch);
      return;
    }

    // Migrate legacy local appearance values to cloud once
    const migratedBadge = encodeProfileFrames(
      dec.avatarFrame,
      dec.cardFrame,
      dec.nickGradient,
      dec.panelTheme,
      {
        bgDim: settings.profileBgDim ?? 0.45,
        bgBlur: settings.profileBgBlur ?? 6,
        statsBloomMode: settings.profileStatsBloomMode || 'profile',
        statsBloomColor: settings.profileStatsBloomColor || '#8B5CF6',
        glassOpacity: settings.profileGlassOpacity ?? 0.16,
        topArtistName: dec.appearance.topArtistName || null,
        topArtistAvatarUrl: dec.appearance.topArtistAvatarUrl || null
      }
    );
    if (!migratedBadge || migratedBadge === (user.badge || '')) return;
    let cancelled = false;
    hasCloudSession()
      .then((inCloud) => {
        if (cancelled || !inCloud) return;
        return updateCloudProfile({ badge: migratedBadge }).then((updated) => {
          if (!cancelled && updated) {
            setUser(updated);
            window.norzi?.authUpdateProfile({ badge: migratedBadge }).catch(() => null);
          }
        });
      })
      .catch(() => {
        // Fallback safely to local settings if offline
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  // Live online artist search inside Artist #1 picker
  useEffect(() => {
    if (!topArtistPickerOpen) return;
    const q = topArtistQuery.trim();
    if (q.length < 2 || !window.norzi?.searchArtists) {
      setTopArtistOnlineRes([]);
      setTopArtistSearching(false);
      return;
    }
    let cancelled = false;
    setTopArtistSearching(true);
    const t = setTimeout(async () => {
      try {
        const res = await window.norzi?.searchArtists(q);
        if (!cancelled) {
          setTopArtistOnlineRes(
            (res || []).slice(0, 14).map((a: any) => ({
              name: String(a.name || '').trim(),
              avatarUrl: a.avatarUrl || null
            }))
          );
        }
      } catch {
        if (!cancelled) setTopArtistOnlineRes([]);
      } finally {
        if (!cancelled) setTopArtistSearching(false);
      }
    }, 260);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [topArtistPickerOpen, topArtistQuery]);

  const selectCustomTopArtist = async (artist: { name: string; avatarUrl: string | null } | null) => {
    if (!user || savingTopArtist) return;
    setSavingTopArtist(true);
    try {
      let resolvedAvatar = artist?.avatarUrl || null;
      if (artist && !resolvedAvatar && window.norzi?.getArtistAvatar) {
        resolvedAvatar = await window.norzi.getArtistAvatar(artist.name).catch(() => null);
      }
      const dec = decodeProfileFrames(user.badge);
      const nextBadge = encodeProfileFrames(
        dec.avatarFrame,
        dec.cardFrame,
        dec.nickGradient,
        dec.panelTheme,
        {
          bgDim: dec.appearance.bgDim ?? settings.profileBgDim ?? 0.45,
          bgBlur: dec.appearance.bgBlur ?? settings.profileBgBlur ?? 6,
          statsBloomMode: dec.appearance.statsBloomMode ?? settings.profileStatsBloomMode ?? 'profile',
          statsBloomColor: dec.appearance.statsBloomColor ?? settings.profileStatsBloomColor ?? '#8B5CF6',
          glassOpacity: dec.appearance.glassOpacity ?? settings.profileGlassOpacity ?? 0.16,
          topArtistName: artist ? artist.name : null,
          topArtistAvatarUrl: artist ? resolvedAvatar : null
        }
      );
      const inCloud = await hasCloudSession().catch(() => false);
      if (inCloud) {
        const updated = await updateCloudProfile({ badge: nextBadge });
        await window.norzi?.authUpdateProfile({ badge: nextBadge }).catch(() => null);
        if (updated) setUser(updated);
      } else if (window.norzi?.authUpdateProfile) {
        const updated = await window.norzi.authUpdateProfile({ badge: nextBadge });
        if (updated) setUser(updated);
      }
      setTopArtistPickerOpen(false);
      setTopArtistQuery('');
      setToast(artist ? `Артист №1 обновлён: ${artist.name}` : 'Артист №1 сброшен на авто');
    } catch (err: any) {
      setToast(err?.message || 'Не удалось сохранить артиста №1');
    } finally {
      setSavingTopArtist(false);
    }
  };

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

  const [bgParallax, setBgParallax] = useState({ x: 0, y: 0 });
  useEffect(() => {
    if (!user?.backgroundUrl || settings.gameMode) {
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
  }, [user?.backgroundUrl, settings.gameMode]);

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
        <div className="relative max-w-md w-full rounded-[30px] mono-surface border border-white/[0.11] p-8 text-center shadow-2xl overflow-hidden space-y-5">
          <div
            aria-hidden="true"
            style={{ background: 'radial-gradient(ellipse 75% 65% at 50% 0%, var(--bloom-a), transparent 72%)' }}
            className="pointer-events-none absolute inset-x-0 top-0 h-36 opacity-35"
          />
          <div className="relative z-10 w-16 h-16 rounded-2xl bg-white/[0.07] border border-white/[0.12] mx-auto flex items-center justify-center">
            <User className="w-7 h-7 text-white" />
          </div>
          <div className="relative z-10">
            <div style={{ fontFamily: "'Druk Wide Bold', sans-serif" }} className="text-[10px] tracking-[0.16em] uppercase text-zinc-400 mb-1.5">
              NORZIFY CLOUD
            </div>
            <h2 className="text-xl font-bold text-white">Профиль и медиатека</h2>
            <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
              Войдите или создайте аккаунт, чтобы настроить профиль, видеть статистику и добавлять друзей.
            </p>
          </div>
          <div className="relative z-10 grid grid-cols-2 gap-2.5 pt-1">
            <button
              onClick={() => openAuthModal('login')}
              className="h-11 rounded-2xl bg-white text-black font-semibold text-xs hover:bg-zinc-200 transition-colors cursor-pointer"
            >
              Войти
            </button>
            <button
              onClick={() => openAuthModal('register')}
              className="h-11 rounded-2xl bg-white/[0.08] border border-white/[0.14] text-white font-semibold text-xs hover:bg-white/[0.15] transition-colors cursor-pointer"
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
  const isTransparentStatsBloom = statsBloomMode === 'transparent';
  const statsBloom =
    statsBloomMode === 'transparent'
      ? 'rgba(255,255,255,0)'
      : statsBloomMode === 'track'
        ? coverBloomColor || accentColor
        : statsBloomMode === 'custom'
          ? settings.profileStatsBloomColor || accentColor
          : accentColor;
  const isLightAccent =
    accentColor.toLowerCase() === '#ffffff' || accentColor.toLowerCase() === '#e4e4e7';
  const hoursListened = (stats.totalSeconds / 3600).toFixed(1);
  const { avatarFrame, cardFrame, nickGradient, panelTheme, appearance: cloudAppearance } = decodeProfileFrames(user.badge);
  const bgDim = Math.max(0, Math.min(0.95, settings.profileBgDim ?? cloudAppearance.bgDim ?? 0.45));
  const bgBlur = Math.max(0, Math.min(32, settings.profileBgBlur ?? cloudAppearance.bgBlur ?? 6));
  const autoTopArtist = stats.topArtists?.[0] || null;
  const customTopArtistName = cloudAppearance.topArtistName || null;
  const matchedStatForCustom = customTopArtistName
    ? stats.topArtists?.find((a) => a.artist.toLowerCase() === customTopArtistName.toLowerCase()) || null
    : null;
  const topArtist = customTopArtistName
    ? {
        artist: customTopArtistName,
        plays: matchedStatForCustom?.plays ?? 0,
        coverUrl: cloudAppearance.topArtistAvatarUrl || matchedStatForCustom?.coverUrl || null,
        isCustom: true
      }
    : autoTopArtist
      ? { ...autoTopArtist, isCustom: false }
      : null;
  const uniqueArtistsCount = stats.topArtists?.length || 0;
  const panelIsLight = isProfilePanelLight(panelTheme);
  const hollowNumStyle: React.CSSProperties = {
    fontFamily: "'Druk Wide Bold', sans-serif",
    color: 'transparent',
    WebkitTextStroke: panelIsLight ? '1.8px rgba(9, 9, 11, 0.92)' : '1.8px rgba(255, 255, 255, 0.94)',
    paintOrder: 'stroke fill'
  };
  const glassOpacity = Math.max(0.04, Math.min(0.85, settings.profileGlassOpacity ?? 0.16));
  const customSurfaceBg = isTransparentStatsBloom
    ? `rgba(18, 18, 24, ${glassOpacity.toFixed(2)})`
    : getProfilePanelSurfaceBg(panelTheme);
  const showProfileBloom = !isTransparentStatsBloom && panelTheme.bloom !== false;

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
      {/* Optional Custom Profile Background Image (with aspect-preserving parallax, dim & blur) */}
      {user.backgroundUrl && (
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <img
            src={user.backgroundUrl}
            alt=""
            style={{
              filter: bgBlur > 0 ? `blur(${bgBlur}px)` : undefined,
              transform: `translate3d(${(-bgParallax.x).toFixed(1)}px, ${(-bgParallax.y).toFixed(1)}px, 0) scale(${(1.06 + bgBlur * 0.004).toFixed(3)})`
            }}
            className="w-full h-full object-cover opacity-85 transition-transform duration-300 ease-out"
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
      <div className="relative z-10 max-w-[1320px] mx-auto px-5 sm:px-8 py-6 pb-14 space-y-6">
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
            style={{
              borderColor: isTransparentStatsBloom ? 'rgba(255,255,255,0.14)' : `${accentColor}30`,
              boxShadow: isTransparentStatsBloom ? 'none' : `0 20px 60px rgba(0,0,0,0.45)`
            }}
            className="rounded-3xl mono-surface border"
          >
          <ProfileCardFrameOverlay frameId={cardFrame} />
          {/* Banner */}
          <div className="relative h-40 sm:h-48 rounded-t-[23px] overflow-hidden">
            {user.bannerUrl ? (
              <img src={user.bannerUrl} alt="Banner" className="w-full h-full object-cover" />
            ) : (
              <div
                style={{
                  background: isLightAccent
                    ? `radial-gradient(circle at 22% 20%, rgba(255,255,255,0.20) 0%, transparent 55%), linear-gradient(135deg, rgba(255,255,255,0.07) 0%, var(--bg-base) 100%)`
                    : `radial-gradient(circle at 20% 20%, ${accentColor}75 0%, transparent 58%), radial-gradient(circle at 82% 28%, ${accentColor}40 0%, transparent 55%), linear-gradient(135deg, ${accentColor}20 0%, var(--bg-base) 100%)`
                }}
                className="w-full h-full transition-all duration-500"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/15 pointer-events-none" />

            {/* Top-Right Actions */}
            <div className="absolute top-4 right-4 flex items-center gap-2 z-10">
              <button
                onClick={() => {
                  const link = `https://norzify.xyz/@${encodeURIComponent(user.username)}`;
                  navigator.clipboard?.writeText(link).catch(() => {});
                  setToast(`Ссылка скопирована: norzify.xyz/@${user.username}`);
                }}
                className="h-8 px-3 rounded-xl bg-black/60 hover:bg-black/80 backdrop-blur-xl border border-white/15 text-xs font-medium text-zinc-100 flex items-center gap-1.5 transition-colors cursor-pointer"
                title={`Скопировать ссылку: https://norzify.xyz/@${user.username}`}
              >
                <Share2 className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Поделиться</span>
              </button>
              <button
                onClick={openAccountSettings}
                className="h-8 px-3 rounded-xl bg-black/60 hover:bg-black/80 backdrop-blur-xl border border-white/15 text-xs font-medium text-zinc-100 flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Редактировать профиль в настройках аккаунта"
              >
                <Settings className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Изменить профиль</span>
                <span className="sm:hidden">Изменить</span>
              </button>
              <button
                onClick={() => logoutUser()}
                className="h-8 px-3 rounded-xl bg-black/60 hover:bg-red-500/25 backdrop-blur-xl border border-white/15 hover:border-red-500/40 text-xs font-medium text-zinc-100 hover:text-red-200 flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Выйти из аккаунта"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span>Выйти</span>
              </button>
            </div>
          </div>

          {/* Profile Identity & Live Strip */}
          <div className="px-5 sm:px-6 pb-6 -mt-12 sm:-mt-14 relative z-10 space-y-5">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="flex flex-col sm:flex-row sm:items-end gap-4 sm:gap-5 min-w-0 flex-1">
                {/* Circular Avatar */}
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
                    className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden bg-black/85 border-2 flex items-center justify-center transition-all duration-300"
                  >
                    {user.avatarUrl ? (
                      <img src={user.avatarUrl} alt={user.displayName} className="w-full h-full object-cover" />
                    ) : (
                      <User className="w-10 h-10 text-zinc-500" />
                    )}
                  </div>
                  <AvatarFrameOverlay frameId={avatarFrame} />
                  <span
                    style={{ boxShadow: '0 0 10px rgba(16,185,129,0.8)', borderColor: 'var(--bg-base)' }}
                    className="absolute bottom-1 right-1 z-30 w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-emerald-400 border-[3px]"
                    title="В сети"
                  />
                </motion.div>

                {/* Status + Nickname + Handle + Bio */}
                <div className="space-y-1.5 pb-0.5 min-w-0 flex-1">
                  {user.statusText?.trim() && (
                    <div
                      style={{
                        borderColor: `${accentColor}48`,
                        backgroundColor: `${accentColor}18`
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border backdrop-blur-md text-[11px] font-medium text-zinc-100 max-w-full"
                    >
                      <span className="truncate">{user.statusText}</span>
                    </div>
                  )}

                  <h1
                    style={{
                      fontFamily: "'Druk Wide Bold', sans-serif",
                      ...getNickGradientStyle(nickGradient)
                    }}
                    className="text-2xl sm:text-[28px] font-bold tracking-wide text-white leading-[1.15] py-0.5 truncate max-w-full"
                  >
                    {user.displayName || user.username}
                  </h1>

                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-zinc-400">
                    <span className="font-mono text-zinc-300">@{user.username}</span>
                    <button
                      onClick={copyId}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.10] text-[11px] font-mono font-semibold text-zinc-200 transition-colors cursor-pointer"
                      title="Нажмите, чтобы скопировать ID"
                    >
                      <Hash className="w-2.5 h-2.5 shrink-0" style={{ color: accentColor }} />
                      {formatNorziTag(user.numericId)}
                    </button>
                    <span className="inline-flex items-center gap-1 text-xs text-zinc-400">
                      <Calendar className="w-3 h-3 shrink-0" style={{ color: accentColor }} />
                      с {formatRegDate(user.createdAt)}
                    </span>
                  </div>

                  {user.bio?.trim() && (
                    <p className="text-xs leading-relaxed text-zinc-300 line-clamp-2 max-w-2xl pt-0.5">{user.bio}</p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap shrink-0">
                <button
                  onClick={() => openFriendProfile(user.id)}
                  style={{
                    borderColor: `${accentColor}36`,
                    backgroundColor: 'rgba(255,255,255,0.06)'
                  }}
                  className="h-9 px-3.5 shrink-0 inline-flex items-center gap-2 rounded-xl border text-xs font-semibold text-white hover:bg-white/[0.12] transition-all cursor-pointer"
                  title="Посмотреть, как ваш профиль видят другие пользователи"
                >
                  <Eye className="w-3.5 h-3.5 shrink-0" style={{ color: accentColor }} />
                  <span>Как видят люди</span>
                </button>

                <button
                  onClick={() => setActiveView('stats')}
                  style={{
                    borderColor: `${accentColor}45`,
                    backgroundColor: `${accentColor}1A`
                  }}
                  className="h-9 px-3.5 shrink-0 inline-flex items-center gap-2 rounded-xl border text-xs font-semibold text-white hover:brightness-125 transition-all cursor-pointer"
                >
                  <BarChart3 className="w-3.5 h-3.5 shrink-0" style={{ color: accentColor }} />
                  <span>Статистика</span>
                  <ArrowUpRight className="w-3.5 h-3.5 opacity-75 shrink-0" />
                </button>
              </div>
            </div>

            {/* Live Now Playing Strip */}
            {currentTrack && (
              <div
                style={{ borderColor: `${accentColor}2E` }}
                className="relative overflow-hidden p-2.5 pr-3.5 rounded-2xl bg-black/45 border flex items-center gap-3.5 backdrop-blur-xl"
              >
                {currentTrack.coverUrl && (
                  <img
                    src={currentTrack.coverUrl}
                    alt=""
                    className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-15 blur-2xl scale-125"
                  />
                )}
                <div className="relative z-10 w-11 h-11 rounded-xl overflow-hidden bg-zinc-900 border border-white/15 shrink-0 flex items-center justify-center">
                  {currentTrack.coverUrl ? (
                    <img src={currentTrack.coverUrl} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <Headphones className="w-4 h-4 text-zinc-500" />
                  )}
                </div>
                <div className="relative z-10 min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.12em]">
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
                      <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
                    )}
                    <span className={isPlaying ? 'text-emerald-400' : 'text-zinc-400'}>
                      {isPlaying ? 'Слушаю сейчас' : 'На паузе'}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-white truncate mt-0.5">
                    {currentTrack.title}{' '}
                    <span className="font-normal text-zinc-300">— {currentTrack.artist}</span>
                  </div>
                </div>
                <button
                  onClick={() => togglePlay()}
                  style={{ backgroundColor: accentColor, color: getContrastInk(accentColor) }}
                  className="relative z-10 w-9 h-9 rounded-full flex items-center justify-center hover:scale-105 transition-transform shrink-0 shadow-md cursor-pointer"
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
              style={{
                borderColor: colorAlpha(statsBloom, 0.22),
                boxShadow: `0 14px 36px rgba(0,0,0,0.32)`
              }}
              className="h-full rounded-3xl mono-surface border p-5 sm:p-6 overflow-hidden flex flex-col justify-between gap-4"
            >
              <div
                style={{ background: `radial-gradient(circle at 90% 12%, ${colorAlpha(statsBloom, 0.18)} 0%, transparent 60%)` }}
                className="absolute inset-0 pointer-events-none transition-[background] duration-500"
              />
              <div className="relative z-10 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div
                    style={hollowNumStyle}
                    className="text-4xl sm:text-[44px] font-bold leading-none tracking-tight tabular-nums select-none"
                  >
                    {hoursListened}
                  </div>
                  <div className="text-xs font-medium text-zinc-400 mt-2">
                    Часов музыки
                  </div>
                </div>
                <div
                  style={{
                    backgroundColor: colorAlpha(statsBloom, 0.12),
                    color: statsBloom,
                    borderColor: colorAlpha(statsBloom, 0.26)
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
              style={{
                borderColor: colorAlpha(statsBloom, 0.22),
                boxShadow: `0 14px 36px rgba(0,0,0,0.32)`
              }}
              className="h-full rounded-3xl mono-surface border p-5 sm:p-6 overflow-hidden flex flex-col justify-between gap-4"
            >
              <div
                style={{ background: `radial-gradient(circle at 90% 12%, ${colorAlpha(statsBloom, 0.18)} 0%, transparent 60%)` }}
                className="absolute inset-0 pointer-events-none transition-[background] duration-500"
              />
              <div className="relative z-10 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div
                    style={hollowNumStyle}
                    className="text-4xl sm:text-[44px] font-bold leading-none tracking-tight tabular-nums select-none"
                  >
                    {stats.totalPlays}
                  </div>
                  <div className="text-xs font-medium text-zinc-400 mt-2">
                    Прослушиваний
                  </div>
                </div>
                <div
                  style={{
                    backgroundColor: colorAlpha(statsBloom, 0.12),
                    color: statsBloom,
                    borderColor: colorAlpha(statsBloom, 0.26)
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
              style={{
                borderColor: colorAlpha(statsBloom, 0.22),
                boxShadow: `0 14px 36px rgba(0,0,0,0.32)`
              }}
              className="h-full rounded-3xl mono-surface border p-5 sm:p-6 overflow-hidden flex flex-col justify-between gap-4"
            >
              <div
                style={{ background: `radial-gradient(circle at 90% 12%, ${colorAlpha(statsBloom, 0.18)} 0%, transparent 60%)` }}
                className="absolute inset-0 pointer-events-none transition-[background] duration-500"
              />
              <div className="relative z-10 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div
                    style={hollowNumStyle}
                    className="text-4xl sm:text-[44px] font-bold leading-none tracking-tight tabular-nums select-none"
                  >
                    {likedTracks.length}
                  </div>
                  <div className="text-xs font-medium text-zinc-400 mt-2">
                    Любимых треков
                  </div>
                </div>
                <div
                  style={{
                    backgroundColor: colorAlpha(statsBloom, 0.12),
                    color: statsBloom,
                    borderColor: colorAlpha(statsBloom, 0.26)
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

        {/* ==================== CLOUD TASTE SHELF ==================== */}
        <TasteShelfSection
          shelf={tasteShelf}
          accentColor={statsBloom}
          onPlayTrack={(tr, list) => playTrack(tr, list)}
          onOpenArtist={(a) => openArtistProfile(a)}
        />

        {/* ==================== FAVORITE TRACK + TOP ARTIST SPOTLIGHT ==================== */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Favorite Track Card */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12 }}
            className="lg:col-span-7"
          >
            <TiltCard3D
              maxTilt={7}
              style={{
                borderColor: `${accentColor}30`,
                boxShadow: `0 18px 46px rgba(0,0,0,0.38)`
              }}
              className="h-full rounded-3xl mono-surface border p-5 sm:p-6 flex flex-col justify-between gap-4 overflow-hidden"
            >
            {(() => {
              const displayedFav = customFavTrack || stats.favoriteTrack;
              return (
                <>
                  {displayedFav?.coverUrl ? (
                    <img
                      src={displayedFav.coverUrl}
                      alt=""
                      className="absolute inset-0 w-full h-full object-cover opacity-18 blur-3xl scale-125 pointer-events-none"
                    />
                  ) : null}
                  <div
                    style={{
                      background: `radial-gradient(circle at 15% 85%, ${accentColor}24 0%, transparent 60%)`
                    }}
                    className="absolute inset-0 pointer-events-none"
                  />

                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
                      Любимый трек
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setFavQuery('');
                          setFavOnlineRes([]);
                          setFavPickerOpen(true);
                        }}
                        className="h-7 px-2.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.12] text-[11px] font-medium text-zinc-200 hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer"
                        title="Выбрать свой любимый трек"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Изменить</span>
                      </button>
                      <Disc3 className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
                    </div>
                  </div>

                  {displayedFav ? (
                    <div
                      onClick={() => playTrack(displayedFav)}
                      className="relative z-10 group flex items-center gap-4 p-3 rounded-2xl bg-black/45 hover:bg-black/60 border border-white/[0.10] backdrop-blur-xl transition-all cursor-pointer"
                    >
                      <div
                        style={{ borderColor: `${accentColor}45` }}
                        className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden bg-zinc-900 border shrink-0 flex items-center justify-center shadow-lg"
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
                            style={{ backgroundColor: accentColor, color: getContrastInk(accentColor) }}
                            className="w-10 h-10 rounded-full flex items-center justify-center shadow-xl"
                          >
                            <Play className="w-4 h-4 fill-current ml-0.5" />
                          </div>
                        </div>
                      </div>

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="text-base sm:text-lg font-bold text-white leading-snug line-clamp-2">
                          {displayedFav.title}
                        </div>
                        <div className="text-xs font-medium text-zinc-300 truncate">
                          {displayedFav.artist}
                        </div>
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/[0.08] border border-white/10 text-[11px] font-mono text-zinc-200">
                          <Headphones className="w-3 h-3 shrink-0" style={{ color: accentColor }} />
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

          {/* Top Artist #1 Spotlight Card */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="lg:col-span-5"
          >
            <TiltCard3D
              maxTilt={7}
              style={{
                borderColor: `${accentColor}30`,
                boxShadow: `0 18px 46px rgba(0,0,0,0.38)`
              }}
              className="h-full rounded-3xl mono-surface border p-5 sm:p-6 flex flex-col justify-between gap-4 overflow-hidden"
            >
            {(topArtist && (artistAvatars[topArtist.artist] || topArtist.coverUrl)) && (
              <img
                src={(artistAvatars[topArtist.artist] || topArtist.coverUrl)!}
                alt=""
                className="absolute inset-0 w-full h-full object-cover opacity-16 blur-3xl scale-125 pointer-events-none"
              />
            )}
            <div
              style={{
                background: `radial-gradient(circle at 85% 20%, ${accentColor}26 0%, transparent 62%)`
              }}
              className="absolute inset-0 pointer-events-none"
            />

            <div className="relative z-10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
                  Артист №1
                </span>
                <span className="text-[11px] font-mono text-zinc-500">
                  · {uniqueArtistsCount} арт.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setTopArtistPickerOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.13] border border-white/[0.10] text-[10px] font-semibold text-zinc-200 hover:text-white transition-colors cursor-pointer"
                title="Выбрать артиста №1 (синхронизируется в облаке)"
              >
                <Pencil className="w-3 h-3" />
                <span>Изменить</span>
              </button>
            </div>

            {topArtist ? (
              <button
                onClick={() => openArtistProfile(topArtist.artist)}
                className="relative z-10 group flex items-center gap-4 p-3 rounded-2xl bg-black/45 hover:bg-black/60 border border-white/[0.10] backdrop-blur-xl transition-all text-left cursor-pointer"
              >
                <div
                  style={{ borderColor: `${accentColor}50` }}
                  className="w-20 h-20 rounded-full overflow-hidden bg-zinc-900 border-2 shrink-0 flex items-center justify-center shadow-lg"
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
                  <div className="text-base sm:text-lg font-bold text-white leading-snug truncate">
                    {topArtist.artist}
                  </div>
                  <div className="text-xs text-zinc-300">
                    {topArtist.plays > 0
                      ? `${topArtist.plays} прослушиваний`
                      : topArtist.isCustom
                        ? 'Выбран вручную · Облако'
                        : 'Главный артист'}
                  </div>
                </div>
              </button>
            ) : (
              <div className="relative z-10 p-5 rounded-2xl bg-white/[0.04] border border-white/[0.08] text-xs text-zinc-400">
                Послушайте треки или выберите главного артиста вручную.
              </div>
            )}
            </TiltCard3D>
          </motion.div>
        </div>

        {/* ==================== TOP ARTISTS ==================== */}
        {stats.topArtists && stats.topArtists.length > 0 && (
          <section className="space-y-3.5">
            <h2 className="text-[15px] font-bold tracking-tight text-white">Твои артисты</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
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
                      maxTilt={11}
                      lift={4}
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

        {/* ==================== RECENT LIKED TRACKS ==================== */}
        {likedTracks.length > 0 && (
          <section
            style={{ borderColor: `${accentColor}24` }}
            className="rounded-3xl mono-surface border p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Heart className="w-4 h-4 fill-current shrink-0" style={{ color: accentColor }} />
                <h2 className="text-[15px] font-bold tracking-tight text-white">Любимые треки</h2>
                <span className="text-xs font-mono text-zinc-400">({likedTracks.length})</span>
              </div>
              <button
                onClick={() => playTrack(likedTracks[0], likedTracks)}
                style={{ backgroundColor: accentColor, color: getContrastInk(accentColor) }}
                className="h-8 px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 hover:brightness-110 transition-all shadow-md cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Включить все</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {likedTracks.slice(0, 10).map((t, idx) => (
                <button
                  key={`${t.id}_${idx}`}
                  onClick={() => playTrack(t, likedTracks)}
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

      {/* ==================== TOP ARTIST #1 PICKER MODAL (CLOUD SYNCED) ==================== */}
      <AnimatePresence>
        {topArtistPickerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setTopArtistPickerOpen(false)}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 10 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              style={{
                boxShadow: `0 28px 80px rgba(0,0,0,0.85), 0 0 42px ${accentColor}26`
              }}
              className="w-full max-w-lg max-h-[80vh] rounded-3xl bg-[#0a0a0f]/95 backdrop-blur-2xl flex flex-col overflow-hidden"
            >
              <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/[0.07]">
                <div>
                  <h3 className="text-sm font-bold text-white">Выбрать артиста №1</h3>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Сохраняется в облаке и виден в вашем профиле
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTopArtistPickerOpen(false)}
                  className="p-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.12] text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="px-4 pt-3 pb-2 flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    autoFocus
                    value={topArtistQuery}
                    onChange={(e) => setTopArtistQuery(e.target.value)}
                    placeholder="Поиск исполнителя..."
                    className="w-full h-10 pl-9 pr-9 rounded-xl bg-white/[0.06] border border-white/[0.10] focus:border-white/30 text-xs text-white focus:outline-none"
                  />
                  {topArtistSearching && (
                    <Loader2 className="w-3.5 h-3.5 text-zinc-400 animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
                  )}
                </div>
                {customTopArtistName && (
                  <button
                    type="button"
                    disabled={savingTopArtist}
                    onClick={() => selectCustomTopArtist(null)}
                    className="h-10 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.14] text-xs font-semibold text-zinc-200 flex items-center gap-1.5 shrink-0 cursor-pointer"
                    title="Сбросить на самого прослушиваемого артиста"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Авто</span>
                  </button>
                )}
              </div>

              <div className="flex-1 overflow-y-auto px-4 py-3 space-y-1.5">
                {(() => {
                  const q = topArtistQuery.trim().toLowerCase();
                  const localArtists: Array<{ name: string; avatarUrl: string | null; sub: string }> = [];
                  const seen = new Set<string>();
                  for (const a of stats.topArtists || []) {
                    const key = a.artist.toLowerCase();
                    if (!key || seen.has(key)) continue;
                    seen.add(key);
                    localArtists.push({
                      name: a.artist,
                      avatarUrl: artistAvatars[a.artist] || a.coverUrl || null,
                      sub: `${a.plays} прослушиваний`
                    });
                  }
                  for (const fa of settings.followedArtists || []) {
                    const key = fa.name.toLowerCase();
                    if (!key || seen.has(key)) continue;
                    seen.add(key);
                    localArtists.push({
                      name: fa.name,
                      avatarUrl: fa.avatarUrl || null,
                      sub: 'Подписка'
                    });
                  }
                  const filteredLocal = q
                    ? localArtists.filter((a) => a.name.toLowerCase().includes(q))
                    : localArtists.slice(0, 20);

                  const combined = [...filteredLocal];
                  for (const oa of topArtistOnlineRes) {
                    const key = oa.name.toLowerCase();
                    if (!key || seen.has(key)) continue;
                    seen.add(key);
                    combined.push({ name: oa.name, avatarUrl: oa.avatarUrl, sub: 'SoundCloud' });
                  }

                  if (combined.length === 0) {
                    return (
                      <div className="py-10 text-center text-xs text-zinc-500">
                        {topArtistSearching
                          ? 'Ищем исполнителей...'
                          : 'Введите имя артиста выше, чтобы выбрать его'}
                      </div>
                    );
                  }

                  return combined.map((a) => (
                    <button
                      key={`pick_art_${a.name.toLowerCase()}`}
                      type="button"
                      disabled={savingTopArtist}
                      onClick={() => selectCustomTopArtist({ name: a.name, avatarUrl: a.avatarUrl })}
                      className="w-full flex items-center gap-3 p-2.5 rounded-2xl bg-white/[0.03] hover:bg-white/[0.09] transition-all text-left cursor-pointer disabled:opacity-50"
                    >
                      <div className="w-10 h-10 rounded-full overflow-hidden bg-zinc-900 border border-white/10 shrink-0 flex items-center justify-center">
                        {a.avatarUrl ? (
                          <img src={a.avatarUrl} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <Music2 className="w-4 h-4 text-zinc-600" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-white truncate">{a.name}</div>
                        <div className="text-[11px] text-zinc-400 truncate">{a.sub}</div>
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
