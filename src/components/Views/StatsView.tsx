import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Clock,
  Disc3,
  Play,
  Music2,
  RefreshCw,
  Download,
  Upload,
  UserCheck,
  Headphones,
  X,
  Search,
  History,
  Flame,
  CalendarDays,
  Layers,
  Activity
} from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import { syncCloudStatsWithLocal } from '../../services/cloudService';
import { Track } from '../../types';
import { TasteConstellation3D } from '../TasteConstellation3D';

function formatListeningTime(seconds: number): { value: string; unit: string; sub: string } {
  if (seconds < 60) return { value: `${Math.round(seconds)}`, unit: 'сек', sub: 'Время в плеере' };
  const mins = Math.floor(seconds / 60);
  if (mins < 60) return { value: `${mins}`, unit: 'мин', sub: `${(seconds / 3600).toFixed(2)} ч всего` };
  const hours = seconds / 3600;
  return { value: hours.toFixed(1), unit: 'ч', sub: `${mins} минут прослушивания` };
}

function formatHistoryTime(ts: number): string {
  if (!ts) return '';
  const diff = Math.max(0, Date.now() - ts);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Только что';
  if (mins < 60) return `${mins} мин назад`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} ч назад`;
  try {
    return new Intl.DateTimeFormat('ru-RU', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

function formatTrackDur(sec: number): string {
  if (!sec || !isFinite(sec)) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function getChronotypeLabel(hour: number): string {
  if (hour >= 0 && hour < 6) return 'Ночной слушатель';
  if (hour >= 6 && hour < 12) return 'Утренний старт';
  if (hour >= 12 && hour < 18) return 'Дневной ритм';
  return 'Вечерний вайб';
}

function toRgba(color: string, alpha: number): string {
  const a = Math.max(0, Math.min(1, alpha));
  const c = (color || '#8B5CF6').trim();
  const rgb = c.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgb) return `rgba(${rgb[1]}, ${rgb[2]}, ${rgb[3]}, ${a})`;
  const hex = c.replace('#', '');
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }
  return `rgba(139, 92, 246, ${a})`;
}

export const StatsView: React.FC = () => {
  const {
    stats,
    user,
    settings,
    recentTracks,
    coverBloomColor,
    refreshStats,
    playTrack,
    openArtistProfile,
    openAuthModal,
    setToast
  } = usePlayerStore();
  const [syncing, setSyncing] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyItems, setHistoryItems] = useState<Array<{ track: Track; playedAt: number }>>([]);
  const [historyQuery, setHistoryQuery] = useState('');
  const [historyLoading, setHistoryLoading] = useState(false);

  useEffect(() => {
    refreshStats();
  }, [user?.id]);

  const openHistory = async () => {
    setHistoryOpen(true);
    setHistoryQuery('');
    setHistoryLoading(true);
    try {
      if (window.norzi?.getHistoryWithTimestamps) {
        const list = await window.norzi.getHistoryWithTimestamps(150);
        if (Array.isArray(list) && list.length > 0) {
          setHistoryItems(list);
          return;
        }
      }
      setHistoryItems(
        recentTracks.map((t) => ({ track: t, playedAt: t.lastPlayedAt || t.addedAt || Date.now() }))
      );
    } catch {
      setHistoryItems(
        recentTracks.map((t) => ({ track: t, playedAt: t.lastPlayedAt || t.addedAt || Date.now() }))
      );
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleSync = async () => {
    if (!window.norzi || syncing) return;
    if (!user) {
      openAuthModal('login');
      return;
    }
    setSyncing(true);
    try {
      const cloudOk = await syncCloudStatsWithLocal();
      await window.norzi.syncAccountStats().catch(() => {});
      await refreshStats();
      setToast(
        cloudOk
          ? `Облачная статистика синхронизирована (@${user.username})`
          : `Статистика синхронизирована с @${user.username}`
      );
    } finally {
      setSyncing(false);
    }
  };

  const handleExport = async () => {
    if (!window.norzi) return;
    const ok = await window.norzi.exportStatsBundle();
    if (ok) setToast('Файл синхронизации .norzify сохранён');
  };

  const handleImport = async () => {
    if (!window.norzi) return;
    try {
      const merged = await window.norzi.importStatsBundle();
      if (merged) {
        await refreshStats();
        setToast('Статистика успешно импортирована и объединена');
      }
    } catch (err: any) {
      setToast(err?.message || 'Ошибка импорта файла синхронизации');
    }
  };

  const accent =
    (coverBloomColor && coverBloomColor.toLowerCase() !== '#ffffff' ? coverBloomColor : null) ||
    (user?.accentColor && user.accentColor.toLowerCase() !== '#ffffff' ? user.accentColor : null) ||
    '#8B5CF6';
  const panelBloomStyle = {
    borderColor: toRgba(accent, 0.2),
    boxShadow: `0 16px 42px rgba(0,0,0,0.22), 0 0 26px ${toRgba(accent, 0.12)}`
  };
  const timeFormatted = formatListeningTime(stats.totalSeconds);
  const topTracks = stats.topTracks && stats.topTracks.length > 0
    ? stats.topTracks
    : stats.favoriteTrack
      ? [stats.favoriteTrack]
      : [];
  const mostPlayedTrack = topTracks[0] || stats.favoriteTrack || null;
  const maxTrackPlays = mostPlayedTrack ? Math.max(1, mostPlayedTrack.playCount || 1) : 1;

  const hourly = stats.hourlyPlays && stats.hourlyPlays.length === 24 ? stats.hourlyPlays : new Array(24).fill(0);
  const maxHourly = Math.max(1, ...hourly);
  const peakHour = stats.peakHour ?? 21;

  const daily =
    stats.dailyPlays && stats.dailyPlays.length === 7
      ? stats.dailyPlays
      : [
          { label: 'Пн', count: 0 },
          { label: 'Вт', count: 0 },
          { label: 'Ср', count: 0 },
          { label: 'Чт', count: 0 },
          { label: 'Пт', count: 0 },
          { label: 'Сб', count: 0 },
          { label: 'Сег', count: 0 }
        ];
  const maxDaily = Math.max(1, ...daily.map((d) => d.count));

  const recentCovers = Array.from(
    new Set(
      [
        mostPlayedTrack?.coverUrl,
        ...topTracks.map((t) => t.coverUrl),
        ...recentTracks.map((t) => t.coverUrl)
      ].filter((u): u is string => Boolean(u))
    )
  ).slice(0, 4);

  return (
    <div className="relative h-full overflow-y-auto px-7 sm:px-8 py-6 pb-14">
      {/* Ambient Bloom Orbs */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div
          style={{ background: `radial-gradient(circle, ${toRgba(accent, 0.34)} 0%, transparent 70%)` }}
          className="absolute -top-28 left-1/4 w-[520px] h-[320px] rounded-full blur-[130px] opacity-40"
        />
        <div
          style={{ background: `radial-gradient(circle, ${toRgba(accent, 0.24)} 0%, transparent 70%)` }}
          className="absolute bottom-[-80px] right-1/6 w-[440px] h-[280px] rounded-full blur-[140px] opacity-35"
        />
      </div>

      <div className="relative z-10 max-w-6xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-widest text-zinc-400 mb-1">
              {user ? `Аккаунт @${user.username} · умный подсчёт` : 'Гостевая статистика · умный подсчёт'}
            </div>
            <h1 className="text-3xl font-druk tracking-tight text-white">Статистика</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleSync}
              disabled={syncing}
              className="px-4 py-2 rounded-xl bg-white text-black hover:bg-zinc-200 text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-lg"
            >
              {user ? (
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              ) : (
                <UserCheck className="w-3.5 h-3.5" />
              )}
              <span>{user ? 'Синхронизировать' : 'Войти для привязки'}</span>
            </button>
            <button
              onClick={handleExport}
              className="px-3.5 py-2 rounded-xl mono-surface hover:bg-white/[0.10] text-xs font-medium text-zinc-200 flex items-center gap-1.5 transition-colors"
              title="Сохранить статистику в файл .norzify"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Экспорт</span>
            </button>
            <button
              onClick={handleImport}
              className="px-3.5 py-2 rounded-xl mono-surface hover:bg-white/[0.10] text-xs font-medium text-zinc-200 flex items-center gap-1.5 transition-colors"
              title="Загрузить и объединить статистику из файла .norzify"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Импорт</span>
            </button>
          </div>
        </div>

        {/* ==================== TOP 3 KPI GLASS CARDS ==================== */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Card 1: Listening Time + Active History Button */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            style={panelBloomStyle}
            className="relative rounded-[28px] mono-surface border p-6 overflow-hidden flex flex-col justify-between gap-5"
          >
            <div
              style={{
                background: `linear-gradient(135deg, ${toRgba(accent, 0.14)} 0%, transparent 58%), radial-gradient(circle at 92% 10%, ${toRgba(accent, 0.24)} 0%, transparent 55%)`
              }}
              className="absolute inset-0 pointer-events-none"
            />
            <div className="relative z-10 flex items-center justify-between">
              <span
                style={{ fontFamily: "'Montserrat', sans-serif" }}
                className="text-xs font-semibold uppercase tracking-wider text-zinc-400"
              >
                Время в музыке
              </span>
              <motion.button
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.94 }}
                onClick={openHistory}
                title="Открыть историю прослушиваний"
                style={
                  settings.theme === 'oled'
                    ? {
                        backgroundColor: 'rgba(255,255,255,0.10)',
                        color: '#FFFFFF',
                        borderColor: 'rgba(255,255,255,0.24)'
                      }
                    : {
                        backgroundColor: toRgba(accent, 0.14),
                        color: accent,
                        borderColor: toRgba(accent, 0.28)
                      }
                }
                className="w-9 h-9 rounded-xl border flex items-center justify-center hover:brightness-125 transition-all cursor-pointer shadow-md"
              >
                <Clock className="w-4 h-4" />
              </motion.button>
            </div>
            <div className="relative z-10">
              <div className="flex items-baseline gap-2">
                <span
                  style={{ textShadow: `0 0 28px ${toRgba(accent, 0.28)}` }}
                  className="text-4xl sm:text-5xl font-druk text-white leading-none"
                >
                  {timeFormatted.value}
                </span>
                <span style={{ color: accent }} className="text-lg font-druk uppercase">
                  {timeFormatted.unit}
                </span>
              </div>
              <div className="text-xs text-zinc-400 mt-2">{timeFormatted.sub}</div>
            </div>
          </motion.div>

          {/* Card 2: Total Plays with Cover Stack */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            style={panelBloomStyle}
            className="relative rounded-[28px] mono-surface border p-6 overflow-hidden flex flex-col justify-between gap-4"
          >
            <div
              style={{
                background: `linear-gradient(135deg, ${toRgba(accent, 0.12)} 0%, transparent 58%), radial-gradient(circle at 90% 15%, ${toRgba(accent, 0.22)} 0%, transparent 58%)`
              }}
              className="absolute inset-0 pointer-events-none"
            />
            <div className="relative z-10 flex items-center justify-between">
              <span
                style={{ fontFamily: "'Montserrat', sans-serif" }}
                className="text-xs font-semibold uppercase tracking-wider text-zinc-400"
              >
                Прослушиваний
              </span>
              <div
                style={{ backgroundColor: toRgba(accent, 0.14), color: accent, borderColor: toRgba(accent, 0.28) }}
                className="w-9 h-9 rounded-xl border flex items-center justify-center"
              >
                <Headphones className="w-4 h-4" />
              </div>
            </div>
            <div className="relative z-10 flex items-end justify-between gap-3">
              <div>
                <div
                  style={{ textShadow: `0 0 28px ${toRgba(accent, 0.28)}` }}
                  className="text-4xl sm:text-5xl font-druk text-white leading-none"
                >
                  {stats.totalPlays}
                </div>
                <div className="text-xs text-zinc-400 mt-2">Засчитанных прослушиваний</div>
              </div>
              {recentCovers.length > 0 && (
                <div className="flex items-center -space-x-2 shrink-0">
                  {recentCovers.map((src, i) => (
                    <div
                      key={`st-c-${i}`}
                      className="w-8 h-8 rounded-lg overflow-hidden border border-white/20 shadow-md bg-zinc-900"
                    >
                      <img src={src} alt="" className="w-full h-full object-cover" />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>

          {/* Card 3: Most Played Track (renamed from Favorite Track!) */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            style={panelBloomStyle}
            className="relative rounded-[28px] mono-surface border p-6 overflow-hidden flex flex-col justify-between gap-4"
          >
            {mostPlayedTrack?.coverUrl && (
              <img
                src={mostPlayedTrack.coverUrl}
                alt=""
                className="absolute inset-0 w-full h-full object-cover opacity-20 blur-2xl scale-125 pointer-events-none"
              />
            )}
            <div
              style={{ background: `radial-gradient(circle at 85% 15%, ${toRgba(accent, 0.24)} 0%, transparent 62%)` }}
              className="absolute inset-0 pointer-events-none"
            />
            <div className="relative z-10 flex items-center justify-between">
              <span
                style={{ fontFamily: "'Montserrat', sans-serif" }}
                className="text-xs font-semibold uppercase tracking-wider text-zinc-300"
              >
                Самый прослушиваемый трек
              </span>
              <Disc3 className="w-4 h-4" style={{ color: accent }} />
            </div>

            {mostPlayedTrack ? (
              <button
                onClick={() => playTrack(mostPlayedTrack, topTracks)}
                className="relative z-10 group flex items-center gap-3.5 text-left p-2 -mx-2 rounded-2xl hover:bg-white/[0.08] transition-colors"
              >
                <div className="relative w-14 h-14 rounded-xl overflow-hidden bg-zinc-900 border border-white/15 shrink-0 flex items-center justify-center shadow-lg">
                  {mostPlayedTrack.coverUrl ? (
                    <img
                      src={mostPlayedTrack.coverUrl}
                      alt={mostPlayedTrack.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <Music2 className="w-5 h-5 text-zinc-500" />
                  )}
                  <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                    <Play className="w-4 h-4 fill-white text-white ml-0.5" />
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-white truncate">{mostPlayedTrack.title}</div>
                  <div className="text-xs text-zinc-300 truncate">{mostPlayedTrack.artist}</div>
                  <div className="text-[11px] font-mono text-zinc-400 mt-0.5">
                    {mostPlayedTrack.playCount} просл.
                  </div>
                </div>
              </button>
            ) : (
              <div className="relative z-10 text-xs text-zinc-400">Послушайте треки (от 15 сек), чтобы появилась статистика</div>
            )}
          </motion.div>
        </div>

        {/* ==================== 4 EXTRA ANALYTICS MINI-CARDS ==================== */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div
            style={panelBloomStyle}
            className="relative rounded-2xl mono-surface border p-4 overflow-hidden flex items-center justify-between gap-3"
          >
            <div
              style={{ background: `radial-gradient(circle at 90% 15%, ${toRgba(accent, 0.2)} 0%, transparent 65%)` }}
              className="pointer-events-none absolute inset-0"
            />
            <div className="relative z-10">
              <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold">Серия дней</div>
              <div className="text-2xl font-druk text-white mt-1">{stats.streakDays ?? 0}</div>
              <div className="text-[11px] text-zinc-500 mt-0.5">дней подряд</div>
            </div>
            <div
              style={{ backgroundColor: toRgba(accent, 0.14), color: accent }}
              className="relative z-10 w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
            >
              <Flame className="w-4 h-4" />
            </div>
          </div>

          <div
            style={panelBloomStyle}
            className="relative rounded-2xl mono-surface border p-4 overflow-hidden flex items-center justify-between gap-3"
          >
            <div
              style={{ background: `radial-gradient(circle at 90% 15%, ${toRgba(accent, 0.2)} 0%, transparent 65%)` }}
              className="pointer-events-none absolute inset-0"
            />
            <div className="relative z-10">
              <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold">За сегодня</div>
              <div className="text-2xl font-druk text-white mt-1">{stats.playsToday ?? 0}</div>
              <div className="text-[11px] text-zinc-500 mt-0.5">за 7 дн: {stats.playsThisWeek ?? 0}</div>
            </div>
            <div
              style={{ backgroundColor: toRgba(accent, 0.14), color: accent }}
              className="relative z-10 w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
            >
              <CalendarDays className="w-4 h-4" />
            </div>
          </div>

          <div
            style={panelBloomStyle}
            className="relative rounded-2xl mono-surface border p-4 overflow-hidden flex items-center justify-between gap-3"
          >
            <div
              style={{ background: `radial-gradient(circle at 90% 15%, ${toRgba(accent, 0.2)} 0%, transparent 65%)` }}
              className="pointer-events-none absolute inset-0"
            />
            <div className="relative z-10">
              <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold">Уникальных</div>
              <div className="text-2xl font-druk text-white mt-1">{stats.uniqueTracks ?? topTracks.length}</div>
              <div className="text-[11px] text-zinc-500 mt-0.5">{stats.uniqueArtists ?? stats.topArtists.length} артистов</div>
            </div>
            <div
              style={{ backgroundColor: toRgba(accent, 0.14), color: accent }}
              className="relative z-10 w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
            >
              <Layers className="w-4 h-4" />
            </div>
          </div>

          <div
            style={panelBloomStyle}
            className="relative rounded-2xl mono-surface border p-4 overflow-hidden flex items-center justify-between gap-3"
          >
            <div
              style={{ background: `radial-gradient(circle at 90% 15%, ${toRgba(accent, 0.2)} 0%, transparent 65%)` }}
              className="pointer-events-none absolute inset-0"
            />
            <div className="relative z-10 min-w-0">
              <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold">Пик активности</div>
              <div className="text-2xl font-druk text-white mt-1">
                {String(peakHour).padStart(2, '0')}:00
              </div>
              <div className="text-[11px] text-zinc-400 mt-0.5 truncate">{getChronotypeLabel(peakHour)}</div>
            </div>
            <div
              style={{ backgroundColor: toRgba(accent, 0.14), color: accent }}
              className="relative z-10 w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
            >
              <Activity className="w-4 h-4" />
            </div>
          </div>
        </div>

        {/* ==================== 24H ACTIVITY + 7-DAY RHYTHM CHARTS ==================== */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* 24-Hour Listening Activity */}
          <section
            style={panelBloomStyle}
            className="relative lg:col-span-7 rounded-[26px] mono-surface border p-5 overflow-hidden space-y-4"
          >
            <div
              style={{ background: `radial-gradient(circle at 88% 10%, ${toRgba(accent, 0.16)} 0%, transparent 62%)` }}
              className="pointer-events-none absolute inset-0"
            />
            <div className="relative z-10 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold font-display text-white">Активность по часам суток</h2>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  {getChronotypeLabel(peakHour)} · пик в {String(peakHour).padStart(2, '0')}:00
                </p>
              </div>
              <span className="text-[10px] font-mono text-zinc-500">00:00 — 23:00</span>
            </div>
            <div className="relative z-10 h-28 flex items-end gap-1 pt-2">
              {hourly.map((val, h) => {
                const pct = Math.max(6, Math.round((val / maxHourly) * 100));
                const isPeak = h === peakHour && val > 0;
                return (
                  <div
                    key={h}
                    title={`${String(h).padStart(2, '0')}:00 — ${val} просл.`}
                    className="flex-1 h-full flex flex-col justify-end items-center group"
                  >
                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: `${pct}%` }}
                      transition={{ duration: 0.45, delay: h * 0.015 }}
                      style={{
                        background: isPeak
                          ? `linear-gradient(to top, ${accent}, #ffffff)`
                          : val > 0
                            ? `linear-gradient(to top, ${toRgba(accent, 0.42)}, ${toRgba(accent, 0.85)})`
                            : 'rgba(255,255,255,0.08)',
                        boxShadow: isPeak ? `0 0 14px ${toRgba(accent, 0.55)}` : undefined
                      }}
                      className="w-full rounded-t-md transition-opacity group-hover:opacity-100"
                    />
                  </div>
                );
              })}
            </div>
            <div className="relative z-10 flex justify-between text-[10px] font-mono text-zinc-500">
              <span>00:00</span>
              <span>06:00</span>
              <span>12:00</span>
              <span>18:00</span>
              <span>23:00</span>
            </div>
          </section>

          {/* 7-Day Rhythm */}
          <section
            style={panelBloomStyle}
            className="relative lg:col-span-5 rounded-[26px] mono-surface border p-5 overflow-hidden space-y-4"
          >
            <div
              style={{ background: `radial-gradient(circle at 88% 10%, ${toRgba(accent, 0.16)} 0%, transparent 62%)` }}
              className="pointer-events-none absolute inset-0"
            />
            <div className="relative z-10 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold font-display text-white">Ритм недели</h2>
                <p className="text-[11px] text-zinc-400 mt-0.5">Последние 7 дней</p>
              </div>
              <span className="text-xs font-mono text-zinc-300">{stats.playsThisWeek ?? 0} трек.</span>
            </div>
            <div className="relative z-10 h-28 flex items-end gap-2.5 pt-2">
              {daily.map((d, idx) => {
                const pct = Math.max(8, Math.round((d.count / maxDaily) * 100));
                const isToday = idx === daily.length - 1;
                return (
                  <div key={`${d.label}_${idx}`} className="flex-1 h-full flex flex-col justify-end items-center gap-1.5">
                    <span className="text-[10px] font-mono text-zinc-400">{d.count > 0 ? d.count : ''}</span>
                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: `${pct}%` }}
                      transition={{ duration: 0.5, delay: idx * 0.04 }}
                      style={{
                        background: isToday
                          ? `linear-gradient(to top, ${accent}, #ffffff)`
                          : d.count > 0
                            ? `linear-gradient(to top, ${toRgba(accent, 0.36)}, ${toRgba(accent, 0.78)})`
                            : 'rgba(255,255,255,0.08)'
                      }}
                      className="w-full rounded-t-lg"
                    />
                  </div>
                );
              })}
            </div>
            <div className="relative z-10 flex justify-between gap-2.5 text-[10px] font-medium text-zinc-400">
              {daily.map((d, idx) => (
                <span key={`lbl_${idx}`} className="flex-1 text-center">
                  {d.label}
                </span>
              ))}
            </div>
          </section>
        </div>

        {/* ==================== INTERACTIVE 3D TASTE CONSTELLATION ==================== */}
        <TasteConstellation3D
          artists={stats.topArtists || []}
          accentColor={accent}
          onSelectArtist={(artist) => openArtistProfile(artist)}
        />

        {/* ==================== MOST PLAYED TRACKS (REPLACES TOP ARTISTS!) ==================== */}
        <section
          style={panelBloomStyle}
          className="relative rounded-[28px] mono-surface border p-6 overflow-hidden space-y-4"
        >
          <div
            style={{ background: `radial-gradient(circle at 92% 6%, ${toRgba(accent, 0.16)} 0%, transparent 55%)` }}
            className="pointer-events-none absolute inset-0"
          />
          <div className="relative z-10 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-druk text-white">Самые прослушиваемые треки</h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Топ-{topTracks.length} треков по количеству реальных прослушиваний
              </p>
            </div>
            {topTracks.length > 0 && (
              <button
                onClick={() => playTrack(topTracks[0], topTracks)}
                style={{ backgroundColor: accent }}
                className="px-4 py-2 rounded-full text-black text-xs font-bold flex items-center gap-1.5 hover:brightness-110 transition-all shadow-lg"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Включить топ</span>
              </button>
            )}
          </div>

          {topTracks.length === 0 ? (
            <div className="relative z-10 py-12 text-center text-xs text-zinc-500">
              Послушайте несколько треков дольше 15 секунд — здесь появится ваш топ самых прослушиваемых треков.
            </div>
          ) : (
            <div className="relative z-10 space-y-2">
              {topTracks.map((track, idx) => {
                const rank = idx + 1;
                const pct = Math.max(8, Math.round(((track.playCount || 1) / maxTrackPlays) * 100));
                return (
                  <button
                    key={`${track.id}_${idx}`}
                    onClick={() => playTrack(track, topTracks)}
                    className="w-full group p-2.5 rounded-2xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.06] hover:border-white/[0.14] transition-all flex items-center gap-3.5 text-left"
                  >
                    <span
                      style={rank <= 3 ? { color: accent } : undefined}
                      className="font-druk text-xs text-zinc-500 w-6 text-center shrink-0"
                    >
                      {rank}
                    </span>
                    <div className="relative w-12 h-12 rounded-xl overflow-hidden bg-zinc-950 border border-white/12 shrink-0 flex items-center justify-center">
                      {track.coverUrl ? (
                        <img
                          src={track.coverUrl}
                          alt={track.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <Music2 className="w-4 h-4 text-zinc-600" />
                      )}
                      <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                        <Play className="w-4 h-4 fill-white text-white ml-0.5" />
                      </div>
                    </div>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0 truncate">
                          <span className="font-semibold text-white">{track.title}</span>
                          <span className="text-zinc-400"> · {track.artist}</span>
                        </div>
                        <span className="font-mono text-zinc-300 shrink-0">
                          {track.playCount} просл.
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-white/[0.07] overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${pct}%` }}
                          transition={{ duration: 0.55, delay: idx * 0.03 }}
                          style={{
                            background: `linear-gradient(90deg, ${accent}, #ffffff)`
                          }}
                          className="h-full rounded-full"
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* ==================== LISTENING HISTORY MODAL ==================== */}
      <AnimatePresence>
        {historyOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setHistoryOpen(false)}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4 sm:p-6"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ type: 'spring', stiffness: 320, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              style={{
                borderColor: settings.theme === 'oled' ? 'rgba(255,255,255,0.16)' : toRgba(accent, 0.24),
                boxShadow: `0 28px 90px rgba(0,0,0,0.65), 0 0 50px ${toRgba(accent, 0.14)}`
              }}
              className="relative w-full max-w-2xl max-h-[82vh] rounded-[28px] mono-surface border overflow-hidden flex flex-col"
            >
              <div
                style={{
                  background: `radial-gradient(ellipse 80% 60% at 50% 0%, ${
                    settings.theme === 'oled' ? 'rgba(255,255,255,0.12)' : toRgba(accent, 0.2)
                  } 0%, transparent 72%)`
                }}
                className="pointer-events-none absolute inset-x-0 top-0 h-44"
              />

              <div className="relative z-10 px-6 pt-5 pb-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    style={
                      settings.theme === 'oled'
                        ? { backgroundColor: 'rgba(255,255,255,0.10)', color: '#FFFFFF', borderColor: 'rgba(255,255,255,0.22)' }
                        : { backgroundColor: toRgba(accent, 0.14), color: accent, borderColor: toRgba(accent, 0.28) }
                    }
                    className="w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0"
                  >
                    <History className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-lg font-druk text-white leading-tight truncate">
                      История треков
                    </h2>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      Последние {historyItems.length} прослушиваний
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setHistoryOpen(false)}
                  className="w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.10] text-zinc-300 hover:text-white flex items-center justify-center transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="relative z-10 px-6 py-3 border-b border-white/[0.06]">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={historyQuery}
                    onChange={(e) => setHistoryQuery(e.target.value)}
                    placeholder="Найти в истории по названию или исполнителю..."
                    className="w-full h-9 pl-9 pr-4 rounded-xl bg-white/[0.05] border border-white/[0.09] focus:border-white/25 focus:outline-none text-xs text-white placeholder-zinc-500"
                  />
                </div>
              </div>

              <div className="relative z-10 flex-1 overflow-y-auto px-4 py-3 space-y-1.5">
                {historyLoading ? (
                  <div className="py-16 text-center text-xs text-zinc-400">Загружаем историю...</div>
                ) : (() => {
                  const q = historyQuery.trim().toLowerCase();
                  const filtered = q
                    ? historyItems.filter(
                        (it) =>
                          it.track.title.toLowerCase().includes(q) ||
                          it.track.artist.toLowerCase().includes(q)
                      )
                    : historyItems;
                  if (filtered.length === 0) {
                    return (
                      <div className="py-16 text-center text-xs text-zinc-500">
                        {q ? 'Ничего не найдено' : 'История прослушиваний пока пуста'}
                      </div>
                    );
                  }
                  const queue = filtered.map((f) => f.track);
                  return filtered.map((item, idx) => (
                    <button
                      key={`${item.track.id}_${item.playedAt}_${idx}`}
                      onClick={() => {
                        playTrack(item.track, queue);
                        setHistoryOpen(false);
                      }}
                      className="w-full group flex items-center gap-3 p-2.5 rounded-2xl bg-white/[0.025] hover:bg-white/[0.08] border border-white/[0.05] hover:border-white/[0.12] transition-all text-left"
                    >
                      <div className="relative w-11 h-11 rounded-xl overflow-hidden bg-zinc-900 border border-white/10 shrink-0 flex items-center justify-center">
                        {item.track.coverUrl ? (
                          <img
                            src={item.track.coverUrl}
                            alt={item.track.title}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <Music2 className="w-4 h-4 text-zinc-600" />
                        )}
                        <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                          <Play className="w-4 h-4 fill-white text-white ml-0.5" />
                        </div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-white truncate">
                          {item.track.title}
                        </div>
                        <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                          {item.track.artist}
                        </div>
                      </div>
                      <div className="text-right shrink-0 space-y-0.5 pr-1">
                        <div className="text-[10px] font-medium text-zinc-400">
                          {formatHistoryTime(item.playedAt)}
                        </div>
                        <div className="text-[10px] font-mono text-zinc-500">
                          {formatTrackDur(item.track.duration)}
                        </div>
                      </div>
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
