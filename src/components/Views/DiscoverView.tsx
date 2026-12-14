import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Play,
  Pause,
  Heart,
  ListPlus,
  Globe,
  Flame,
  Calendar,
  RefreshCw,
  Music2,
  Loader2,
  Disc3,
  ListMusic,
  User,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import { Track } from '../../types';
import { formatDuration, isTrackExplicit } from '../../utils/format';
import { TiltCard3D } from '../TiltCard3D';
import { CosmicParticlesBackdrop } from '../CosmicParticlesBackdrop';

type ChartRegion = 'global' | 'ru';
type ChartPeriod = 'month' | 'year';

interface ChartPlaylistItem {
  id: string;
  title: string;
  author: string;
  coverUrl: string | null;
  trackCount: number;
  query: string;
}

interface ChartArtistItem {
  id: string;
  name: string;
  avatarUrl: string | null;
  followers: number;
}

interface ChartAlbumItem {
  id: string;
  title: string;
  artist: string;
  coverUrl: string | null;
  year?: string;
}

function formatFollowersRu(count: number): string {
  if (!count || count <= 0) return 'Популярный артист';
  if (count >= 1_000_000) {
    return `${(count / 1_000_000).toFixed(1).replace('.', ',')} млн подписчиков`;
  }
  if (count >= 1_000) {
    return `${(count / 1_000).toFixed(1).replace('.', ',')} тыс. подписчиков`;
  }
  return `${count} подписчиков`;
}

// Deterministic subtle rank delta indicator (same for every user, based on item id)
function getRankTrend(id: string, rank: number): 'up' | 'down' | 'same' {
  let hash = rank * 31;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 33 + id.charCodeAt(i)) >>> 0;
  }
  const mod = hash % 5;
  if (mod === 0 || mod === 1) return 'up';
  if (mod === 2) return 'down';
  return 'same';
}

const TrendIndicator: React.FC<{ trend: 'up' | 'down' | 'same' }> = ({ trend }) => {
  if (trend === 'up') {
    return <span className="text-[8px] leading-none text-white/80">▲</span>;
  }
  if (trend === 'down') {
    return <span className="text-[8px] leading-none text-zinc-500">▼</span>;
  }
  return <span className="w-1 h-1 rounded-full bg-white/20" />;
};

