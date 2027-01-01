import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Play,
  Pause,
  Music2,
  Loader2,
  RefreshCw,
  ChevronRight,
  Disc3,
  Sparkles,
  Headphones,
  SlidersHorizontal,
  Globe
} from 'lucide-react';
import { audioEngine, usePlayerStore } from '../../store/usePlayerStore';
import { Track, WaveLanguage, WaveMood } from '../../types';
import { formatDuration, formatPlays, getDisplayPlays } from '../../utils/format';
import { TiltCard3D } from '../TiltCard3D';
import { CosmicParticlesBackdrop } from '../CosmicParticlesBackdrop';
import { ArtistCredits } from '../ArtistCredits';
import { MyWave3DVisualizer } from '../MyWave3DVisualizer';
import {
  getSolidThemePalette,
  isBrandTheme,
  isLightThemeId,
  isNoBloomTheme
} from '../../utils/themeColors';

const RuFlagIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-3.5 rounded-[3px]' }) => (
  <svg viewBox="0 0 21 15" className={className} aria-hidden="true">
    <rect width="21" height="5" fill="#FFFFFF" />
    <rect y="5" width="21" height="5" fill="#0039A6" />
    <rect y="10" width="21" height="5" fill="#D52B1E" />
  </svg>
);

const EnFlagIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-3.5 rounded-[3px]' }) => (
  <svg viewBox="0 0 21 15" className={className} aria-hidden="true">
    <rect width="21" height="15" fill="#B22234" />
    <rect y="2" width="21" height="1.5" fill="#FFFFFF" />
    <rect y="5" width="21" height="1.5" fill="#FFFFFF" />
    <rect y="8" width="21" height="1.5" fill="#FFFFFF" />
    <rect y="11" width="21" height="1.5" fill="#FFFFFF" />
    <rect y="13.5" width="21" height="1.5" fill="#FFFFFF" />
    <rect width="9" height="8" fill="#3C3B6E" />
  </svg>
);

const MOODS: Array<{ id: WaveMood; label: string }> = [
  { id: 'for-you', label: 'Для тебя' },
  { id: 'energy', label: 'Энергичный' },
  { id: 'calm', label: 'Спокойный' }
];

/** Converts rgb(r, g, b) or #rrggbb into rgba(r, g, b, alpha) safely */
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

/** Estimates perceived luminance (0..1) from an rgb(...) or #rrggbb string */
function colorLuminance(color: string | null | undefined): number {
  if (!color) return 0.25;
  const rgb = color.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgb) {
    return (0.299 * +rgb[1] + 0.587 * +rgb[2] + 0.114 * +rgb[3]) / 255;
  }
  const hex = color.replace('#', '').trim();
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  }
  return 0.25;
}

// Deterministic subtle starfield points
const COSMIC_STARS = Array.from({ length: 42 }, (_, i) => {
  const s1 = Math.sin(i * 12.9898 + 4.1414) * 43758.5453;
  const s2 = Math.sin(i * 78.233 + 1.618) * 24634.6345;
  const s3 = Math.sin(i * 39.425 + 9.21) * 18345.1234;
  const r1 = s1 - Math.floor(s1);
  const r2 = s2 - Math.floor(s2);
  const r3 = s3 - Math.floor(s3);
  return {
    id: i,
    left: `${3 + r1 * 94}%`,
    top: `${3 + r2 * 94}%`,
    size: r3 > 0.84 ? 2.5 : r3 > 0.45 ? 1.8 : 1.2,
    duration: 4.5 + r3 * 6.5,
    delay: r1 * 5,
    baseOpacity: 0.14 + r2 * 0.24,
    peakOpacity: 0.48 + r3 * 0.44
  };
});

// Zero-gravity slots for CRISP, UNBLURRED floating track covers inside the sphere
const SPHERE_COVER_SLOTS = [
  { left: '12%', top: '16%', size: 54, opacity: 0.86, dx: [0, 14, -10, 8, 0], dy: [0, -12, 10, 6, 0], rot: [-9, 4, -5, 7, -9], dur: 24 },
  { left: '74%', top: '15%', size: 52, opacity: 0.84, dx: [0, -16, 8, -6, 0], dy: [0, 12, -8, 10, 0], rot: [8, -6, 10, -3, 8], dur: 27 },
  { left: '6%', top: '48%', size: 48, opacity: 0.78, dx: [0, 12, 6, -10, 0], dy: [0, -14, 12, -6, 0], rot: [-14, -4, 6, -10, -14], dur: 29 },
  { left: '80%', top: '45%', size: 52, opacity: 0.82, dx: [0, -12, -4, 10, 0], dy: [0, 14, -12, 6, 0], rot: [11, 2, -8, 5, 11], dur: 25 },
  { left: '16%', top: '75%', size: 50, opacity: 0.80, dx: [0, 16, -8, 10, 0], dy: [0, -10, -14, 6, 0], rot: [6, -9, 4, 11, 6], dur: 31 },
  { left: '71%', top: '74%', size: 54, opacity: 0.86, dx: [0, -14, 10, -8, 0], dy: [0, -12, 8, -10, 0], rot: [-7, 8, -4, 6, -7], dur: 26 },
  { left: '43%', top: '6%', size: 44, opacity: 0.74, dx: [0, -10, 12, -6, 0], dy: [0, 8, -6, 10, 0], rot: [4, -7, 9, -4, 4], dur: 33 },
  { left: '44%', top: '82%', size: 46, opacity: 0.76, dx: [0, 12, -14, 6, 0], dy: [0, -8, 6, -10, 0], rot: [-5, 7, -9, 3, -5], dur: 30 }
];

// Outer cosmic floating slots for artist nicknames (very slow, dreamy drift)
const ARTIST_COSMIC_SLOTS = [
  { left: '5%', top: '20%', dx: [0, 22, -12, 14, 0], dy: [0, 12, -10, 8, 0], rot: [-2, 1.5, -1, 2, -2], dur: 36, size: 'text-[11px]', op: 0.34 },
  { left: '77%', top: '16%', dx: [0, -24, 10, -14, 0], dy: [0, 14, -8, 12, 0], rot: [1.5, -2, 1, -1.5, 1.5], dur: 40, size: 'text-[11px]', op: 0.34 },
  { left: '3%', top: '44%', dx: [0, 18, 8, -12, 0], dy: [0, -16, 14, -8, 0], rot: [-1.5, 2, -2, 1, -1.5], dur: 43, size: 'text-xs', op: 0.28 },
  { left: '82%', top: '40%', dx: [0, -20, -6, 14, 0], dy: [0, 16, -14, 8, 0], rot: [2, -1, 1.5, -2, 2], dur: 38, size: 'text-xs', op: 0.30 },
  { left: '7%', top: '64%', dx: [0, 20, -14, 10, 0], dy: [0, -14, 10, -12, 0], rot: [1, -2, 2, -1, 1], dur: 42, size: 'text-[11px]', op: 0.32 },
  { left: '76%', top: '63%', dx: [0, -18, 12, -10, 0], dy: [0, -12, 14, -8, 0], rot: [-2, 1, -1.5, 2, -2], dur: 39, size: 'text-[11px]', op: 0.30 },
  { left: '19%', top: '30%', dx: [0, -14, 16, -8, 0], dy: [0, 10, -12, 6, 0], rot: [1, -1.5, 1, -1, 1], dur: 45, size: 'text-[10px]', op: 0.24 },
  { left: '67%', top: '28%', dx: [0, 14, -16, 8, 0], dy: [0, -10, 12, -6, 0], rot: [-1, 1.5, -1, 1, -1], dur: 44, size: 'text-[10px]', op: 0.24 },
  { left: '18%', top: '54%', dx: [0, 16, -10, 12, 0], dy: [0, 12, -8, 10, 0], rot: [-1.5, 1, -1, 1.5, -1.5], dur: 41, size: 'text-[10px]', op: 0.25 },
  { left: '69%', top: '53%', dx: [0, -16, 10, -12, 0], dy: [0, -12, 8, -10, 0], rot: [1.5, -1, 1, -1.5, 1.5], dur: 46, size: 'text-[10px]', op: 0.25 }
];

