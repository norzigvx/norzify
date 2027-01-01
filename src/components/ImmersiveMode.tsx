import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronDown,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Heart,
  Music2,
  Mic2,
  Minus,
  Plus,
  Eye,
  EyeOff,
  Settings,
  X,
  Shuffle,
  Repeat,
  Repeat1
} from 'lucide-react';
import { audioEngine, usePlayerStore } from '../store/usePlayerStore';
import {
  FullscreenCoverAnim,
  FullscreenCoverShape,
  FullscreenLayout,
  FullscreenLyricsPos,
  FullscreenViz
} from '../types';
import { formatDuration, getDisplayPlays } from '../utils/format';
import { SyncedLyrics } from './SyncedLyrics';
import { ArtistCredits } from './ArtistCredits';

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

interface Star3D {
  x: number;
  y: number;
  z: number;
  size: number;
  twinkle: number;
  isDust: boolean;
}

const FALLBACK_PREVIEW_TRACK = {
  id: 'norzify-fs-preview',
  title: 'Norzify Fullscreen',
  artist: 'Выберите трек',
  album: '',
  duration: 180,
  source: 'soundcloud' as const,
  sourceUrl: null,
  localPath: null,
  coverUrl: null,
  isOfflineReady: false,
  isLiked: false,
  replayGainDb: 0,
  addedAt: 0,
  lastPlayedAt: null,
  playCount: 0
};

