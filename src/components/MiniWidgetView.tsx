import React, { useEffect, useState } from 'react';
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

  useEffect(() => {
    document.getElementById('boot-splash')?.remove();
    document.documentElement.style.background = 'transparent';
    document.body.style.background = 'transparent';
    const unsub = window.norzi?.onMiniWidgetState?.((s: MiniWidgetState) => {
      if (s) setState(s);
    });
    // Immediately request fresh track state as soon as the widget React tree mounts
    window.norzi?.sendMiniWidgetCommand?.('sync' as any);
    return () => unsub?.();
  }, []);

  const pct =
    state.duration > 0
      ? Math.max(0, Math.min(100, (state.currentTime / state.duration) * 100))
      : 0;

  return (
    <div className="w-screen h-screen p-2 bg-transparent select-none overflow-hidden">
      <div
        className="relative w-full h-full rounded-[22px] bg-[#0a0a0f]/92 border border-white/[0.14] overflow-hidden flex items-center gap-3 px-3 shadow-[0_14px_38px_rgba(0,0,0,0.75)] app-drag"
        style={{
          boxShadow: `0 12px 32px rgba(0,0,0,0.72), 0 0 28px ${bloomRgba(state.bloomColor, 0.28)}`
        }}
      >
        {/* Smooth Cover-Color Bloom inside Mini-Widget */}
        <div
          className="pointer-events-none absolute -left-8 -top-10 w-44 h-44 rounded-full blur-[46px]"
          style={{
            background: bloomRgba(state.bloomColor, 0.52),
            transition: 'background 1.2s ease'
          }}
        />
        <div
          className="pointer-events-none absolute -right-6 -bottom-10 w-36 h-36 rounded-full blur-[48px]"
          style={{
            background: bloomRgba(state.bloomColor, 0.28),
            transition: 'background 1.2s ease'
          }}
        />

        {/* Cover */}
        <div className="relative z-10 w-14 h-14 rounded-2xl overflow-hidden bg-zinc-900 border border-white/15 shrink-0 flex items-center justify-center shadow-lg">
          {state.coverUrl ? (
            <img src={state.coverUrl} alt={state.title} className="w-full h-full object-cover" />
          ) : (
            <Music2 className="w-6 h-6 text-zinc-500" />
          )}
        </div>

        {/* Info + Controls */}
        <div className="relative z-10 min-w-0 flex-1 flex flex-col justify-center gap-1.5">
          <div className="pr-5">
            <div className="text-xs font-bold text-white truncate leading-tight">{state.title}</div>
            <div className="text-[10.5px] text-zinc-400 truncate leading-tight mt-0.5">{state.artist}</div>
          </div>

          <div className="flex items-center gap-1.5 app-no-drag">
            <button
              type="button"
              onClick={() => window.norzi?.sendMiniWidgetCommand('prev')}
              className="w-7 h-7 rounded-full hover:bg-white/[0.12] text-zinc-300 hover:text-white flex items-center justify-center transition-colors"
              title="Предыдущий"
            >
              <SkipBack className="w-3.5 h-3.5 fill-current" />
            </button>
            <button
              type="button"
              onClick={() => window.norzi?.sendMiniWidgetCommand('toggle')}
              className="w-7 h-7 rounded-full bg-white text-black hover:bg-zinc-200 flex items-center justify-center transition-colors shadow"
              title={state.isPlaying ? 'Пауза' : 'Играть'}
            >
              {state.isPlaying ? (
                <Pause className="w-3.5 h-3.5 fill-current" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => window.norzi?.sendMiniWidgetCommand('next')}
              className="w-7 h-7 rounded-full hover:bg-white/[0.12] text-zinc-300 hover:text-white flex items-center justify-center transition-colors"
              title="Следующий"
            >
              <SkipForward className="w-3.5 h-3.5 fill-current" />
            </button>
          </div>
        </div>

        {/* Close Button */}
        <button
          type="button"
          onClick={() => window.norzi?.closeMiniWidget()}
          className="app-no-drag absolute top-2 right-2 z-20 w-6 h-6 rounded-full text-zinc-400 hover:text-white hover:bg-white/[0.12] flex items-center justify-center transition-colors"
          title="Закрыть мини-виджет"
        >
          <X className="w-3.5 h-3.5" />
        </button>

        {/* Bottom Progress Line */}
        <div className="absolute left-3 right-3 bottom-1.5 h-[2.5px] rounded-full bg-white/[0.10] overflow-hidden z-10">
          <div
            className="h-full rounded-full transition-[width] duration-300"
            style={{
              width: `${pct}%`,
              background: `linear-gradient(90deg, ${bloomRgba(state.bloomColor, 0.95)}, #ffffff)`
            }}
          />
        </div>
      </div>
    </div>
  );
};
