import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  WifiOff,
  Loader2,
  X,
  Users,
  Music2,
  ArrowUpDown,
  Disc3,
  ArrowLeft,
  Play,
  Download,
  Headphones,
  Check,
  History,
  Trash2,
  ListPlus,
  FolderPlus,
  Globe,
  HardDrive
} from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import { ArtistAlbum, SearchTab, Track } from '../../types';
import { TrackList } from '../TrackList';
import { TiltCard3D } from '../TiltCard3D';
import { CosmicParticlesBackdrop } from '../CosmicParticlesBackdrop';
import { formatPlays } from '../../utils/format';
import { pushCloudSearchHistory, upsertCloudPlaylist } from '../../services/cloudService';
import { getSolidThemePalette, isNoBloomTheme } from '../../utils/themeColors';

type SearchSort = 'popular' | 'likes' | 'title' | 'artist' | 'duration-asc' | 'duration-desc';

const SoundCloudIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M11.56 8.87V17h8.76c1.48 0 2.68-1.2 2.68-2.68 0-1.36-1.01-2.48-2.32-2.66-.27-2.62-2.49-4.66-5.18-4.66-1.53 0-2.9.66-3.85 1.71l-.09.16zm-1.56.92c-.34 0-.62.28-.62.62V17h1.25v-6.59c0-.34-.28-.62-.63-.62zm-2.34 1.25c-.34 0-.62.28-.62.62V17h1.25v-5.34c0-.34-.28-.62-.63-.62zm-2.35 1.25c-.34 0-.62.28-.62.62V17h1.25v-4.09c0-.34-.28-.62-.63-.62zm-2.34 1.56c-.34 0-.62.28-.62.62V17h1.25v-2.53c0-.34-.28-.62-.63-.62z" />
  </svg>
);

const YouTubeIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M21.58 7.19c-.23-.86-.91-1.54-1.77-1.77C18.25 5 12 5 12 5s-6.25 0-7.81.42c-.86.23-1.54.91-1.77 1.77C2 8.75 2 12 2 12s0 3.25.42 4.81c.23.86.91 1.54 1.77 1.77C5.75 19 12 19 12 19s6.25 0 7.81-.42c.86-.23 1.54-.91 1.77-1.77C22 15.25 22 12 22 12s0-3.25-.42-4.81zM10 15V9l5.2 3-5.2 3z" />
  </svg>
);

const TABS: Array<{ id: SearchTab; label: string; icon: React.ReactNode }> = [
  { id: 'all', label: 'Все источники', icon: <Globe className="w-4 h-4" /> },
  { id: 'soundcloud', label: 'SoundCloud', icon: <SoundCloudIcon className="w-4 h-4" /> },
  { id: 'youtube', label: 'YouTube Music', icon: <YouTubeIcon className="w-4 h-4" /> },
  { id: 'local', label: 'Локальные файлы', icon: <HardDrive className="w-4 h-4" /> }
];

const SORT_OPTIONS: Array<{ id: SearchSort; label: string }> = [
  { id: 'popular', label: 'По популярности' },
  { id: 'likes', label: 'Сначала любимые' },
  { id: 'title', label: 'По названию (А–Я)' },
  { id: 'artist', label: 'По исполнителю (А–Я)' },
  { id: 'duration-asc', label: 'Короче сначала' },
  { id: 'duration-desc', label: 'Длиннее сначала' }
];