export const HomeView: React.FC = () => {
  const {
    library,
    recentTracks,
    homeRecs,
    isHomeRecsLoading,
    isPlaying,
    isWaveActive,
    waveMood,
    waveLanguage,
    waveTracks,
    waveSeedTrack,
    isWaveLoading,
    currentTrack,
    coverBloomColor,
    queue,
    queueIndex,
    settings,
    updateSettings,
    startWave,
    setWaveMood,
    setWaveLanguage,
    loadHomeRecs,
    togglePlay,
    playTrack,
    openArtistProfile
  } = usePlayerStore();

  const [waveCfgOpen, setWaveCfgOpen] = useState(false);
  const waveCfgBtnRef = useRef<HTMLButtonElement | null>(null);
  const [waveCfgPos, setWaveCfgPos] = useState<{ top: number; left: number; openUp: boolean }>({
    top: 0,
    left: 0,
    openUp: false
  });
  const [isCoverLight, setIsCoverLight] = useState(false);
  const [sphereHoverTilt, setSphereHoverTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, hovered: false });
  const [diversityPulse, setDiversityPulse] = useState<{ seq: number; dir: 'up' | 'down' } | null>(null);
  const lastPulseAtRef = useRef(0);
  const savedWaveDiversity = Math.max(0, Math.min(80, settings.waveDiversity ?? 20));
  const [draftDiversity, setDraftDiversity] = useState<number>(savedWaveDiversity);
  const draftDiversityRef = useRef<number>(savedWaveDiversity);

  useEffect(() => {
    setDraftDiversity(savedWaveDiversity);
    draftDiversityRef.current = savedWaveDiversity;
  }, [savedWaveDiversity]);

  const waveDiversity = draftDiversity;
  const waveDiversityRatio = waveDiversity / 80;

  const getDiversityLabel = (val: number) => {
    if (val === 0) return 'Строго по вкусу';
    if (val <= 25) return 'Золотой баланс';
    if (val <= 50) return 'Свежие открытия';
    return 'Максимум новых + TikTok';
  };

  const triggerDiversityFx = (dir: 'up' | 'down', force = false) => {
    const now = Date.now();
    if (!force && now - lastPulseAtRef.current < 150) return;
    lastPulseAtRef.current = now;
    setDiversityPulse({ seq: now + Math.random(), dir });
  };

  const pendingCommitRef = useRef<number | null>(null);
  const handleDiversityDrag = (nextVal: number) => {
    const clamped = Math.max(0, Math.min(80, Math.round(nextVal)));
    const prev = draftDiversityRef.current;
    if (clamped === prev) return;
    draftDiversityRef.current = clamped;
    setDraftDiversity(clamped);
    triggerDiversityFx(clamped > prev ? 'up' : 'down', false);
  };

  const commitDiversity = (nextVal: number, forceFx = false) => {
    const clamped = Math.max(0, Math.min(80, Math.round(nextVal)));
    const prevSaved = savedWaveDiversity;
    const prevDraft = draftDiversityRef.current;
    draftDiversityRef.current = clamped;
    setDraftDiversity(clamped);
    if (forceFx && clamped !== prevDraft) {
      triggerDiversityFx(clamped > prevDraft ? 'up' : 'down', true);
    }
    if (clamped !== prevSaved && pendingCommitRef.current !== clamped) {
      // Lightweight commit: deduped (pointerup+mouseup fire together) and deferred to next frame
      pendingCommitRef.current = clamped;
      requestAnimationFrame(() => {
        if (pendingCommitRef.current !== clamped) return;
        pendingCommitRef.current = null;
        updateSettings({ waveDiversity: clamped });
        if (isWaveActive) {
          setTimeout(() => {
            startWave(waveMood);
          }, 120);
        }
      });
    }
  };

  // Wave customization settings from Вид -> Моя волна
  const kineticStyle = settings.waveKineticStyle || 'orbital';
  const beatIntensity = settings.waveBeatIntensity ?? 1.2;
  const edgeBlurPx = settings.waveEdgeBlur ?? 20;
  const waveBloomMult = settings.waveBloomIntensity ?? 1.1;
  const driftSpeed = settings.waveDriftSpeed || 'slow';
  const showStars = settings.waveShowStars ?? true;
  const showCovers = settings.waveShowCovers ?? true;
  const showArtists = settings.waveShowArtists ?? true;
  const showQueue = settings.waveShowQueue ?? true;
  const showVibeBadge = settings.waveShowVibeBadge ?? true;

  const driftMult = driftSpeed === 'calm' ? 1.65 : driftSpeed === 'normal' ? 0.68 : 1.0;

  useEffect(() => {
    if (!waveCfgOpen) return;
    const updatePos = () => {
      const btn = waveCfgBtnRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const popoverWidth = 316;
      const half = popoverWidth / 2;
      const left = Math.max(half + 12, Math.min(window.innerWidth - half - 12, rect.left + rect.width / 2));
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUp = spaceBelow < 380 && rect.top > 380;
      const top = openUp ? rect.top - 10 : rect.bottom + 10;
      setWaveCfgPos({ top, left, openUp });
    };
    updatePos();
    const close = () => setWaveCfgOpen(false);
    window.addEventListener('click', close);
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', updatePos, true);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', updatePos, true);
    };
  }, [waveCfgOpen]);

  // Measure center luminance of currentTrack cover so the Pause/Play icon auto-adapts (dark on light cover, white on dark cover)
  useEffect(() => {
    const url = currentTrack?.coverUrl;
    if (!url) {
      setIsCoverLight(false);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      try {
        const c = document.createElement('canvas');
        c.width = 24;
        c.height = 24;
        const ctx = c.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, 24, 24);
        // Sample central 12x12 patch where the icon sits
        const data = ctx.getImageData(6, 6, 12, 12).data;
        let lumSum = 0;
        const count = data.length / 4;
        for (let i = 0; i < data.length; i += 4) {
          lumSum += (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
        }
        const avgLum = lumSum / count;
        setIsCoverLight(avgLum > 0.56);
      } catch {
        // Fallback to bloom color luminance if CORS taints canvas
        setIsCoverLight(colorLuminance(coverBloomColor) > 0.58);
      }
    };
    img.onerror = () => {
      if (!cancelled) setIsCoverLight(colorLuminance(coverBloomColor) > 0.58);
    };
    img.src = url;
    return () => {
      cancelled = true;
    };
  }, [currentTrack?.coverUrl, coverBloomColor]);

  const isLightTheme = isLightThemeId(settings.theme);
  const isMinimalTheme = isNoBloomTheme(settings.theme);
  const isBrand = isBrandTheme(settings.theme);
  const minimalPal = getSolidThemePalette(settings.theme);
  const ringCanvasRef = useRef<HTMLCanvasElement>(null);
  const sphereShellRef = useRef<HTMLDivElement>(null);
  const wavePanelRef = useRef<HTMLDivElement>(null);
  const outerBloomRef = useRef<HTMLDivElement>(null);
  const centerOrbRef = useRef<HTMLButtonElement>(null);
  const vibeBarsRef = useRef<HTMLDivElement>(null);

  const isPlayingRef = useRef(isPlaying);
  const isWaveActiveRef = useRef(isWaveActive);
  const isLightThemeRef = useRef(isLightTheme);
  const isMinimalThemeRef = useRef(isMinimalTheme);
  const bloomColorRef = useRef(coverBloomColor);
  const beatIntensityRef = useRef(beatIntensity);
  const kineticStyleRef = useRef(kineticStyle);

  isPlayingRef.current = isPlaying;
  isWaveActiveRef.current = isWaveActive;
  isLightThemeRef.current = isLightTheme;
  isMinimalThemeRef.current = isMinimalTheme;
  bloomColorRef.current = coverBloomColor;
  beatIntensityRef.current = beatIntensity;
  kineticStyleRef.current = kineticStyle;

  useEffect(() => {
    loadHomeRecs();
  }, []);

  // Kinetic beat-reactive animation loop (direct DOM transform + kinetic canvas arcs/shockwaves)
  useEffect(() => {
    let rafId = 0;
    let phase = 0;
    let smoothBass = 0;
    let smoothMid = 0;
    let prevBass = 0;
    let beatImpulse = 0;
    let activeBlend = 0;
    let waveBlend = 0;
    let smoothKineticScale = 1;
    let smoothBloomScale = 1;
    let smoothOrbScale = 1;
    let shockwaves: Array<{ r: number; alpha: number; width: number }> = [];

    const draw = () => {
      const anyPlay = isPlayingRef.current;
      const activePlay = isPlayingRef.current && isWaveActiveRef.current;
      const intensity = beatIntensityRef.current;
      const style = isMinimalThemeRef.current ? 'minimal' : kineticStyleRef.current;

      // Smoothly ramp active state on/off (never snaps abruptly when starting/pausing/stopping)
      const targetPlay = anyPlay ? 1 : 0;
      const targetWave = activePlay ? 1 : anyPlay ? 0.6 : 0;
      activeBlend += (targetPlay - activeBlend) * (anyPlay ? 0.055 : 0.04);
      waveBlend += (targetWave - waveBlend) * (activePlay ? 0.055 : 0.04);

      const freq = audioEngine.getFrequencyData();
      let bassSum = 0;
      for (let i = 0; i < 8; i++) bassSum += freq[i] || 0;
      let midSum = 0;
      for (let i = 8; i < 26; i++) midSum += freq[i] || 0;

      const rawBass = anyPlay ? Math.min(1, bassSum / (8 * 195)) : 0;
      const rawMid = anyPlay ? Math.min(1, midSum / (18 * 170)) : 0;

      // Smooth bass & mid with fast kinetic attack & silky decay
      const attack = rawBass > smoothBass ? 0.30 : 0.065;
      smoothBass += (rawBass - smoothBass) * attack;
      smoothMid += (rawMid - smoothMid) * 0.12;

      // Transient beat hit detection
      const delta = rawBass - prevBass;
      prevBass = rawBass;
      if (anyPlay && delta > 0.065 && rawBass > 0.34) {
        beatImpulse = Math.min(1, beatImpulse + delta * 2.4);
        if (style === 'pulse' || style === 'orbital') {
          shockwaves.push({ r: 62, alpha: Math.min(0.65, 0.25 + rawBass * 0.45), width: 1.8 });
          if (shockwaves.length > 5) shockwaves.shift();
        }
      }
      beatImpulse *= 0.89;

      const idleBreath = 1 + Math.sin(phase * 0.7) * 0.008;
      const beatDrivenScale = 1 + (smoothBass * 0.055 + beatImpulse * 0.05) * intensity * waveBlend;
      const targetKineticScale = idleBreath * (1 - activeBlend) + beatDrivenScale * activeBlend;
      const targetBloomScale = 1 + (smoothBass * 0.12 + beatImpulse * 0.09) * intensity * activeBlend;
      const targetOrbScale = 1 + (smoothBass * 0.04 + beatImpulse * 0.055) * intensity * activeBlend;

      smoothKineticScale += (targetKineticScale - smoothKineticScale) * 0.14;
      smoothBloomScale += (targetBloomScale - smoothBloomScale) * 0.10;
      smoothOrbScale += (targetOrbScale - smoothOrbScale) * 0.14;

      // Apply smooth GPU-accelerated beat pulse to sphere & bloom & center orb
      if (sphereShellRef.current) {
        sphereShellRef.current.style.transform = `scale(${smoothKineticScale.toFixed(4)})`;
      }
      if (outerBloomRef.current) {
        outerBloomRef.current.style.transform = `translate(-50%, -50%) scale(${smoothBloomScale.toFixed(4)})`;
      }
      if (centerOrbRef.current) {
        centerOrbRef.current.style.transform = `scale(${smoothOrbScale.toFixed(4)})`;
      }
      if (vibeBarsRef.current) {
        const bars = vibeBarsRef.current.children;
        const vals = [
          0.25 * (1 - activeBlend) + Math.max(0.22, smoothBass) * activeBlend,
          0.42 * (1 - activeBlend) + Math.max(0.22, (smoothBass + smoothMid) * 0.55 + beatImpulse * 0.3) * activeBlend,
          0.30 * (1 - activeBlend) + Math.max(0.22, smoothMid) * activeBlend
        ];
        for (let b = 0; b < bars.length && b < 3; b++) {
          (bars[b] as HTMLElement).style.transform = `scaleY(${Math.min(1, vals[b]).toFixed(2)})`;
        }
      }

      phase += 0.006 + (0.009 + smoothBass * 0.022) * activeBlend;

      // Draw kinetic graphics on sphere canvas
      const canvas = ringCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          const cx = w / 2;
          const cy = h / 2;
          ctx.clearRect(0, 0, w, h);

          const baseColor = bloomColorRef.current;
          const light = isLightThemeRef.current;

          // Update & draw beat shockwaves
          for (let i = shockwaves.length - 1; i >= 0; i--) {
            const sw = shockwaves[i];
            sw.r += 2.2 + smoothBass * 2.6;
            sw.alpha *= 0.945;
            if (sw.alpha < 0.015 || sw.r > w * 0.49) {
              shockwaves.splice(i, 1);
              continue;
            }
            ctx.beginPath();
            ctx.arc(cx, cy, sw.r, 0, Math.PI * 2);
            ctx.strokeStyle = light
              ? bloomRgba(baseColor, sw.alpha * 0.85)
              : `rgba(255, 255, 255, ${(sw.alpha * 0.7).toFixed(3)})`;
            ctx.lineWidth = sw.width;
            ctx.stroke();
          }

          if (style === 'orbital') {
            // Kinetic segmented arcs rotating in opposite directions & expanding on beat
            const arcConfigs = [
              { r: 108 + smoothBass * 14 * intensity, speed: 0.75, segs: 3, span: 1.15, width: 1.5, alpha: 0.42 },
              { r: 140 + smoothBass * 18 * intensity, speed: -0.52, segs: 4, span: 0.82, width: 1.2, alpha: 0.30 },
              { r: 170 + smoothBass * 12 * intensity, speed: 0.34, segs: 2, span: 1.55, width: 1.0, alpha: 0.22 }
            ];
            for (const cfg of arcConfigs) {
              for (let s = 0; s < cfg.segs; s++) {
                const start = phase * cfg.speed + (s * Math.PI * 2) / cfg.segs;
                ctx.beginPath();
                ctx.arc(cx, cy, cfg.r, start, start + cfg.span);
                ctx.strokeStyle = light
                  ? bloomRgba(baseColor, cfg.alpha + beatImpulse * 0.25)
                  : s === 0
                    ? `rgba(255, 255, 255, ${(cfg.alpha * 0.65 + beatImpulse * 0.25).toFixed(3)})`
                    : bloomRgba(baseColor, cfg.alpha + beatImpulse * 0.28);
                ctx.lineWidth = cfg.width + beatImpulse * 0.8;
                ctx.lineCap = 'round';
                ctx.stroke();
              }
            }
          } else if (style === 'pulse') {
            // Crisp concentric kinetic rings that breathe & flash on bass hits
            for (let r = 0; r < 3; r++) {
              const rad = 96 + r * 36 + (smoothBass * 18 + beatImpulse * 10) * intensity * (0.7 + r * 0.2);
              ctx.beginPath();
              ctx.arc(cx, cy, rad, 0, Math.PI * 2);
              ctx.strokeStyle = light
                ? bloomRgba(baseColor, 0.2 + (2 - r) * 0.1 + beatImpulse * 0.2)
                : r === 0
                  ? `rgba(255, 255, 255, ${(0.22 + beatImpulse * 0.35).toFixed(3)})`
                  : bloomRgba(baseColor, 0.26 + (2 - r) * 0.08 + beatImpulse * 0.2);
              ctx.lineWidth = r === 0 ? 1.8 : 1.1;
              ctx.stroke();
            }
          } else if (style === 'nebula') {
            // Fluid harmonic orbital waves
            for (let r = 0; r < 3; r++) {
              const baseR = 104 + r * 30 + smoothBass * (12 + r * 5) * intensity;
              ctx.beginPath();
              const steps = 96;
              for (let s = 0; s <= steps; s++) {
                const ang = (s / steps) * Math.PI * 2;
                const wobble =
                  Math.sin(ang * (3 + r) + phase * (r % 2 === 0 ? 1 : -1)) * (2.5 + smoothBass * 11 * intensity) +
                  Math.cos(ang * 2 - phase * 0.7) * (1.5 + beatImpulse * 6 * intensity);
                const rad = baseR + wobble;
                const x = cx + Math.cos(ang) * rad;
                const y = cy + Math.sin(ang) * rad;
                if (s === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
              }
              ctx.closePath();
              ctx.strokeStyle = light
                ? bloomRgba(baseColor, 0.22 + r * 0.06)
                : r === 0
                  ? `rgba(255, 255, 255, ${(0.18 + smoothBass * 0.22).toFixed(3)})`
                  : bloomRgba(baseColor, 0.26 + (3 - r) * 0.08);
              ctx.lineWidth = r === 0 ? 1.5 : 1.1;
              ctx.stroke();
            }
          } else {
            // Minimal: one ultra-clean breathing halo ring
            const rad = 124 + (smoothBass * 14 + beatImpulse * 8) * intensity;
            ctx.beginPath();
            ctx.arc(cx, cy, rad, 0, Math.PI * 2);
            ctx.strokeStyle = light
              ? bloomRgba(baseColor, 0.28 + beatImpulse * 0.2)
              : `rgba(255, 255, 255, ${(0.16 + beatImpulse * 0.22).toFixed(3)})`;
            ctx.lineWidth = 1.2;
            ctx.stroke();
          }
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const upcomingWave = isWaveActive ? queue.slice(queueIndex + 1, queueIndex + 6) : [];
  const recentCards = recentTracks.slice(0, 6);

  // Deduplicated pool of floating tracks & artist names
  const { sphereTracks, cosmicArtists } = useMemo(() => {
    const trackMap = new Map<string, Track>();
    const artistSet = new Set<string>();

    const allTracks = [
      ...waveTracks,
      ...homeRecs.tracks,
      ...recentTracks,
      ...library,
      ...(currentTrack ? [currentTrack] : [])
    ];

    for (const t of allTracks) {
      if (t.coverUrl && !trackMap.has(t.coverUrl) && trackMap.size < SPHERE_COVER_SLOTS.length) {
        trackMap.set(t.coverUrl, t);
      }
      const cleanArtist = (t.artist || '').trim();
      if (cleanArtist && cleanArtist.length <= 24 && artistSet.size < ARTIST_COSMIC_SLOTS.length) {
        artistSet.add(cleanArtist);
      }
    }
    for (const alb of homeRecs.albums) {
      const cleanArtist = (alb.artist || '').trim();
      if (cleanArtist && cleanArtist.length <= 24 && artistSet.size < ARTIST_COSMIC_SLOTS.length) {
        artistSet.add(cleanArtist);
      }
    }

    const artists =
      artistSet.size > 0
        ? Array.from(artistSet)
        : ['NORZIFY', 'COSMOS', 'MY WAVE', 'HI-RES', 'STUDIO', 'FLOW'];

    return {
      sphereTracks: Array.from(trackMap.values()),
      cosmicArtists: artists
    };
  }, [currentTrack, waveTracks, homeRecs, recentTracks, library]);

  const activeBloom = currentTrack ? coverBloomColor : isLightTheme ? 'rgb(120, 130, 210)' : 'rgb(165, 175, 255)';
  const showCoverInOrb = Boolean(isWaveActive && currentTrack && currentTrack.coverUrl);
  const [waveTextParallax, setWaveTextParallax] = useState({ x: 0, y: 0, rx: 0, ry: 0 });
  const settingsFocus = usePlayerStore((s) => s.settingsFocus);
  const isWaveSpotlight = settingsFocus === 'wave';
  const homeScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isWaveSpotlight && homeScrollRef.current) {
      homeScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [isWaveSpotlight]);

  return (
    <div className="relative h-full overflow-hidden">
      <CosmicParticlesBackdrop />
      <div
        ref={homeScrollRef}
        className="relative z-10 h-full overflow-y-auto py-6 space-y-12 sidebar-safe-pad-x"
      >
      {/* ==================== EXPANDED COSMIC «МОЯ ВОЛНА» PANEL ==================== */}
      <section className="relative z-30 rounded-[34px] overflow-visible">
        <div
          ref={wavePanelRef}
          onMouseMove={(e) => {
            if (settings.gameMode || isMinimalTheme) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
            const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
            setWaveTextParallax({
              x: -(nx * 26),
              y: -(ny * 18),
              rx: ny * 12,
              ry: -(nx * 14)
            });
          }}
          onMouseLeave={() => setWaveTextParallax({ x: 0, y: 0, rx: 0, ry: 0 })}
          style={
            isMinimalTheme
              ? {
                  backgroundColor: isBrand ? minimalPal.surface : minimalPal.panel,
                  borderColor: isBrand ? minimalPal.border : undefined
                }
              : undefined
          }
          className={`relative min-h-[520px] sm:min-h-[560px] rounded-[34px] overflow-visible flex flex-col justify-between p-6 sm:p-8 ${
            isBrand
              ? 'border'
              : isMinimalTheme
                ? ''
                : isLightTheme
                  ? 'border bg-white/65 border-black/[0.08]'
                  : 'border bg-[#07070b]/85 border-white/[0.08]'
          }`}
        >
          {/* ===== Clipped Cosmic Backdrop Layer (Bloom + Stars + Drifting Artists + Gaussian Edge Blur) ===== */}
          <div className="absolute inset-0 rounded-[34px] overflow-hidden pointer-events-none">
            {/* Beat-reactive Smoothly Morphing Cover-Color Cosmic Bloom */}
            {!isMinimalTheme && (
              <div
                ref={outerBloomRef}
                className="absolute left-1/2 top-[46%] w-[600px] h-[600px] sm:w-[740px] sm:h-[740px] rounded-full blur-[130px] pointer-events-none will-change-transform"
                style={{
                  transform: 'translate(-50%, -50%) scale(1)',
                  background: `radial-gradient(circle, ${bloomRgba(activeBloom, Math.min(0.85, (isLightTheme ? 0.36 : 0.48) * waveBloomMult))} 0%, ${bloomRgba(activeBloom, Math.min(0.45, (isLightTheme ? 0.16 : 0.22) * waveBloomMult))} 44%, transparent 74%)`,
                  transition: 'background 1.5s ease-in-out'
                }}
              />
            )}

            {/* Full-Panel 3D Interactive Cursor-Reactive & Audio-Reactive Wave Visualizer (behind the sphere) */}
            <MyWave3DVisualizer containerRef={wavePanelRef} />

            {/* Minimalist Twinkling Starfield */}
            {showStars && !isMinimalTheme && (
              <div className="absolute inset-0 pointer-events-none overflow-hidden">
                {COSMIC_STARS.map((star) => (
                  <motion.span
                    key={star.id}
                    className={`absolute rounded-full ${isLightTheme ? 'bg-black/50' : 'bg-white'}`}
                    style={{
                      left: star.left,
                      top: star.top,
                      width: star.size,
                      height: star.size,
                      boxShadow: isLightTheme
                        ? 'none'
                        : `0 0 ${star.size * 3}px ${bloomRgba(activeBloom, 0.55)}`
                    }}
                    animate={{
                      opacity: [star.baseOpacity, star.peakOpacity, star.baseOpacity],
                      scale: [0.9, 1.25, 0.9]
                    }}
                    transition={{
                      duration: star.duration,
                      delay: star.delay,
                      repeat: Infinity,
                      ease: 'easeInOut'
                    }}
                  />
                ))}
              </div>
            )}

            {/* Slowly Drifting Artist Nicknames */}
            {showArtists && (
              <div className="absolute inset-0 overflow-hidden pointer-events-none z-[2]">
                {cosmicArtists.map((artist, idx) => {
                  const slot = ARTIST_COSMIC_SLOTS[idx % ARTIST_COSMIC_SLOTS.length];
                  return (
                    <motion.button
                      key={`${artist}-${idx}`}
                      type="button"
                      onClick={() => openArtistProfile(artist)}
                      style={{
                        left: slot.left,
                        top: slot.top,
                        opacity: slot.op
                      }}
                      animate={{
                        x: slot.dx,
                        y: slot.dy,
                        rotate: slot.rot
                      }}
                      transition={{
                        duration: slot.dur * driftMult,
                        repeat: Infinity,
                        ease: 'easeInOut'
                      }}
                      whileHover={{ opacity: 0.95, scale: 1.06 }}
                      className={`pointer-events-auto absolute font-druk uppercase tracking-[0.2em] whitespace-nowrap transition-colors duration-300 cursor-pointer select-none ${slot.size} ${
                        isLightTheme ? 'text-black/75 hover:text-black' : 'text-white/80 hover:text-white'
                      }`}
                      title={`Открыть артиста: ${artist}`}
                    >
                      {artist}
                    </motion.button>
                  );
                })}
              </div>
            )}

            {/* Large-Radius Gaussian Edge Blur Overlay (Center crystal clear, edges deeply Gaussian-blurred) */}
            {edgeBlurPx > 0 && !isMinimalTheme && (
              <div
                className="absolute inset-0 pointer-events-none z-[4]"
                style={{
                  backdropFilter: `blur(${edgeBlurPx}px)`,
                  WebkitBackdropFilter: `blur(${edgeBlurPx}px)`,
                  maskImage:
                    'radial-gradient(ellipse 60% 56% at 50% 45%, transparent 32%, rgba(0,0,0,0.45) 66%, rgba(0,0,0,1) 100%)',
                  WebkitMaskImage:
                    'radial-gradient(ellipse 60% 56% at 50% 45%, transparent 32%, rgba(0,0,0,0.45) 66%, rgba(0,0,0,1) 100%)'
                }}
              />
            )}
          </div>

          {/* ===== BACKGROUND «МОЯ ВОЛНА» WATERMARK (3D parallax + strict bounds + inner bloom) ===== */}
          <div
            aria-hidden="true"
            className="absolute inset-x-4 sm:inset-x-8 top-1/2 -translate-y-1/2 z-[5] pointer-events-none select-none overflow-hidden flex items-center justify-center"
          >
            <svg
              viewBox="0 0 1200 180"
              preserveAspectRatio="xMidYMid meet"
              className="w-full max-w-[1160px] h-auto overflow-visible transition-transform duration-200 ease-out will-change-transform"
              style={{
                opacity: isLightTheme ? 0.065 : 0.055,
                transform: `perspective(900px) translate3d(${waveTextParallax.x.toFixed(1)}px, ${waveTextParallax.y.toFixed(1)}px, 0) rotateX(${waveTextParallax.rx.toFixed(2)}deg) rotateY(${waveTextParallax.ry.toFixed(2)}deg)`
              }}
            >
              <defs>
                <radialGradient id="my-wave-inner-bloom" cx="50%" cy="50%" r="60%">
                  <stop offset="0%" stopColor={isLightTheme ? '#09090b' : '#ffffff'} stopOpacity="1" />
                  <stop
                    offset="55%"
                    stopColor={bloomRgba(activeBloom, 1)}
                    stopOpacity={isLightTheme ? '0.85' : '0.95'}
                  />
                  <stop
                    offset="100%"
                    stopColor={bloomRgba(activeBloom, 0.7)}
                    stopOpacity={isLightTheme ? '0.55' : '0.45'}
                  />
                </radialGradient>
                <filter id="my-wave-text-glow" x="-15%" y="-30%" width="130%" height="160%">
                  <feGaussianBlur stdDeviation="10" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>
              <text
                x="600"
                y="132"
                textAnchor="middle"
                fill={isMinimalTheme ? (isLightTheme ? '#141418' : '#FFFFFF') : 'url(#my-wave-inner-bloom)'}
                filter={isMinimalTheme ? undefined : 'url(#my-wave-text-glow)'}
                style={{
                  fontFamily: "'Druk Wide Bold', sans-serif",
                  fontSize: '108px',
                  fontWeight: 700,
                  letterSpacing: '0.02em'
                }}
              >
                МОЯ ВОЛНА
              </text>
            </svg>
          </div>
          <div className="relative z-20 flex items-start justify-between gap-4">
            <div className="min-w-0">
              {waveSeedTrack && (
                <div className={`text-[11px] font-medium tracking-wide ${isLightTheme ? 'text-zinc-600' : 'text-zinc-400'}`}>
                  {`Волна по треку · ${waveSeedTrack.title}`}
                </div>
              )}
            </div>

            {/* Right top status badge removed for cleaner minimal My Wave */}
          </div>

          {/* ==================== CENTRAL KINETIC BEAT-REACTIVE SPHERE (WITH SMOOTH 3D HOVER) ==================== */}
          <div
            className="relative z-20 flex flex-col items-center justify-center my-5 sm:my-7"
            onMouseMove={(e) => {
              if (isMinimalTheme) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const px = (e.clientX - rect.left) / rect.width;
              const py = (e.clientY - rect.top) / rect.height;
              setSphereHoverTilt({
                rx: (0.5 - py) * 14,
                ry: (px - 0.5) * 16,
                gx: px * 100,
                gy: py * 100,
                hovered: true
              });
            }}
            onMouseLeave={() => setSphereHoverTilt({ rx: 0, ry: 0, gx: 50, gy: 50, hovered: false })}
          >
            <div
              style={{
                transform:
                  !isMinimalTheme && sphereHoverTilt.hovered
                    ? `perspective(1050px) rotateX(${sphereHoverTilt.rx.toFixed(2)}deg) rotateY(${sphereHoverTilt.ry.toFixed(2)}deg)`
                    : 'none',
                transition: sphereHoverTilt.hovered
                  ? 'transform 0.12s ease-out'
                  : 'transform 0.7s cubic-bezier(0.22, 1, 0.36, 1)',
                transformStyle: isMinimalTheme ? undefined : 'preserve-3d'
              }}
              className="will-change-transform"
            >
            <div
              ref={sphereShellRef}
              className="relative w-[330px] h-[330px] sm:w-[392px] sm:h-[392px] rounded-full flex items-center justify-center will-change-transform"
              style={{
                boxShadow: isMinimalTheme
                  ? 'none'
                  : `0 0 95px ${bloomRgba(activeBloom, Math.min(0.65, (isLightTheme ? 0.30 : 0.44) * waveBloomMult))}, inset 0 0 65px ${bloomRgba(activeBloom, Math.min(0.38, (isLightTheme ? 0.16 : 0.25) * waveBloomMult))}`,
                transition: 'box-shadow 1.5s ease-in-out'
              }}
            >
              {/* 1px Cursor-Illuminated Rim around the Sphere */}
              {!isMinimalTheme && (
                <div
                  aria-hidden="true"
                  style={{
                    opacity: sphereHoverTilt.hovered ? 1 : 0,
                    padding: '1.5px',
                    background: `radial-gradient(circle 240px at ${sphereHoverTilt.gx}% ${sphereHoverTilt.gy}%, rgba(255,255,255,0.85), transparent 72%)`,
                    WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
                    WebkitMaskComposite: 'xor',
                    mask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
                    maskComposite: 'exclude',
                    transition: 'opacity 0.35s ease'
                  }}
                  className="pointer-events-none absolute inset-0 rounded-full z-30"
                />
              )}
              {/* Clipped Interior of the Sphere */}
              <div
                className={`absolute inset-0 rounded-full overflow-hidden ${
                  isMinimalTheme
                    ? ''
                    : isLightTheme
                      ? 'border border-black/[0.10] bg-white/60'
                      : 'border border-white/[0.14] bg-black/50'
                }`}
                style={
                  isMinimalTheme
                    ? { background: minimalPal.surface }
                    : {
                        background: isLightTheme
                          ? `radial-gradient(circle at 35% 30%, ${bloomRgba(activeBloom, 0.22 * waveBloomMult)}, rgba(255,255,255,0.78) 70%)`
                          : `radial-gradient(circle at 35% 30%, ${bloomRgba(activeBloom, 0.32 * waveBloomMult)}, rgba(8,8,12,0.82) 72%)`,
                        transition: 'background 1.5s ease-in-out'
                      }
                }
              >
                {/* Kinetic Beat-Reactive Canvas */}
                <canvas
                  ref={ringCanvasRef}
                  width={420}
                  height={420}
                  className="absolute inset-0 w-full h-full pointer-events-none opacity-90"
                />

                {/* CRISP, UNBLURRED Floating Zero-Gravity Track Covers inside the Sphere */}
                {showCovers &&
                  sphereTracks.map((t, idx) => {
                    const slot = SPHERE_COVER_SLOTS[idx % SPHERE_COVER_SLOTS.length];
                    return (
                      <motion.button
                        key={`${t.id}-${idx}`}
                        type="button"
                        onClick={() => playTrack(t, waveTracks.length ? waveTracks : homeRecs.tracks, false, false)}
                        style={{
                          left: slot.left,
                          top: slot.top,
                          width: slot.size,
                          height: slot.size,
                          opacity: slot.opacity
                        }}
                        animate={{
                          x: slot.dx,
                          y: slot.dy,
                          rotate: slot.rot
                        }}
                        transition={{
                          duration: slot.dur * driftMult,
                          repeat: Infinity,
                          ease: 'easeInOut'
                        }}
                        whileHover={{ scale: 1.18, opacity: 1, zIndex: 25 }}
                        title={`${t.title} — ${t.artist}`}
                        className="absolute rounded-xl overflow-hidden border border-white/25 shadow-[0_8px_24px_rgba(0,0,0,0.55)] cursor-pointer transition-shadow duration-300 hover:shadow-[0_12px_32px_rgba(0,0,0,0.75)]"
                      >
                        <img
                          src={t.coverUrl || undefined}
                          alt={t.title}
                          className="w-full h-full object-cover"
                        />
                      </motion.button>
                    );
                  })}

                {/* Soft Center Vignette so Center Orb & Controls Stay Ultra Clean */}
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background: isLightTheme
                      ? 'radial-gradient(circle, rgba(255,255,255,0.68) 0%, rgba(255,255,255,0.28) 42%, transparent 72%)'
                      : 'radial-gradient(circle, rgba(6,6,10,0.70) 0%, rgba(6,6,10,0.28) 42%, transparent 72%)'
                  }}
                />
              </div>

              {/* ==================== CENTER CONTROLS INSIDE SPHERE ==================== */}
              <div className="relative z-20 flex flex-col items-center text-center px-6">
                {/* Main Central Play / Pause Orb (Smoothly Morphs to Current Track Cover with Adaptive Pause Icon when Wave is Active) */}
                <motion.button
                  ref={centerOrbRef}
                  whileHover={{ scale: 1.07 }}
                  whileTap={{ scale: 0.93 }}
                  onClick={() => (isWaveActive ? togglePlay() : startWave(waveMood))}
                  style={{
                    boxShadow: isMinimalTheme
                      ? 'none'
                      : `0 0 ${isWaveActive && isPlaying ? 52 : 34}px ${bloomRgba(activeBloom, isWaveActive && isPlaying ? 0.62 : 0.34)}, 0 12px 32px rgba(0,0,0,0.45)`,
                    transition: 'width 0.55s cubic-bezier(0.22, 1, 0.36, 1), height 0.55s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 1.2s ease, border-color 0.6s ease, background-color 0.6s ease'
                  }}
                  className={`relative rounded-full flex items-center justify-center cursor-pointer overflow-hidden will-change-transform border-2 ${
                    showCoverInOrb
                      ? 'w-[94px] h-[94px] border-white/30 bg-black'
                      : isLightTheme
                        ? 'w-[82px] h-[82px] border-transparent bg-black text-white'
                        : 'w-[82px] h-[82px] border-transparent bg-white text-black'
                  }`}
                  title={isWaveActive && isPlaying ? 'Пауза' : 'Запустить Мою волну'}
                >
                  <AnimatePresence>
                    {showCoverInOrb && currentTrack?.coverUrl && (
                      <motion.div
                        key={currentTrack.coverUrl}
                        initial={{ opacity: 0, scale: 1.12 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.92 }}
                        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                        className="absolute inset-0"
                      >
                        <img
                          src={currentTrack.coverUrl}
                          alt={currentTrack.title}
                          className="absolute inset-0 w-full h-full object-cover"
                        />
                        {/* Subtle contrast veil matching cover brightness */}
                        <div
                          className="absolute inset-0 transition-opacity duration-500"
                          style={{
                            background: isCoverLight
                              ? 'radial-gradient(circle, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0.12) 100%)'
                              : 'radial-gradient(circle, rgba(0,0,0,0.42) 0%, rgba(0,0,0,0.18) 100%)'
                          }}
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <AnimatePresence mode="wait">
                    <motion.span
                      key={isWaveLoading ? 'load' : isWaveActive && isPlaying ? 'pause' : 'play'}
                      initial={{ opacity: 0, scale: 0.72, rotate: -10 }}
                      animate={{ opacity: 1, scale: 1, rotate: 0 }}
                      exit={{ opacity: 0, scale: 0.72, rotate: 10 }}
                      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                      className={`relative z-10 flex items-center justify-center transition-colors duration-500 ${
                        showCoverInOrb
                          ? isCoverLight
                            ? 'text-[#09090B] drop-shadow-[0_1px_6px_rgba(255,255,255,0.75)]'
                            : 'text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]'
                          : ''
                      }`}
                    >
                      {isWaveLoading ? (
                        <Loader2 className="w-8 h-8 animate-spin" />
                      ) : isWaveActive && isPlaying ? (
                        <Pause className="w-8 h-8 fill-current" />
                      ) : (
                        <Play className="w-8 h-8 fill-current ml-1" />
                      )}
                    </motion.span>
                  </AnimatePresence>
                </motion.button>

                {/* Active Wave Track Caption */}
                <div className="h-10 mt-3.5 flex flex-col items-center justify-center max-w-[240px]">
                  <AnimatePresence mode="wait">
                    {isWaveActive && currentTrack ? (
                      <motion.div
                        key={currentTrack.id}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.25 }}
                        className="flex flex-col items-center min-w-0 max-w-full"
                      >
                        <span className={`text-[13px] font-bold truncate max-w-[220px] ${isLightTheme ? 'text-black' : 'text-white'}`}>
                          {currentTrack.title}
                        </span>
                        <ArtistCredits
                          artist={currentTrack.artist}
                          title={currentTrack.title}
                          showAvatars
                          avatarSizeClass="w-4 h-4"
                          textClassName={`text-[11px] ${
                            isLightTheme ? 'text-zinc-600 hover:text-black' : 'text-zinc-300/85 hover:text-white'
                          }`}
                          onSelectArtist={(name) => openArtistProfile(name)}
                        />
                      </motion.div>
                    ) : (
                      <motion.span
                        key="idle"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className={`text-xs font-medium ${isLightTheme ? 'text-zinc-600' : 'text-zinc-400'}`}
                      >
                        Нажмите, чтобы запустить поток
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>

                {/* Settings & Refresh Controls */}
                <div className="mt-2.5 flex items-center gap-2 relative" onClick={(e) => e.stopPropagation()}>
                  <motion.button
                    ref={waveCfgBtnRef}
                    whileHover={{ scale: 1.06 }}
                    whileTap={{ scale: 0.93 }}
                    onClick={() => setWaveCfgOpen((v) => !v)}
                    style={
                      isMinimalTheme
                        ? {
                            background:
                              waveCfgOpen || waveLanguage !== 'auto' || waveMood !== 'for-you'
                                ? minimalPal.btnBg
                                : isLightTheme
                                  ? 'rgba(0,0,0,0.08)'
                                  : 'rgba(255,255,255,0.08)',
                            color:
                              waveCfgOpen || waveLanguage !== 'auto' || waveMood !== 'for-you'
                                ? minimalPal.btnText
                                : isLightTheme
                                  ? '#141418'
                                  : '#FFFFFF',
                            borderColor: 'transparent',
                            boxShadow: 'none'
                          }
                        : {
                            background:
                              waveCfgOpen || waveLanguage !== 'auto' || waveMood !== 'for-you'
                                ? isLightTheme
                                  ? `radial-gradient(circle at 25% 20%, ${bloomRgba(activeBloom, 0.42)} 0%, #09090b 85%)`
                                  : `radial-gradient(circle at 25% 20%, ${bloomRgba(activeBloom, 0.5)} 0%, #ffffff 120%)`
                                : isLightTheme
                                  ? `radial-gradient(circle at 25% 20%, ${bloomRgba(activeBloom, 0.28)} 0%, rgba(255,255,255,0.92) 78%)`
                                  : `radial-gradient(circle at 25% 20%, ${bloomRgba(activeBloom, 0.36)} 0%, rgba(16,16,22,0.92) 78%)`,
                            borderColor: bloomRgba(activeBloom, 0.42),
                            boxShadow: `0 6px 22px ${bloomRgba(activeBloom, 0.26)}, inset 0 0 18px ${bloomRgba(activeBloom, 0.24)}`
                          }
                    }
                    className={`h-9 px-3.5 rounded-full border flex items-center gap-2 text-[11px] font-semibold transition-all relative ${
                      waveCfgOpen || waveLanguage !== 'auto' || waveMood !== 'for-you'
                        ? isLightTheme
                          ? 'text-white'
                          : 'text-black'
                        : isLightTheme
                          ? 'text-black'
                          : 'text-white'
                    }`}
                    title="Настроить Мою волну"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Настроить</span>
                    {waveLanguage !== 'auto' && (
                      <span className="w-4 h-3 rounded-[2px] overflow-hidden border border-black/25 inline-flex items-center justify-center">
                        {waveLanguage === 'ru' ? (
                          <RuFlagIcon className="w-full h-full" />
                        ) : (
                          <EnFlagIcon className="w-full h-full" />
                        )}
                      </span>
                    )}
                  </motion.button>

                  <AnimatePresence>
                    {isWaveActive && (
                      <motion.button
                        key="wave-refresh-btn"
                        initial={{ opacity: 0, scale: 0.7, width: 0 }}
                        animate={{ opacity: 1, scale: 1, width: 36 }}
                        exit={{ opacity: 0, scale: 0.7, width: 0 }}
                        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                        whileHover={{ scale: 1.06 }}
                        whileTap={{ scale: 0.92, rotate: 90 }}
                        onClick={() => startWave(waveMood)}
                        style={{
                          background: isLightTheme
                            ? `radial-gradient(circle at 30% 25%, ${bloomRgba(activeBloom, 0.32)} 0%, rgba(255,255,255,0.92) 80%)`
                            : `radial-gradient(circle at 30% 25%, ${bloomRgba(activeBloom, 0.42)} 0%, rgba(16,16,22,0.92) 80%)`,
                          borderColor: bloomRgba(activeBloom, 0.42),
                          boxShadow: `0 6px 22px ${bloomRgba(activeBloom, 0.28)}, inset 0 0 18px ${bloomRgba(activeBloom, 0.28)}`
                        }}
                        className={`h-9 rounded-full border flex items-center justify-center transition-colors overflow-hidden ${
                          isLightTheme
                            ? 'bg-white/90 hover:bg-white border-black/12 text-black'
                            : 'bg-[#121218]/90 hover:bg-[#1b1b24] border-white/[0.16] text-white'
                        }`}
                        title="Обновить поток волны"
                      >
                        <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                      </motion.button>
                    )}
                  </AnimatePresence>

                  {/* Popover rendered via Portal above ALL panels & sections */}
                  {typeof document !== 'undefined' &&
                    createPortal(
                      <AnimatePresence>
                        {waveCfgOpen && (
                          <motion.div
                            onClick={(e) => e.stopPropagation()}
                            initial={{ opacity: 0, y: waveCfgPos.openUp ? 10 : -8, scale: 0.94 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: waveCfgPos.openUp ? 12 : -10, scale: 0.92, filter: 'blur(4px)', transition: { duration: 0.22, ease: [0.4, 0, 0.2, 1] } }}
                            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                            style={{
                              position: 'fixed',
                              left: waveCfgPos.left,
                              top: waveCfgPos.top,
                              transform: waveCfgPos.openUp ? 'translate(-50%, -100%)' : 'translate(-50%, 0)',
                              zIndex: 99999,
                              boxShadow: isLightTheme
                                ? `0 22px 50px rgba(0,0,0,0.18), 0 0 36px ${bloomRgba(activeBloom, 0.2 + waveDiversityRatio * 0.2)}`
                                : `0 26px 70px rgba(0,0,0,0.88), 0 0 ${26 + waveDiversityRatio * 34}px ${bloomRgba(activeBloom, 0.24 + waveDiversityRatio * 0.28)}`
                            }}
                            className={`w-[316px] rounded-2xl border p-3.5 space-y-3.5 text-left backdrop-blur-2xl ${
                              isLightTheme
                                ? 'bg-white/95 border-black/12 text-black'
                                : 'bg-[#0B0B12]/96 border-white/15 text-white'
                            }`}
                          >
                            {/* 3D Diversity Slider with ChatGPT-style cover-colored Energy Surge */}
                            <div
                              className={`relative rounded-2xl border p-3 overflow-hidden transition-all duration-300 ${
                                isLightTheme
                                  ? 'bg-black/[0.03] border-black/[0.08]'
                                  : 'bg-white/[0.04] border-white/[0.10]'
                              }`}
                              style={{
                                transform: 'perspective(900px) translateZ(0)',
                                boxShadow: `inset 0 0 ${14 + waveDiversityRatio * 26}px ${bloomRgba(activeBloom, 0.14 + waveDiversityRatio * 0.3)}`
                              }}
                            >
                              {/* Ambient cover-color bloom glow behind slider */}
                              <motion.div
                                className="pointer-events-none absolute -inset-4 rounded-3xl blur-2xl"
                                animate={{
                                  opacity: 0.22 + waveDiversityRatio * 0.58,
                                  scale: 0.92 + waveDiversityRatio * 0.24
                                }}
                                transition={{ duration: 0.28, ease: 'easeOut' }}
                                style={{
                                  background: `radial-gradient(circle at ${12 + waveDiversityRatio * 76}% 55%, ${bloomRgba(activeBloom, 0.68)}, transparent 72%)`
                                }}
                              />

                              {/* ChatGPT-like Energy Surge Sweep Wave on increase / decrease */}
                              <AnimatePresence>
                                {diversityPulse && (
                                  <motion.div
                                    key={diversityPulse.seq}
                                    initial={{
                                      x: diversityPulse.dir === 'up' ? '-115%' : '115%',
                                      opacity: 0.95
                                    }}
                                    animate={{
                                      x: diversityPulse.dir === 'up' ? '135%' : '-135%',
                                      opacity: 0
                                    }}
                                    exit={{ opacity: 0 }}
                                    transition={{ duration: 0.56, ease: [0.16, 1, 0.3, 1] }}
                                    className="pointer-events-none absolute inset-y-0 w-2/3 blur-md"
                                    style={{
                                      background: `linear-gradient(90deg, transparent, ${bloomRgba(activeBloom, diversityPulse.dir === 'up' ? 0.88 : 0.45)}, rgba(255,255,255,${diversityPulse.dir === 'up' ? 0.48 : 0.16}), transparent)`
                                    }}
                                  />
                                )}
                              </AnimatePresence>

                              {/* Expanding radial ring burst on level boost (ChatGPT reasoning upgrade vibe) */}
                              <AnimatePresence>
                                {diversityPulse && diversityPulse.dir === 'up' && (
                                  <motion.div
                                    key={`ring-${diversityPulse.seq}`}
                                    initial={{ scale: 0.35, opacity: 0.85 }}
                                    animate={{ scale: 2.4, opacity: 0 }}
                                    exit={{ opacity: 0 }}
                                    transition={{ duration: 0.62, ease: [0.16, 1, 0.3, 1] }}
                                    className="pointer-events-none absolute top-1/2 -translate-y-1/2 w-24 h-24 rounded-full"
                                    style={{
                                      left: `calc(${waveDiversityRatio * 100}% - 48px)`,
                                      border: `2px solid ${bloomRgba(activeBloom, 0.92)}`,
                                      boxShadow: `0 0 26px ${bloomRgba(activeBloom, 0.82)}`
                                    }}
                                  />
                                )}
                              </AnimatePresence>

                              {/* Stable content wrapper (never remounts input during drag!) */}
                              <div className="relative z-10 space-y-2.5">
                                <div className="flex items-center justify-between gap-2">
                                  <div>
                                    <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold">
                                      Разнообразие
                                    </div>
                                    <div className={`text-[11px] font-medium ${isLightTheme ? 'text-zinc-600' : 'text-zinc-300'}`}>
                                      {getDiversityLabel(waveDiversity)}
                                    </div>
                                  </div>

                                  <div
                                    className="relative h-7 min-w-[54px] px-2.5 rounded-xl border flex items-center justify-center overflow-hidden transition-shadow duration-200"
                                    style={{
                                      borderColor: bloomRgba(activeBloom, 0.45 + waveDiversityRatio * 0.45),
                                      background: bloomRgba(activeBloom, 0.14 + waveDiversityRatio * 0.24),
                                      boxShadow: `0 0 ${10 + waveDiversityRatio * 20}px ${bloomRgba(activeBloom, 0.35 + waveDiversityRatio * 0.45)}`
                                    }}
                                  >
                                    <span className="text-xs font-extrabold font-mono tracking-tight text-white drop-shadow">
                                      {waveDiversity}%
                                    </span>
                                  </div>
                                </div>

                                {/* Smooth 0..80% glowing slider track */}
                                <div className="relative h-7 flex items-center select-none">
                                  <div className={`w-full h-2 rounded-full overflow-hidden ${isLightTheme ? 'bg-black/10' : 'bg-white/12'}`}>
                                    <div
                                      className="h-full rounded-full"
                                      style={{
                                        width: `${waveDiversityRatio * 100}%`,
                                        background: `linear-gradient(90deg, ${bloomRgba(activeBloom, 0.55)}, ${bloomRgba(activeBloom, 1)})`,
                                        boxShadow: `0 0 ${10 + waveDiversityRatio * 18}px ${bloomRgba(activeBloom, 0.88)}`
                                      }}
                                    />
                                  </div>

                                  {/* Glowing thumb */}
                                  <div
                                    className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-white border-2"
                                    style={{
                                      left: `${waveDiversityRatio * 100}%`,
                                      borderColor: bloomRgba(activeBloom, 0.95),
                                      boxShadow: `0 0 ${12 + waveDiversityRatio * 18}px ${bloomRgba(activeBloom, 0.95)}`
                                    }}
                                  />

                                  <input
                                    type="range"
                                    min={0}
                                    max={80}
                                    step={1}
                                    value={waveDiversity}
                                    onInput={(e) => handleDiversityDrag(Number((e.target as HTMLInputElement).value))}
                                    onChange={(e) => handleDiversityDrag(Number(e.target.value))}
                                    onPointerUp={(e) => commitDiversity(Number((e.target as HTMLInputElement).value), false)}
                                    onMouseUp={(e) => commitDiversity(Number((e.target as HTMLInputElement).value), false)}
                                    onTouchEnd={(e) => commitDiversity(Number((e.target as HTMLInputElement).value), false)}
                                    onKeyUp={(e) => commitDiversity(Number((e.target as HTMLInputElement).value), false)}
                                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-20"
                                    aria-label="Разнообразие Моей волны"
                                  />
                                </div>

                                {/* Quick step pills 0% .. 80% */}
                                <div className="grid grid-cols-5 gap-1">
                                  {[0, 20, 40, 60, 80].map((preset) => {
                                    const isSel = waveDiversity === preset;
                                    return (
                                      <button
                                        key={preset}
                                        type="button"
                                        onClick={() => commitDiversity(preset, true)}
                                        style={
                                          isSel
                                            ? {
                                                background: bloomRgba(activeBloom, 0.28),
                                                borderColor: bloomRgba(activeBloom, 0.82),
                                                boxShadow: `0 0 14px ${bloomRgba(activeBloom, 0.48)}`
                                              }
                                            : undefined
                                        }
                                        className={`py-1 rounded-lg text-[10px] font-bold font-mono border transition-all ${
                                          isSel
                                            ? 'text-white scale-[1.03]'
                                            : isLightTheme
                                              ? 'bg-black/[0.04] hover:bg-black/[0.08] text-zinc-600 border-black/[0.06]'
                                              : 'bg-white/[0.04] hover:bg-white/[0.10] text-zinc-400 hover:text-white border-white/[0.08]'
                                        }`}
                                      >
                                        {preset}%
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>

                            <div>
                              <div className="px-1 pb-1.5 text-[10px] uppercase tracking-wider text-zinc-400 font-semibold">
                                Настроение
                              </div>
                              <div className="grid grid-cols-3 gap-1.5">
                                {MOODS.map((m) => {
                                  const active = waveMood === m.id;
                                  return (
                                    <button
                                      key={m.id}
                                      type="button"
                                      onClick={() => setWaveMood(m.id)}
                                      className={`py-1.5 px-1.5 rounded-xl text-[11px] font-semibold transition-all border truncate ${
                                        active
                                          ? isLightTheme
                                            ? 'bg-black text-white border-black'
                                            : 'bg-white text-black border-white'
                                          : isLightTheme
                                            ? 'bg-black/[0.04] hover:bg-black/[0.08] text-zinc-700 border-black/[0.06]'
                                            : 'bg-white/[0.05] hover:bg-white/[0.12] text-zinc-300 border-white/[0.08]'
                                      }`}
                                    >
                                      {m.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            <div>
                              <div className="px-1 pb-1.5 text-[10px] uppercase tracking-wider text-zinc-400 font-semibold">
                                Язык треков
                              </div>
                              <div className="grid grid-cols-2 gap-1.5 mb-1.5">
                                {(
                                  [
                                    { id: 'ru' as WaveLanguage, title: 'Русские треки', flag: <RuFlagIcon className="w-7 h-4.5 rounded shadow" /> },
                                    { id: 'en' as WaveLanguage, title: 'Английские треки', flag: <EnFlagIcon className="w-7 h-4.5 rounded shadow" /> }
                                  ]
                                ).map((opt) => {
                                  const active = waveLanguage === opt.id;
                                  return (
                                    <button
                                      key={opt.id}
                                      type="button"
                                      onClick={() => {
                                        setWaveLanguage(opt.id);
                                        setWaveCfgOpen(false);
                                      }}
                                      title={opt.title}
                                      className={`h-10 rounded-xl border flex items-center justify-center transition-all ${
                                        active
                                          ? isLightTheme
                                            ? 'bg-black/10 border-black ring-1 ring-black/30'
                                            : 'bg-white border-white ring-2 ring-white/35'
                                          : isLightTheme
                                            ? 'bg-black/[0.04] hover:bg-black/[0.08] border-black/[0.08]'
                                            : 'bg-white/[0.05] hover:bg-white/[0.12] border-white/[0.10]'
                                      }`}
                                    >
                                      {opt.flag}
                                    </button>
                                  );
                                })}
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  setWaveLanguage('auto');
                                  setWaveCfgOpen(false);
                                }}
                                className={`w-full px-3 py-1.5 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors border ${
                                  waveLanguage === 'auto'
                                    ? isLightTheme
                                      ? 'bg-black text-white border-black'
                                      : 'bg-white text-black border-white'
                                    : isLightTheme
                                      ? 'bg-black/[0.04] hover:bg-black/[0.08] text-zinc-700 border-black/[0.06]'
                                      : 'bg-white/[0.04] hover:bg-white/[0.10] text-zinc-300 border-white/[0.08]'
                                }`}
                              >
                                <Globe className="w-3.5 h-3.5" />
                                <span>Не выбирать</span>
                              </button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>,
                      document.body
                    )}
                </div>
              </div>
            </div>
            </div>
          </div>

          {/* ===== INSIDE PANEL: «ДАЛЕЕ В ВОЛНЕ» (Smooth Expand/Collapse + Solid Cards) ===== */}
          <AnimatePresence initial={false}>
            {showQueue && upcomingWave.length > 0 && (
              <motion.div
                key="wave-upcoming-panel"
                initial={{ opacity: 0, height: 0, marginTop: 0 }}
                animate={{ opacity: 1, height: 'auto', marginTop: 8 }}
                exit={{ opacity: 0, height: 0, marginTop: 0 }}
                transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
                className="relative z-20 overflow-hidden"
              >
                <div className="pt-5 border-t border-white/[0.10]">
                  <div className="flex items-center justify-between mb-3 px-1">
                    <span className={`text-[10px] font-mono uppercase tracking-[0.2em] ${isLightTheme ? 'text-zinc-600' : 'text-zinc-300'}`}>
                      Далее в волне
                    </span>
                    <span className={`text-[10px] flex items-center gap-1 ${isLightTheme ? 'text-zinc-500' : 'text-zinc-400'}`}>
                      Нажмите на трек <ChevronRight className="w-3 h-3" />
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                    {upcomingWave.map((t) => (
                      <button
                        key={t.id}
                        onClick={() => playTrack(t, queue, false, true)}
                        className={`group flex items-center gap-2.5 p-2.5 rounded-2xl border transition-all text-left shadow-md ${
                          isLightTheme
                            ? 'bg-white/95 hover:bg-white border-black/[0.10]'
                            : 'bg-[#0e0e14]/92 hover:bg-[#171722] border-white/[0.12]'
                        }`}
                      >
                        <div className="w-10 h-10 rounded-xl overflow-hidden bg-zinc-950 shrink-0 flex items-center justify-center border border-white/[0.10]">
                          {t.coverUrl ? (
                            <img src={t.coverUrl} alt={t.title} className="w-full h-full object-cover" />
                          ) : (
                            <Music2 className="w-4 h-4 text-zinc-600" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className={`text-[11.5px] font-semibold truncate ${isLightTheme ? 'text-black' : 'text-white'}`}>
                            {t.title}
                          </div>
                          <div className={`text-[10px] truncate ${isLightTheme ? 'text-zinc-600' : 'text-zinc-400'}`}>
                            {t.artist} · {formatDuration(t.duration)}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      {/* ==================== BELOW-WAVE SECTIONS (smoothly dimmed when Wave Settings spotlight is active) ==================== */}
      <div
        className={`space-y-12 transition-opacity duration-300 ${
          isWaveSpotlight ? 'opacity-15 pointer-events-none select-none' : 'opacity-100'
        }`}
      >
      {/* ==================== ПОДПИСКИ НА ИСПОЛНИТЕЛЕЙ ==================== */}
      {(settings.followedArtists?.length || 0) > 0 && (
        <section className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl sm:text-3xl font-druk tracking-tight text-white">
              Подписки на исполнителей
            </h2>
            <span className="text-[11px] font-mono text-zinc-500">
              {settings.followedArtists.length}
            </span>
          </div>
          <div className="flex items-center gap-4 overflow-x-auto py-3 px-2 -mx-2">
            {settings.followedArtists.map((fa) => (
              <TiltCard3D
                key={fa.name}
                maxTilt={11}
                lift={5}
                onClick={() => openArtistProfile(fa.name)}
                className="group relative w-44 h-44 sm:w-48 sm:h-48 shrink-0 rounded-2xl overflow-hidden bg-zinc-950 border border-white/[0.12] hover:border-white/30 shadow-[0_12px_30px_rgba(0,0,0,0.45)] cursor-pointer transition-colors"
              >
                {fa.avatarUrl ? (
                  <img
                    src={fa.avatarUrl}
                    alt={fa.name}
                    className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-zinc-900 to-black">
                    <Music2 className="w-12 h-12 text-zinc-600" />
                  </div>
                )}
                <div
                  data-keep-gradient="true"
                  className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/90 via-black/40 to-transparent pointer-events-none"
                />
                <div className="keep-white absolute inset-x-0 bottom-0 px-3.5 pb-3 pt-6 pointer-events-none">
                  <span className="block text-sm font-bold text-white truncate drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
                    {fa.name}
                  </span>
                </div>
              </TiltCard3D>
            ))}
          </div>
        </section>
      )}

      {/* ==================== RECOMMENDED ALBUMS ==================== */}
      {(homeRecs.albums.length > 0 || isHomeRecsLoading) && (
        <section>
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-2xl sm:text-3xl font-druk tracking-tight text-white">
              Альбомы для вас
            </h2>
            <button
              onClick={() => loadHomeRecs(true)}
              className="text-[11px] text-zinc-400 hover:text-white flex items-center gap-1.5 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isHomeRecsLoading ? 'animate-spin' : ''}`} />
              Обновить
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
            {homeRecs.albums.slice(0, 8).map((alb, idx) => (
              <TiltAlbumCard
                key={alb.id}
                alb={alb}
                idx={idx}
                onPlay={() => alb.tracks.length > 0 && playTrack(alb.tracks[0], alb.tracks)}
                onOpenArtist={() => alb.artist && openArtistProfile(alb.artist)}
              />
            ))}
          </div>
        </section>
      )}

      {/* ==================== RECOMMENDED TRACKS ==================== */}
      {homeRecs.tracks.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-2xl sm:text-3xl font-druk tracking-tight text-white">
              Рекомендации треков
            </h2>
            <span className="text-[10px] font-medium uppercase tracking-widest text-zinc-500">
              На основе прослушиваний
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
            {homeRecs.tracks.slice(0, 10).map((track, idx) => (
              <motion.div
                key={track.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.025 }}
              >
                <TiltCard3D
                  maxTilt={13}
                  onClick={() => playTrack(track, homeRecs.tracks)}
                  className="group p-2.5 rounded-2xl mono-surface hover:bg-white/[0.07] cursor-pointer overflow-hidden"
                >
                  <div className="relative aspect-square rounded-xl overflow-hidden bg-zinc-950 mb-2.5 flex items-center justify-center border border-white/[0.07]">
                    {track.coverUrl ? (
                      <img src={track.coverUrl} alt={track.title} className="w-full h-full object-cover" />
                    ) : (
                      <Music2 className="w-8 h-8 text-zinc-600" />
                    )}
                    <div className="absolute right-2 bottom-2 w-9 h-9 rounded-full bg-white text-black flex items-center justify-center opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all shadow-xl">
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </div>
                  </div>
                  <div className="text-[12.5px] font-semibold text-white truncate tracking-tight px-0.5">{track.title}</div>
                  <div className="flex items-center justify-between gap-2 mt-0.5 px-0.5">
                    <ArtistCredits
                      artist={track.artist}
                      title={track.title}
                      textClassName="text-[11px] font-normal text-zinc-400 hover:text-white"
                      onSelectArtist={(name) => openArtistProfile(name)}
                      stopPropagation
                    />
                    <span className="text-[10px] font-medium text-zinc-500 shrink-0 inline-flex items-center gap-1 tabular-nums">
                      <Headphones className="w-2.5 h-2.5" />
                      {getDisplayPlays(track)}
                    </span>
                  </div>
                </TiltCard3D>
              </motion.div>
            ))}
          </div>
        </section>
      )}

      {/* ==================== RECENTLY PLAYED ==================== */}
      {recentCards.length > 0 && (
        <section className="pb-4">
          <h2 className="text-lg font-extrabold font-display tracking-tight text-white mb-4">Недавно прослушанные</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {recentCards.map((track, idx) => (
              <motion.div
                key={track.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.03 }}
                onClick={() => playTrack(track, recentTracks)}
                className="group flex items-center gap-3 p-2.5 rounded-2xl mono-surface hover:bg-white/[0.07] cursor-pointer transition-colors"
              >
                <div className="w-12 h-12 rounded-xl overflow-hidden bg-zinc-950 shrink-0 flex items-center justify-center border border-white/[0.07]">
                  {track.coverUrl ? (
                    <img src={track.coverUrl} alt={track.title} className="w-full h-full object-cover" />
                  ) : (
                    <Music2 className="w-5 h-5 text-zinc-600" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[12.5px] font-semibold text-white truncate tracking-tight">{track.title}</div>
                  <div className="flex items-center gap-2 mt-0.5">
                    <ArtistCredits
                      artist={track.artist}
                      title={track.title}
                      textClassName="text-[11px] font-normal text-zinc-400 hover:text-white"
                      onSelectArtist={(name) => openArtistProfile(name)}
                      stopPropagation
                    />
                    <span className="text-[10px] font-medium text-zinc-500 shrink-0 inline-flex items-center gap-1 tabular-nums">
                      <Headphones className="w-2.5 h-2.5" />
                      {getDisplayPlays(track)}
                    </span>
                  </div>
                </div>
                <div className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity mr-1">
                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                </div>
              </motion.div>
            ))}
          </div>
        </section>
      )}
      </div>
      </div>
    </div>
  );
};

/** Smart 3D Tilt Album Card with 1px cursor-lit border + cover-colored adaptive ПЕРЕЙТИ button */
const TiltAlbumCard: React.FC<{
  alb: any;
  idx: number;
  onPlay: () => void;
  onOpenArtist: () => void;
}> = ({ alb, idx, onPlay, onOpenArtist }) => {
  const [btnColor, setBtnColor] = useState<{ bg: string; isLight: boolean }>({
    bg: 'rgba(32, 32, 40, 0.92)',
    isLight: false
  });

  useEffect(() => {
    const url = alb.coverUrl;
    if (!url) return;
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      try {
        const c = document.createElement('canvas');
        c.width = 16;
        c.height = 16;
        const ctx = c.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, 16, 16);
        const data = ctx.getImageData(0, 0, 16, 16).data;
        let r = 0;
        let g = 0;
        let b = 0;
        const n = data.length / 4;
        for (let i = 0; i < data.length; i += 4) {
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
        }
        r = Math.round(r / n);
        g = Math.round(g / n);
        b = Math.round(b / n);
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        setBtnColor({ bg: `rgb(${r}, ${g}, ${b})`, isLight: lum > 0.54 });
      } catch {
        // ignore CORS
      }
    };
    img.src = url;
    return () => {
      cancelled = true;
    };
  }, [alb.coverUrl]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: idx * 0.035, duration: 0.28 }}
    >
      <TiltCard3D
        maxTilt={15}
        lift={6}
        onClick={onPlay}
        className="group rounded-3xl mono-surface p-3.5 cursor-pointer overflow-hidden"
      >
        {alb.coverUrl && (
          <img
            src={alb.coverUrl}
            alt=""
            className="absolute inset-0 w-full h-full object-cover opacity-14 group-hover:opacity-34 blur-3xl scale-125 transition-opacity duration-500 pointer-events-none"
          />
        )}

        <div className="relative z-10 mb-3 flex items-stretch gap-2" style={{ transform: 'translateZ(18px)' }}>
          <div className="relative w-[82%] aspect-square shrink-0">
            <div className="relative w-full h-full rounded-2xl overflow-hidden bg-zinc-950 border border-white/15 shadow-2xl flex items-center justify-center">
              {alb.coverUrl ? (
                <img src={alb.coverUrl} alt={alb.title} className="w-full h-full object-cover" />
              ) : (
                <Disc3 className="w-10 h-10 text-zinc-600" />
              )}
              <div className="absolute right-2.5 bottom-2.5 w-9 h-9 rounded-full bg-white text-black flex items-center justify-center opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all shadow-xl">
                <Play className="w-4 h-4 fill-current ml-0.5" />
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenArtist();
            }}
            title="Перейти к альбому"
            style={{
              backgroundColor: btnColor.bg,
              borderColor: btnColor.isLight ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.20)'
            }}
            className="relative flex-1 min-w-[32px] rounded-2xl overflow-hidden border hover:brightness-110 transition-all flex items-center justify-center shadow-lg group/btn"
          >
            <span
              style={{
                writingMode: 'vertical-rl',
                color: btnColor.isLight ? 'rgba(10,10,14,0.92)' : 'rgba(255,255,255,0.95)'
              }}
              className="relative z-10 rotate-180 font-druk text-[10px] tracking-[0.22em] select-none"
            >
              ПЕРЕЙТИ
            </span>
          </button>
        </div>

        <div className="relative z-10 min-w-0 px-0.5" style={{ transform: 'translateZ(10px)' }}>
          <div className="text-[13px] font-bold text-white truncate tracking-tight">{alb.title}</div>
          <div className="flex items-center justify-between gap-2 mt-1">
            <button
              onClick={(e) => {
                e.stopPropagation();
                onOpenArtist();
              }}
              className="text-xs font-normal text-zinc-400 hover:text-white hover:underline truncate"
            >
              {alb.artist || 'Исполнитель'}
            </button>
            <span className="text-[10px] font-medium text-zinc-500 shrink-0 inline-flex items-center gap-1 tabular-nums">
              <Headphones className="w-3 h-3" />
              {formatPlays(alb.playbackCount)}
            </span>
          </div>
        </div>
      </TiltCard3D>
    </motion.div>
  );
};
