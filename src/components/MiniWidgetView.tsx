import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Play, Pause, SkipBack, SkipForward, X, Music2 } from 'lucide-react';

interface MiniWidgetState {
  title: string;
  artist: string;
  coverUrl: string | null;
  isPlaying: boolean;
  bloomColor: string;
  currentTime: number;
  duration: number;
}

function bloomRgba(color: string | null | undefined, alpha: number): string {
  const a = Math.max(0, Math.min(1, alpha));
  if (!color) return `rgba(148, 163, 255, ${a})`;
  const rgb = color.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgb) return `rgba(${rgb[1]}, ${rgb[2]}, ${rgb[3]}, ${a})`;
  const hex = color.replace('#', '').trim();
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }
  return `rgba(148, 163, 255, ${a})`;
}

export const MiniWidgetView: React.FC = () => {
  const [state, setState] = useState<MiniWidgetState>({
    title: 'Norzify',
    artist: 'Выберите трек',
    coverUrl: null,
    isPlaying: false,
    bloomColor: 'rgb(148, 163, 255)',
    currentTime: 0,
    duration: 0
  });

  const [dragPct, setDragPct] = useState<number | null>(null);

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
    const unsub = window.norzi?.onMiniWidgetState?.((s: MiniWidgetState) => {
      if (s) setState(s);
    });
    window.norzi?.sendMiniWidgetCommand?.('sync' as any);
    return () => {
      document.documentElement.removeAttribute('data-mini-widget');
      unsub?.();
    };
  }, []);

  const basePct =
    state.duration > 0
      ? Math.max(0, Math.min(100, (state.currentTime / state.duration) * 100))
      : 0;
  const pct = dragPct !== null ? dragPct : basePct;

  const commitSeek = (nextPct: number) => {
    if (state.duration > 0) {
      const targetSec = Math.max(0, Math.min(state.duration, (nextPct / 100) * state.duration));
      window.norzi?.sendMiniWidgetCommand?.(`seek:${targetSec.toFixed(2)}` as any);
      setState((prev) => ({ ...prev, currentTime: targetSec }));
    }
    setDragPct(null);
  };

  const trackKey = `${state.title}::${state.artist}`;

  return (
    <div className="w-screen h-screen bg-transparent select-none overflow-hidden">
      <div
        className="relative w-full h-full rounded-[28px] bg-[#09090d] overflow-hidden flex flex-col justify-between app-drag border border-white/[0.14]"
        style={{
          boxShadow: `inset 0 0 0 1px ${bloomRgba(state.bloomColor, 0.22)}`
        }}
      >
        {/* Full-Bleed Animated Artwork (Zero black bars!) */}
        <AnimatePresence mode="wait">
          <motion.div
            key={state.coverUrl || 'no-cover'}
            initial={{ opacity: 0, scale: 1.09, filter: 'blur(6px)' }}
            animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
            exit={{ opacity: 0, scale: 0.96, filter: 'blur(4px)' }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-0 z-0"
          >
            {state.coverUrl ? (
              <img
                src={state.coverUrl}
                alt={state.title}
                className="w-full h-full object-cover"
                draggable={false}
              />
            ) : (
              <div
                className="w-full h-full flex items-center justify-center"
                style={{
                  background: `radial-gradient(circle at 30% 25%, ${bloomRgba(state.bloomColor, 0.45)}, #0b0b12 72%)`
                }}
              >
                <Music2 className="w-12 h-12 text-white/30" />
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Smooth Cover-Color Vignette & Atmospheric Bottom Gradient */}
        <div
          className="pointer-events-none absolute inset-0 z-[1]"
          style={{
            background: `linear-gradient(180deg, rgba(0,0,0,0.34) 0%, rgba(0,0,0,0.08) 38%, rgba(5,5,10,0.72) 72%, rgba(5,5,10,0.92) 100%)`
          }}
        />
        <div
          className="pointer-events-none absolute -bottom-10 left-1/2 -translate-x-1/2 w-56 h-32 rounded-full blur-[42px] z-[1]"
          style={{
            background: bloomRgba(state.bloomColor, 0.55),
            transition: 'background 0.9s ease'
          }}
        />

        {/* Top Bar: Subtle Drag Handle + Close Button */}
        <div className="relative z-10 flex items-center justify-between px-3 pt-2.5">
          <div className="px-2 py-0.5 rounded-full bg-black/35 backdrop-blur-md border border-white/10 text-[9px] font-druk tracking-widest uppercase text-white/85">
            NORZIFY
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              window.norzi?.closeMiniWidget?.();
            }}
            style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
            className="app-no-drag w-6 h-6 rounded-full bg-black/45 hover:bg-black/75 backdrop-blur-md border border-white/15 text-white/80 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            title="Закрыть виджет"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Bottom Overlay: Animated Track Info + Controls */}
        <div className="relative z-10 px-3.5 pb-3.5 space-y-2.5">
          <AnimatePresence mode="wait">
            <motion.div
              key={trackKey}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="min-w-0 text-center"
            >
              <div className="text-[13px] font-bold text-white truncate leading-tight drop-shadow">
                {state.title}
              </div>
              <div className="text-[11px] text-zinc-300 truncate leading-tight mt-0.5 drop-shadow">
                {state.artist}
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Controls (explicitly no-drag so clicks ALWAYS register!) */}
          <div
            style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
            className="app-no-drag flex items-center justify-center gap-3"
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                window.norzi?.sendMiniWidgetCommand('prev');
              }}
              style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
              className="app-no-drag w-8 h-8 rounded-full bg-white/[0.12] hover:bg-white/[0.24] backdrop-blur-md border border-white/15 text-white flex items-center justify-center transition-all active:scale-90 cursor-pointer"
              title="Предыдущий"
            >
              <SkipBack className="w-3.5 h-3.5 fill-current" />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                window.norzi?.sendMiniWidgetCommand('toggle');
              }}
              style={{
                WebkitAppRegion: 'no-drag',
                boxShadow: `0 6px 20px ${bloomRgba(state.bloomColor, 0.5)}`
              } as React.CSSProperties}
              className="app-no-drag w-10 h-10 rounded-full bg-white text-black hover:scale-105 active:scale-95 flex items-center justify-center transition-transform cursor-pointer"
              title={state.isPlaying ? 'Пауза' : 'Воспроизвести'}
            >
              {state.isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                window.norzi?.sendMiniWidgetCommand('next');
              }}
              style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
              className="app-no-drag w-8 h-8 rounded-full bg-white/[0.12] hover:bg-white/[0.24] backdrop-blur-md border border-white/15 text-white flex items-center justify-center transition-all active:scale-90 cursor-pointer"
              title="Следующий"
            >
              <SkipForward className="w-3.5 h-3.5 fill-current" />
            </button>
          </div>
        </div>

        {/* Interactive Seekable Edge-to-Edge Progress Bar */}
        <div
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
          className="app-no-drag group/seek absolute bottom-0 left-0 right-0 h-5 flex items-end z-30 cursor-pointer"
          title="Перемотать трек"
        >
          <div className="relative w-full h-[3px] group-hover/seek:h-[5px] bg-white/15 transition-[height] duration-150">
            <div
              className="h-full transition-[width] duration-100"
              style={{
                width: `${pct}%`,
                background: '#ffffff',
                boxShadow: `0 0 10px ${bloomRgba(state.bloomColor, 0.95)}`
              }}
            />
            <div
              className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-white opacity-0 group-hover/seek:opacity-100 transition-opacity shadow"
              style={{
                left: `${pct}%`,
                boxShadow: `0 0 10px ${bloomRgba(state.bloomColor, 1)}`
              }}
            />
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={0.5}
            value={pct}
            disabled={state.duration <= 0}
            onChange={(e) => setDragPct(Number(e.target.value))}
            onPointerUp={(e) => commitSeek(Number((e.target as HTMLInputElement).value))}
            onMouseUp={(e) => commitSeek(Number((e.target as HTMLInputElement).value))}
            onTouchEnd={(e) => commitSeek(Number((e.target as HTMLInputElement).value))}
            style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
            className="app-no-drag absolute inset-0 w-full h-full opacity-0 cursor-pointer z-40"
            aria-label="Перемотка трека"
          />
        </div>
      </div>
    </div>
  );
};
