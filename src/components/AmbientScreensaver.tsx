import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Music2 } from 'lucide-react';
import { usePlayerStore } from '../store/usePlayerStore';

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

export const AmbientScreensaver: React.FC = () => {
  const { currentTrack, isPlaying, coverBloomColor, settings } = usePlayerStore();
  const [active, setActive] = useState(false);
  const [clock, setClock] = useState(() =>
    new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
  );

  const enabled = settings.ambientScreensaver ?? true;
  const idleMinutes = Math.max(1, settings.ambientIdleMinutes ?? 2);

  useEffect(() => {
    const iv = setInterval(() => {
      setClock(new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }));
    }, 15000);
    return () => clearInterval(iv);
  }, []);

  useEffect(() => {
    if (!enabled || !isPlaying || !currentTrack) {
      setActive(false);
      return;
    }

    let timer: ReturnType<typeof setTimeout> | null = null;
    const resetTimer = () => {
      setActive(false);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        setActive(true);
      }, idleMinutes * 60 * 1000);
    };

    const events = ['mousemove', 'mousedown', 'keydown', 'wheel', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    resetTimer();

    return () => {
      if (timer) clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [enabled, idleMinutes, isPlaying, currentTrack?.id]);

  return (
    <AnimatePresence>
      {active && currentTrack && (
        <motion.div
          key="ambient-screensaver"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
          onClick={() => setActive(false)}
          className="fixed inset-0 z-[120] bg-[#040406] flex flex-col items-center justify-center overflow-hidden select-none cursor-none"
        >
          {/* Breathing Cover-Color Ambient Bloom */}
          <motion.div
            animate={{ scale: [1, 1.14, 1], opacity: [0.55, 0.78, 0.55] }}
            transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
            style={{
              background: `radial-gradient(circle, ${bloomRgba(coverBloomColor, 0.55)} 0%, ${bloomRgba(coverBloomColor, 0.22)} 42%, transparent 72%)`,
              transition: 'background 1.6s ease'
            }}
            className="absolute w-[820px] h-[820px] rounded-full blur-[150px] pointer-events-none"
          />

          {/* Minimalist Clock at Top */}
          <div
            style={{
              fontFamily: "'Druk Wide Bold', sans-serif",
              color: 'transparent',
              WebkitTextStroke: '1.5px rgba(255,255,255,0.45)',
              paintOrder: 'stroke fill'
            }}
            className="relative z-10 text-4xl sm:text-5xl tracking-[0.14em] mb-10"
          >
            {clock}
          </div>

          {/* Large Floating Cover Art */}
          <motion.div
            key={currentTrack.id}
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            style={{
              boxShadow: `0 34px 90px rgba(0,0,0,0.8), 0 0 80px ${bloomRgba(coverBloomColor, 0.38)}`,
              transition: 'box-shadow 1.5s ease'
            }}
            className="relative z-10 w-64 h-64 sm:w-80 sm:h-80 rounded-[32px] overflow-hidden border border-white/15 bg-zinc-950 flex items-center justify-center"
          >
            {currentTrack.coverUrl ? (
              <img src={currentTrack.coverUrl} alt={currentTrack.title} className="w-full h-full object-cover" />
            ) : (
              <Music2 className="w-16 h-16 text-zinc-700" />
            )}
          </motion.div>

          {/* Clean Track Info (NO Lyrics) */}
          <div className="relative z-10 mt-9 text-center max-w-xl px-6 space-y-2">
            <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight truncate">
              {currentTrack.title}
            </h2>
            <p className="text-sm sm:text-base text-zinc-400 font-medium truncate">
              {currentTrack.artist}
            </p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
