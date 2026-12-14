import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronDown,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Heart,
  Activity,
  BarChart3,
  Sliders,
  Music2,
  Mic2,
  Minus,
  Plus,
  Eye,
  EyeOff
} from 'lucide-react';
import { audioEngine, usePlayerStore } from '../store/usePlayerStore';
import { FullscreenLyricsPos, FullscreenViz, LyricsAnimStyle } from '../types';
import { formatDuration, getDisplayPlays } from '../utils/format';
import { SyncedLyrics } from './SyncedLyrics';

function colorWithAlpha(color: string | undefined, alpha: number): string {
  const c = (color || '#ffffff').trim();
  const hex6 = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(c);
  if (hex6) {
    return `rgba(${parseInt(hex6[1], 16)}, ${parseInt(hex6[2], 16)}, ${parseInt(hex6[3], 16)}, ${alpha})`;
  }
  const hex3 = /^#([a-f\d])([a-f\d])([a-f\d])$/i.exec(c);
  if (hex3) {
    return `rgba(${parseInt(hex3[1] + hex3[1], 16)}, ${parseInt(hex3[2] + hex3[2], 16)}, ${parseInt(hex3[3] + hex3[3], 16)}, ${alpha})`;
  }
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(c);
  if (rgb) {
    return `rgba(${rgb[1]}, ${rgb[2]}, ${rgb[3]}, ${alpha})`;
  }
  return `rgba(255, 255, 255, ${alpha})`;
}

