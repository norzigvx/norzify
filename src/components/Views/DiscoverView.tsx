import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Trophy,
  Crown,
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
  Headphones
} from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import { Track } from '../../types';
import { formatDuration, formatPlays, isTrackExplicit, formatReleaseDate } from '../../utils/format';

type ChartRegion = 'global' | 'ru';
type ChartPeriod = 'month' | 'year';

interface PodiumStyle {
  rank: 1 | 2 | 3;
  label: string;
  ringGradient: string;
  glow: string;
  badgeBg: string;
  badgeText: string;
  pedestalBg: string;
  pedestalBorder: string;
  pedestalHeight: string;
  coverSize: string;
  orderClass: string;
}

const PODIUM_STYLES: Record<1 | 2 | 3, PodiumStyle> = {
  1: {
    rank: 1,
    label: 'ТОП 1 · ЗОЛОТО',
    ringGradient: 'linear-gradient(135deg, #FEF08A 0%, #FACC15 40%, #D97706 100%)',
    glow: 'rgba(250, 204, 21, 0.38)',
    badgeBg: 'linear-gradient(135deg, #FDE047, #EAB308)',
    badgeText: '#1A1200',
    pedestalBg: 'linear-gradient(180deg, rgba(250, 204, 21, 0.22) 0%, rgba(217, 119, 6, 0.05) 100%)',
    pedestalBorder: 'rgba(250, 204, 21, 0.45)',
    pedestalHeight: 'h-16',
    coverSize: 'w-36 h-36 sm:w-44 sm:h-44',
    orderClass: 'order-1 sm:order-2 sm:-mt-6'
  },
  2: {
    rank: 2,
    label: 'ТОП 2 · СЕРЕБРО',
    ringGradient: 'linear-gradient(135deg, #FFFFFF 0%, #CBD5E1 45%, #64748B 100%)',
    glow: 'rgba(226, 232, 240, 0.28)',
    badgeBg: 'linear-gradient(135deg, #F8FAFC, #94A3B8)',
    badgeText: '#0F172A',
    pedestalBg: 'linear-gradient(180deg, rgba(226, 232, 240, 0.18) 0%, rgba(100, 116, 139, 0.04) 100%)',
    pedestalBorder: 'rgba(226, 232, 240, 0.35)',
    pedestalHeight: 'h-11',
    coverSize: 'w-32 h-32 sm:w-36 sm:h-36',
    orderClass: 'order-2 sm:order-1'
  },
  3: {
    rank: 3,
    label: 'ТОП 3 · БРОНЗА',
    ringGradient: 'linear-gradient(135deg, #FDBA74 0%, #EA580C 48%, #7C2D12 100%)',
    glow: 'rgba(234, 88, 12, 0.3)',
    badgeBg: 'linear-gradient(135deg, #FB923C, #C2410C)',
    badgeText: '#1C0A00',
    pedestalBg: 'linear-gradient(180deg, rgba(234, 88, 12, 0.2) 0%, rgba(124, 45, 18, 0.05) 100%)',
    pedestalBorder: 'rgba(251, 146, 60, 0.4)',
    pedestalHeight: 'h-8',
    coverSize: 'w-28 h-28 sm:w-32 sm:h-32',
    orderClass: 'order-3 sm:order-3'
  }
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
    setToast
  } = usePlayerStore();

  const [region, setRegion] = useState<ChartRegion>('global');
  const [period, setPeriod] = useState<ChartPeriod>('month');
  const [tracks, setTracks] = useState<Track[]>([]);
  const [trackOfTheDay, setTrackOfTheDay] = useState<Track | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadCharts = async (r: ChartRegion, p: ChartPeriod, force = false) => {
    if (!window.norzi?.getCharts) return;
    if (force) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await window.norzi.getCharts(r, p, force);
      const list: Track[] = res?.tracks || [];
      const tod: Track | null = res?.trackOfTheDay || list[0] || null;
      setTracks(list);
      setTrackOfTheDay(tod);
      // Auto-prefetch Track of the Day + Top 3 podium for instant playback
      const toWarm = [tod, ...list.slice(0, 3)].filter((t): t is Track => Boolean(t?.sourceUrl));
      const seenWarm = new Set<string>();
      for (const wt of toWarm) {
        if (wt.sourceUrl && !seenWarm.has(wt.sourceUrl)) {
          seenWarm.add(wt.sourceUrl);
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

  const top3 = tracks.slice(0, 3);
  const restTracks = tracks.slice(3, 50);

  return (
    <div className="h-full overflow-y-auto">
      <div className="px-6 sm:px-8 pt-6 pb-24 max-w-6xl mx-auto space-y-7">
        {/* Header + Region & Period Switchers */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.2em] text-zinc-400 mb-1.5">
              {region === 'ru' ? 'Яндекс Музыка · Чарты Россия' : 'Global · Чарты Мир'}
            </div>
            <h1 className="text-3xl font-druk tracking-tight text-white flex items-center gap-3">
              Обзор
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Region Switcher */}
            <div className="inline-flex p-1 rounded-2xl mono-surface">
              {[
                { id: 'global' as ChartRegion, label: 'Запад', icon: <Globe className="w-3.5 h-3.5" /> },
                { id: 'ru' as ChartRegion, label: 'Россия', icon: <Flame className="w-3.5 h-3.5" /> }
              ].map((item) => {
                const active = region === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setRegion(item.id)}
                    className={`relative px-4 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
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
                { id: 'month' as ChartPeriod, label: 'За месяц' },
                { id: 'year' as ChartPeriod, label: 'За год' }
              ].map((item) => {
                const active = period === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setPeriod(item.id)}
                    className={`relative px-4 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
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
            <p className="text-xs">Загружаем чарты ({region === 'ru' ? 'Россия' : 'Весь мир'})...</p>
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
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-8"
            >
              {/* ==================== ТРЕК ДНЯ (HERO CARD) ==================== */}
              {trackOfTheDay && (
                <motion.section
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                  className="relative overflow-hidden rounded-[28px] mono-surface p-6 sm:p-7"
                >
                  {trackOfTheDay.coverUrl && (
                    <img
                      src={trackOfTheDay.coverUrl}
                      alt=""
                      className="absolute inset-0 w-full h-full object-cover opacity-20 blur-3xl scale-125 pointer-events-none"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-r from-black/55 via-black/30 to-transparent pointer-events-none" />

                  <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center gap-6">
                    <motion.div
                      whileHover={{ scale: 1.04 }}
                      onClick={() => handlePlayChartTrack(trackOfTheDay)}
                      className="group relative w-32 h-32 sm:w-40 sm:h-40 rounded-2xl overflow-hidden border border-white/15 shadow-[0_20px_50px_rgba(0,0,0,0.65)] shrink-0 cursor-pointer bg-zinc-900 flex items-center justify-center"
                    >
                      {trackOfTheDay.coverUrl ? (
                        <img
                          src={trackOfTheDay.coverUrl}
                          alt={trackOfTheDay.title}
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      ) : (
                        <Music2 className="w-10 h-10 text-zinc-600" />
                      )}
                      <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                        <div className="w-12 h-12 rounded-full bg-white text-black flex items-center justify-center shadow-xl">
                          {currentTrack?.id === trackOfTheDay.id && isPlaying ? (
                            <Pause className="w-5 h-5 fill-current" />
                          ) : (
                            <Play className="w-5 h-5 fill-current ml-0.5" />
                          )}
                        </div>
                      </div>
                    </motion.div>

                    <div className="min-w-0 flex-1 space-y-2.5">
                      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white text-black text-[10px] font-bold tracking-wider uppercase">
                        Трек дня · {region === 'ru' ? 'Россия' : 'Запад'}
                      </div>
                      <h2 className="text-2xl sm:text-3xl font-druk text-white leading-tight truncate">
                        {trackOfTheDay.title}
                      </h2>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-300">
                        <button
                          onClick={() => openArtistProfile(trackOfTheDay.artist)}
                          className="font-semibold hover:text-white hover:underline transition-colors"
                        >
                          {trackOfTheDay.artist}
                        </button>
                        {trackOfTheDay.playbackCount ? (
                          <span className="text-zinc-400 inline-flex items-center gap-1 font-mono text-[11px]">
                            · <Headphones className="w-3 h-3" /> {formatPlays(trackOfTheDay.playbackCount)}
                          </span>
                        ) : null}
                        {formatReleaseDate(trackOfTheDay.releaseDate) && (
                          <span className="text-zinc-400 font-mono text-[11px]">
                            · {formatReleaseDate(trackOfTheDay.releaseDate)}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 pt-2">
                        <motion.button
                          whileHover={{ scale: 1.03 }}
                          whileTap={{ scale: 0.96 }}
                          onClick={() => handlePlayChartTrack(trackOfTheDay)}
                          className="px-5 py-2.5 rounded-xl bg-white text-black text-xs font-bold flex items-center gap-2 hover:bg-zinc-200 transition-colors shadow-lg"
                        >
                          {currentTrack?.id === trackOfTheDay.id && isPlaying ? (
                            <>
                              <Pause className="w-4 h-4 fill-current" />
                              Пауза
                            </>
                          ) : (
                            <>
                              <Play className="w-4 h-4 fill-current" />
                              Слушать трек дня
                            </>
                          )}
                        </motion.button>

                        <button
                          onClick={() => toggleLike(trackOfTheDay)}
                          className="p-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/10 text-white transition-colors"
                          title="В My Likes"
                        >
                          <Heart className={`w-4 h-4 ${trackOfTheDay.isLiked ? 'fill-white' : ''}`} />
                        </button>

                        <button
                          onClick={() => addToQueue(trackOfTheDay)}
                          className="p-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/10 text-zinc-200 hover:text-white transition-colors"
                          title="Добавить в очередь"
                        >
                          <ListPlus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </motion.section>
              )}

              {/* ==================== ПОДИУМ ТОП 3 (ЗОЛОТО / СЕРЕБРО / БРОНЗА) ==================== */}
              {top3.length >= 3 && (
                <section className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-druk text-white flex items-center gap-2">
                      <Trophy className="w-4 h-4 text-amber-400" />
                      Подиум · Чарты {period === 'month' ? 'за месяц' : 'за год'} ({region === 'ru' ? 'Россия' : 'Весь мир'})
                    </h2>
                    <button
                      onClick={() => playTrack(tracks[0], tracks)}
                      className="px-3.5 py-1.5 rounded-xl mono-surface hover:bg-white/[0.08] text-xs font-semibold text-white flex items-center gap-1.5 transition-colors"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      Слушать весь чарт
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-5 items-end pt-4 sm:pt-7">
                    {[top3[0], top3[1], top3[2]].map((track, idx) => {
                      const rank = (idx + 1) as 1 | 2 | 3;
                      const st = PODIUM_STYLES[rank];
                      const active = currentTrack?.id === track.id;

                      return (
                        <motion.div
                          key={track.id}
                          initial={{ opacity: 0, y: 28, scale: 0.94 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          transition={{
                            delay: rank === 1 ? 0.08 : rank === 2 ? 0.16 : 0.24,
                            type: 'spring',
                            stiffness: 280,
                            damping: 24
                          }}
                          whileHover={{ y: -6 }}
                          className={`group relative flex flex-col items-center ${st.orderClass}`}
                        >
                          {/* Crown for #1 Gold */}
                          {rank === 1 && (
                            <motion.div
                              animate={{ y: [0, -4, 0] }}
                              transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
                              className="mb-2 flex items-center justify-center"
                            >
                              <Crown className="w-7 h-7 text-amber-300 drop-shadow-[0_0_16px_rgba(250,204,21,0.8)]" />
                            </motion.div>
                          )}

                          {/* Podium Card */}
                          <div
                            onClick={() => handlePlayChartTrack(track)}
                            style={{
                              boxShadow: `0 22px 55px rgba(0,0,0,0.55), 0 0 38px ${st.glow}`
                            }}
                            className="relative w-full rounded-[26px] mono-surface p-4 sm:p-5 flex flex-col items-center text-center cursor-pointer overflow-hidden"
                          >
                            {/* Subtle medal radial glow */}
                            <div
                              style={{
                                background: `radial-gradient(circle at 50% 25%, ${st.glow} 0%, transparent 70%)`
                              }}
                              className="absolute inset-0 pointer-events-none"
                            />

                            {/* Rank Pill */}
                            <span
                              style={{ background: st.badgeBg, color: st.badgeText }}
                              className="relative z-10 px-3 py-0.5 rounded-full text-[10px] font-mono font-extrabold tracking-wider mb-3 shadow-md"
                            >
                              {st.label}
                            </span>

                            {/* Metallic Framed Cover */}
                            <div
                              style={{ background: st.ringGradient }}
                              className={`relative z-10 ${st.coverSize} rounded-2xl p-[3px] shadow-2xl transition-transform duration-300 group-hover:scale-[1.03]`}
                            >
                              <div className="relative w-full h-full rounded-[13px] overflow-hidden bg-zinc-950 flex items-center justify-center">
                                {track.coverUrl ? (
                                  <img
                                    src={track.coverUrl}
                                    alt={track.title}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <Music2 className="w-10 h-10 text-zinc-600" />
                                )}
                                <div
                                  className={`absolute inset-0 bg-black/45 flex items-center justify-center transition-opacity ${
                                    active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                                  }`}
                                >
                                  <div className="w-11 h-11 rounded-full bg-white text-black flex items-center justify-center shadow-xl">
                                    {active && isPlaying ? (
                                      <Pause className="w-5 h-5 fill-current" />
                                    ) : (
                                      <Play className="w-5 h-5 fill-current ml-0.5" />
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* Track Info */}
                            <div className="relative z-10 w-full mt-3.5 space-y-1">
                              <p className="text-sm font-druk text-white truncate">{track.title}</p>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openArtistProfile(track.artist);
                                }}
                                className="text-xs text-zinc-400 hover:text-white hover:underline truncate max-w-full block mx-auto transition-colors"
                              >
                                {track.artist}
                              </button>
                              {track.playbackCount ? (
                                <p className="text-[10px] font-mono text-zinc-500">
                                  {formatPlays(track.playbackCount)} просл.
                                  {formatReleaseDate(track.releaseDate) ? ` · ${formatReleaseDate(track.releaseDate)}` : ''}
                                </p>
                              ) : null}
                            </div>
                          </div>

                          {/* Metallic Pedestal Base */}
                          <div
                            style={{
                              background: st.pedestalBg,
                              borderColor: st.pedestalBorder
                            }}
                            className={`w-[88%] ${st.pedestalHeight} -mt-1 rounded-b-2xl border-x border-b flex items-center justify-center backdrop-blur-md`}
                          >
                            <span className="font-druk text-lg text-white/80 tracking-widest">#{rank}</span>
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* ==================== ОСТАЛЬНОЙ ТОП 50 (#4 — #50) ==================== */}
              {restTracks.length > 0 && (
                <section className="rounded-3xl mono-surface p-4 sm:p-5 space-y-2">
                  <div className="flex items-center justify-between px-3 pb-2 border-b border-white/[0.08] text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                    <span>Позиция · Трек</span>
                    <span className="hidden sm:inline">Прослушивания · Время</span>
                  </div>

                  <div className="space-y-1">
                    {restTracks.map((t, idx) => {
                      const rank = idx + 4;
                      const active = currentTrack?.id === t.id;
                      return (
                        <motion.div
                          key={t.id}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: Math.min(idx * 0.015, 0.35), duration: 0.22 }}
                          onMouseEnter={() => t.sourceUrl && window.norzi?.prefetchStream(t.sourceUrl)}
                          onClick={() => handlePlayChartTrack(t)}
                          className={`track-row-item group flex items-center gap-3 px-3 py-2 rounded-2xl cursor-pointer transition-colors ${
                            active ? 'bg-white/[0.10]' : 'hover:bg-white/[0.05]'
                          }`}
                        >
                          <span
                            className={`w-7 text-center text-xs font-mono font-bold shrink-0 ${
                              active ? 'text-white' : 'text-zinc-500 group-hover:text-zinc-300'
                            }`}
                          >
                            {rank}
                          </span>

                          <div className="relative w-10 h-10 rounded-xl overflow-hidden bg-white/5 shrink-0 flex items-center justify-center">
                            {t.coverUrl ? (
                              <img src={t.coverUrl} alt="" className="w-full h-full object-cover" />
                            ) : (
                              <Music2 className="w-4 h-4 text-zinc-500" />
                            )}
                            <div
                              className={`absolute inset-0 bg-black/50 flex items-center justify-center transition-opacity ${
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
                            <div className="flex items-center gap-1.5">
                              <p className="text-xs font-semibold text-white truncate">{t.title}</p>
                              {isTrackExplicit(t) && (
                                <span className="px-1 py-0.5 rounded text-[9px] font-mono font-bold bg-red-500/15 text-red-400 border border-red-500/35 shrink-0 leading-none">
                                  18+
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 min-w-0">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openArtistProfile(t.artist);
                                }}
                                className="text-[11px] text-zinc-400 hover:text-white hover:underline truncate text-left"
                              >
                                {t.artist}
                              </button>
                              {formatReleaseDate(t.releaseDate) && (
                                <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                                  · {formatReleaseDate(t.releaseDate)}
                                </span>
                              )}
                            </div>
                          </div>

                          {t.playbackCount ? (
                            <span className="hidden md:inline-flex items-center gap-1 text-[11px] font-mono text-zinc-500 mr-2">
                              <Headphones className="w-3 h-3" />
                              {formatPlays(t.playbackCount)}
                            </span>
                          ) : null}

                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <button
                              onClick={() => toggleLike(t)}
                              className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white"
                              title="В My Likes"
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
                        </motion.div>
                      );
                    })}
                  </div>
                </section>
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </div>
    </div>
  );
};
