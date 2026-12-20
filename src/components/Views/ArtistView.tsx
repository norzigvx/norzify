import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Play,
  Shuffle,
  ArrowLeft,
  Disc3,
  Users,
  Music2,
  Loader2,
  Headphones,
  FolderPlus,
  Bell,
  Check,
  ChevronLeft,
  ChevronRight,
  Search,
  X
} from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import { ArtistAlbum, Track } from '../../types';
import { formatPlays } from '../../utils/format';
import { TrackList } from '../TrackList';
import { upsertCloudPlaylist } from '../../services/cloudService';
import { extractCoverPalette } from '../../utils/colorExtractor';
import { getThemeBloomColor, isCoverDrivenTheme } from '../../utils/themeColors';

function formatFollowers(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M подписчиков`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K подписчиков`;
  if (n > 0) return `${n} подписчиков`;
  return 'Исполнитель';
}

function normalizeTitleKey(title: string, artist?: string): string {
  let s = (title || '').toLowerCase().replace(/ё/g, 'е');
  if (artist) {
    const ca = artist.toLowerCase().replace(/ё/g, 'е').trim();
    if (ca.length >= 2) {
      const esc = ca.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      s = s.replace(new RegExp(`^${esc}\\s*[-–—:|]\\s*`, 'i'), '');
    }
  }
  s = s.replace(/[([{【][^)\]}】]*[)\]}】]/g, ' ');
  s = s.replace(/\b(feat\.?|ft\.?|featuring|prod\.?\s*by)\b.*$/i, ' ');
  s = s.replace(/[^\p{L}\p{N}\s]/gu, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

function dedupTracksClient(list: Track[], artistName?: string): Track[] {
  const seenIds = new Set<string>();
  const seenTitles = new Set<string>();
  const out: Track[] = [];
  for (const t of list) {
    if (!t?.id || seenIds.has(t.id)) continue;
    const key = normalizeTitleKey(t.title, artistName || t.artist);
    if (key && seenTitles.has(key)) continue;
    seenIds.add(t.id);
    if (key) seenTitles.add(key);
    out.push(t);
  }
  return out;
}

function bloomRgba(color: string | null | undefined, alpha: number): string {
  const a = Math.max(0, Math.min(1, alpha));
  if (!color) return `rgba(139, 92, 246, ${a})`;
  const rgb = color.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgb) return `rgba(${rgb[1]}, ${rgb[2]}, ${rgb[3]}, ${a})`;
  const hex = color.replace('#', '').trim();
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }
  return `rgba(139, 92, 246, ${a})`;
}

const VerifiedBadge: React.FC<{ size?: number }> = ({ size = 24 }) => (
  <span
    title="Подтверждённый исполнитель"
    className="inline-flex items-center justify-center shrink-0 align-middle"
    style={{
      width: size,
      height: size,
      filter: 'drop-shadow(0 0 10px rgba(29, 155, 240, 0.55))'
    }}
  >
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" aria-label="Подтверждённый исполнитель">
      <defs>
        <linearGradient id="norzify-verified-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="55%" stopColor="#1D9BF0" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
      </defs>
      <path
        d="M12 2.2l2.35 1.85 2.98-.3 1.15 2.77 2.66 1.38-.52 2.95L22 13.3l-1.92 2.29.22 2.99-2.81 1.06-1.46 2.62-2.93-.61L12 23l-2.35-1.35-2.93.61-1.46-2.62-2.81-1.06.22-2.99L2 13.3l1.38-2.45-.52-2.95 2.66-1.38 1.15-2.77 2.98.3L12 2.2z"
        fill="url(#norzify-verified-grad)"
      />
      <path
        d="M8.6 12.3l2.25 2.3 4.7-5.1"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  </span>
);

const PAGE_SIZE = 3;