export const ImmersiveMode: React.FC<{ embeddedPreview?: boolean; previewWidth?: number }> = ({
  embeddedPreview = false,
  previewWidth
}) => {
  const {
    immersiveOpen,
    setImmersiveOpen,
    currentTrack: storeTrack,
    trackDirection,
    coverBloomColor,
    isPlaying,
    currentTime,
    duration,
    shuffle,
    repeat,
    settings,
    togglePlay,
    nextTrack,
    prevTrack,
    seek,
    toggleLike,
    toggleShuffle,
    cycleRepeat,
    openArtistProfile,
    updateSettings
  } = usePlayerStore();

  const isActive = embeddedPreview || immersiveOpen;
  const currentTrack = storeTrack || (embeddedPreview ? FALLBACK_PREVIEW_TRACK : null);

  const spaceCanvasRef = useRef<HTMLCanvasElement>(null);
  const vizCanvasRef = useRef<HTMLCanvasElement>(null);
  const coverBounceRef = useRef<HTMLDivElement>(null);
  const coverGlowRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  const [showLyrics, setShowLyrics] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [topBarHidden, setTopBarHidden] = useState(false);
  const [lyricsOffset, setLyricsOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [dragTime, setDragTime] = useState(0);
  const [coverTilt, setCoverTilt] = useState({ rx: 0, ry: 0 });

  const isPlayingRef = useRef(isPlaying);
  const settingsRef = useRef(settings);
  const bloomColorRef = useRef(coverBloomColor || '#FFFFFF');
  const bassEnergyRef = useRef(0);
  const mouseRef = useRef({ x: 0, y: 0, tx: 0, ty: 0 });

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);
  useEffect(() => {
    bloomColorRef.current = coverBloomColor || '#FFFFFF';
  }, [coverBloomColor]);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  // Escape closes settings drawer first, then Fullscreen Mode (skip when embedded live in Settings)
  useEffect(() => {
    if (!immersiveOpen || embeddedPreview) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (settingsOpen) setSettingsOpen(false);
        else setImmersiveOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [immersiveOpen, embeddedPreview, settingsOpen, setImmersiveOpen]);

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

  // 1. 60fps 3D Deep-Space Starfield & Cosmic Dust Engine (like Taste Map!)
  const space3dEnabled = settings.fullscreenSpace3d ?? true;
  const cosmicDustEnabled = settings.cosmicDust ?? true;
  useEffect(() => {
    if (!isActive || !space3dEnabled || settings.gameMode) return;
    const canvas = spaceCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let w = window.innerWidth;
    let h = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const onMouse = (e: MouseEvent) => {
      mouseRef.current.tx = (e.clientX / Math.max(1, w) - 0.5) * 1.1;
      mouseRef.current.ty = (e.clientY / Math.max(1, h) - 0.5) * 1.1;
    };
    window.addEventListener('mousemove', onMouse, { passive: true });

    const stars: Star3D[] = [];
    for (let i = 0; i < 210; i++) {
      stars.push({
        x: (Math.random() - 0.5) * 2.4,
        y: (Math.random() - 0.5) * 2.4,
        z: 0.1 + Math.random() * 1.9,
        size: 0.7 + Math.random() * 1.7,
        twinkle: Math.random() * Math.PI * 2,
        isDust: false
      });
    }
    if (cosmicDustEnabled) {
      for (let i = 0; i < 36; i++) {
        stars.push({
          x: (Math.random() - 0.5) * 2.2,
          y: (Math.random() - 0.5) * 2.2,
          z: 0.3 + Math.random() * 1.7,
          size: 3.5 + Math.random() * 7,
          twinkle: Math.random() * Math.PI * 2,
          isDust: true
        });
      }
    }

    let t = 0;
    const draw = () => {
      t += 0.016;
      mouseRef.current.x += (mouseRef.current.tx - mouseRef.current.x) * 0.045;
      mouseRef.current.y += (mouseRef.current.ty - mouseRef.current.y) * 0.045;

      const playing = isPlayingRef.current;
      const bass = bassEnergyRef.current;
      const bloom = bloomColorRef.current;
      const speed = playing ? 0.0022 + bass * 0.0085 : 0.0008;

      ctx.clearRect(0, 0, w, h);

      // Subtle drifting cosmic nebula wash colored by current cover
      const cx = w * 0.5 - mouseRef.current.x * 75;
      const cy = h * 0.48 - mouseRef.current.y * 55;
      const neb = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.max(w, h) * 0.58);
      neb.addColorStop(0, colorWithAlpha(bloom, 0.22 + bass * 0.14));
      neb.addColorStop(0.5, colorWithAlpha(bloom, 0.07));
      neb.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = neb;
      ctx.fillRect(0, 0, w, h);

      // Project 3D stars flying smoothly through space
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        s.z -= speed * (s.isDust ? 0.75 : 1);
        if (s.z <= 0.08) {
          s.z = 2.0;
          s.x = (Math.random() - 0.5) * 2.4;
          s.y = (Math.random() - 0.5) * 2.4;
        }
        const invZ = 1 / s.z;
        const px = w * 0.5 + (s.x - mouseRef.current.x * 0.35) * w * 0.48 * invZ;
        const py = h * 0.5 + (s.y - mouseRef.current.y * 0.35) * h * 0.48 * invZ;
        if (px < -40 || px > w + 40 || py < -40 || py > h + 40) continue;

        const depthAlpha = Math.min(1, (2.0 - s.z) * 0.68) * (0.65 + 0.35 * Math.sin(t * 2.1 + s.twinkle));
        const r = Math.max(0.4, s.size * invZ * 0.75);

        if (s.isDust) {
          const dg = ctx.createRadialGradient(px, py, 0, px, py, r * 2.8);
          dg.addColorStop(0, colorWithAlpha(bloom, depthAlpha * 0.22));
          dg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = dg;
          ctx.beginPath();
          ctx.arc(px, py, r * 2.8, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(255,255,255,${(depthAlpha * 0.85).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMouse);
    };
  }, [isActive, space3dEnabled, cosmicDustEnabled, settings.gameMode]);

  // 2. 60fps Audio Visualizer (Spectrum / Mirror / Wave) + Bass Beat-Bounce Cover Engine
  useEffect(() => {
    if (!isActive) return;
    let rafId = 0;
    let smoothBass = 0;
    let vinylAngle = 0;
    let tick = 0;
    const peaks = new Float32Array(72);

    const render = () => {
      tick += 0.036;
      const st = settingsRef.current;
      const vizMode = st.fullscreenViz || 'spectrum';
      const playing = isPlayingRef.current;
      const bloom = bloomColorRef.current;
      const freq = audioEngine.getFrequencyData();

      let bassRaw = 0;
      if (freq.length > 0 && playing) {
        for (let i = 0; i < Math.min(14, freq.length); i++) bassRaw += freq[i];
        bassRaw = bassRaw / (Math.min(14, freq.length) * 255);
      }
      smoothBass += (bassRaw - smoothBass) * 0.22;
      bassEnergyRef.current = smoothBass;

      // Real-Time Cover Animation
      const coverEl = coverBounceRef.current;
      const glowEl = coverGlowRef.current;
      if (coverEl) {
        const anim = st.fullscreenCoverAnim || 'bounce';
        const strength = st.fullscreenBounceStrength ?? 1.2;
        if (anim === 'bounce') {
          const boost = playing ? Math.pow(smoothBass, 1.35) * 0.13 * strength : 0;
          coverEl.style.transform = `scale(${(1 + boost).toFixed(4)})`;
        } else if (anim === 'pulse') {
          const pulse = playing ? Math.sin(tick * 2.2) * 0.032 + smoothBass * 0.055 * strength : 0;
          coverEl.style.transform = `scale(${(1 + pulse).toFixed(4)})`;
        } else if (anim === 'float') {
          const fy = Math.sin(tick * 1.1) * 10;
          const boost = playing ? smoothBass * 0.045 * strength : 0;
          coverEl.style.transform = `translateY(${fy.toFixed(1)}px) scale(${(1 + boost).toFixed(4)})`;
        } else if (anim === 'vinyl') {
          if (playing) vinylAngle = (vinylAngle + 0.42) % 360;
          const boost = playing ? smoothBass * 0.045 * strength : 0;
          coverEl.style.transform = `rotate(${vinylAngle.toFixed(2)}deg) scale(${(1 + boost).toFixed(4)})`;
        } else {
          coverEl.style.transform = 'none';
        }
      }
      if (glowEl) {
        const gScale = 1 + (playing ? smoothBass * 0.34 : 0);
        const gOp = playing ? 0.44 + smoothBass * 0.42 : 0.25;
        glowEl.style.transform = `scale(${gScale.toFixed(3)})`;
        glowEl.style.opacity = `${Math.min(0.95, gOp).toFixed(3)}`;
      }

      // Draw Visualizer Canvas
      const canvas = vizCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const cw = canvas.clientWidth || 640;
          const ch = canvas.clientHeight || 110;
          if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
            canvas.width = Math.round(cw * dpr);
            canvas.height = Math.round(ch * dpr);
          }
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, cw, ch);

          if (vizMode === 'spectrum') {
            const bars = 68;
            const gap = 4;
            const bw = Math.max(2, (cw - gap * (bars - 1)) / bars);
            const baseline = ch * 0.76;

            for (let i = 0; i < bars; i++) {
              const binIdx = Math.floor((i / bars) * Math.min(freq.length * 0.65, 160));
              const raw = freq.length && playing ? freq[binIdx] / 255 : 0.04 + 0.03 * Math.sin(tick * 1.8 + i * 0.35);
              const val = Math.pow(raw, 1.15);
              const bh = Math.max(3, val * baseline * 0.92);
              peaks[i] = Math.max(bh, peaks[i] - 0.85);
              const x = i * (bw + gap);

              const grad = ctx.createLinearGradient(x, baseline, x, baseline - bh);
              grad.addColorStop(0, colorWithAlpha(bloom, 0.45));
              grad.addColorStop(0.65, colorWithAlpha(bloom, 0.92));
              grad.addColorStop(1, '#ffffff');
              ctx.fillStyle = grad;
              ctx.shadowColor = colorWithAlpha(bloom, 0.7);
              ctx.shadowBlur = 10;
              ctx.beginPath();
              ctx.roundRect(x, baseline - bh, bw, bh, bw * 0.5);
              ctx.fill();

              // Peak hold glowing dot
              ctx.shadowBlur = 6;
              ctx.fillStyle = 'rgba(255,255,255,0.88)';
              ctx.beginPath();
              ctx.roundRect(x, baseline - peaks[i] - 4, bw, 2.2, 1.5);
              ctx.fill();

              // Soft glass reflection underneath
              ctx.shadowBlur = 0;
              const reflH = Math.min(ch - baseline - 2, bh * 0.32);
              const rGrad = ctx.createLinearGradient(x, baseline + 2, x, baseline + 2 + reflH);
              rGrad.addColorStop(0, colorWithAlpha(bloom, 0.28));
              rGrad.addColorStop(1, 'rgba(0,0,0,0)');
              ctx.fillStyle = rGrad;
              ctx.beginPath();
              ctx.roundRect(x, baseline + 2, bw, reflH, bw * 0.4);
              ctx.fill();
            }
          } else if (vizMode === 'mirror') {
            const halfBars = 34;
            const gap = 4;
            const totalBars = halfBars * 2;
            const bw = Math.max(2, (cw - gap * (totalBars - 1)) / totalBars);
            const midY = ch * 0.5;

            // Center luminous horizon line
            ctx.fillStyle = colorWithAlpha(bloom, 0.35);
            ctx.fillRect(0, midY - 0.5, cw, 1);

            for (let i = 0; i < halfBars; i++) {
              const binIdx = Math.floor((i / halfBars) * Math.min(freq.length * 0.6, 130));
              const raw = freq.length && playing ? freq[binIdx] / 255 : 0.06 + 0.04 * Math.sin(tick * 2 + i * 0.4);
              const bh = Math.max(3, Math.pow(raw, 1.1) * midY * 0.88);
              const lx = cw * 0.5 - (i + 1) * (bw + gap);
              const rx = cw * 0.5 + i * (bw + gap);

              const g = ctx.createLinearGradient(0, midY - bh, 0, midY + bh);
              g.addColorStop(0, '#ffffff');
              g.addColorStop(0.5, colorWithAlpha(bloom, 0.92));
              g.addColorStop(1, '#ffffff');
              ctx.fillStyle = g;
              ctx.shadowColor = colorWithAlpha(bloom, 0.72);
              ctx.shadowBlur = 12;

              ctx.beginPath();
              ctx.roundRect(lx, midY - bh, bw, bh * 2, bw * 0.5);
              ctx.roundRect(rx, midY - bh, bw, bh * 2, bw * 0.5);
              ctx.fill();
            }
            ctx.shadowBlur = 0;
          } else if (vizMode === 'waveform') {
            const waveData = audioEngine.getWaveformData();
            const midY = ch * 0.5;
            const layers = [
              { color: colorWithAlpha(bloom, 0.32), width: 6, amp: 1.22, phase: 0.4 },
              { color: colorWithAlpha(bloom, 0.78), width: 2.6, amp: 1.0, phase: 0.15 },
              { color: '#ffffff', width: 1.4, amp: 0.85, phase: 0 }
            ];
            for (const lay of layers) {
              ctx.save();
              ctx.strokeStyle = lay.color;
              ctx.lineWidth = lay.width;
              ctx.shadowColor = colorWithAlpha(bloom, 0.85);
              ctx.shadowBlur = lay.width * 3;
              ctx.beginPath();
              const pts = 96;
              for (let i = 0; i <= pts; i++) {
                const f = i / pts;
                const x = f * cw;
                const env = Math.sin(f * Math.PI);
                let sample = 0;
                if (waveData.length > 0 && playing) {
                  const wi = Math.min(waveData.length - 1, Math.floor(f * waveData.length));
                  sample = (waveData[wi] - 128) / 128;
                } else {
                  sample = Math.sin(f * Math.PI * 5 + tick * 2.2 + lay.phase) * 0.14;
                }
                const y = midY + sample * midY * 0.82 * env * lay.amp;
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
              }
              ctx.stroke();
              ctx.restore();
            }
          }
        }
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [isActive]);

  const layout = settings.fullscreenLayout || 'split';
  const lyricsPos = settings.fullscreenLyricsPos || 'right';
  const infoPos = settings.fullscreenInfoPos || 'below';
  const coverShape = settings.fullscreenCoverShape || 'rounded';
  const progressStyle = settings.fullscreenProgressStyle || 'glow';
  const trackAnim = settings.fullscreenTrackAnim || 'portal';
  const tilt3dEnabled = settings.fullscreenTilt3d ?? true;
  const vizMode = settings.fullscreenViz || 'spectrum';

  const displayedTime = isDragging ? dragTime : currentTime;
  const progressPct = duration > 0 ? Math.max(0, Math.min(100, (displayedTime / duration) * 100)) : 0;

  const coverShapeClass =
    coverShape === 'square'
      ? 'rounded-lg'
      : coverShape === 'circle' || coverShape === 'vinyl'
        ? 'rounded-full'
        : 'rounded-[32px]';

  const trackVariants =
    trackAnim === 'slide'
      ? {
          initial: { opacity: 0, x: trackDirection >= 0 ? 70 : -70, scale: 0.94 },
          animate: { opacity: 1, x: 0, scale: 1 },
          exit: { opacity: 0, x: trackDirection >= 0 ? -70 : 70, scale: 0.94 }
        }
      : trackAnim === 'fade'
        ? {
            initial: { opacity: 0 },
            animate: { opacity: 1 },
            exit: { opacity: 0 }
          }
        : trackAnim === 'flip3d'
          ? {
              initial: { opacity: 0, rotateY: trackDirection >= 0 ? 55 : -55, scale: 0.88 },
              animate: { opacity: 1, rotateY: 0, scale: 1 },
              exit: { opacity: 0, rotateY: trackDirection >= 0 ? -55 : 55, scale: 0.88 }
            }
          : {
              // 'portal' Cosmic emergence
              initial: { opacity: 0, scale: 0.82, filter: 'blur(12px)', y: 18 },
              animate: { opacity: 1, scale: 1, filter: 'blur(0px)', y: 0 },
              exit: { opacity: 0, scale: 1.12, filter: 'blur(10px)', y: -14 }
            };

  const trackInfoBlock = currentTrack && (
    <AnimatePresence mode="wait">
      <motion.div
        key={`info-${currentTrack.id}`}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className={`space-y-1.5 ${
          layout === 'split' && !showLyrics && infoPos !== 'below' ? 'text-left' : 'text-center'
        }`}
      >
        <h2 className="text-2xl sm:text-3xl font-druk tracking-tight text-white leading-tight line-clamp-2 drop-shadow-[0_4px_24px_rgba(0,0,0,0.65)]">
          {currentTrack.title}
        </h2>
        <div className="flex items-center justify-center gap-2.5 flex-wrap">
          <ArtistCredits
            artist={currentTrack.artist}
            title={currentTrack.title}
            showAvatars
            avatarSizeClass="w-5 h-5"
            textClassName="text-sm sm:text-base font-medium text-zinc-300 hover:text-white"
            onSelectArtist={(name) => {
              setImmersiveOpen(false);
              openArtistProfile(name);
            }}
          />
          {getDisplayPlays(currentTrack) && (
            <span className="text-xs font-mono text-zinc-500">· {getDisplayPlays(currentTrack)}</span>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );

  return (
    <AnimatePresence>
      {isActive && currentTrack && (
        <motion.div
          initial={{ opacity: 0, scale: embeddedPreview ? 0.99 : 0.96, filter: embeddedPreview ? 'none' : 'blur(10px)' }}
          animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
          exit={{ opacity: 0, scale: embeddedPreview ? 0.99 : 1.03, filter: embeddedPreview ? 'none' : 'blur(10px)' }}
          transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
          style={
            embeddedPreview && previewWidth
              ? { width: previewWidth, right: 'auto' }
              : undefined
          }
          className={`${
            embeddedPreview ? 'absolute inset-y-0 left-0 z-[45]' : 'fixed inset-0 z-[100]'
          } bg-[#040408] text-white overflow-hidden flex flex-col select-none`}
        >
          {/* Blurred Cover Ambient Layer */}
          {settings.fullscreenBlur && currentTrack.coverUrl && (
            <AnimatePresence mode="wait">
              <motion.img
                key={currentTrack.coverUrl}
                src={currentTrack.coverUrl}
                alt=""
                initial={{ opacity: 0 }}
                animate={{ opacity: 0.24 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.8 }}
                className="pointer-events-none absolute inset-0 w-full h-full object-cover blur-[90px] scale-125"
              />
            </AnimatePresence>
          )}

          {/* 3D Cosmic Space Starfield Canvas */}
          {space3dEnabled && !settings.gameMode && (
            <canvas
              ref={spaceCanvasRef}
              className="pointer-events-none absolute inset-0 w-full h-full z-[1]"
            />
          )}

          {/* Subtle Atmospheric Radial Vignette */}
          <div
            className="pointer-events-none absolute inset-0 z-[2]"
            style={{
              background:
                'radial-gradient(ellipse 80% 75% at 50% 50%, rgba(4,4,8,0.12) 0%, rgba(4,4,8,0.78) 100%)'
            }}
          />

          {/* ==================== TOP FLOATING HEADER ==================== */}
          {!embeddedPreview && (
          <div className="relative z-30 flex items-center justify-between px-6 sm:px-8 pt-5 pb-2 shrink-0">
            <div className="flex items-center gap-3">
              {!topBarHidden && (
                <button
                  type="button"
                  onClick={() => setImmersiveOpen(false)}
                  className="px-3.5 py-2 rounded-2xl bg-white/[0.06] hover:bg-white/[0.14] backdrop-blur-xl border border-white/[0.10] text-xs font-semibold text-zinc-200 hover:text-white flex items-center gap-1.5 transition-all"
                >
                  <ChevronDown className="w-4 h-4" />
                  <span>Свернуть</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {!topBarHidden && (
                <button
                  type="button"
                  onClick={() => setShowLyrics((v) => !v)}
                  className={`px-3.5 py-2 rounded-2xl backdrop-blur-xl border text-xs font-semibold flex items-center gap-1.5 transition-all ${
                    showLyrics
                      ? 'bg-white text-black border-white shadow-[0_0_24px_rgba(255,255,255,0.28)]'
                      : 'bg-white/[0.06] hover:bg-white/[0.14] border-white/[0.10] text-zinc-200 hover:text-white'
                  }`}
                  title="Текст песни"
                >
                  <Mic2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Текст</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setTopBarHidden((v) => !v)}
                className="w-9 h-9 rounded-2xl bg-white/[0.06] hover:bg-white/[0.14] backdrop-blur-xl border border-white/[0.10] text-zinc-300 hover:text-white flex items-center justify-center transition-all"
                title={topBarHidden ? 'Показать панель' : 'Скрыть панель'}
              >
                {topBarHidden ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              </button>

              {/* Top-Right Fullscreen Settings Gear Icon */}
              <motion.button
                type="button"
                whileHover={{ rotate: 45 }}
                whileTap={{ scale: 0.92 }}
                onClick={() => setSettingsOpen((v) => !v)}
                className={`w-9 h-9 rounded-2xl backdrop-blur-xl border flex items-center justify-center transition-all ${
                  settingsOpen
                    ? 'bg-white text-black border-white shadow-[0_0_24px_rgba(255,255,255,0.35)]'
                    : 'bg-white/[0.06] hover:bg-white/[0.14] border-white/[0.10] text-zinc-200 hover:text-white'
                }`}
                title="Настройки Fullscreen Mode"
              >
                <Settings className="w-4 h-4" />
              </motion.button>
            </div>
          </div>
          )}

          {/* ==================== MAIN 3D STAGE (COVER + LYRICS) ==================== */}
          <div className="relative z-10 flex-1 min-h-0 flex items-center justify-center px-6 sm:px-12 py-4">
            <div
              className={`w-full max-w-6xl h-full flex items-center justify-center gap-10 ${
                showLyrics && lyricsPos === 'left'
                  ? 'flex-col lg:flex-row-reverse'
                  : showLyrics && lyricsPos === 'bottom'
                    ? 'flex-col'
                    : showLyrics
                      ? 'flex-col lg:flex-row'
                      : 'flex-col'
              }`}
            >
              {/* 3D Floating Cover + Info Column */}
              <div
                className={`flex items-center justify-center gap-6 ${
                  infoPos === 'beside' && !showLyrics ? 'flex-col md:flex-row' : 'flex-col'
                } ${showLyrics && lyricsPos !== 'bottom' ? 'lg:w-[44%] shrink-0' : 'w-full max-w-xl'}`}
              >
                {infoPos === 'top' && trackInfoBlock}

                {/* 3D Perspective Cover Container */}
                <div
                  style={{ perspective: '1100px' }}
                  onMouseMove={(e) => {
                    if (!tilt3dEnabled) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const px = (e.clientX - rect.left) / rect.width - 0.5;
                    const py = (e.clientY - rect.top) / rect.height - 0.5;
                    setCoverTilt({ rx: -py * 18, ry: px * 18 });
                  }}
                  onMouseLeave={() => setCoverTilt({ rx: 0, ry: 0 })}
                  className="relative flex items-center justify-center"
                >
                  {/* Dynamic Beat-Reactive Cover Bloom */}
                  {settings.fullscreenGlow && (
                    <div
                      ref={coverGlowRef}
                      style={{
                        background: `radial-gradient(circle, ${colorWithAlpha(coverBloomColor, 0.72)} 0%, ${colorWithAlpha(coverBloomColor, 0.22)} 48%, transparent 72%)`,
                        transition: 'background 0.8s ease'
                      }}
                      className="pointer-events-none absolute -inset-16 rounded-full blur-[65px] will-change-transform"
                    />
                  )}

                  <div
                    style={{
                      transform: tilt3dEnabled
                        ? `rotateX(${coverTilt.rx}deg) rotateY(${coverTilt.ry}deg)`
                        : 'none',
                      transition:
                        coverTilt.rx === 0 && coverTilt.ry === 0
                          ? 'transform 0.55s cubic-bezier(0.22, 1, 0.36, 1)'
                          : 'transform 0.08s ease-out'
                    }}
                  >
                    <div ref={coverBounceRef} className="will-change-transform">
                      <AnimatePresence mode="wait">
                        <motion.div
                          key={currentTrack.id}
                          initial={trackVariants.initial}
                          animate={trackVariants.animate}
                          exit={trackVariants.exit}
                          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                          style={{
                            boxShadow: `0 30px 90px rgba(0,0,0,0.78), 0 0 48px ${colorWithAlpha(coverBloomColor, 0.28)}`
                          }}
                          className={`relative overflow-hidden border border-white/[0.18] bg-zinc-950 flex items-center justify-center ${coverShapeClass} ${
                            showLyrics && lyricsPos === 'bottom'
                              ? 'w-44 h-44 sm:w-52 sm:h-52'
                              : layout === 'minimal'
                                ? 'w-60 h-60 sm:w-72 sm:h-72'
                                : 'w-64 h-64 sm:w-80 sm:h-80'
                          }`}
                        >
                          {currentTrack.coverUrl ? (
                            <img
                              src={currentTrack.coverUrl}
                              alt={currentTrack.title}
                              draggable={false}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Music2 className="w-16 h-16 text-zinc-600" />
                          )}
                          {/* Vinyl center hole for vinyl shape */}
                          {coverShape === 'vinyl' && (
                            <div className="absolute w-12 h-12 rounded-full bg-[#06060a] border-4 border-white/25 shadow-inner" />
                          )}
                        </motion.div>
                      </AnimatePresence>
                    </div>
                  </div>
                </div>

                {infoPos !== 'top' && trackInfoBlock}
              </div>

              {/* Synced Lyrics Panel */}
              <AnimatePresence>
                {showLyrics && (
                  <motion.div
                    initial={{ opacity: 0, x: lyricsPos === 'left' ? -24 : 24 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: lyricsPos === 'left' ? -24 : 24 }}
                    transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                    className={`min-h-0 flex flex-col rounded-[28px] bg-black/35 backdrop-blur-2xl border border-white/[0.08] p-5 overflow-hidden ${
                      lyricsPos === 'bottom'
                        ? 'w-full max-w-3xl h-52'
                        : 'flex-1 w-full h-[70%] max-h-[540px]'
                    }`}
                  >
                    <SyncedLyrics
                      variant={layout === 'cinema' ? 'cinema' : 'fullscreen'}
                      align={lyricsPos === 'bottom' || lyricsPos === 'center' ? 'center' : 'left'}
                      syncOffset={lyricsOffset}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* ==================== BOTTOM AUDIO VISUALIZER + PROGRESS + CONTROLS ==================== */}
          <div className="relative z-20 px-6 sm:px-12 pb-7 pt-1 max-w-4xl w-full mx-auto space-y-4 shrink-0">
            {/* Upgraded Neon/Cosmic Visualizer */}
            {vizMode !== 'none' && (
              <div className="w-full h-20 sm:h-24 pointer-events-none">
                <canvas ref={vizCanvasRef} className="w-full h-full block" />
              </div>
            )}

            {/* Fullscreen-Only Custom Progress Bar */}
            <div className="space-y-1.5">
              <div
                ref={barRef}
                onPointerDown={(e) => {
                  setIsDragging(true);
                  setDragTime(calcTime(e.clientX));
                }}
                className={`relative w-full cursor-pointer group flex items-center ${
                  progressStyle === 'capsule' ? 'h-7' : progressStyle === 'wave' ? 'h-6' : 'h-4'
                }`}
              >
                {progressStyle === 'capsule' ? (
                  <div className="relative w-full h-7 rounded-full bg-white/[0.08] border border-white/[0.12] overflow-hidden backdrop-blur-xl flex items-center justify-between px-3">
                    <div
                      style={{
                        width: `${progressPct}%`,
                        background: `linear-gradient(90deg, ${colorWithAlpha(coverBloomColor, 0.55)}, ${colorWithAlpha(coverBloomColor, 0.9)})`,
                        boxShadow: `0 0 24px ${colorWithAlpha(coverBloomColor, 0.55)}`
                      }}
                      className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-75"
                    />
                    <span className="relative z-10 text-[10px] font-mono font-semibold text-white">
                      {formatDuration(displayedTime)}
                    </span>
                    <span className="relative z-10 text-[10px] font-mono font-semibold text-white/80">
                      {formatDuration(duration)}
                    </span>
                  </div>
                ) : progressStyle === 'wave' ? (
                  <div className="w-full flex items-center justify-between gap-[3px] h-5">
                    {Array.from({ length: 56 }).map((_, idx) => {
                      const ratio = idx / 55;
                      const active = ratio * 100 <= progressPct;
                      const barH = 30 + ((Math.sin(idx * 0.9) * 0.5 + 0.5) * 70);
                      return (
                        <div
                          key={idx}
                          style={{
                            height: `${barH}%`,
                            backgroundColor: active ? '#ffffff' : 'rgba(255,255,255,0.18)',
                            boxShadow: active ? `0 0 10px ${colorWithAlpha(coverBloomColor, 0.9)}` : 'none'
                          }}
                          className="flex-1 rounded-full transition-colors duration-100"
                        />
                      );
                    })}
                  </div>
                ) : (
                  <div
                    className={`relative w-full rounded-full bg-white/[0.14] overflow-visible ${
                      progressStyle === 'minimal' ? 'h-[2px]' : 'h-[5px]'
                    }`}
                  >
                    <div
                      style={{
                        width: `${progressPct}%`,
                        background:
                          progressStyle === 'glow'
                            ? `linear-gradient(90deg, ${colorWithAlpha(coverBloomColor, 0.9)}, #ffffff)`
                            : '#ffffff',
                        boxShadow:
                          progressStyle === 'glow'
                            ? `0 0 16px ${colorWithAlpha(coverBloomColor, 0.95)}`
                            : 'none'
                      }}
                      className="h-full rounded-full relative"
                    >
                      <span
                        className={`absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 rounded-full bg-white shadow-lg transition-transform ${
                          progressStyle === 'minimal'
                            ? 'w-2.5 h-2.5 scale-0 group-hover:scale-100'
                            : 'w-3.5 h-3.5 scale-90 group-hover:scale-125'
                        }`}
                      />
                    </div>
                  </div>
                )}
              </div>

              {progressStyle !== 'capsule' && (
                <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
                  <span>{formatDuration(displayedTime)}</span>
                  <span>{formatDuration(duration)}</span>
                </div>
              )}
            </div>

            {/* Playback Controls */}
            <div className="flex items-center justify-center gap-5 pt-1">
              <button
                type="button"
                onClick={toggleShuffle}
                className={`p-2 rounded-xl transition-colors ${
                  shuffle ? 'text-white bg-white/[0.12]' : 'text-zinc-500 hover:text-white'
                }`}
                title="Перемешать"
              >
                <Shuffle className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => prevTrack()}
                className="w-11 h-11 rounded-2xl bg-white/[0.07] hover:bg-white/[0.15] border border-white/[0.10] text-white flex items-center justify-center transition-all active:scale-92"
                title="Предыдущий"
              >
                <SkipBack className="w-5 h-5 fill-current" />
              </button>

              <motion.button
                type="button"
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.93 }}
                onClick={() => togglePlay()}
                style={{
                  boxShadow: `0 12px 36px ${colorWithAlpha(coverBloomColor, 0.52)}`
                }}
                className="w-14 h-14 rounded-full bg-white text-black flex items-center justify-center transition-all"
                title={isPlaying ? 'Пауза' : 'Воспроизвести'}
              >
                {isPlaying ? (
                  <Pause className="w-6 h-6 fill-current" />
                ) : (
                  <Play className="w-6 h-6 fill-current ml-0.5" />
                )}
              </motion.button>

              <button
                type="button"
                onClick={() => nextTrack(false)}
                className="w-11 h-11 rounded-2xl bg-white/[0.07] hover:bg-white/[0.15] border border-white/[0.10] text-white flex items-center justify-center transition-all active:scale-92"
                title="Следующий"
              >
                <SkipForward className="w-5 h-5 fill-current" />
              </button>

              <button
                type="button"
                onClick={cycleRepeat}
                className={`p-2 rounded-xl transition-colors ${
                  repeat !== 'off' ? 'text-white bg-white/[0.12]' : 'text-zinc-500 hover:text-white'
                }`}
                title="Повтор"
              >
                {repeat === 'one' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => toggleLike(currentTrack)}
                className={`p-2 rounded-xl transition-colors ${
                  currentTrack.isLiked ? 'text-white' : 'text-zinc-500 hover:text-white'
                }`}
                title="Нравится"
              >
                <Heart className={`w-4 h-4 ${currentTrack.isLiked ? 'fill-white' : ''}`} />
              </button>
            </div>
          </div>

          {/* ==================== FULLSCREEN-ONLY SETTINGS DRAWER (SLIDES FROM RIGHT) ==================== */}
          <AnimatePresence>
            {settingsOpen && (
              <>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setSettingsOpen(false)}
                  className="fixed inset-0 z-40 bg-black/40"
                />
                <motion.aside
                  initial={{ opacity: 0, x: 360 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 360 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 32 }}
                  style={{
                    boxShadow: `-24px 0 70px rgba(0,0,0,0.78), inset 1px 0 0 rgba(255,255,255,0.12)`
                  }}
                  className="fixed top-0 right-0 bottom-0 z-50 w-[340px] max-w-[92vw] bg-[#08080e]/82 backdrop-blur-3xl border-l border-white/[0.12] flex flex-col overflow-hidden"
                >
                  {/* Drawer Ambient Cover Bloom */}
                  <div
                    aria-hidden="true"
                    style={{
                      background: `radial-gradient(circle at 85% 12%, ${colorWithAlpha(coverBloomColor, 0.32)} 0%, transparent 60%)`
                    }}
                    className="pointer-events-none absolute inset-0"
                  />

                  <div className="relative z-10 flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
                    <div>
                      <div className="text-sm font-druk text-white tracking-wide">Fullscreen</div>
                      <div className="text-[11px] text-zinc-400">Настройки только этого режима</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSettingsOpen(false)}
                      className="w-8 h-8 rounded-xl bg-white/[0.07] hover:bg-white/[0.15] text-zinc-300 hover:text-white flex items-center justify-center transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="relative z-10 flex-1 overflow-y-auto px-5 py-4 space-y-5 text-xs">
                    {/* 3D Space & Visual Effects Toggles */}
                    <div className="space-y-2.5">
                      <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400">
                        Космос и 3D-эффекты
                      </div>
                      {(
                        [
                          {
                            label: '3D-космос и звёзды',
                            checked: settings.fullscreenSpace3d ?? true,
                            onToggle: () => updateSettings({ fullscreenSpace3d: !(settings.fullscreenSpace3d ?? true) })
                          },
                          {
                            label: '3D-наклон обложки от мыши',
                            checked: settings.fullscreenTilt3d ?? true,
                            onToggle: () => updateSettings({ fullscreenTilt3d: !(settings.fullscreenTilt3d ?? true) })
                          },
                          {
                            label: 'Блум цветом обложки',
                            checked: settings.fullscreenGlow ?? true,
                            onToggle: () => updateSettings({ fullscreenGlow: !settings.fullscreenGlow })
                          },
                          {
                            label: 'Размытый фон обложки',
                            checked: settings.fullscreenBlur ?? true,
                            onToggle: () => updateSettings({ fullscreenBlur: !settings.fullscreenBlur })
                          }
                        ] as const
                      ).map((row) => (
                        <div
                          key={row.label}
                          className="flex items-center justify-between py-1.5 px-3 rounded-xl bg-white/[0.04] border border-white/[0.07]"
                        >
                          <span className="text-zinc-200 font-medium">{row.label}</span>
                          <button
                            type="button"
                            onClick={row.onToggle}
                            className={`w-9 h-5 rounded-full p-0.5 transition-colors ${
                              row.checked ? 'bg-white' : 'bg-white/15'
                            }`}
                          >
                            <div
                              className={`w-4 h-4 rounded-full transition-transform ${
                                row.checked ? 'translate-x-4 bg-black' : 'translate-x-0 bg-zinc-400'
                              }`}
                            />
                          </button>
                        </div>
                      ))}
                    </div>

                    {/* Visualizer Selector */}
                    <div className="space-y-2">
                      <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400">
                        Визуализатор звука
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            { id: 'spectrum', label: 'Spectrum' },
                            { id: 'mirror', label: 'Mirror' },
                            { id: 'waveform', label: 'Wave' },
                            { id: 'none', label: 'Скрыть' }
                          ] as Array<{ id: FullscreenViz; label: string }>
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateSettings({ fullscreenViz: opt.id })}
                            className={`py-2 px-2.5 rounded-xl font-semibold border transition-all ${
                              vizMode === opt.id
                                ? 'bg-white text-black border-white'
                                : 'bg-white/[0.04] text-zinc-300 border-white/[0.08] hover:bg-white/[0.10]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Fullscreen-Only Progress Bar Style */}
                    <div className="space-y-2">
                      <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400">
                        Ползунок прогресса (Fullscreen)
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            { id: 'glow', label: 'Светящийся' },
                            { id: 'minimal', label: 'Тонкий' },
                            { id: 'capsule', label: 'Капсула' },
                            { id: 'wave', label: 'Волна' }
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateSettings({ fullscreenProgressStyle: opt.id })}
                            className={`py-2 px-2.5 rounded-xl font-semibold border transition-all ${
                              progressStyle === opt.id
                                ? 'bg-white text-black border-white'
                                : 'bg-white/[0.04] text-zinc-300 border-white/[0.08] hover:bg-white/[0.10]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Cover Animation + Pulse Strength */}
                    <div className="space-y-2">
                      <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400">
                        Анимация обложки
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { id: 'bounce', label: 'Бит' },
                            { id: 'float', label: 'Парение' },
                            { id: 'vinyl', label: 'Винил' },
                            { id: 'pulse', label: 'Пульс' },
                            { id: 'none', label: 'Статика' }
                          ] as Array<{ id: FullscreenCoverAnim; label: string }>
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateSettings({ fullscreenCoverAnim: opt.id })}
                            className={`py-1.5 px-2 rounded-xl font-semibold border transition-all ${
                              (settings.fullscreenCoverAnim || 'bounce') === opt.id
                                ? 'bg-white text-black border-white'
                                : 'bg-white/[0.04] text-zinc-300 border-white/[0.08] hover:bg-white/[0.10]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-2.5 pt-1">
                        <span className="text-[11px] text-zinc-400">Пульс:</span>
                        <input
                          type="range"
                          min={0.4}
                          max={2.2}
                          step={0.1}
                          value={settings.fullscreenBounceStrength ?? 1.2}
                          onChange={(e) => updateSettings({ fullscreenBounceStrength: parseFloat(e.target.value) })}
                          className="flex-1 accent-white cursor-pointer"
                        />
                        <span className="text-[11px] font-mono text-white w-8 text-right">
                          {(settings.fullscreenBounceStrength ?? 1.2).toFixed(1)}x
                        </span>
                      </div>
                    </div>

                    {/* Track Switch Animation */}
                    <div className="space-y-2">
                      <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400">
                        Анимация смены трека
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            { id: 'portal', label: 'Космос-портал' },
                            { id: 'slide', label: 'Слайд' },
                            { id: 'flip3d', label: '3D-переворот' },
                            { id: 'fade', label: 'Кроссфейд' }
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateSettings({ fullscreenTrackAnim: opt.id })}
                            className={`py-1.5 px-2 rounded-xl font-semibold border transition-all ${
                              trackAnim === opt.id
                                ? 'bg-white text-black border-white'
                                : 'bg-white/[0.04] text-zinc-300 border-white/[0.08] hover:bg-white/[0.10]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Layout, Cover Shape, Info & Lyrics Position */}
                    <div className="space-y-2">
                      <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400">
                        Форма обложки и позиции
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {(
                          [
                            { id: 'rounded', label: 'Мягк.' },
                            { id: 'square', label: 'Квадр.' },
                            { id: 'circle', label: 'Круг' },
                            { id: 'vinyl', label: 'Винил' }
                          ] as Array<{ id: FullscreenCoverShape; label: string }>
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateSettings({ fullscreenCoverShape: opt.id })}
                            className={`py-1.5 rounded-lg text-[11px] font-semibold border transition-all ${
                              coverShape === opt.id
                                ? 'bg-white text-black border-white'
                                : 'bg-white/[0.04] text-zinc-300 border-white/[0.08]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 pt-1">
                        {(
                          [
                            { id: 'below', label: 'Инфо снизу' },
                            { id: 'top', label: 'Инфо сверху' },
                            { id: 'beside', label: 'Инфо сбоку' }
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateSettings({ fullscreenInfoPos: opt.id })}
                            className={`py-1.5 rounded-xl text-[10.5px] font-semibold border transition-all ${
                              infoPos === opt.id
                                ? 'bg-white text-black border-white'
                                : 'bg-white/[0.04] text-zinc-300 border-white/[0.08]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 pt-1">
                        {(
                          [
                            { id: 'right', label: 'Текст справа' },
                            { id: 'left', label: 'Текст слева' },
                            { id: 'bottom', label: 'Текст снизу' }
                          ] as Array<{ id: FullscreenLyricsPos; label: string }>
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateSettings({ fullscreenLyricsPos: opt.id })}
                            className={`py-1.5 rounded-xl text-[10.5px] font-semibold border transition-all ${
                              lyricsPos === opt.id
                                ? 'bg-white text-black border-white'
                                : 'bg-white/[0.04] text-zinc-300 border-white/[0.08]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 pt-1">
                        {(
                          [
                            { id: 'split', label: 'Раздельный' },
                            { id: 'centered', label: 'По центру' },
                            { id: 'minimal', label: 'Минимал' }
                          ] as Array<{ id: FullscreenLayout; label: string }>
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateSettings({ fullscreenLayout: opt.id })}
                            className={`py-1.5 rounded-xl text-[10.5px] font-semibold border transition-all ${
                              layout === opt.id
                                ? 'bg-white text-black border-white'
                                : 'bg-white/[0.04] text-zinc-300 border-white/[0.08]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Lyrics Sync Fine-Tune */}
                    <div className="flex items-center justify-between py-2 px-3 rounded-xl bg-white/[0.04] border border-white/[0.07]">
                      <span className="text-zinc-300 font-medium">Сдвиг лирики</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setLyricsOffset((v) => +(v - 0.25).toFixed(2))}
                          className="w-6 h-6 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] flex items-center justify-center text-white"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="text-[11px] font-mono w-11 text-center text-white">
                          {lyricsOffset >= 0 ? `+${lyricsOffset.toFixed(2)}s` : `${lyricsOffset.toFixed(2)}s`}
                        </span>
                        <button
                          type="button"
                          onClick={() => setLyricsOffset((v) => +(v + 0.25).toFixed(2))}
                          className="w-6 h-6 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] flex items-center justify-center text-white"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                </motion.aside>
              </>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
