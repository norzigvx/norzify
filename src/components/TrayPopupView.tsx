import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Play, Pause, SkipBack, SkipForward, ExternalLink, LogOut } from 'lucide-react';

interface TrayPopupState {
  title: string;
  artist: string;
  coverUrl: string | null;
  hasTrack?: boolean;
  isPlaying: boolean;
  bloomColor: string;
  currentTime: number;
  duration: number;
  theme?: string;
  noBloom?: boolean;
  isLight?: boolean;
}

function bloomRgba(color: string | null | undefined, alpha: number): string {
  const a = Math.max(0, Math.min(1, alpha));
  if (!color) return `rgba(255, 255, 255, ${a})`;
  const rgb = color.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgb) return `rgba(${rgb[1]}, ${rgb[2]}, ${rgb[3]}, ${a})`;
  const hex = color.replace('#', '').trim();
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }
  return `rgba(255, 255, 255, ${a})`;
}

function formatSec(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export const TrayPopupView: React.FC = () => {
  const [state, setState] = useState<TrayPopupState>({
    title: 'Norzify',
    artist: 'Нет активного трека',
    coverUrl: null,
    hasTrack: false,
    isPlaying: false,
    bloomColor: 'rgb(180, 190, 255)',
    currentTime: 0,
    duration: 0,
    theme: 'oled',
    noBloom: false,
    isLight: false
  });

  useEffect(() => {
    document.getElementById('boot-splash')?.remove();
    document.documentElement.setAttribute('data-mini-widget', 'true');
    document.documentElement.style.background = 'transparent';
    document.documentElement.style.backgroundColor = 'transparent';
    document.body.style.background = 'transparent';
    document.body.style.backgroundColor = 'transparent';
    const rootEl = document.getElementById('root');
    if (rootEl) {
      rootEl.style.background = 'transparent';
      rootEl.style.backgroundColor = 'transparent';
    }

    const unsub = window.norzi?.onMiniWidgetState?.((s: TrayPopupState) => {
      if (s) setState((prev) => ({ ...prev, ...s }));
    });
    window.norzi?.sendMiniWidgetCommand?.('sync' as any);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        window.norzi?.trayAction?.('close');
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.documentElement.removeAttribute('data-mini-widget');
      unsub?.();
    };
  }, []);

  const isLight = Boolean(state.isLight);
  const noBloom = Boolean(state.noBloom);
  const hasTrack = state.hasTrack ?? (Boolean(state.title) && state.title !== 'Norzify');
  const pct =
    state.duration > 0
      ? Math.max(0, Math.min(100, (state.currentTime / state.duration) * 100))
      : 0;

  const handleSeekClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!hasTrack || state.duration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const targetSec = ratio * state.duration;
    window.norzi?.sendMiniWidgetCommand?.(`seek:${targetSec.toFixed(2)}` as any);
    setState((prev) => ({ ...prev, currentTime: targetSec }));
  };

  return (
    <div className="w-screen h-screen bg-transparent select-none overflow-hidden p-2.5 flex items-end justify-end">
      <motion.div
        initial={{ opacity: 0, y: 8, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
        className={`relative w-full h-full rounded-[22px] overflow-hidden flex flex-col justify-between p-3.5 ${
          isLight
            ? 'bg-[#fafafa] text-zinc-900 shadow-[0_12px_32px_rgba(0,0,0,0.18)] border border-black/[0.08]'
            : noBloom
              ? 'bg-[#121215] text-white shadow-[0_14px_34px_rgba(0,0,0,0.65)]'
              : 'bg-[#0b0b0f]/95 text-white shadow-[0_14px_38px_rgba(0,0,0,0.72)] border border-white/[0.09]'
        }`}
      >
        {/* Subtle ambient cover-color bloom in top corner (hidden in Minimal/no-bloom themes) */}
        {!noBloom && !isLight && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-10 -left-8 w-44 h-36 rounded-full blur-[46px] transition-colors duration-700"
            style={{
              background: hasTrack
                ? bloomRgba(state.bloomColor, 0.32)
                : 'rgba(255, 255, 255, 0.08)'
            }}
          />
        )}

        {/* 1. Current Track Row (Cover + Title + Artist + Thin Seek Bar) */}
        <div className="relative z-10 flex items-center gap-3">
          <div
            className={`relative w-14 h-14 rounded-[14px] shrink-0 overflow-hidden flex items-center justify-center ${
              isLight ? 'bg-black/[0.06]' : 'bg-white/[0.06]'
            }`}
          >
            <AnimatePresence mode="wait">
              {state.coverUrl ? (
                <motion.img
                  key={state.coverUrl}
                  src={state.coverUrl}
                  alt={state.title}
                  initial={{ opacity: 0, scale: 1.06 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.22 }}
                  className="w-full h-full object-cover"
                  draggable={false}
                />
              ) : (
                <motion.div
                  key="norzi-fallback-icon"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="w-full h-full flex items-center justify-center"
                >
                  <svg viewBox="0 0 120 76" className="w-7 h-5" fill="none">
                    <path
                      d="M 10 28 C 28 8, 46 8, 60 22 C 74 36, 92 36, 110 18 L 110 34 C 92 52, 74 52, 60 38 C 46 24, 28 24, 10 44 Z"
                      fill={isLight ? '#18181b' : '#ffffff'}
                      fillOpacity="0.8"
                    />
                    <path
                      d="M 10 52 C 28 32, 46 32, 60 46 C 74 60, 92 60, 110 42 L 110 58 C 92 76, 74 76, 60 62 C 46 48, 28 48, 10 68 Z"
                      fill={isLight ? '#18181b' : '#ffffff'}
                      fillOpacity="0.8"
                    />
                  </svg>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="min-w-0 flex-1">
            <div className="text-[13.5px] font-semibold truncate leading-snug">
              {hasTrack ? state.title : 'Norzify'}
            </div>
            <div
              className={`text-[12px] truncate leading-snug mt-0.5 ${
                isLight ? 'text-zinc-500' : 'text-zinc-400'
              }`}
            >
              {hasTrack ? state.artist : 'Нет активного трека'}
            </div>

            {/* Thin progress bar */}
            <div className="mt-2">
              <div
                onClick={handleSeekClick}
                className={`group relative h-[4px] w-full rounded-full overflow-hidden ${
                  hasTrack ? 'cursor-pointer' : 'cursor-default'
                } ${isLight ? 'bg-black/[0.08]' : 'bg-white/[0.10]'}`}
              >
                <div
                  className={`h-full rounded-full transition-[width] duration-200 ${
                    isLight ? 'bg-zinc-900' : 'bg-white'
                  }`}
                  style={{ width: `${hasTrack ? pct : 0}%` }}
                />
              </div>
              {hasTrack && state.duration > 0 && (
                <div
                  className={`flex items-center justify-between text-[10px] mt-1 tabular-nums ${
                    isLight ? 'text-zinc-400' : 'text-zinc-500'
                  }`}
                >
                  <span>{formatSec(state.currentTime)}</span>
                  <span>{formatSec(state.duration)}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 2. Playback Controls Row */}
        <div className="relative z-10 flex items-center justify-center gap-3.5 my-1">
          <button
            type="button"
            onClick={() => window.norzi?.trayAction?.('prev')}
            title="Предыдущий трек"
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-all active:scale-95 cursor-pointer ${
              isLight
                ? 'bg-black/[0.05] hover:bg-black/[0.10] text-zinc-800'
                : 'bg-white/[0.06] hover:bg-white/[0.13] text-zinc-200'
            }`}
          >
            <SkipBack className="w-4 h-4 fill-current" />
          </button>

          <button
            type="button"
            onClick={() => window.norzi?.trayAction?.('toggle')}
            title={state.isPlaying ? 'Пауза' : 'Воспроизвести'}
            className={`w-11 h-11 rounded-full flex items-center justify-center transition-transform hover:scale-105 active:scale-95 cursor-pointer ${
              isLight
                ? 'bg-zinc-900 text-white shadow-md'
                : 'bg-white text-black shadow-[0_4px_16px_rgba(255,255,255,0.22)]'
            }`}
          >
            {state.isPlaying ? (
              <Pause className="w-5 h-5 fill-current" />
            ) : (
              <Play className="w-5 h-5 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => window.norzi?.trayAction?.('next')}
            title="Следующий трек"
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-all active:scale-95 cursor-pointer ${
              isLight
                ? 'bg-black/[0.05] hover:bg-black/[0.10] text-zinc-800'
                : 'bg-white/[0.06] hover:bg-white/[0.13] text-zinc-200'
            }`}
          >
            <SkipForward className="w-4 h-4 fill-current" />
          </button>
        </div>

        {/* 3. Window Actions Row (Open Window + Quit App) */}
        <div
          className={`relative z-10 flex items-center gap-2 pt-2.5 border-t ${
            isLight ? 'border-black/[0.07]' : 'border-white/[0.07]'
          }`}
        >
          <button
            type="button"
            onClick={() => window.norzi?.trayAction?.('open')}
            className={`flex-1 h-8 px-3 rounded-xl text-[12px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              isLight
                ? 'bg-black/[0.05] hover:bg-black/[0.10] text-zinc-900'
                : 'bg-white/[0.07] hover:bg-white/[0.14] text-white'
            }`}
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Открыть Norzify</span>
          </button>

          <button
            type="button"
            onClick={() => window.norzi?.trayAction?.('quit')}
            title="Выйти из программы"
            className={`h-8 px-3 rounded-xl text-[12px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              isLight
                ? 'bg-black/[0.04] hover:bg-red-500/15 text-zinc-600 hover:text-red-600'
                : 'bg-white/[0.05] hover:bg-red-500/20 text-zinc-300 hover:text-red-300'
            }`}
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Выйти</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
};