function bloomRgba(color: string | null | undefined, alpha: number): string {
  const c = (color || '').trim();
  const rgbMatch = c.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgbMatch) {
    return `rgba(${rgbMatch[1]}, ${rgbMatch[2]}, ${rgbMatch[3]}, ${alpha})`;
  }
  const hexMatch = c.match(/^#([0-9a-f]{6})$/i);
  if (hexMatch) {
    const num = parseInt(hexMatch[1], 16);
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return `rgba(255, 255, 255, ${alpha})`;
}

const POPULAR_HINTS: string[] = [
  'The Weeknd',
  'Travis Scott',
  'Playboi Carti',
  'Kendrick Lamar',
  'Drake',
  'Kanye West',
  'Frank Ocean',
  'Billie Eilish',
  'Lana Del Rey',
  'Arctic Monkeys',
  'Radiohead',
  'Deftones',
  'Tame Impala',
  'Daft Punk',
  'Gorillaz',
  'Linkin Park',
  'Nirvana',
  'SZA',
  'A$AP Rocky',
  'Future',
  'Metro Boomin',
  '21 Savage',
  'Don Toliver',
  'Yeat',
  'Ken Carson',
  'Destroy Lonely',
  'Lil Uzi Vert',
  'Juice WRLD',
  'XXXTENTACION',
  'Lil Peep',
  'Crystal Castles',
  'Molchat Doma',
  'ICEGERGERT',
  'Kai Angel',
  '9mice',
  'Friendly Thug 52 NGG',
  'ALBLAK 52',
  'OG Buda',
  'Mayot',
  'Big Baby Tape',
  'Kizaru',
  'Pharaoh',
  'Saluki',
  'Boulevard Depo',
  'Miyagi & Эндшпиль',
  'Скриптонит',
  'Оксимирон',
  'Макс Корж',
  'Баста',
  'Три дня дождя',
  'Король и Шут',
  'Кино',
  'Земфира',
  'Платина',
  'Молчат Дома',
  'тёмный принц',
  'madkid',
  'королевский XVII',
  'ivycraft',
  'MACAN',
  'Morgenshtern',
  'DVRST',
  'Kordhell'
];

export const SearchView: React.FC = () => {
  const {
    searchQuery,
    searchTab,
    searchResults,
    searchArtists,
    searchAlbums,
    searchPlaylists,
    playlists,
    stats,
    recentTracks,
    user,
    settings,
    currentTrack,
    coverBloomColor,
    isSearching,
    isOnline,
    setSearch,
    runSearch,
    openArtistProfile,
    playTrack,
    downloadPlaylistOffline,
    refreshLibrary,
    setToast
  } = usePlayerStore();

  const [sortBy, setSortBy] = useState<SearchSort>('popular');
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [sortSpin, setSortSpin] = useState(0);
  const [albumPlPickerOpen, setAlbumPlPickerOpen] = useState(false);
  const [albumSavingPl, setAlbumSavingPl] = useState(false);

  // Search History (persisted in localStorage + synced to Cloud Account)
  const [searchHistory, setSearchHistory] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('norzify_search_history');
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.slice(0, 14) : [];
    } catch {
      return [];
    }
  });

  // Inline 30% opacity ghost autocomplete hint inside the search bar
  const inlineHint = useMemo(() => {
    const raw = searchQuery;
    if (!raw || raw.trim().length < 1 || raw.endsWith('  ')) return '';
    const qLow = raw.toLowerCase();
    const pool: string[] = [
      ...searchHistory,
      ...(stats?.topArtists || []).map((a) => a.artist),
      ...(searchArtists || []).map((a) => a.name),
      ...(recentTracks || []).slice(0, 40).flatMap((t) => [t.artist, t.title]),
      ...(searchResults || []).slice(0, 20).flatMap((t) => [t.artist, t.title]),
      ...POPULAR_HINTS
    ];
    for (const item of pool) {
      const clean = (item || '').trim();
      if (clean.length > raw.length && clean.toLowerCase().startsWith(qLow)) {
        return clean;
      }
    }
    return '';
  }, [searchQuery, searchHistory, stats?.topArtists, searchArtists, recentTracks, searchResults]);

  const ghostSuffix = inlineHint ? inlineHint.slice(searchQuery.length) : '';

  useEffect(() => {
    const onUpdated = () => {
      try {
        const raw = localStorage.getItem('norzify_search_history');
        const arr = raw ? JSON.parse(raw) : [];
        setSearchHistory(Array.isArray(arr) ? arr.slice(0, 14) : []);
      } catch {
        setSearchHistory([]);
      }
    };
    window.addEventListener('norzify:search-history-updated', onUpdated);
    return () => window.removeEventListener('norzify:search-history-updated', onUpdated);
  }, []);

  const saveToHistory = (qRaw: string) => {
    const q = qRaw.trim();
    if (q.length < 2) return;
    setSearchHistory((prev) => {
      const next = [q, ...prev.filter((item) => item.toLowerCase() !== q.toLowerCase())].slice(0, 14);
      try {
        localStorage.setItem('norzify_search_history', JSON.stringify(next));
      } catch {
        // ignore
      }
      if (user) pushCloudSearchHistory(next).catch(() => {});
      return next;
    });
  };

  const removeHistoryItem = (item: string) => {
    setSearchHistory((prev) => {
      const next = prev.filter((x) => x !== item);
      try {
        localStorage.setItem('norzify_search_history', JSON.stringify(next));
      } catch {
        // ignore
      }
      if (user) pushCloudSearchHistory(next).catch(() => {});
      return next;
    });
  };

  const clearHistory = () => {
    setSearchHistory([]);
    try {
      localStorage.removeItem('norzify_search_history');
    } catch {
      // ignore
    }
    if (user) pushCloudSearchHistory([]).catch(() => {});
  };

  // Full Album Viewer inside Search
  const [openedAlbum, setOpenedAlbum] = useState<ArtistAlbum | null>(null);
  const [albumTracks, setAlbumTracks] = useState<Track[]>([]);
  const [albumLoading, setAlbumLoading] = useState(false);

  // Top-to-bottom progressive reveal counter as tracks stream in
  const [revealedCount, setRevealedCount] = useState(0);

  useEffect(() => {
    const q = searchQuery.trim();
    setOpenedAlbum(null);
    if (!q) {
      runSearch('', searchTab);
      return;
    }
    const timer = setTimeout(() => {
      runSearch(q, searchTab);
    }, 160);
    const histTimer = setTimeout(() => {
      saveToHistory(q);
    }, 1200);
    return () => {
      clearTimeout(timer);
      clearTimeout(histTimer);
    };
  }, [searchQuery, searchTab]);

  // Reset search back to clean centered state when leaving Search to another main tab
  useEffect(() => {
    return () => {
      const nextView = usePlayerStore.getState().activeView;
      if (nextView !== 'artist' && nextView !== 'search') {
        usePlayerStore.getState().setSearch('');
      }
    };
  }, []);

  useEffect(() => {
    if (!sortMenuOpen) return;
    const close = () => setSortMenuOpen(false);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [sortMenuOpen]);

  const handleOpenAlbum = async (album: ArtistAlbum) => {
    setOpenedAlbum(album);
    setAlbumTracks(album.tracks || []);
    if (album.scPlaylistId && window.norzi) {
      setAlbumLoading(true);
      try {
        const full = await window.norzi.getAlbumTracks(album.scPlaylistId);
        if (full.length > 0) setAlbumTracks(full);
      } finally {
        setAlbumLoading(false);
      }
    }
  };

  const sortedResults = useMemo(() => {
    const list = [...searchResults];
    switch (sortBy) {
      case 'likes':
        return list.sort((a, b) => {
          const likeDiff = (b.isLiked ? 1 : 0) - (a.isLiked ? 1 : 0);
          if (likeDiff !== 0) return likeDiff;
          return (b.playbackCount || b.popularity || 0) - (a.playbackCount || a.popularity || 0);
        });
      case 'title':
        return list.sort((a, b) => a.title.localeCompare(b.title, 'ru', { sensitivity: 'base' }));
      case 'artist':
        return list.sort((a, b) => a.artist.localeCompare(b.artist, 'ru', { sensitivity: 'base' }));
      case 'duration-asc':
        return list.sort((a, b) => (a.duration || 999999) - (b.duration || 999999));
      case 'duration-desc':
        return list.sort((a, b) => (b.duration || 0) - (a.duration || 0));
      case 'popular':
      default:
        return list.sort(
          (a, b) => (b.popularity || b.playbackCount || 0) - (a.popularity || a.playbackCount || 0)
        );
    }
  }, [searchResults, sortBy]);

  const activeSortLabel = SORT_OPTIONS.find((s) => s.id === sortBy)?.label || 'По популярности';

  useEffect(() => {
    if (!searchQuery.trim()) {
      setRevealedCount(0);
      return;
    }
    if (sortedResults.length === 0) {
      setRevealedCount(0);
      return;
    }
    if (revealedCount >= sortedResults.length) return;
    const t = setTimeout(() => {
      setRevealedCount((c) => Math.min(sortedResults.length, c === 0 ? 1 : c + 1));
    }, 34);
    return () => clearTimeout(t);
  }, [sortedResults.length, revealedCount, searchQuery]);

  const progressiveTracks = useMemo(
    () => (revealedCount > 0 ? sortedResults.slice(0, revealedCount) : []),
    [sortedResults, revealedCount]
  );

  // ==================== FULL ALBUM DETAIL VIEW ====================
  if (openedAlbum) {
    return (
      <motion.div
        key={`album-${openedAlbum.id}`}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22 }}
        className="h-full overflow-y-auto py-5 space-y-5 sidebar-safe-pad-x"
      >
        <button
          onClick={() => setOpenedAlbum(null)}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.10] text-xs font-medium text-zinc-200 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Назад к поиску</span>
        </button>

        {/* Album Hero Header */}
        <section className="relative rounded-3xl mono-surface overflow-hidden p-6 flex flex-col sm:flex-row items-center sm:items-end gap-6">
          {openedAlbum.coverUrl && (
            <img
              src={openedAlbum.coverUrl}
              alt=""
              className="absolute inset-0 w-full h-full object-cover opacity-20 blur-3xl scale-110 pointer-events-none"
            />
          )}
          <div className="relative z-10 w-36 h-36 sm:w-44 sm:h-44 rounded-2xl overflow-hidden bg-zinc-950 border border-white/15 shadow-2xl shrink-0 flex items-center justify-center">
            {openedAlbum.coverUrl ? (
              <img src={openedAlbum.coverUrl} alt={openedAlbum.title} className="w-full h-full object-cover" />
            ) : (
              <Disc3 className="w-12 h-12 text-zinc-600" />
            )}
          </div>

          <div className="relative z-10 flex-1 min-w-0 space-y-2 text-center sm:text-left">
            <div className="text-[10px] font-mono uppercase tracking-widest text-zinc-400">
              Альбом {openedAlbum.year ? `· ${openedAlbum.year}` : ''} · {albumTracks.length || openedAlbum.trackCount} трек.
              {(() => {
                const totalAlbumPlays =
                  albumTracks.length > 0
                    ? albumTracks.reduce((acc, t) => acc + (Number(t.playbackCount) || 0), 0)
                    : Number(openedAlbum.playbackCount) || 0;
                return totalAlbumPlays > 0 ? ` · ${formatPlays(totalAlbumPlays)}` : '';
              })()}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold font-display text-white leading-tight">
              {openedAlbum.title}
            </h1>
            {openedAlbum.artist && (
              <button
                onClick={() => openArtistProfile(openedAlbum.artist!)}
                className="text-sm text-zinc-300 hover:text-white hover:underline"
              >
                {openedAlbum.artist}
              </button>
            )}

            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 pt-2">
              <motion.button
                whileTap={{ scale: 0.96 }}
                disabled={albumTracks.length === 0}
                onClick={() => albumTracks[0] && playTrack(albumTracks[0], albumTracks)}
                className="h-10 px-5 rounded-xl bg-white text-black hover:bg-zinc-200 disabled:opacity-40 font-semibold text-xs flex items-center gap-2 transition-colors"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Слушать альбом</span>
              </motion.button>
              <motion.button
                whileTap={{ scale: 0.96 }}
                disabled={albumTracks.length === 0}
                onClick={() => downloadPlaylistOffline(albumTracks)}
                className="h-10 px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.12] disabled:opacity-40 text-xs font-medium text-white flex items-center gap-2 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Скачать альбом</span>
              </motion.button>

              {/* Add album tracks to an existing playlist */}
              <div className="relative">
                <motion.button
                  whileTap={{ scale: 0.96 }}
                  disabled={albumTracks.length === 0 || albumSavingPl}
                  onClick={() => setAlbumPlPickerOpen((v) => !v)}
                  className="h-10 px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.12] disabled:opacity-40 text-xs font-medium text-white flex items-center gap-2 transition-colors"
                >
                  <ListPlus className="w-3.5 h-3.5" />
                  <span>Добавить в плейлист</span>
                </motion.button>

                <AnimatePresence>
                  {albumPlPickerOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.95 }}
                      className="absolute left-0 top-12 w-56 rounded-2xl bg-[#09090B]/95 backdrop-blur-2xl border border-white/15 shadow-2xl p-1.5 z-50 space-y-0.5 max-h-60 overflow-y-auto"
                    >
                      <div className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                        Выберите плейлист
                      </div>
                      {playlists.map((pl) => (
                        <button
                          key={pl.id}
                          onClick={async () => {
                            setAlbumPlPickerOpen(false);
                            setAlbumSavingPl(true);
                            try {
                              for (const t of albumTracks) {
                                await window.norzi?.addTrackToPlaylist(pl.id, t);
                              }
                              await refreshLibrary();
                              if (user && window.norzi) {
                                const allTracks = await window.norzi.getPlaylistTracks(pl.id);
                                upsertCloudPlaylist({
                                  id: pl.id,
                                  name: pl.name,
                                  description: pl.description,
                                  coverUrl: pl.coverUrl,
                                  tracks: allTracks
                                }).catch(() => {});
                              }
                              setToast(`Альбом добавлен в «${pl.name}» (${albumTracks.length} треков)`);
                            } finally {
                              setAlbumSavingPl(false);
                            }
                          }}
                          className="w-full px-2.5 py-2 rounded-xl text-xs text-left text-zinc-200 hover:bg-white/[0.10] hover:text-white flex items-center justify-between gap-2 transition-colors"
                        >
                          <span className="truncate">{pl.name}</span>
                          <span className="text-[10px] font-mono text-zinc-500 shrink-0">{pl.trackCount}</span>
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Create a new playlist from this album */}
              <motion.button
                whileTap={{ scale: 0.96 }}
                disabled={albumTracks.length === 0 || albumSavingPl}
                onClick={async () => {
                  if (!window.norzi || albumTracks.length === 0) return;
                  setAlbumSavingPl(true);
                  try {
                    const desc = openedAlbum.artist ? `Альбом · ${openedAlbum.artist}` : 'Альбом';
                    const lastTrackCover =
                      [...albumTracks].reverse().find((t) => Boolean(t.coverUrl))?.coverUrl ||
                      openedAlbum.coverUrl ||
                      null;
                    const created = await window.norzi.createPlaylist(
                      openedAlbum.title,
                      desc,
                      lastTrackCover,
                      user?.id || 'guest'
                    );
                    if (created) {
                      for (const t of albumTracks) {
                        await window.norzi.addTrackToPlaylist(created.id, t);
                      }
                      await refreshLibrary();
                      if (user) {
                        upsertCloudPlaylist({
                          id: created.id,
                          name: created.name,
                          description: created.description,
                          coverUrl: lastTrackCover || created.coverUrl,
                          tracks: albumTracks
                        }).catch(() => {});
                      }
                      setToast(`Создан плейлист «${openedAlbum.title}» (${albumTracks.length} треков)`);
                    }
                  } finally {
                    setAlbumSavingPl(false);
                  }
                }}
                className="h-10 px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.12] disabled:opacity-40 text-xs font-medium text-white flex items-center gap-2 transition-colors"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>Создать как плейлист</span>
              </motion.button>
            </div>
          </div>
        </section>

        {albumLoading && albumTracks.length === 0 ? (
          <div className="flex items-center justify-center gap-2.5 py-14 text-xs text-zinc-400">
            <Loader2 className="w-4 h-4 animate-spin text-white" />
            <span>Загружаем треки альбома...</span>
          </div>
        ) : (
          <TrackList
            tracks={albumTracks}
            allowDelete={false}
            disableInternalScroll
            emptyText="В этом альбоме нет доступных треков"
          />
        )}
      </motion.div>
    );
  }

  const hasQuery = searchQuery.trim().length > 0;
  const isMinimalTheme = isNoBloomTheme(settings.theme);
  const minimalPal = getSolidThemePalette(settings.theme);
  const activeBloomBase = currentTrack && coverBloomColor ? coverBloomColor : '#FFFFFF';
  const hasTrackBloom = !isMinimalTheme && Boolean(currentTrack && coverBloomColor);
  const springLayout = { type: 'spring' as const, stiffness: 250, damping: 28, mass: 0.9 };

  return (
    <div className="relative h-full w-full flex flex-col py-5 min-h-0 overflow-hidden sidebar-safe-pad-x">
      <CosmicParticlesBackdrop />
      {/* Wide Gemini-style Radial Bloom behind the search bar (track cover color or soft white) */}
      {!isMinimalTheme && (
        <motion.div
          animate={{
            opacity: hasQuery ? (hasTrackBloom ? 0.28 : 0.14) : 1,
            y: hasQuery ? '-34%' : '0%'
          }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          style={{
            background: `radial-gradient(ellipse 72% 58% at 50% 50%, ${bloomRgba(
              activeBloomBase,
              hasTrackBloom ? 0.38 : 0.22
            )} 0%, ${bloomRgba(activeBloomBase, hasTrackBloom ? 0.16 : 0.08)} 42%, transparent 74%)`
          }}
          className="pointer-events-none absolute inset-0 z-0 transition-[background] duration-700"
        />
      )}

      {/* Top elastic spacer: pure CSS flex transition (zero Framer layout lag!) */}
      <div
        style={{ flexGrow: hasQuery ? 0 : 1 }}
        className="w-full pointer-events-none transition-[flex-grow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
      />

      {/* Unified Animated Search Container: silky CSS width transition */}
      <div
        style={{ maxWidth: hasQuery ? '100%' : '42rem' }}
        className={`relative z-20 shrink-0 w-full mx-auto transition-[max-width,margin] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${hasQuery ? 'mb-3' : ''}`}
      >
        <AnimatePresence initial={false}>
          {!hasQuery && (
            <motion.h1
              key="search-hero-title"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="text-center text-3xl sm:text-4xl font-display font-bold tracking-tight text-white mb-5 overflow-hidden"
            >
              Что послушаем?
            </motion.h1>
          )}
        </AnimatePresence>

        {/* Single Persistent Search Bar Row (no heavy FLIP layout thrash on cancel!) */}
        <div className="flex items-center gap-2.5">
          <div className="relative flex-1 group">
            {/* Soft outer bloom directly behind the search pill */}
            {!isMinimalTheme && (
              <motion.div
                animate={{ opacity: hasQuery ? (hasTrackBloom ? 0.35 : 0.12) : hasTrackBloom ? 0.9 : 0.65 }}
                transition={{ duration: 0.35 }}
                style={{
                  background: `radial-gradient(ellipse at 50% 50%, ${bloomRgba(
                    activeBloomBase,
                    hasTrackBloom ? 0.55 : 0.32
                  )} 0%, ${bloomRgba(activeBloomBase, hasTrackBloom ? 0.18 : 0.08)} 48%, transparent 74%)`
                }}
                className="pointer-events-none absolute -inset-4 rounded-full blur-2xl transition-[background] duration-700"
              />
            )}
            <TiltCard3D
              maxTilt={7}
              lift={2}
              style={{
                backgroundColor: isMinimalTheme ? minimalPal.panel : undefined,
                borderColor: !isMinimalTheme && hasTrackBloom ? bloomRgba(activeBloomBase, hasQuery ? 0.26 : 0.36) : undefined
              }}
              className={`rounded-full overflow-hidden mono-surface transition-all duration-300 ${
                isMinimalTheme
                  ? ''
                  : hasQuery
                    ? 'border border-white/[0.12] focus-within:border-white/35'
                    : 'border border-white/[0.15] focus-within:border-white/35 shadow-[0_18px_50px_rgba(0,0,0,0.45)]'
              }`}
            >
              {/* Subtle inner bloom inside the search bar */}
              {!isMinimalTheme && (
                <div
                  style={{
                    background: `radial-gradient(ellipse 80% 130% at 50% 0%, ${bloomRgba(
                      activeBloomBase,
                      hasTrackBloom ? 0.24 : 0.12
                    )} 0%, transparent 72%)`
                  }}
                  className="pointer-events-none absolute inset-0 transition-[background] duration-700"
                />
              )}
              <Search
                className={`text-zinc-400 absolute top-1/2 -translate-y-1/2 z-10 transition-all duration-300 ${
                  hasQuery ? 'w-4 h-4 left-4' : 'w-5 h-5 left-5'
                }`}
              />
              {/* Inline 30% opacity ghost autocomplete overlay */}
              {ghostSuffix && (
                <div
                  aria-hidden="true"
                  style={{ paddingLeft: hasQuery ? '2.75rem' : '3.25rem' }}
                  className={`pointer-events-none absolute inset-0 z-[5] pr-10 flex items-center whitespace-pre overflow-hidden ${
                    hasQuery ? 'h-11 text-sm' : 'h-14 text-sm sm:text-base'
                  }`}
                >
                  <span className="invisible">{searchQuery}</span>
                  <span className="text-white/30 truncate">{ghostSuffix}</span>
                </div>
              )}
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (
                    inlineHint &&
                    (e.key === 'Tab' ||
                      (e.key === 'ArrowRight' &&
                        e.currentTarget.selectionStart === searchQuery.length &&
                        e.currentTarget.selectionEnd === searchQuery.length))
                  ) {
                    e.preventDefault();
                    setSearch(inlineHint);
                    saveToHistory(inlineHint);
                    return;
                  }
                  if (e.key === 'Enter' && searchQuery.trim()) {
                    saveToHistory(searchQuery);
                  }
                }}
                placeholder="Искать исполнителей, альбомы или треки..."
                style={{ paddingLeft: hasQuery ? '2.75rem' : '3.25rem' }}
                className={`relative z-10 w-full pr-10 bg-transparent focus:outline-none text-white placeholder-zinc-400 transition-[height,font-size] duration-300 ${
                  hasQuery ? 'h-11 text-sm' : 'h-14 text-sm sm:text-base'
                }`}
              />
              {isSearching ? (
                <div className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center z-10">
                  <Loader2 className="w-4 h-4 text-white animate-spin" />
                </div>
              ) : hasQuery ? (
                <div className="absolute inset-y-0 right-2.5 flex items-center z-10">
                  <button
                    type="button"
                    data-no-3d="true"
                    onClick={() => setSearch('')}
                    className="w-7 h-7 rounded-full text-zinc-400 hover:text-white hover:bg-white/[0.10] flex items-center justify-center transition-colors cursor-pointer"
                    title="Очистить поиск"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : null}
            </TiltCard3D>
          </div>

          {/* Icon-only Service Filters + Sort (smoothly slide in ONLY after user types!) */}
          <AnimatePresence initial={false}>
            {hasQuery && (
              <motion.div
                key="search-controls-right"
                initial={{ opacity: 0, x: 18, scale: 0.94 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 14, scale: 0.94 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="flex items-center gap-2 shrink-0"
              >
                <div className="flex items-center gap-1 p-1 rounded-full mono-surface shrink-0">
                  {TABS.map((tab) => {
                    const disabled = !isOnline && tab.id !== 'local';
                    const active = searchTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        disabled={disabled}
                        onClick={() => setSearch(searchQuery, tab.id)}
                        title={tab.label}
                        className={`w-9 h-9 rounded-full flex items-center justify-center transition-all ${
                          active
                            ? 'bg-white text-black shadow-md'
                            : 'text-zinc-400 hover:text-white hover:bg-white/[0.08]'
                        } ${disabled ? 'opacity-35 cursor-not-allowed' : ''}`}
                      >
                        {tab.icon}
                      </button>
                    );
                  })}
                </div>

                {/* Animated Sort Trigger + Popover */}
                <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
                  <motion.button
                    whileTap={{ scale: 0.95 }}
                    onClick={() => {
                      setSortMenuOpen((v) => !v);
                      setSortSpin((s) => s + 180);
                    }}
                    className="flex items-center gap-2 h-11 px-3.5 rounded-full mono-surface hover:bg-white/[0.10] text-xs font-medium text-white transition-colors"
                    title="Сортировка"
                  >
                    <motion.span animate={{ rotate: sortSpin }} transition={{ type: 'spring', stiffness: 320, damping: 22 }}>
                      <ArrowUpDown className="w-3.5 h-3.5 text-zinc-300" />
                    </motion.span>
                    <span className="hidden sm:inline">{activeSortLabel}</span>
                  </motion.button>

                  <AnimatePresence>
                    {sortMenuOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: -8, scale: 0.94 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -6, scale: 0.95 }}
                        transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                        className="absolute right-0 mt-2 w-52 rounded-2xl bg-[#0A0A0E]/95 backdrop-blur-2xl border border-white/15 shadow-2xl p-1.5 z-50"
                      >
                        {SORT_OPTIONS.map((opt) => {
                          const active = sortBy === opt.id;
                          return (
                            <button
                              key={opt.id}
                              onClick={() => {
                                setSortBy(opt.id);
                                setSortSpin((s) => s + 180);
                                setSortMenuOpen(false);
                              }}
                              className={`w-full px-3 py-2 rounded-xl text-xs font-medium flex items-center justify-between transition-colors ${
                                active ? 'bg-white text-black font-semibold' : 'text-zinc-300 hover:bg-white/[0.08] hover:text-white'
                              }`}
                            >
                              <span>{opt.label}</span>
                              {active && <Check className="w-3.5 h-3.5" />}
                            </button>
                          );
                        })}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {!isOnline && (
          <div className="mt-3 px-4 py-2.5 rounded-2xl bg-white/[0.06] border border-white/[0.14] flex items-center justify-center gap-2.5 text-xs text-zinc-300">
            <WifiOff className="w-4 h-4 shrink-0 text-white" />
            <span>Оффлайн-режим — поиск работает по локальным трекам</span>
          </div>
        )}

        {/* Search History Chips under centered bar (fades out smoothly when typing) */}
        <AnimatePresence initial={false}>
          {!hasQuery && searchHistory.length > 0 && (
            <motion.div
              key="search-history-chips"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8, height: 0 }}
              transition={{ duration: 0.22 }}
              className="pt-5 space-y-2.5 overflow-hidden"
            >
              <div className="flex items-center justify-between px-2">
                <span className="text-[10px] uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                  <History className="w-3 h-3" />
                  Недавние запросы
                </span>
                <button
                  onClick={clearHistory}
                  className="text-[10px] text-zinc-500 hover:text-white flex items-center gap-1 transition-colors"
                >
                  <Trash2 className="w-3 h-3" />
                  Очистить
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                {searchHistory.map((item) => (
                  <div
                    key={item}
                    className="group inline-flex items-center gap-1.5 pl-3.5 pr-1.5 py-1.5 rounded-full mono-surface hover:bg-white/[0.10] transition-colors"
                  >
                    <button
                      onClick={() => {
                        setSearch(item);
                        saveToHistory(item);
                      }}
                      className="text-xs text-zinc-200 hover:text-white"
                    >
                      {item}
                    </button>
                    <button
                      onClick={() => removeHistoryItem(item)}
                      className="p-0.5 rounded-full text-zinc-500 hover:text-white hover:bg-white/10 transition-colors"
                      title="Удалить из истории"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom elastic spacer: pure CSS flex transition */}
      <div
        style={{ flexGrow: hasQuery ? 0 : 1 }}
        className="w-full pointer-events-none transition-[flex-grow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
      />

      {/* Progressive Scrollable Search Results (mounted cleanly only when hasQuery is true) */}
      {hasQuery && (
        <motion.div
          key="search-results-tree"
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 flex-1 overflow-y-auto pr-1 space-y-4 pb-6"
          >
            {/* ==================== 1. ТРЕКИ (потоковая загрузка сверху вниз) ==================== */}
            <section
              style={
                isMinimalTheme
                  ? { background: minimalPal.surface, boxShadow: 'none' }
                  : {
                      background: `rgba(10, 10, 16, ${(settings.searchPanelOpacity ?? 0.62).toFixed(2)})`,
                      boxShadow:
                        (settings.searchPanelBloom ?? 0.45) > 0.01
                          ? `0 18px 48px rgba(0,0,0,0.42), 0 0 ${Math.round(18 + (settings.searchPanelBloom ?? 0.45) * 44)}px ${bloomRgba(activeBloomBase, (settings.searchPanelBloom ?? 0.45) * 0.28)}`
                          : undefined
                    }
              }
              className={`relative rounded-2xl mono-surface p-3 overflow-hidden ${isMinimalTheme ? '' : 'backdrop-blur-2xl'}`}
            >
              {!isMinimalTheme && (settings.searchPanelBloom ?? 0.45) > 0.01 && (
                <div
                  aria-hidden="true"
                  style={{
                    background: `radial-gradient(ellipse 70% 55% at 50% 0%, ${bloomRgba(activeBloomBase, (settings.searchPanelBloom ?? 0.45) * 0.24)} 0%, transparent 72%)`
                  }}
                  className="pointer-events-none absolute inset-0 z-0"
                />
              )}
              <div className="relative z-10">
              {progressiveTracks.length > 0 && (
                <div className="flex items-center justify-between mb-1 px-2 pt-0.5">
                  <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-widest text-zinc-300">
                    <Music2 className="w-3.5 h-3.5 text-white" />
                    <span>Треки</span>
                    {isSearching && <Loader2 className="w-3 h-3 animate-spin text-zinc-400" />}
                  </div>
                  <span className="text-[10px] font-mono text-zinc-500">{sortedResults.length}</span>
                </div>
              )}

              <TrackList
                tracks={progressiveTracks}
                allowDelete={false}
                disableInternalScroll
                emptyText={isSearching ? 'Загружаем треки...' : 'Ничего не найдено'}
              />
              </div>
            </section>

        {/* ==================== 2. ИСПОЛНИТЕЛИ (большой аватар + имя и треки снизу) ==================== */}
        {searchQuery.trim().length > 0 && searchArtists.length > 0 && (
          <section
            style={
              isMinimalTheme
                ? { background: minimalPal.surface, boxShadow: 'none' }
                : {
                    background: `rgba(10, 10, 16, ${(settings.searchPanelOpacity ?? 0.62).toFixed(2)})`,
                    boxShadow:
                      (settings.searchPanelBloom ?? 0.45) > 0.01
                        ? `0 18px 48px rgba(0,0,0,0.42), 0 0 ${Math.round(14 + (settings.searchPanelBloom ?? 0.45) * 34)}px ${bloomRgba(activeBloomBase, (settings.searchPanelBloom ?? 0.45) * 0.22)}`
                        : undefined
                  }
            }
            className={`rounded-2xl mono-surface p-4 ${isMinimalTheme ? '' : 'backdrop-blur-2xl'}`}
          >
            <div className="flex items-center justify-between mb-3 px-1">
              <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-widest text-zinc-300">
                <Users className="w-3.5 h-3.5 text-white" />
                <span>Исполнители</span>
              </div>
              <span className="text-[10px] font-mono text-zinc-500">{searchArtists.length}</span>
            </div>

            <div className="flex items-stretch gap-3 overflow-x-auto pb-1">
              {searchArtists.slice(0, 8).map((artist, idx) => (
                <motion.button
                  key={artist.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, delay: idx * 0.025 }}
                  whileHover={{ y: -3 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => openArtistProfile(artist.name, artist.scUserId)}
                  className="flex flex-col items-center text-center gap-2.5 p-3.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.10] border border-white/[0.08] transition-all shrink-0 w-[148px]"
                >
                  <div className="w-24 h-24 rounded-full overflow-hidden bg-zinc-950 border border-white/15 shrink-0 flex items-center justify-center shadow-xl">
                    {artist.avatarUrl ? (
                      <img src={artist.avatarUrl} alt={artist.name} className="w-full h-full object-cover" />
                    ) : (
                      <Music2 className="w-8 h-8 text-zinc-600" />
                    )}
                  </div>
                  <div className="min-w-0 w-full">
                    <div className="text-xs font-bold text-white truncate">{artist.name}</div>
                    <div className="text-[10px] font-mono text-zinc-400 truncate mt-0.5">
                      {artist.trackCount} трек.
                    </div>
                  </div>
                </motion.button>
              ))}
            </div>
          </section>
        )}

        {/* ==================== 3. АЛЬБОМЫ (кликабельные -> открывают весь альбом!) ==================== */}
        {searchQuery.trim().length > 0 && searchAlbums.length > 0 && (
          <section className="rounded-2xl mono-surface p-3.5">
            <div className="flex items-center justify-between mb-2.5 px-1">
              <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-widest text-zinc-300">
                <Disc3 className="w-3.5 h-3.5 text-white" />
                <span>Альбомы</span>
              </div>
              <span className="text-[10px] font-mono text-zinc-500">{searchAlbums.length}</span>
            </div>

            <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1">
              {searchAlbums.slice(0, 8).map((album, idx) => (
                <motion.button
                  key={album.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, delay: idx * 0.025 }}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => handleOpenAlbum(album)}
                  className="group relative flex items-center gap-3 p-2 pr-3.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.10] border border-white/[0.08] transition-all shrink-0 w-[235px] text-left overflow-hidden"
                >
                  <div className="w-12 h-12 rounded-xl overflow-hidden bg-zinc-950 border border-white/12 shrink-0 flex items-center justify-center relative">
                    {album.coverUrl ? (
                      <img src={album.coverUrl} alt={album.title} className="w-full h-full object-cover" />
                    ) : (
                      <Disc3 className="w-5 h-5 text-zinc-600" />
                    )}
                    <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                      <Play className="w-4 h-4 fill-white text-white" />
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-white truncate">{album.title}</div>
                    <div className="text-[10px] text-zinc-400 truncate mt-0.5">{album.artist}</div>
                    <div className="flex items-center gap-2 text-[9px] font-mono text-zinc-500 mt-0.5">
                      <span>{album.trackCount} трек.</span>
                      {album.playbackCount ? (
                        <span className="inline-flex items-center gap-0.5">
                          <Headphones className="w-2.5 h-2.5" />
                          {formatPlays(album.playbackCount)}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </motion.button>
              ))}
            </div>
          </section>
        )}

        {/* ==================== 4. ПЛЕЙЛИСТЫ SOUNDCLOUD ==================== */}
        {searchQuery.trim().length > 0 && searchPlaylists.length > 0 && (
          <section className="rounded-2xl mono-surface p-3.5">
            <div className="flex items-center justify-between mb-2.5 px-1">
              <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-widest text-zinc-300">
                <ListPlus className="w-3.5 h-3.5 text-white" />
                <span>Плейлисты SoundCloud</span>
              </div>
              <span className="text-[10px] font-mono text-zinc-500">{searchPlaylists.length}</span>
            </div>

            <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1">
              {searchPlaylists.slice(0, 8).map((pl, idx) => (
                <motion.button
                  key={pl.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, delay: idx * 0.025 }}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => handleOpenAlbum(pl)}
                  className="group relative flex items-center gap-3 p-2 pr-3.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.10] border border-white/[0.08] transition-all shrink-0 w-[240px] text-left overflow-hidden"
                >
                  <div className="w-12 h-12 rounded-xl overflow-hidden bg-zinc-950 border border-white/12 shrink-0 flex items-center justify-center relative">
                    {pl.coverUrl ? (
                      <img src={pl.coverUrl} alt={pl.title} className="w-full h-full object-cover" />
                    ) : (
                      <Music2 className="w-5 h-5 text-zinc-600" />
                    )}
                    <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                      <Play className="w-4 h-4 fill-white text-white" />
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-white truncate">{pl.title}</div>
                    <div className="text-[10px] text-zinc-400 truncate mt-0.5">{pl.artist}</div>
                    <div className="flex items-center gap-2 text-[9px] font-mono text-zinc-500 mt-0.5">
                      <span>{pl.trackCount} трек.</span>
                      {pl.playbackCount ? (
                        <span className="inline-flex items-center gap-0.5">
                          <Headphones className="w-2.5 h-2.5" />
                          {formatPlays(pl.playbackCount)}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </motion.button>
              ))}
            </div>
          </section>
        )}
          </motion.div>
        )}
    </div>
  );
};