export const DiscoverView: React.FC = () => {
  const {
    currentTrack,
    isPlaying,
    playTrack,
    togglePlay,
    toggleLike,
    addToQueue,
    openArtistProfile,
    setActiveView,
    setSearch,
    runSearch,
    setToast
  } = usePlayerStore();

  const [region, setRegion] = useState<ChartRegion>('ru');
  const [period, setPeriod] = useState<ChartPeriod>('month');
  const [tracks, setTracks] = useState<Track[]>([]);
  const [playlists, setPlaylists] = useState<ChartPlaylistItem[]>([]);
  const [artists, setArtists] = useState<ChartArtistItem[]>([]);
  const [albums, setAlbums] = useState<ChartAlbumItem[]>([]);
  const [showAllTracks, setShowAllTracks] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadCharts = async (r: ChartRegion, p: ChartPeriod, force = false) => {
    if (!window.norzi?.getCharts) return;
    if (force) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await window.norzi.getCharts(r, p, force);
      const list: Track[] = res?.tracks || [];
      setTracks(list);
      setPlaylists(res?.playlists || []);
      setArtists(res?.artists || []);
      setAlbums(res?.albums || []);

      // Warm first 3 chart tracks for instant start
      for (const wt of list.slice(0, 3)) {
        if (wt?.sourceUrl) {
          window.norzi.prefetchStream(wt.sourceUrl);
        }
      }
      if (force) setToast('Чарты обновлены');
    } catch {
      setToast('Не удалось загрузить чарты — проверьте интернет');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadCharts(region, period, false);
  }, [region, period]);

  const handlePlayChartTrack = (track: Track) => {
    if (currentTrack?.id === track.id) {
      togglePlay();
      return;
    }
    playTrack(track, tracks.length > 0 ? tracks : [track]);
  };

  const handleOpenSearchQuery = async (query: string) => {
    setSearch(query, 'all');
    await setActiveView('search');
    runSearch(query, 'all');
  };

  const top10Tracks = tracks.slice(0, 10);
  const extraTracks = tracks.slice(10, 50);
  const top10Playlists = playlists.slice(0, 10);
  const top10Artists = artists.slice(0, 10);
  const top10Albums = albums.slice(0, 10);

  return (
    <div className="relative h-full overflow-hidden">
      <CosmicParticlesBackdrop />
      <div className="relative z-10 h-full overflow-y-auto overflow-x-hidden">
      <div className="px-6 sm:px-8 pt-6 pb-24 max-w-[1440px] mx-auto space-y-6">
        {/* Header + Controls */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-baseline gap-3.5">
            <h1 className="text-3xl font-druk tracking-tight text-white">Чарты</h1>
            <span className="text-[11px] font-medium text-zinc-500">
              {region === 'ru' ? 'Россия · Яндекс Музыка & Apple Music' : 'Запад · Apple Music & Deezer'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Play All */}
            {tracks.length > 0 && (
              <button
                onClick={() => playTrack(tracks[0], tracks)}
                className="px-3.5 py-2 rounded-xl bg-white text-black hover:bg-zinc-200 text-xs font-bold flex items-center gap-1.5 transition-colors shadow-lg"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Слушать топ
              </button>
            )}

            {/* Region Switcher */}
            <div className="inline-flex p-1 rounded-2xl mono-surface">
              {[
                { id: 'ru' as ChartRegion, label: 'Россия', icon: <Flame className="w-3.5 h-3.5" /> },
                { id: 'global' as ChartRegion, label: 'Запад', icon: <Globe className="w-3.5 h-3.5" /> }
              ].map((item) => {
                const active = region === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setRegion(item.id)}
                    className={`relative px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                      active ? 'text-black' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="chart-region-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-xl bg-white"
                      />
                    )}
                    <span className="relative z-10 flex items-center gap-1.5">
                      {item.icon}
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Period Switcher */}
            <div className="inline-flex p-1 rounded-2xl mono-surface">
              {[
                { id: 'month' as ChartPeriod, label: 'Месяц' },
                { id: 'year' as ChartPeriod, label: 'Год' }
              ].map((item) => {
                const active = period === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setPeriod(item.id)}
                    className={`relative px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                      active ? 'text-black' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="chart-period-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-xl bg-white"
                      />
                    )}
                    <span className="relative z-10 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5" />
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              onClick={() => loadCharts(region, period, true)}
              disabled={refreshing || loading}
              className="p-2.5 rounded-xl mono-surface text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors disabled:opacity-40"
              title="Обновить чарт"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="py-28 flex flex-col items-center justify-center gap-3 text-zinc-400">
            <Loader2 className="w-7 h-7 animate-spin text-white" />
            <p className="text-xs">Загружаем чарты ({region === 'ru' ? 'Россия' : 'Запад'})...</p>
          </div>
        ) : tracks.length === 0 ? (
          <div className="rounded-3xl mono-surface p-12 text-center space-y-3">
            <p className="text-sm text-zinc-300">Не удалось загрузить чарт</p>
            <button
              onClick={() => loadCharts(region, period, true)}
              className="px-4 py-2 rounded-xl bg-white text-black text-xs font-semibold"
            >
              Повторить
            </button>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={`${region}-${period}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-6"
            >
              {/* ==================== 4-COLUMN DOTIFY-STYLE CHARTS GRID ==================== */}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                {/* COLUMN 1: ТРЕКИ */}
                <TiltCard3D
                  maxTilt={4}
                  lift={2}
                  glowColor="rgba(255,255,255,0.07)"
                  borderGlowColor="rgba(255,255,255,0.28)"
                  className="rounded-[24px] bg-black/50 border border-white/[0.07] p-4 flex flex-col"
                >
                  <div className="flex items-center justify-between px-1.5 pb-3 mb-1 border-b border-white/[0.06]">
                    <span className="text-xs font-semibold text-zinc-400 tracking-wide">Треки</span>
                    <span className="text-[10px] font-mono text-zinc-600">TOP 10</span>
                  </div>

                  <div className="space-y-1">
                    {top10Tracks.map((t, idx) => {
                      const rank = idx + 1;
                      const active = currentTrack?.id === t.id;
                      const trend = getRankTrend(t.id, rank);
                      return (
                        <div
                          key={t.id}
                          onMouseEnter={() => t.sourceUrl && window.norzi?.prefetchStream(t.sourceUrl)}
                          onClick={() => handlePlayChartTrack(t)}
                          className={`group flex items-center gap-2.5 px-1.5 py-1.5 rounded-xl cursor-pointer transition-colors ${
                            active ? 'bg-white/[0.11]' : 'hover:bg-white/[0.06]'
                          }`}
                        >
                          <div className="w-5 flex flex-col items-center justify-center shrink-0 gap-0.5">
                            <span
                              className={`text-xs font-mono font-bold leading-none ${
                                active ? 'text-white' : rank <= 3 ? 'text-zinc-200' : 'text-zinc-500'
                              }`}
                            >
                              {rank}
                            </span>
                            <TrendIndicator trend={trend} />
                          </div>

                          <div className="relative w-10 h-10 rounded-lg overflow-hidden bg-zinc-900 shrink-0 flex items-center justify-center border border-white/[0.06]">
                            {t.coverUrl ? (
                              <img
                                src={t.coverUrl}
                                alt=""
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                                }}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Music2 className="w-4 h-4 text-zinc-600" />
                            )}
                            <div
                              className={`absolute inset-0 bg-black/55 flex items-center justify-center transition-opacity ${
                                active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                              }`}
                            >
                              {active && isPlaying ? (
                                <Pause className="w-4 h-4 text-white fill-current" />
                              ) : (
                                <Play className="w-4 h-4 text-white fill-current ml-0.5" />
                              )}
                            </div>
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1">
                              <p className="text-[12.5px] font-semibold text-white truncate leading-tight">
                                {t.title}
                              </p>
                              {isTrackExplicit(t) && (
                                <span className="px-1 py-0.2 rounded text-[8px] font-mono font-bold bg-white/10 text-zinc-300 shrink-0">
                                  E
                                </span>
                              )}
                            </div>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                openArtistProfile(t.artist.split(',')[0].trim());
                              }}
                              className="text-[11px] text-zinc-400 hover:text-white truncate block max-w-full text-left leading-tight mt-0.5 transition-colors"
                            >
                              {t.artist}
                            </button>
                          </div>

                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleLike(t);
                            }}
                            className={`p-1 rounded-md transition-opacity shrink-0 ${
                              t.isLiked
                                ? 'opacity-100 text-white'
                                : 'opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-white'
                            }`}
                            title="В любимые"
                          >
                            <Heart className={`w-3.5 h-3.5 ${t.isLiked ? 'fill-white' : ''}`} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </TiltCard3D>

                {/* COLUMN 2: ПЛЕЙЛИСТЫ */}
                <TiltCard3D
                  maxTilt={4}
                  lift={2}
                  glowColor="rgba(255,255,255,0.07)"
                  borderGlowColor="rgba(255,255,255,0.28)"
                  className="rounded-[24px] bg-black/50 border border-white/[0.07] p-4 flex flex-col"
                >
                  <div className="flex items-center justify-between px-1.5 pb-3 mb-1 border-b border-white/[0.06]">
                    <span className="text-xs font-semibold text-zinc-400 tracking-wide">Плейлисты</span>
                    <span className="text-[10px] font-mono text-zinc-600">TOP 10</span>
                  </div>

                  <div className="space-y-1">
                    {top10Playlists.map((pl, idx) => {
                      const rank = idx + 1;
                      const trend = getRankTrend(pl.id, rank);
                      return (
                        <div
                          key={pl.id}
                          onClick={() => handleOpenSearchQuery(pl.query || pl.title)}
                          className="group flex items-center gap-2.5 px-1.5 py-1.5 rounded-xl cursor-pointer hover:bg-white/[0.06] transition-colors"
                        >
                          <div className="w-5 flex flex-col items-center justify-center shrink-0 gap-0.5">
                            <span
                              className={`text-xs font-mono font-bold leading-none ${
                                rank <= 3 ? 'text-zinc-200' : 'text-zinc-500'
                              }`}
                            >
                              {rank}
                            </span>
                            <TrendIndicator trend={trend} />
                          </div>

                          <div className="relative w-10 h-10 rounded-lg overflow-hidden bg-zinc-900 shrink-0 flex items-center justify-center border border-white/[0.06]">
                            {pl.coverUrl ? (
                              <img
                                src={pl.coverUrl}
                                alt=""
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                                }}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <ListMusic className="w-4 h-4 text-zinc-600" />
                            )}
                            <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                              <Play className="w-3.5 h-3.5 text-white fill-current ml-0.5" />
                            </div>
                          </div>

                          <div className="min-w-0 flex-1">
                            <p className="text-[12.5px] font-semibold text-white truncate leading-tight">
                              {pl.title}
                            </p>
                            <p className="text-[11px] text-zinc-400 truncate leading-tight mt-0.5">
                              {pl.author}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </TiltCard3D>

                {/* COLUMN 3: ИСПОЛНИТЕЛИ */}
                <TiltCard3D
                  maxTilt={4}
                  lift={2}
                  glowColor="rgba(255,255,255,0.07)"
                  borderGlowColor="rgba(255,255,255,0.28)"
                  className="rounded-[24px] bg-black/50 border border-white/[0.07] p-4 flex flex-col"
                >
                  <div className="flex items-center justify-between px-1.5 pb-3 mb-1 border-b border-white/[0.06]">
                    <span className="text-xs font-semibold text-zinc-400 tracking-wide">Исполнители</span>
                    <span className="text-[10px] font-mono text-zinc-600">TOP 10</span>
                  </div>

                  <div className="space-y-1">
                    {top10Artists.map((art, idx) => {
                      const rank = idx + 1;
                      const trend = getRankTrend(art.id, rank);
                      return (
                        <div
                          key={art.id}
                          onClick={() => openArtistProfile(art.name)}
                          className="group flex items-center gap-2.5 px-1.5 py-1.5 rounded-xl cursor-pointer hover:bg-white/[0.06] transition-colors"
                        >
                          <div className="w-5 flex flex-col items-center justify-center shrink-0 gap-0.5">
                            <span
                              className={`text-xs font-mono font-bold leading-none ${
                                rank <= 3 ? 'text-zinc-200' : 'text-zinc-500'
                              }`}
                            >
                              {rank}
                            </span>
                            <TrendIndicator trend={trend} />
                          </div>

                          <div className="relative w-10 h-10 rounded-full overflow-hidden bg-zinc-900 shrink-0 flex items-center justify-center border border-white/[0.10]">
                            {art.avatarUrl ? (
                              <img
                                src={art.avatarUrl}
                                alt={art.name}
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                                }}
                                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                              />
                            ) : (
                              <User className="w-4 h-4 text-zinc-600" />
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <p className="text-[12.5px] font-semibold text-white truncate leading-tight group-hover:text-white">
                              {art.name}
                            </p>
                            <p className="text-[11px] text-zinc-500 truncate leading-tight mt-0.5">
                              {formatFollowersRu(art.followers)}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </TiltCard3D>

                {/* COLUMN 4: АЛЬБОМЫ */}
                <TiltCard3D
                  maxTilt={4}
                  lift={2}
                  glowColor="rgba(255,255,255,0.07)"
                  borderGlowColor="rgba(255,255,255,0.28)"
                  className="rounded-[24px] bg-black/50 border border-white/[0.07] p-4 flex flex-col"
                >
                  <div className="flex items-center justify-between px-1.5 pb-3 mb-1 border-b border-white/[0.06]">
                    <span className="text-xs font-semibold text-zinc-400 tracking-wide">Альбомы</span>
                    <span className="text-[10px] font-mono text-zinc-600">TOP 10</span>
                  </div>

                  <div className="space-y-1">
                    {top10Albums.map((alb, idx) => {
                      const rank = idx + 1;
                      const trend = getRankTrend(alb.id, rank);
                      return (
                        <div
                          key={alb.id}
                          onClick={() => handleOpenSearchQuery(`${alb.artist} ${alb.title}`)}
                          className="group flex items-center gap-2.5 px-1.5 py-1.5 rounded-xl cursor-pointer hover:bg-white/[0.06] transition-colors"
                        >
                          <div className="w-5 flex flex-col items-center justify-center shrink-0 gap-0.5">
                            <span
                              className={`text-xs font-mono font-bold leading-none ${
                                rank <= 3 ? 'text-zinc-200' : 'text-zinc-500'
                              }`}
                            >
                              {rank}
                            </span>
                            <TrendIndicator trend={trend} />
                          </div>

                          <div className="relative w-10 h-10 rounded-lg overflow-hidden bg-zinc-900 shrink-0 flex items-center justify-center border border-white/[0.06]">
                            {alb.coverUrl ? (
                              <img
                                src={alb.coverUrl}
                                alt=""
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                                }}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Disc3 className="w-4 h-4 text-zinc-600" />
                            )}
                            <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                              <Play className="w-3.5 h-3.5 text-white fill-current ml-0.5" />
                            </div>
                          </div>

                          <div className="min-w-0 flex-1">
                            <p className="text-[12.5px] font-semibold text-white truncate leading-tight">
                              {alb.title}
                            </p>
                            <p className="text-[11px] text-zinc-400 truncate leading-tight mt-0.5">
                              {alb.artist}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </TiltCard3D>
              </div>

              {/* ==================== EXPANDABLE #11 - #50 TRACKS ==================== */}
              {extraTracks.length > 0 && (
                <div className="space-y-3">
                  <button
                    onClick={() => setShowAllTracks((v) => !v)}
                    className="w-full py-2.5 px-4 rounded-2xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.07] text-xs font-semibold text-zinc-300 hover:text-white flex items-center justify-center gap-2 transition-colors"
                  >
                    {showAllTracks ? (
                      <>
                        <ChevronUp className="w-4 h-4" />
                        Скрыть позиции #11–#{tracks.length}
                      </>
                    ) : (
                      <>
                        <ChevronDown className="w-4 h-4" />
                        Показать весь чарт треков (#11–#{tracks.length})
                      </>
                    )}
                  </button>

                  <AnimatePresence>
                    {showAllTracks && (
                      <motion.section
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.22 }}
                        className="rounded-[24px] bg-black/50 border border-white/[0.07] p-4 space-y-1"
                      >
                        {extraTracks.map((t, idx) => {
                          const rank = idx + 11;
                          const active = currentTrack?.id === t.id;
                          return (
                            <div
                              key={t.id}
                              onMouseEnter={() => t.sourceUrl && window.norzi?.prefetchStream(t.sourceUrl)}
                              onClick={() => handlePlayChartTrack(t)}
                              className={`group flex items-center gap-3 px-3 py-2 rounded-xl cursor-pointer transition-colors ${
                                active ? 'bg-white/[0.10]' : 'hover:bg-white/[0.05]'
                              }`}
                            >
                              <span
                                className={`w-7 text-center text-xs font-mono font-bold shrink-0 ${
                                  active ? 'text-white' : 'text-zinc-500'
                                }`}
                              >
                                {rank}
                              </span>

                              <div className="relative w-9 h-9 rounded-lg overflow-hidden bg-zinc-900 shrink-0 flex items-center justify-center">
                                {t.coverUrl ? (
                                  <img src={t.coverUrl} alt="" className="w-full h-full object-cover" />
                                ) : (
                                  <Music2 className="w-4 h-4 text-zinc-600" />
                                )}
                                <div
                                  className={`absolute inset-0 bg-black/50 flex items-center justify-center transition-opacity ${
                                    active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                                  }`}
                                >
                                  {active && isPlaying ? (
                                    <Pause className="w-3.5 h-3.5 text-white fill-current" />
                                  ) : (
                                    <Play className="w-3.5 h-3.5 text-white fill-current ml-0.5" />
                                  )}
                                </div>
                              </div>

                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-semibold text-white truncate">{t.title}</p>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openArtistProfile(t.artist.split(',')[0].trim());
                                  }}
                                  className="text-[11px] text-zinc-400 hover:text-white truncate text-left"
                                >
                                  {t.artist}
                                </button>
                              </div>

                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
                              >
                                <button
                                  onClick={() => toggleLike(t)}
                                  className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white"
                                  title="В любимые"
                                >
                                  <Heart className={`w-3.5 h-3.5 ${t.isLiked ? 'fill-white text-white' : ''}`} />
                                </button>
                                <button
                                  onClick={() => addToQueue(t)}
                                  className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white"
                                  title="В очередь"
                                >
                                  <ListPlus className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              <span className="text-[11px] font-mono text-zinc-500 w-10 text-right shrink-0">
                                {formatDuration(t.duration)}
                              </span>
                            </div>
                          );
                        })}
                      </motion.section>
                    )}
                  </AnimatePresence>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </div>
      </div>
    </div>
  );
};