export const ArtistView: React.FC = () => {
  const {
    activeArtistProfile,
    isArtistLoading,
    user,
    settings,
    coverBloomColor,
    updateSettings,
    playTrack,
    setActiveView,
    refreshLibrary,
    setToast
  } = usePlayerStore();

  const [selectedAlbum, setSelectedAlbum] = useState<ArtistAlbum | null>(null);
  const [resolvedAlbums, setResolvedAlbums] = useState<Record<string, Track[]>>({});
  const [loadingAlbumId, setLoadingAlbumId] = useState<string | null>(null);
  const [savingAlbumPl, setSavingAlbumPl] = useState(false);

  const [albumsPage, setAlbumsPage] = useState(0);
  const [releasesPage, setReleasesPage] = useState(0);
  const [catalogModal, setCatalogModal] = useState<'albums' | 'releases' | null>(null);
  const [catalogQuery, setCatalogQuery] = useState('');

  const [artistAccent, setArtistAccent] = useState<string | null>(null);
  const tracksSectionRef = useRef<HTMLElement | null>(null);

  const isLightTheme = settings.theme === 'pure-white' || settings.theme.startsWith('white-');
  const coverDriven = isCoverDrivenTheme(settings.theme);

  // Reset pagination/selection when switching artist
  useEffect(() => {
    setSelectedAlbum(null);
    setAlbumsPage(0);
    setReleasesPage(0);
    setCatalogModal(null);
    setCatalogQuery('');
  }, [activeArtistProfile?.name]);

  // Extract artist palette ONLY for OLED / GLOW; other themes strictly use theme bloom color
  useEffect(() => {
    let cancelled = false;
    if (!coverDriven) {
      setArtistAccent(getThemeBloomColor(settings.theme, settings.customTheme));
      return;
    }
    const imgUrl = activeArtistProfile?.avatarUrl || activeArtistProfile?.bannerUrl || null;
    if (!imgUrl) {
      setArtistAccent(coverBloomColor || '#8B5CF6');
      return;
    }
    extractCoverPalette(imgUrl)
      .then((pal) => {
        if (!cancelled) setArtistAccent(pal?.cssPrimary || coverBloomColor || '#8B5CF6');
      })
      .catch(() => {
        if (!cancelled) setArtistAccent(coverBloomColor || '#8B5CF6');
      });
    return () => {
      cancelled = true;
    };
  }, [activeArtistProfile?.avatarUrl, activeArtistProfile?.bannerUrl, coverDriven, settings.theme, settings.customTheme?.bloomColor, coverBloomColor]);

  const bloomColor = coverDriven
    ? artistAccent || coverBloomColor || '#8B5CF6'
    : getThemeBloomColor(settings.theme, settings.customTheme) || '#8B5CF6';

  const scrollToTracks = () => {
    window.requestAnimationFrame(() => {
      tracksSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  if (isArtistLoading) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-3 text-zinc-400">
        <Loader2 className="w-7 h-7 animate-spin text-white" />
        <span className="text-xs font-mono">Загружаем профиль исполнителя...</span>
      </div>
    );
  }

  if (!activeArtistProfile) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-3 text-zinc-400">
        <p className="text-sm">Профиль исполнителя не найден</p>
        <button
          onClick={() => setActiveView('search')}
          className="px-4 py-2 rounded-xl bg-white text-black text-xs font-semibold cursor-pointer"
        >
          Вернуться в поиск
        </button>
      </div>
    );
  }

  const profile = activeArtistProfile;
  const sortedArtistTracks = useMemo(() => {
    const sorted = [...profile.tracks].sort(
      (a, b) =>
        (Number(b.playbackCount || b.playCount || 0) || 0) -
        (Number(a.playbackCount || a.playCount || 0) || 0)
    );
    return dedupTracksClient(sorted, profile.name);
  }, [profile.tracks, profile.name]);

  // Split into Albums (multi-track) and Releases (singles, or fallback to artist's individual tracks)
  const { albumsOnly, releasesOnly } = useMemo(() => {
    const albs: ArtistAlbum[] = [];
    const rels: ArtistAlbum[] = [];
    for (const item of profile.albums || []) {
      const isRel =
        item.kind === 'release' ||
        (item.kind !== 'album' && (item.trackCount <= 1 || (item.tracks?.length === 1 && item.trackCount <= 1)));
      if (isRel) rels.push({ ...item, kind: 'release' });
      else albs.push({ ...item, kind: 'album' });
    }
    if (rels.length === 0 && sortedArtistTracks.length > 0) {
      for (const tr of sortedArtistTracks.slice(0, 18)) {
        rels.push({
          id: `rel_tr_${tr.id}`,
          title: tr.title,
          artist: tr.artist,
          kind: 'release',
          coverUrl: tr.coverUrl,
          year: tr.releaseDate ? String(tr.releaseDate).slice(0, 4) : '',
          trackCount: 1,
          playbackCount: tr.playbackCount || tr.playCount || 0,
          tracks: [tr]
        });
      }
    }
    return { albumsOnly: albs, releasesOnly: rels };
  }, [profile.albums, sortedArtistTracks]);

  const albumsTotalPages = Math.max(1, Math.ceil(albumsOnly.length / PAGE_SIZE));
  const releasesTotalPages = Math.max(1, Math.ceil(releasesOnly.length / PAGE_SIZE));
  const safeAlbumsPage = Math.min(albumsPage, albumsTotalPages - 1);
  const safeReleasesPage = Math.min(releasesPage, releasesTotalPages - 1);
  const visibleAlbums = albumsOnly.slice(safeAlbumsPage * PAGE_SIZE, safeAlbumsPage * PAGE_SIZE + PAGE_SIZE);
  const visibleReleases = releasesOnly.slice(safeReleasesPage * PAGE_SIZE, safeReleasesPage * PAGE_SIZE + PAGE_SIZE);

  const selectedAlbumTracks = useMemo(() => {
    if (!selectedAlbum) return [];
    const raw = selectedAlbum.tracks?.length ? selectedAlbum.tracks : resolvedAlbums[selectedAlbum.id] || [];
    return dedupTracksClient(raw, profile.name);
  }, [selectedAlbum, resolvedAlbums, profile.name]);

  const shownTracks = selectedAlbum ? selectedAlbumTracks : sortedArtistTracks;

  const handleSelectItem = async (item: ArtistAlbum, isRelease: boolean) => {
    setCatalogModal(null);
    const alreadySelected = selectedAlbum?.id === item.id;
    if (alreadySelected && !isRelease) {
      setSelectedAlbum(null);
      return;
    }

    setSelectedAlbum(item);
    scrollToTracks();

    const localTracks = item.tracks?.length ? item.tracks : resolvedAlbums[item.id] || [];
    if (localTracks.length > 0) {
      if (isRelease) {
        playTrack(localTracks[0], localTracks);
      }
      return;
    }

    if (window.norzi?.getAlbumTracks) {
      setLoadingAlbumId(item.id);
      try {
        const fetched = await window.norzi.getAlbumTracks(item.id, profile.name);
        const clean = dedupTracksClient(fetched || [], profile.name);
        setResolvedAlbums((prev) => ({ ...prev, [item.id]: clean }));
        if (clean.length > 0) {
          if (isRelease) {
            playTrack(clean[0], clean);
          }
        } else {
          setToast(isRelease ? 'Не удалось найти релиз в SoundCloud' : 'Не удалось найти треки альбома в SoundCloud');
        }
      } catch {
        setResolvedAlbums((prev) => ({ ...prev, [item.id]: [] }));
      } finally {
        setLoadingAlbumId((cur) => (cur === item.id ? null : cur));
      }
    }
  };

  const handleShuffleAll = () => {
    if (sortedArtistTracks.length === 0) return;
    const shuffled = [...sortedArtistTracks];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    playTrack(shuffled[0], shuffled);
  };

  const countTextCls = isLightTheme ? 'text-zinc-950' : 'text-white';
  const headingTextCls = isLightTheme ? 'text-zinc-950' : 'text-white';
  const subTextCls = isLightTheme ? 'text-zinc-600' : 'text-zinc-400';

  const renderCard = (item: ArtistAlbum, isRelease: boolean) => {
    const active = selectedAlbum?.id === item.id;
    return (
      <motion.button
        key={item.id}
        whileHover={{ y: -4 }}
        whileTap={{ scale: 0.97 }}
        onClick={() => handleSelectItem(item, isRelease)}
        style={
          active
            ? {
                boxShadow: `0 12px 32px ${bloomRgba(bloomColor, 0.28)}`
              }
            : undefined
        }
        className={`group p-3 rounded-2xl mono-surface text-left transition-all cursor-pointer border ${
          active
            ? isLightTheme
              ? 'border-zinc-950 ring-1 ring-zinc-950/30'
              : 'border-white/70 bg-white/[0.12]'
            : isLightTheme
              ? 'border-black/[0.08] hover:border-black/20'
              : 'border-white/[0.07] hover:border-white/20 hover:bg-white/[0.07]'
        }`}
      >
        <div className="relative aspect-square rounded-xl overflow-hidden bg-zinc-950/80 border border-white/[0.08] mb-2.5 flex items-center justify-center">
          {item.coverUrl ? (
            <img
              src={item.coverUrl}
              alt={item.title}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <Disc3 className="w-8 h-8 text-zinc-600" />
          )}
          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
            <span className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center shadow-xl">
              <Play className="w-4 h-4 fill-current ml-0.5" />
            </span>
          </div>
        </div>
        <div className={`text-xs font-semibold truncate ${headingTextCls}`}>{item.title}</div>
        <div className={`text-[10px] font-mono mt-1 flex items-center justify-between gap-2 ${subTextCls}`}>
          <span className="truncate">
            {item.year ? `${item.year}` : ''}
            {!isRelease
              ? `${item.year ? ' · ' : ''}${item.trackCount} тр.`
              : item.year
                ? ' · Сингл'
                : 'Сингл'}
          </span>
          {item.playbackCount ? (
            <span className="inline-flex items-center gap-1 shrink-0 opacity-85">
              <Headphones className="w-3 h-3" />
              {formatPlays(item.playbackCount)}
            </span>
          ) : null}
        </div>
      </motion.button>
    );
  };

  const hasAlbums = albumsOnly.length > 0;
  const hasReleases = releasesOnly.length > 0;

  const modalItems = catalogModal === 'albums' ? albumsOnly : catalogModal === 'releases' ? releasesOnly : [];
  const filteredModalItems = useMemo(() => {
    const q = catalogQuery.trim().toLowerCase();
    if (!q) return modalItems;
    return modalItems.filter(
      (it) =>
        it.title.toLowerCase().includes(q) ||
        (it.year && it.year.toLowerCase().includes(q)) ||
        (it.artist && it.artist.toLowerCase().includes(q))
    );
  }, [modalItems, catalogQuery]);

  const followed = settings.followedArtists || [];
  const isFollowed = followed.some((a) => a.name.toLowerCase() === profile.name.toLowerCase());

  return (
    <div className="h-full overflow-y-auto py-6 space-y-8 sidebar-safe-pad-x">
      {/* ==================== REDESIGNED ARTIST HERO HEADER ==================== */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
        style={{
          boxShadow: isLightTheme
            ? `0 22px 60px rgba(0,0,0,0.08), 0 0 48px ${bloomRgba(bloomColor, 0.16)}`
            : `0 28px 72px rgba(0,0,0,0.62), 0 0 54px ${bloomRgba(bloomColor, 0.20)}`
        }}
        className={`relative rounded-[32px] overflow-hidden border shrink-0 ${
          isLightTheme ? 'border-black/[0.08] bg-white/80' : 'border-white/[0.09] bg-[#09090e]/90'
        }`}
      >
        {/* Full-bleed blurred artist artwork backdrop */}
        {(profile.bannerUrl || profile.avatarUrl) && (
          <img
            src={(profile.bannerUrl || profile.avatarUrl)!}
            alt=""
            className={`absolute inset-0 w-full h-full object-cover scale-110 blur-2xl pointer-events-none ${
              isLightTheme ? 'opacity-20' : 'opacity-30'
            }`}
          />
        )}

        {/* Bloom + Vignette Layer */}
        <div
          aria-hidden="true"
          style={{
            background: isLightTheme
              ? `radial-gradient(ellipse 75% 90% at 18% 20%, ${bloomRgba(bloomColor, 0.28)} 0%, transparent 65%), linear-gradient(180deg, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0.92) 100%)`
              : `radial-gradient(ellipse 75% 90% at 18% 20%, ${bloomRgba(bloomColor, 0.36)} 0%, transparent 62%), radial-gradient(ellipse 55% 75% at 88% 85%, ${bloomRgba(bloomColor, 0.22)} 0%, transparent 65%), linear-gradient(180deg, rgba(8,8,14,0.35) 0%, rgba(8,8,14,0.92) 100%)`
          }}
          className="absolute inset-0 pointer-events-none"
        />

        <div className="relative z-10 p-6 sm:p-8 flex flex-col gap-6">
          {/* Top Bar: Back Button */}
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setActiveView('search')}
              className={`h-9 inline-flex items-center gap-2 px-3.5 rounded-xl backdrop-blur-xl border text-xs font-semibold transition-colors cursor-pointer ${
                isLightTheme
                  ? 'bg-black/[0.05] hover:bg-black/[0.10] border-black/[0.10] text-zinc-900'
                  : 'bg-black/40 hover:bg-white/[0.12] border-white/[0.12] text-zinc-200 hover:text-white'
              }`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Назад</span>
            </button>
          </div>

          {/* Main Identity Row */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="flex flex-col sm:flex-row sm:items-center gap-6 min-w-0">
              {/* Large Avatar with Bloom Ring */}
              <div
                style={{
                  boxShadow: `0 18px 46px rgba(0,0,0,0.45), 0 0 36px ${bloomRgba(bloomColor, 0.38)}`,
                  borderColor: bloomRgba(bloomColor, 0.55)
                }}
                className="w-32 h-32 sm:w-36 sm:h-36 rounded-full overflow-hidden bg-zinc-950 border-2 shrink-0 flex items-center justify-center"
              >
                {profile.avatarUrl ? (
                  <img src={profile.avatarUrl} alt={profile.name} className="w-full h-full object-cover" />
                ) : (
                  <Music2 className="w-12 h-12 text-zinc-600" />
                )}
              </div>

              {/* Artist Name + Verified Badge + Clean Metrics + Bio */}
              <div className="min-w-0 space-y-2.5">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1
                    style={{ fontFamily: "'Druk Wide Bold', sans-serif" }}
                    className={`text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight leading-[1.08] truncate max-w-full ${headingTextCls}`}
                  >
                    {profile.name}
                  </h1>
                  {profile.verified && <VerifiedBadge size={26} />}
                </div>

                <div className={`flex flex-wrap items-center gap-2 text-xs font-medium ${subTextCls}`}>
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border ${
                      isLightTheme
                        ? 'bg-black/[0.05] border-black/[0.08] text-zinc-800'
                        : 'bg-white/[0.07] border-white/[0.10] text-zinc-200'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" style={{ color: bloomColor }} />
                    <span>{formatFollowers(profile.followers)}</span>
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border ${
                      isLightTheme
                        ? 'bg-black/[0.05] border-black/[0.08] text-zinc-800'
                        : 'bg-white/[0.07] border-white/[0.10] text-zinc-200'
                    }`}
                  >
                    <Music2 className="w-3.5 h-3.5" style={{ color: bloomColor }} />
                    <span>{sortedArtistTracks.length} треков</span>
                  </span>
                  {hasAlbums && (
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border ${
                        isLightTheme
                          ? 'bg-black/[0.05] border-black/[0.08] text-zinc-800'
                          : 'bg-white/[0.07] border-white/[0.10] text-zinc-200'
                      }`}
                    >
                      <Disc3 className="w-3.5 h-3.5" style={{ color: bloomColor }} />
                      <span>{albumsOnly.length} альб.</span>
                    </span>
                  )}
                </div>

                {profile.bio && (
                  <p className={`text-xs leading-relaxed line-clamp-2 max-w-2xl ${subTextCls}`}>
                    {profile.bio}
                  </p>
                )}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {sortedArtistTracks.length > 0 && (
                <>
                  <motion.button
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.96 }}
                    onClick={() => playTrack(sortedArtistTracks[0], sortedArtistTracks)}
                    style={{
                      boxShadow: `0 10px 28px ${bloomRgba(bloomColor, 0.35)}`
                    }}
                    className={`h-11 px-6 rounded-2xl font-bold text-xs flex items-center gap-2 cursor-pointer transition-colors ${
                      isLightTheme
                        ? 'bg-zinc-950 text-white hover:bg-zinc-800'
                        : 'bg-white text-black hover:bg-zinc-200'
                    }`}
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Слушать</span>
                  </motion.button>

                  <motion.button
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.96 }}
                    onClick={handleShuffleAll}
                    className={`h-11 px-4 rounded-2xl font-semibold text-xs flex items-center gap-2 border cursor-pointer transition-colors ${
                      isLightTheme
                        ? 'bg-black/[0.05] hover:bg-black/[0.10] border-black/[0.12] text-zinc-900'
                        : 'bg-white/[0.07] hover:bg-white/[0.14] border-white/[0.14] text-white'
                    }`}
                    title="Перемешать треки исполнителя"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>Вперемешку</span>
                  </motion.button>
                </>
              )}

              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => {
                  const next = isFollowed
                    ? followed.filter((a) => a.name.toLowerCase() !== profile.name.toLowerCase())
                    : [
                        {
                          name: profile.name,
                          avatarUrl: profile.avatarUrl || null,
                          followedAt: Date.now()
                        },
                        ...followed
                      ];
                  updateSettings({ followedArtists: next });
                  setToast(
                    isFollowed ? `Вы отписались от ${profile.name}` : `Вы подписались на ${profile.name}`
                  );
                }}
                className={`h-11 px-5 rounded-2xl font-semibold text-xs flex items-center gap-2 transition-colors border cursor-pointer ${
                  isFollowed
                    ? isLightTheme
                      ? 'bg-black/[0.10] border-black/25 text-zinc-950'
                      : 'bg-white/[0.14] border-white/25 text-white hover:bg-white/[0.20]'
                    : isLightTheme
                      ? 'bg-black/[0.04] border-black/[0.12] text-zinc-800 hover:bg-black/[0.09]'
                      : 'bg-white/[0.05] border-white/15 text-zinc-200 hover:bg-white/[0.12] hover:text-white'
                }`}
              >
                {isFollowed ? <Check className="w-4 h-4 text-emerald-400" /> : <Bell className="w-4 h-4" />}
                <span>{isFollowed ? 'Вы подписаны' : 'Подписаться'}</span>
              </motion.button>
            </div>
          </div>
        </div>
      </motion.section>

      {/* ==================== ALBUMS (LEFT, HIDDEN IF EMPTY) & RELEASES (RIGHT) — 3 PER PAGE ==================== */}
      {(hasAlbums || hasReleases) && (
        <section className={`grid grid-cols-1 ${hasAlbums && hasReleases ? 'xl:grid-cols-2' : ''} gap-6 items-start`}>
          {/* Albums Section — completely hidden if artist has 0 albums */}
          {hasAlbums && (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-baseline gap-3 min-w-0">
                  {albumsOnly.length > PAGE_SIZE ? (
                    <button
                      type="button"
                      onClick={() => {
                        setCatalogQuery('');
                        setCatalogModal('albums');
                      }}
                      className={`group inline-flex items-baseline gap-2.5 text-left cursor-pointer ${headingTextCls}`}
                      title="Открыть все альбомы"
                    >
                      <h2 className="text-2xl sm:text-3xl font-druk tracking-tight group-hover:opacity-80 transition-opacity">
                        Альбомы
                      </h2>
                      <span
                        style={{ fontFamily: "'Druk Wide Bold', sans-serif" }}
                        className={`text-lg sm:text-xl font-bold leading-none ${countTextCls}`}
                      >
                        {albumsOnly.length}
                      </span>
                    </button>
                  ) : (
                    <div className={`inline-flex items-baseline gap-2.5 ${headingTextCls}`}>
                      <h2 className="text-2xl sm:text-3xl font-druk tracking-tight">Альбомы</h2>
                      <span
                        style={{ fontFamily: "'Druk Wide Bold', sans-serif" }}
                        className={`text-lg sm:text-xl font-bold leading-none ${countTextCls}`}
                      >
                        {albumsOnly.length}
                      </span>
                    </div>
                  )}
                </div>

                {albumsOnly.length > PAGE_SIZE && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={safeAlbumsPage === 0}
                      onClick={() => setAlbumsPage((p) => Math.max(0, p - 1))}
                      className={`w-8 h-8 rounded-xl border flex items-center justify-center transition-all cursor-pointer disabled:opacity-30 disabled:cursor-default ${
                        isLightTheme
                          ? 'bg-black/[0.05] hover:bg-black/[0.12] border-black/[0.10] text-zinc-900'
                          : 'bg-white/[0.06] hover:bg-white/[0.14] border-white/[0.10] text-white'
                      }`}
                      title="Назад"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={safeAlbumsPage >= albumsTotalPages - 1}
                      onClick={() => setAlbumsPage((p) => Math.min(albumsTotalPages - 1, p + 1))}
                      className={`w-8 h-8 rounded-xl border flex items-center justify-center transition-all cursor-pointer disabled:opacity-30 disabled:cursor-default ${
                        isLightTheme
                          ? 'bg-black/[0.05] hover:bg-black/[0.12] border-black/[0.10] text-zinc-900'
                          : 'bg-white/[0.06] hover:bg-white/[0.14] border-white/[0.10] text-white'
                      }`}
                      title="Дальше"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={`alb-page-${safeAlbumsPage}`}
                  initial={{ opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="grid grid-cols-3 gap-3.5"
                >
                  {visibleAlbums.map((alb) => renderCard(alb, false))}
                </motion.div>
              </AnimatePresence>
            </div>
          )}

          {/* Releases Section */}
          {hasReleases && (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-baseline gap-3 min-w-0">
                  {releasesOnly.length > PAGE_SIZE ? (
                    <button
                      type="button"
                      onClick={() => {
                        setCatalogQuery('');
                        setCatalogModal('releases');
                      }}
                      className={`group inline-flex items-baseline gap-2.5 text-left cursor-pointer ${headingTextCls}`}
                      title="Открыть все релизы"
                    >
                      <h2 className="text-2xl sm:text-3xl font-druk tracking-tight group-hover:opacity-80 transition-opacity">
                        Релизы
                      </h2>
                      <span
                        style={{ fontFamily: "'Druk Wide Bold', sans-serif" }}
                        className={`text-lg sm:text-xl font-bold leading-none ${countTextCls}`}
                      >
                        {releasesOnly.length}
                      </span>
                    </button>
                  ) : (
                    <div className={`inline-flex items-baseline gap-2.5 ${headingTextCls}`}>
                      <h2 className="text-2xl sm:text-3xl font-druk tracking-tight">Релизы</h2>
                      <span
                        style={{ fontFamily: "'Druk Wide Bold', sans-serif" }}
                        className={`text-lg sm:text-xl font-bold leading-none ${countTextCls}`}
                      >
                        {releasesOnly.length}
                      </span>
                    </div>
                  )}
                </div>

                {releasesOnly.length > PAGE_SIZE && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={safeReleasesPage === 0}
                      onClick={() => setReleasesPage((p) => Math.max(0, p - 1))}
                      className={`w-8 h-8 rounded-xl border flex items-center justify-center transition-all cursor-pointer disabled:opacity-30 disabled:cursor-default ${
                        isLightTheme
                          ? 'bg-black/[0.05] hover:bg-black/[0.12] border-black/[0.10] text-zinc-900'
                          : 'bg-white/[0.06] hover:bg-white/[0.14] border-white/[0.10] text-white'
                      }`}
                      title="Назад"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={safeReleasesPage >= releasesTotalPages - 1}
                      onClick={() => setReleasesPage((p) => Math.min(releasesTotalPages - 1, p + 1))}
                      className={`w-8 h-8 rounded-xl border flex items-center justify-center transition-all cursor-pointer disabled:opacity-30 disabled:cursor-default ${
                        isLightTheme
                          ? 'bg-black/[0.05] hover:bg-black/[0.12] border-black/[0.10] text-zinc-900'
                          : 'bg-white/[0.06] hover:bg-white/[0.14] border-white/[0.10] text-white'
                      }`}
                      title="Дальше"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={`rel-page-${safeReleasesPage}`}
                  initial={{ opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="grid grid-cols-3 gap-3.5"
                >
                  {visibleReleases.map((rel) => renderCard(rel, true))}
                </motion.div>
              </AnimatePresence>
            </div>
          )}
        </section>
      )}

      {/* ==================== POPULAR TRACKS / SELECTED ALBUM OR RELEASE ==================== */}
      <section ref={tracksSectionRef} className="flex flex-col pb-10 scroll-mt-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3.5">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className={`text-2xl sm:text-3xl font-druk tracking-tight ${headingTextCls}`}>
              {selectedAlbum
                ? `${selectedAlbum.kind === 'release' ? 'Релиз' : 'Альбом'}: ${selectedAlbum.title}`
                : 'Популярные треки'}
            </h2>
            {selectedAlbum && (
              <button
                onClick={() => setSelectedAlbum(null)}
                className={`text-xs underline cursor-pointer ${subTextCls} hover:opacity-100`}
              >
                Показать все треки
              </button>
            )}
          </div>
          {selectedAlbum && selectedAlbumTracks.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => playTrack(selectedAlbumTracks[0], selectedAlbumTracks)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  isLightTheme ? 'bg-zinc-950 text-white' : 'bg-white text-black'
                }`}
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                {selectedAlbum.kind === 'release' ? 'Слушать релиз' : 'Слушать альбом'}
              </button>
              <button
                disabled={savingAlbumPl}
                onClick={async () => {
                  if (!window.norzi || !selectedAlbumTracks.length) return;
                  setSavingAlbumPl(true);
                  try {
                    const lastTrackCover =
                      [...selectedAlbumTracks].reverse().find((t) => Boolean(t.coverUrl))?.coverUrl ||
                      selectedAlbum.coverUrl ||
                      null;
                    const created = await window.norzi.createPlaylist(
                      selectedAlbum.title,
                      `Альбом · ${profile.name}`,
                      lastTrackCover,
                      user?.id || 'guest'
                    );
                    if (created) {
                      for (const t of selectedAlbumTracks) {
                        await window.norzi.addTrackToPlaylist(created.id, t);
                      }
                      await refreshLibrary();
                      if (user) {
                        upsertCloudPlaylist({
                          id: created.id,
                          name: created.name,
                          description: created.description,
                          coverUrl: lastTrackCover || created.coverUrl,
                          tracks: selectedAlbumTracks
                        }).catch(() => {});
                      }
                      setToast(`Создан плейлист «${selectedAlbum.title}» (${selectedAlbumTracks.length} треков)`);
                    }
                  } finally {
                    setSavingAlbumPl(false);
                  }
                }}
                className={`px-3.5 py-1.5 rounded-full border disabled:opacity-40 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isLightTheme
                    ? 'bg-black/[0.06] hover:bg-black/[0.12] border-black/[0.12] text-zinc-900'
                    : 'bg-white/[0.08] hover:bg-white/[0.15] border-white/[0.12] text-white'
                }`}
              >
                <FolderPlus className="w-3.5 h-3.5" />
                Создать как плейлист
              </button>
            </div>
          )}
        </div>

        {selectedAlbum && loadingAlbumId === selectedAlbum.id ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3 text-zinc-400">
            <Loader2 className="w-6 h-6 animate-spin text-white" />
            <span className="text-xs font-mono">Ищем треки в SoundCloud...</span>
          </div>
        ) : (
          <TrackList
            tracks={shownTracks}
            allowDelete={false}
            disableInternalScroll
            emptyText="У этого исполнителя не найдено доступных треков"
          />
        )}
      </section>

      {/* ==================== ALL ALBUMS / ALL RELEASES MODAL WITH SEARCH & BLOOM ==================== */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {catalogModal && (
              <motion.div
                key="artist-catalog-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, transition: { duration: 0.2 } }}
                exit={{ opacity: 0, transition: { duration: 0.16 } }}
                onClick={() => setCatalogModal(null)}
                className="fixed inset-0 z-[135] bg-black/68 backdrop-blur-md flex items-center justify-center p-4 sm:p-6"
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.94, y: 16 }}
                  animate={{
                    opacity: 1,
                    scale: 1,
                    y: 0,
                    transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] }
                  }}
                  exit={{
                    opacity: 0,
                    scale: 0.95,
                    y: 12,
                    transition: { duration: 0.16, ease: [0.4, 0, 1, 1] }
                  }}
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    willChange: 'transform, opacity',
                    boxShadow: isLightTheme
                      ? `0 28px 80px rgba(0,0,0,0.18), 0 0 54px ${bloomRgba(bloomColor, 0.24)}`
                      : `0 32px 90px rgba(0,0,0,0.88), 0 0 56px ${bloomRgba(bloomColor, 0.28)}`
                  }}
                  className={`relative w-full max-w-4xl max-h-[82vh] rounded-[30px] backdrop-blur-2xl overflow-hidden flex flex-col ${
                    isLightTheme ? 'bg-white/94 text-zinc-950' : 'bg-[#0a0a0f]/94 text-white'
                  }`}
                >
                  {/* Ambient Bloom inside modal */}
                  <div
                    aria-hidden="true"
                    style={{
                      background: `radial-gradient(circle at 86% 6%, ${bloomRgba(bloomColor, isLightTheme ? 0.22 : 0.32)} 0%, transparent 58%), radial-gradient(circle at 12% 94%, ${bloomRgba(bloomColor, isLightTheme ? 0.14 : 0.20)} 0%, transparent 55%)`
                    }}
                    className="pointer-events-none absolute inset-0"
                  />

                  {/* Modal Header */}
                  <div
                    className={`relative z-10 px-6 py-5 flex flex-wrap items-center justify-between gap-4 border-b ${
                      isLightTheme ? 'border-black/[0.08]' : 'border-white/[0.08]'
                    }`}
                  >
                    <div className="flex items-baseline gap-3 min-w-0">
                      <h3 className={`text-2xl font-druk tracking-tight ${headingTextCls}`}>
                        {catalogModal === 'albums' ? 'Альбомы' : 'Релизы'}
                      </h3>
                      <span
                        style={{ fontFamily: "'Druk Wide Bold', sans-serif" }}
                        className={`text-lg font-bold leading-none ${countTextCls}`}
                      >
                        {modalItems.length}
                      </span>
                      <span className={`text-xs truncate hidden sm:inline ${subTextCls}`}>
                        · {profile.name}
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5 flex-1 sm:flex-initial justify-end">
                      <div className="relative flex-1 sm:w-64">
                        <Search className={`w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 ${subTextCls}`} />
                        <input
                          autoFocus
                          value={catalogQuery}
                          onChange={(e) => setCatalogQuery(e.target.value)}
                          placeholder={
                            catalogModal === 'albums' ? 'Поиск альбомов...' : 'Поиск релизов...'
                          }
                          className={`w-full h-9 pl-9 pr-8 rounded-xl text-xs focus:outline-none transition-colors border ${
                            isLightTheme
                              ? 'bg-black/[0.05] border-black/[0.10] focus:border-black/30 text-zinc-950 placeholder:text-zinc-500'
                              : 'bg-white/[0.06] border-white/[0.10] focus:border-white/30 text-white placeholder:text-zinc-500'
                          }`}
                        />
                        {catalogQuery && (
                          <button
                            type="button"
                            onClick={() => setCatalogQuery('')}
                            className={`absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-md cursor-pointer ${subTextCls} hover:opacity-100`}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setCatalogModal(null)}
                        className={`p-2 rounded-xl transition-colors cursor-pointer ${
                          isLightTheme
                            ? 'bg-black/[0.05] hover:bg-black/[0.12] text-zinc-700'
                            : 'bg-white/[0.06] hover:bg-white/[0.14] text-zinc-300 hover:text-white'
                        }`}
                        aria-label="Закрыть"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Modal Grid Body */}
                  <div className="relative z-10 flex-1 overflow-y-auto p-6">
                    {filteredModalItems.length === 0 ? (
                      <div className={`py-16 text-center text-xs ${subTextCls}`}>
                        Ничего не найдено по запросу «{catalogQuery}»
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                        {filteredModalItems.map((it) => renderCard(it, catalogModal === 'releases'))}
                      </div>
                    )}
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
};
