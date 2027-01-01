import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Mic2, Maximize2, Minus, Plus, PanelRightOpen, PanelRightClose } from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import { SyncedLyrics } from '../SyncedLyrics';

const LYRICS_OFFSET_KEY = 'norzify_lyrics_offsets_v1';

function readSavedOffset(trackId?: string): number {
  if (!trackId) return 0;
  try {
    const map = JSON.parse(localStorage.getItem(LYRICS_OFFSET_KEY) || '{}');
    const val = Number(map?.[trackId]);
    return Number.isFinite(val) ? Math.max(-3, Math.min(3, val)) : 0;
  } catch {
    return 0;
  }
}

function writeSavedOffset(trackId: string | undefined, offset: number): void {
  if (!trackId) return;
  try {
    const map = JSON.parse(localStorage.getItem(LYRICS_OFFSET_KEY) || '{}');
    if (Math.abs(offset) < 0.01) delete map[trackId];
    else map[trackId] = Math.round(offset * 10) / 10;
    const keys = Object.keys(map);
    if (keys.length > 200) {
      for (const k of keys.slice(0, keys.length - 200)) delete map[k];
    }
    localStorage.setItem(LYRICS_OFFSET_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export const LyricsDrawer: React.FC = () => {
  const { lyricsDrawerOpen, setLyricsDrawerOpen, setImmersiveOpen, currentTrack, coverBloomColor } =
    usePlayerStore();
  const [syncOffset, setSyncOffset] = useState(() => readSavedOffset(currentTrack?.id));
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    setSyncOffset(readSavedOffset(currentTrack?.id));
  }, [currentTrack?.id]);

  const updateOffset = (next: number) => {
    const clamped = Math.max(-3, Math.min(3, Math.round(next * 10) / 10));
    setSyncOffset(clamped);
    writeSavedOffset(currentTrack?.id, clamped);
  };

  const nudgeOffset = (delta: number) => {
    updateOffset(syncOffset + delta);
  };

  return (
    <AnimatePresence>
      {lyricsDrawerOpen && (
        <motion.aside
          initial={{ x: 560, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 560, opacity: 0 }}
          transition={{ type: 'spring', damping: 28, stiffness: 270 }}
          style={{
            background: 'var(--sidebar-bg)',
            borderLeft: '1px solid var(--surface-border)'
          }}
          className={`fixed top-11 right-0 bottom-[84px] max-w-[92vw] backdrop-blur-3xl z-40 flex flex-col overflow-hidden shadow-2xl transition-[width] duration-300 ${
            expanded ? 'w-[640px]' : 'w-[490px] sm:w-[520px]'
          }`}
        >
          {/* Ambient Cover Bloom inside Lyrics Drawer */}
          {currentTrack && (
            <>
              <div
                style={{ backgroundColor: coverBloomColor }}
                className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full blur-[120px] opacity-30 transition-colors duration-1000"
              />
              <div
                style={{ backgroundColor: coverBloomColor }}
                className="pointer-events-none absolute -bottom-24 -left-20 w-72 h-72 rounded-full blur-[120px] opacity-20 transition-colors duration-1000"
              />
            </>
          )}

          {/* Header */}
          <div className="relative z-10 px-6 py-4 flex items-center justify-between gap-3 border-b border-white/[0.08] shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-white/[0.08] border border-white/10 flex items-center justify-center shrink-0">
                <Mic2 className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold font-display text-white leading-none">Текст песни</h3>
                {currentTrack && (
                  <div className="text-[11px] text-zinc-400 truncate mt-1">
                    {currentTrack.title} · {currentTrack.artist}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Quick Sync Offset Nudge (-0.2s / +0.2s) */}
              {currentTrack && (
                <div
                  className="flex items-center gap-0.5 px-1.5 py-1 rounded-lg bg-white/[0.06] border border-white/[0.08] text-[10px] font-mono text-zinc-300"
                  title="Подстройка синхронизации текста"
                >
                  <button
                    onClick={() => nudgeOffset(-0.2)}
                    className="p-0.5 hover:text-white transition-colors"
                    title="Сдвинуть позже (-0.2с)"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => updateOffset(0)}
                    className="px-1 hover:text-white"
                    title="Сбросить смещение"
                  >
                    {syncOffset > 0 ? `+${syncOffset.toFixed(1)}с` : `${syncOffset.toFixed(1)}с`}
                  </button>
                  <button
                    onClick={() => nudgeOffset(0.2)}
                    className="p-0.5 hover:text-white transition-colors"
                    title="Сдвинуть раньше (+0.2с)"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              )}

              <button
                onClick={() => setExpanded((v) => !v)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors"
                title={expanded ? 'Стандартная ширина' : 'Расширить панель'}
              >
                {expanded ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
              </button>

              {currentTrack && (
                <button
                  onClick={() => {
                    setLyricsDrawerOpen(false);
                    setImmersiveOpen(true);
                  }}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors"
                  title="Открыть в Fullscreen"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                onClick={() => setLyricsDrawerOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors"
                title="Закрыть"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Synchronized Kinetic Lyrics Body */}
          <div className="relative z-10 flex-1 min-h-0">
            <SyncedLyrics variant="drawer" syncOffset={syncOffset} />
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
};