export const ImmersiveMode: React.FC = () => {
  const {
    immersiveOpen,
    setImmersiveOpen,
    currentTrack,
    trackDirection,
    coverBloomColor,
    isPlaying,
    currentTime,
    duration,
    settings,
    togglePlay,
    nextTrack,
    prevTrack,
    seek,
    toggleLike,
    openArtistProfile,
    updateSettings
  } = usePlayerStore();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const coverBounceRef = useRef<HTMLDivElement>(null);
  const coverGlowRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  const [vizMode, setVizMode] = useState<FullscreenViz>(settings.fullscreenViz || 'spectrum');
  const [showLyrics, setShowLyrics] = useState(false);
  const [topBarHidden, setTopBarHidden] = useState(false);
  const [lyricsOffset, setLyricsOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [dragTime, setDragTime] = useState(0);

  const isPlayingRef = useRef(isPlaying);
  const settingsRef = useRef(settings);
  const bloomColorRef = useRef(coverBloomColor || '#FFFFFF');
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);
  useEffect(() => {
    bloomColorRef.current = coverBloomColor || '#FFFFFF';
  }, [coverBloomColor]);
  useEffect(() => {
    settingsRef.current = settings;
    setVizMode(settings.fullscreenViz || 'spectrum');
  }, [settings]);

  const calcTime = (clientX: number) => {
    const el = barRef.current;
    if (!el || !duration) return 0;
    const rect = el.getBoundingClientRect();
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)) * duration;
  };

  useEffect(() => {
    if (!isDragging) return;
    const onMove = (e: PointerEvent) => setDragTime(calcTime(e.clientX));
    const onUp = (e: PointerEvent) => {
      const t = calcTime(e.clientX);
      setIsDragging(false);
      seek(t);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [isDragging, duration]);

  // 60fps Audio Visualizer + Real-Time Bass Beat-Bounce Cover Engine
  useEffect(() => {
    if (!immersiveOpen) return;
    let rafId = 0;
    let smoothBass = 0;
    let vinylAngle = 0;
    let tick = 0;

    const render = () => {
      tick += 0.04;
      const cfg = settingsRef.current;
      const playing = isPlayingRef.current;
      const freq = audioEngine.getFrequencyData();

      // Extract sub-bass & kick energy (bins 0..5 ≈ 40–220 Hz)
      let bassSum = 0;
      for (let i = 0; i < 6; i++) bassSum += freq[i] || 0;
      const rawBass = playing ? bassSum / (6 * 255) : 0;
      // Punchy threshold curve so kicks/808s snap cleanly without idle jitter
      const punched = rawBass > 0.22 ? Math.pow((rawBass - 0.22) / 0.78, 1.35) : 0;
      // Fast attack, smooth elastic decay
      const rate = punched > smoothBass ? 0.45 : 0.14;
      smoothBass += (punched - smoothBass) * rate;

      const strength = cfg.fullscreenBounceStrength || 1.2;

      // Apply GPU transform directly to cover wrapper (zero React re-renders!)
      const coverEl = coverBounceRef.current;
      if (coverEl) {
        const mode = cfg.fullscreenCoverAnim;
        if (mode === 'bounce') {
          const scale = 1 + smoothBass * 0.15 * strength;
          const liftY = -smoothBass * 7 * strength;
          coverEl.style.transform = `translate3d(0, ${liftY.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
        } else if (mode === 'tilt') {
          const scale = 1 + smoothBass * 0.12 * strength;
          const rx = (smoothBass * 9 * strength).toFixed(2);
          const ry = (Math.sin(tick * 1.4) * smoothBass * 11 * strength).toFixed(2);
          coverEl.style.transform = `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg) scale(${scale.toFixed(4)})`;
        } else if (mode === 'vinyl') {
          if (playing) vinylAngle = (vinylAngle + 0.45) % 360;
          const scale = 1 + smoothBass * 0.06 * strength;
          coverEl.style.transform = `rotate(${vinylAngle.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
        } else if (mode === 'pulse') {
          const scale = playing ? 1 + Math.sin(tick) * 0.025 + smoothBass * 0.05 : 0.96;
          coverEl.style.transform = `scale(${scale.toFixed(4)})`;
        } else {
          coverEl.style.transform = 'scale(1)';
        }
      }

      // Reactive bass-bloom halo behind cover
      const glowEl = coverGlowRef.current;
      if (glowEl) {
        if (cfg.fullscreenGlow) {
          const glowScale = 1 + smoothBass * 0.26 * strength;
          const glowOpacity = Math.min(0.85, 0.22 + smoothBass * 0.6 * strength);
          glowEl.style.opacity = playing ? glowOpacity.toFixed(3) : '0.15';
          glowEl.style.transform = `scale(${glowScale.toFixed(3)})`;
        } else {
          glowEl.style.opacity = '0';
        }
      }

      // Render Canvas Visualizer
      const canvas = canvasRef.current;
      if (canvas && vizMode !== 'none') {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          const accentHex = bloomColorRef.current || '#FFFFFF';
          if (vizMode === 'spectrum') {
            const bars = Math.min(64, freq.length);
            const barW = w / bars;
            const grad = ctx.createLinearGradient(0, h, 0, 0);
            grad.addColorStop(0, colorWithAlpha(accentHex, 0.28));
            grad.addColorStop(0.55, colorWithAlpha(accentHex, 0.92));
            grad.addColorStop(1, '#FFFFFF');
            ctx.fillStyle = grad;

            for (let i = 0; i < bars; i++) {
              const val = freq[i] / 255;
              const barH = Math.max(3, val * h * 0.92);
              ctx.beginPath();
              ctx.roundRect(i * barW + 2, h - barH, Math.max(2, barW - 4), barH, 3);
              ctx.fill();
            }
          } else if (vizMode === 'mirror') {
            const bars = Math.min(56, freq.length);
            const barW = w / bars;
            const mid = h / 2;
            const grad = ctx.createLinearGradient(0, 0, 0, h);
            grad.addColorStop(0, '#FFFFFF');
            grad.addColorStop(0.5, colorWithAlpha(accentHex, 0.72));
            grad.addColorStop(1, '#FFFFFF');
            ctx.fillStyle = grad;

            for (let i = 0; i < bars; i++) {
              const val = freq[i] / 255;
              const halfH = Math.max(2, val * mid * 0.92);
              ctx.beginPath();
              ctx.roundRect(i * barW + 2, mid - halfH, Math.max(2, barW - 4), halfH * 2, 3);
              ctx.fill();
            }
          } else if (vizMode === 'waveform') {
            const wave = audioEngine.getWaveformData();
            const grad = ctx.createLinearGradient(0, 0, w, 0);
            grad.addColorStop(0, colorWithAlpha(accentHex, 0.95));
            grad.addColorStop(0.5, '#FFFFFF');
            grad.addColorStop(1, colorWithAlpha(accentHex, 0.95));
            ctx.lineWidth = 2.6;
            ctx.strokeStyle = grad;
            ctx.beginPath();
            const slice = w / wave.length;
            let x = 0;
            for (let i = 0; i < wave.length; i++) {
              const v = wave[i] / 128.0;
              const y = (v * h) / 2;
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
              x += slice;
            }
            ctx.stroke();
          }
        }
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [immersiveOpen, vizMode]);

  const displayTime = isDragging ? dragTime : currentTime;
  const pct = duration > 0 ? Math.min(100, (displayTime / duration) * 100) : 0;

  const coverShapeClass =
    settings.fullscreenCoverAnim === 'vinyl' || settings.fullscreenCoverShape === 'circle'
      ? 'rounded-full'
      : settings.fullscreenCoverShape === 'sharp'
        ? 'rounded-md'
        : 'rounded-3xl';

  const isCentered = settings.fullscreenLayout === 'centered';
  const isCinema = settings.fullscreenLayout === 'cinema';

  return (
    <AnimatePresence>
      {immersiveOpen && currentTrack && (
        <motion.div
          initial={{ opacity: 0, y: 36 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 36 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          style={{ backgroundColor: 'var(--bg-base)' }}
          className="fixed inset-0 z-50 flex flex-col overflow-hidden"
        >
          {/* Optional Background Grid */}
          {settings.fullscreenGrid && (
            <div className="absolute inset-0 mono-grid-bg opacity-55 pointer-events-none" />
          )}

          {/* Optional Blurred Cover Backdrop + Ambient Cover Color Vignette */}
          {settings.fullscreenBlur && currentTrack.coverUrl ? (
            <>
              <img
                src={currentTrack.coverUrl}
                alt=""
                className="absolute inset-0 w-full h-full object-cover opacity-30 blur-[120px] scale-125 pointer-events-none transition-all duration-700"
              />
              <div
                style={{
                  background: `radial-gradient(circle at 30% 40%, ${colorWithAlpha(coverBloomColor, 0.22)} 0%, transparent 55%), radial-gradient(circle at 75% 65%, ${colorWithAlpha(coverBloomColor, 0.15)} 0%, transparent 60%), linear-gradient(180deg, rgba(6,6,10,0.55) 0%, rgba(6,6,10,0.35) 50%, rgba(6,6,10,0.78) 100%)`
                }}
                className="absolute inset-0 pointer-events-none transition-all duration-700"
              />
            </>
          ) : (
            <div
              style={{ backgroundColor: coverBloomColor || 'var(--bloom-a)' }}
              className="absolute top-[-120px] left-1/3 w-[620px] h-[620px] rounded-full blur-[150px] pointer-events-none animate-orb-a opacity-35 transition-colors duration-700"
            />
          )}

          {/* Floating Restore Handle when Top Bar is Hidden */}
          <AnimatePresence>
            {topBarHidden && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="absolute top-4 right-6 z-30 flex items-center gap-1.5 opacity-30 hover:opacity-100 transition-opacity duration-200"
              >
                <button
                  onClick={() => setTopBarHidden(false)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/55 backdrop-blur-xl border border-white/15 text-[11px] font-medium text-white shadow-lg hover:bg-black/75 transition-colors"
                  title="Показать верхние кнопки"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Панель</span>
                </button>
                <button
                  onClick={() => setImmersiveOpen(false)}
                  className="p-1.5 rounded-full bg-black/55 backdrop-blur-xl border border-white/15 text-white shadow-lg hover:bg-black/75 transition-colors"
                  title="Свернуть плеер"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Top Bar (hideable) */}
          <AnimatePresence initial={false}>
            {!topBarHidden && (
              <motion.div
                initial={{ opacity: 0, y: -18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -18 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="relative z-10 flex items-center justify-between px-8 py-5 shrink-0"
              >
                <button
                  onClick={() => setImmersiveOpen(false)}
                  className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-black/40 backdrop-blur-xl border border-white/10 hover:bg-white/[0.14] text-xs font-medium text-white transition-all shadow-lg"
                >
                  <ChevronDown className="w-4 h-4" />
                  Свернуть
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => setShowLyrics((v) => !v)}
                    className={`flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-semibold border backdrop-blur-xl transition-all ${
                      showLyrics
                        ? 'bg-white text-black border-white shadow-[0_0_24px_rgba(255,255,255,0.3)]'
                        : 'bg-black/40 text-zinc-300 hover:text-white border-white/[0.10] hover:bg-white/[0.10]'
                    }`}
                  >
                    <Mic2 className="w-3.5 h-3.5" />
                    <span>Текст</span>
                  </button>

                  {showLyrics && (
                    <>
                      {/* 4 Fullscreen Lyrics Positions */}
                      <div className="flex items-center gap-1 bg-black/40 backdrop-blur-xl p-1 rounded-2xl border border-white/[0.10]">
                        {(
                          [
                            { id: 'right', label: 'Справа' },
                            { id: 'left', label: 'Слева' },
                            { id: 'center', label: 'По центру' },
                            { id: 'cinema', label: 'Снизу' }
                          ] as Array<{ id: FullscreenLyricsPos; label: string }>
                        ).map((pos) => {
                          const active = (settings.fullscreenLyricsPos || 'right') === pos.id;
                          return (
                            <button
                              key={pos.id}
                              onClick={() => updateSettings({ fullscreenLyricsPos: pos.id })}
                              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-medium transition-colors ${
                                active ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
                              }`}
                            >
                              {pos.label}
                            </button>
                          );
                        })}
                      </div>

                      {/* Lyrics Animation Switcher right inside Fullscreen */}
                      <div className="flex items-center gap-1 bg-black/40 backdrop-blur-xl p-1 rounded-2xl border border-white/[0.10]">
                        {(
                          [
                            { id: 'kinetic', label: 'Wave' },
                            { id: 'fade-up', label: 'Fade Up' },
                            { id: 'words', label: 'Words' },
                            { id: 'slide', label: 'Slide' },
                            { id: 'karaoke', label: 'Karaoke' },
                            { id: 'minimal', label: 'Minimal' }
                          ] as Array<{ id: LyricsAnimStyle; label: string }>
                        ).map((anim) => {
                          const active = (settings.lyricsAnim || 'kinetic') === anim.id;
                          return (
                            <button
                              key={anim.id}
                              onClick={() => updateSettings({ lyricsAnim: anim.id })}
                              className={`px-2 py-1.5 rounded-xl text-[11px] font-medium transition-colors ${
                                active ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
                              }`}
                            >
                              {anim.label}
                            </button>
                          );
                        })}
                      </div>

                      {/* Quick Sync Offset Nudge */}
                      <div
                        className="flex items-center gap-0.5 px-2 py-1.5 rounded-2xl bg-black/40 backdrop-blur-xl border border-white/[0.10] text-[11px] font-mono text-zinc-300"
                        title="Подстройка синхронизации текста"
                      >
                        <button
                          onClick={() => setLyricsOffset((p) => Math.max(-2, Math.round((p - 0.2) * 10) / 10))}
                          className="p-0.5 hover:text-white"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <button onClick={() => setLyricsOffset(0)} className="px-1.5 hover:text-white">
                          {lyricsOffset > 0 ? `+${lyricsOffset.toFixed(1)}с` : `${lyricsOffset.toFixed(1)}с`}
                        </button>
                        <button
                          onClick={() => setLyricsOffset((p) => Math.min(2, Math.round((p + 0.2) * 10) / 10))}
                          className="p-0.5 hover:text-white"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </>
                  )}

                  <div className="flex items-center gap-1 bg-black/40 backdrop-blur-xl p-1 rounded-2xl border border-white/[0.10]">
                    {(
                      [
                        { id: 'spectrum', label: 'Spectrum', icon: <BarChart3 className="w-3.5 h-3.5" /> },
                        { id: 'mirror', label: 'Mirror', icon: <Sliders className="w-3.5 h-3.5" /> },
                        { id: 'waveform', label: 'Wave', icon: <Activity className="w-3.5 h-3.5" /> }
                      ] as Array<{ id: FullscreenViz; label: string; icon: React.ReactNode }>
                    ).map((m) => (
                      <button
                        key={m.id}
                        onClick={() => {
                          setVizMode(m.id);
                          setShowLyrics(false);
                        }}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                          !showLyrics && vizMode === m.id ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {m.icon}
                        {m.label}
                      </button>
                    ))}
                  </div>

                  <button
                    onClick={() => setTopBarHidden(true)}
                    className="p-2.5 rounded-2xl bg-black/40 backdrop-blur-xl border border-white/[0.10] text-zinc-400 hover:text-white hover:bg-white/[0.10] transition-all"
                    title="Скрыть верхние кнопки"
                  >
                    <EyeOff className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Center Content (supports 4 Fullscreen Lyrics Positions when Lyrics are active!) */}
          {showLyrics && (settings.fullscreenLyricsPos || 'right') === 'center' ? (
            /* ==================== LYRICS HERO-CENTER MODE ==================== */
            <div className="relative z-10 flex-1 min-h-0 flex flex-col max-w-4xl mx-auto w-full px-8 pb-6">
              <div className="flex-1 min-h-0">
                <SyncedLyrics variant="hero-center" align="center" syncOffset={lyricsOffset} />
              </div>

              {/* Compact Floating Mini Controls at Bottom */}
              <div className="shrink-0 mt-4 rounded-3xl mono-surface px-6 py-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      ref={coverBounceRef}
                      style={{ willChange: 'transform' }}
                      className={`w-12 h-12 overflow-hidden bg-zinc-950 border border-white/15 shrink-0 flex items-center justify-center ${coverShapeClass}`}
                    >
                      {currentTrack.coverUrl ? (
                        <img src={currentTrack.coverUrl} alt={currentTrack.title} className="w-full h-full object-cover" />
                      ) : (
                        <Music2 className="w-5 h-5 text-zinc-600" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold font-display text-white truncate">{currentTrack.title}</div>
                      <div className="text-xs text-zinc-400 truncate">{currentTrack.artist}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <motion.button whileTap={{ scale: 0.85 }} onClick={() => prevTrack()} className="p-1.5 text-zinc-300 hover:text-white">
                      <SkipBack className="w-5 h-5 fill-current" />
                    </motion.button>
                    <motion.button
                      whileTap={{ scale: 0.9 }}
                      onClick={() => togglePlay()}
                      className="w-11 h-11 rounded-full bg-white text-black flex items-center justify-center shadow-[0_0_24px_rgba(255,255,255,0.28)]"
                    >
                      {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
                    </motion.button>
                    <motion.button whileTap={{ scale: 0.85 }} onClick={() => nextTrack(false)} className="p-1.5 text-zinc-300 hover:text-white">
                      <SkipForward className="w-5 h-5 fill-current" />
                    </motion.button>
                    <button onClick={() => toggleLike(currentTrack)} className="p-2 rounded-xl hover:bg-white/[0.08]">
                      <Heart className={`w-4 h-4 ${currentTrack.isLiked ? 'fill-white text-white' : 'text-zinc-400'}`} />
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-[11px] font-mono text-zinc-400 w-10">{formatDuration(displayTime)}</span>
                  <div
                    ref={barRef}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                      setDragTime(calcTime(e.clientX));
                    }}
                    className="relative flex-1 h-4 flex items-center cursor-pointer touch-none"
                  >
                    <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
                      <div style={{ width: `${pct}%` }} className="h-full bg-white rounded-full" />
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-zinc-400 w-10 text-right">{formatDuration(duration)}</span>
                </div>
              </div>
            </div>
          ) : showLyrics && (settings.fullscreenLyricsPos || 'right') === 'cinema' ? (
            /* ==================== LYRICS CINEMA-BOTTOM MODE ==================== */
            <div className="relative z-10 flex-1 min-h-0 flex flex-col items-center max-w-5xl mx-auto w-full px-8 pb-6 gap-4 overflow-hidden">
              <div className="flex items-center gap-5 shrink-0">
                <div className="relative shrink-0">
                  <div
                    ref={coverGlowRef}
                    style={{ backgroundColor: coverBloomColor }}
                    className={`absolute -inset-3 blur-[36px] pointer-events-none ${coverShapeClass}`}
                  />
                  <div
                    ref={coverBounceRef}
                    style={{ willChange: 'transform' }}
                    className={`relative w-28 h-28 sm:w-32 sm:h-32 overflow-hidden bg-zinc-950 border border-white/15 shadow-2xl flex items-center justify-center ${coverShapeClass}`}
                  >
                    {currentTrack.coverUrl ? (
                      <img src={currentTrack.coverUrl} alt={currentTrack.title} className="w-full h-full object-cover" />
                    ) : (
                      <Music2 className="w-10 h-10 text-zinc-700" />
                    )}
                  </div>
                </div>

                <div className="space-y-1.5 max-w-lg min-w-0">
                  <div className="text-[10px] font-mono uppercase tracking-widest text-zinc-400">
                    Now Playing · {getDisplayPlays(currentTrack)}
                  </div>
                  <h1 className="text-xl sm:text-2xl font-bold font-display text-white leading-tight truncate">
                    {currentTrack.title}
                  </h1>
                  <div className="text-xs text-zinc-400 truncate">{currentTrack.artist}</div>
                  <div className="flex items-center gap-3.5 pt-1.5">
                    <motion.button whileTap={{ scale: 0.85 }} onClick={() => prevTrack()} className="p-1.5 text-zinc-300 hover:text-white">
                      <SkipBack className="w-4 h-4 fill-current" />
                    </motion.button>
                    <motion.button
                      whileTap={{ scale: 0.9 }}
                      onClick={() => togglePlay()}
                      className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center shadow-[0_0_24px_rgba(255,255,255,0.28)]"
                    >
                      {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
                    </motion.button>
                    <motion.button whileTap={{ scale: 0.85 }} onClick={() => nextTrack(false)} className="p-1.5 text-zinc-300 hover:text-white">
                      <SkipForward className="w-4 h-4 fill-current" />
                    </motion.button>
                    <span className="text-[11px] font-mono text-zinc-400 ml-1">
                      {formatDuration(displayTime)} / {formatDuration(duration)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex-1 min-h-0 w-full rounded-3xl mono-surface overflow-hidden">
                <SyncedLyrics variant="cinema" align="center" syncOffset={lyricsOffset} />
              </div>
            </div>
          ) : (
            /* ==================== STANDARD SPLIT / LEFT-LYRICS / RIGHT-LYRICS / VISUALIZER ==================== */
            <div
              className={`relative z-10 flex-1 min-h-0 px-10 pb-8 flex items-center justify-center ${
                !showLyrics && isCentered
                  ? 'flex-col gap-7 text-center'
                  : 'grid grid-cols-1 lg:grid-cols-2 gap-10 max-w-6xl mx-auto w-full'
              }`}
            >
              {/* Bass-Reactive Bouncing Cover (moves right when Lyrics Pos = 'left') */}
              <div
                className={`flex flex-col items-center justify-center relative ${
                  showLyrics && settings.fullscreenLyricsPos === 'left' ? 'lg:order-2' : 'lg:order-1'
                }`}
              >
                <div className="relative flex items-center justify-center">
                  {/* Bass-Reactive Glow Halo */}
                  <div
                    ref={coverGlowRef}
                    style={{ backgroundColor: coverBloomColor }}
                    className={`absolute -inset-6 blur-[64px] pointer-events-none transition-colors duration-700 ${coverShapeClass}`}
                  />

                  <AnimatePresence mode="wait" custom={trackDirection}>
                    <motion.div
                      key={currentTrack.id}
                      initial={{ opacity: 0, x: trackDirection * 36, scale: 0.92 }}
                      animate={{ opacity: 1, x: 0, scale: 1 }}
                      exit={{ opacity: 0, x: trackDirection * -36, scale: 0.92 }}
                      transition={{ type: 'spring', stiffness: 240, damping: 24 }}
                    >
                      <div
                        ref={coverBounceRef}
                        style={{ willChange: 'transform' }}
                        className={`relative overflow-hidden bg-zinc-950 border border-white/20 shadow-[0_28px_90px_rgba(0,0,0,0.92)] flex items-center justify-center ${coverShapeClass} ${
                          isCinema
                            ? 'w-80 h-80 sm:w-[400px] sm:h-[400px]'
                            : !showLyrics && isCentered
                              ? 'w-60 h-60 sm:w-68 sm:h-68'
                              : 'w-72 h-72 sm:w-80 sm:h-80'
                        }`}
                      >
                        {currentTrack.coverUrl ? (
                          <img src={currentTrack.coverUrl} alt={currentTrack.title} className="w-full h-full object-cover" />
                        ) : (
                          <Music2 className="w-20 h-20 text-zinc-700" />
                        )}
                        <div className="absolute inset-0 ring-1 ring-inset ring-white/15 pointer-events-none rounded-[inherit]" />
                        {settings.fullscreenCoverAnim === 'vinyl' && (
                          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                            <div className="w-16 h-16 rounded-full bg-black/80 border-2 border-white/25 shadow-inner flex items-center justify-center">
                              <div className="w-4 h-4 rounded-full bg-zinc-200" />
                            </div>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>

              {/* Track Info + Lyrics / Visualizer + Controls */}
              <div
                className={`space-y-5 w-full max-w-2xl ${
                  showLyrics && settings.fullscreenLyricsPos === 'left' ? 'lg:order-1' : 'lg:order-2'
                }`}
              >
                <div className={`flex items-start gap-4 ${!showLyrics && isCentered ? 'justify-center' : 'justify-between'}`}>
                  <div className="min-w-0">
                    <div className="text-[11px] font-mono uppercase tracking-widest text-zinc-400 mb-1">
                      Now Playing · {currentTrack.source.toUpperCase()} · {getDisplayPlays(currentTrack)}
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-bold font-display leading-tight text-white truncate">
                      {currentTrack.title}
                    </h1>
                    <button
                      onClick={() => {
                        setImmersiveOpen(false);
                        openArtistProfile(currentTrack.artist);
                      }}
                      className="text-base text-zinc-400 hover:text-white hover:underline mt-1 truncate"
                    >
                      {currentTrack.artist}
                    </button>
                  </div>

                  {!(!showLyrics && isCentered) && (
                    <button
                      onClick={() => toggleLike(currentTrack)}
                      className="p-3 rounded-2xl bg-white/[0.08] hover:bg-white/[0.15] transition-colors shrink-0"
                    >
                      <Heart
                        className={`w-5 h-5 ${
                          currentTrack.isLiked ? 'fill-white text-white' : 'text-zinc-300'
                        }`}
                      />
                    </button>
                  )}
                </div>

                {showLyrics ? (
                  <div className="h-[380px] sm:h-[430px] rounded-3xl bg-black/35 backdrop-blur-2xl border border-white/[0.10] shadow-[0_20px_60px_rgba(0,0,0,0.55)] overflow-hidden">
                    <SyncedLyrics variant="fullscreen" syncOffset={lyricsOffset} />
                  </div>
                ) : (
                  vizMode !== 'none' && (
                    <div className="rounded-3xl bg-black/35 backdrop-blur-2xl border border-white/[0.10] shadow-[0_20px_60px_rgba(0,0,0,0.55)] p-4">
                      <canvas ref={canvasRef} width={540} height={isCentered ? 96 : 126} className={`w-full ${isCentered ? 'h-[96px]' : 'h-[126px]'}`} />
                    </div>
                  )
                )}

                {/* Drag-to-Seek Timeline */}
                <div className="space-y-3">
                  <div
                    ref={barRef}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                      setDragTime(calcTime(e.clientX));
                    }}
                    className="relative h-5 flex items-center cursor-pointer group touch-none"
                  >
                    <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden group-hover:h-2 transition-[height]">
                      <div
                        style={{
                          width: `${pct}%`,
                          background: `linear-gradient(90deg, ${coverBloomColor || '#ffffff'}, #ffffff)`
                        }}
                        className="h-full rounded-full"
                      />
                    </div>
                    <div
                      style={{
                        left: `${pct}%`,
                        boxShadow: `0 0 18px ${coverBloomColor || '#ffffff'}`
                      }}
                      className="w-4 h-4 rounded-full bg-white absolute -translate-x-1/2 pointer-events-none transition-transform group-hover:scale-110"
                    />
                  </div>
                  <div className="flex justify-between text-xs font-mono text-zinc-400">
                    <span>{formatDuration(displayTime)}</span>
                    <span>{formatDuration(duration)}</span>
                  </div>

                  <div className="flex items-center justify-center gap-6 pt-1">
                    <motion.button
                      whileHover={{ scale: 1.08 }}
                      whileTap={{ scale: 0.85, x: -3 }}
                      onClick={() => prevTrack()}
                      className="p-2.5 rounded-full text-zinc-300 hover:text-white hover:bg-white/[0.08] transition-colors"
                    >
                      <SkipBack className="w-6 h-6 fill-current" />
                    </motion.button>
                    <motion.button
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.92 }}
                      onClick={() => togglePlay()}
                      style={{ boxShadow: `0 0 42px ${colorWithAlpha(coverBloomColor, 0.35)}` }}
                      className="w-16 h-16 rounded-full bg-white text-black flex items-center justify-center"
                    >
                      {isPlaying ? <Pause className="w-7 h-7 fill-current" /> : <Play className="w-7 h-7 fill-current ml-1" />}
                    </motion.button>
                    <motion.button
                      whileHover={{ scale: 1.08 }}
                      whileTap={{ scale: 0.85, x: 3 }}
                      onClick={() => nextTrack(false)}
                      className="p-2.5 rounded-full text-zinc-300 hover:text-white hover:bg-white/[0.08] transition-colors"
                    >
                      <SkipForward className="w-6 h-6 fill-current" />
                    </motion.button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
};
