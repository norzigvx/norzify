import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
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
  Disc3,
  ListMusic,
  User,
  ChevronDown,
  ChevronUp,
  ArrowRight
} from 'lucide-react';
import { audioEngine, usePlayerStore } from '../../store/usePlayerStore';
import { Track } from '../../types';
import { formatDuration, isTrackExplicit } from '../../utils/format';
import { TiltCard3D } from '../TiltCard3D';
import { CosmicParticlesBackdrop } from '../CosmicParticlesBackdrop';
import { ArtistCredits } from '../ArtistCredits';

type ChartRegion = 'global' | 'ru';
type ChartPeriod = 'month' | 'year';

interface ChartPlaylistItem {
  id: string;
  title: string;
  author: string;
  coverUrl: string | null;
  trackCount: number;
  query: string;
}

interface ChartArtistItem {
  id: string;
  name: string;
  avatarUrl: string | null;
  followers: number;
}

interface ChartAlbumItem {
  id: string;
  title: string;
  artist: string;
  coverUrl: string | null;
  year?: string;
}

function formatFollowersRu(count: number): string {
  if (!count || count <= 0) return 'Популярный артист';
  if (count >= 1_000_000) {
    return `${(count / 1_000_000).toFixed(1).replace('.', ',')} млн подписчиков`;
  }
  if (count >= 1_000) {
    return `${(count / 1_000).toFixed(1).replace('.', ',')} тыс. подписчиков`;
  }
  return `${count} подписчиков`;
}

// Deterministic subtle rank delta indicator (same for every user, based on item id)
function getRankTrend(id: string, rank: number): 'up' | 'down' | 'same' {
  let hash = rank * 31;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 33 + id.charCodeAt(i)) >>> 0;
  }
  const mod = hash % 5;
  if (mod === 0 || mod === 1) return 'up';
  if (mod === 2) return 'down';
  return 'same';
}

const TrendIndicator: React.FC<{ trend: 'up' | 'down' | 'same' }> = ({ trend }) => {
  if (trend === 'up') {
    return <span className="text-[8px] leading-none text-white/80">▲</span>;
  }
  if (trend === 'down') {
    return <span className="text-[8px] leading-none text-zinc-500">▼</span>;
  }
  return <span className="w-1 h-1 rounded-full bg-white/20" />;
};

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

export const DiscoverView: React.FC = () => {
  const {
    currentTrack,
    isPlaying,
    coverBloomColor,
    settings,
    updateSettings,
    playTrack,
    togglePlay,
    toggleLike,
    addToQueue,
    openArtistProfile,
    setActiveView,
    setSearch,
    runSearch,
    startWave,
    setToast,
    queue,
    queueIndex
  } = usePlayerStore();
  const nextUpTrack = queueIndex >= 0 && queueIndex + 1 < queue.length ? queue[queueIndex + 1] : null;

  const isLightTheme = settings.theme === 'pure-white' || settings.theme.startsWith('white-');
  const nowPlayingStyle = settings.nowPlayingStyle || 'nebula';
  const [region, setRegion] = useState<ChartRegion>('ru');
  const [period, setPeriod] = useState<ChartPeriod>('month');
  const [tracks, setTracks] = useState<Track[]>([]);
  const [playlists, setPlaylists] = useState<ChartPlaylistItem[]>([]);
  const [artists, setArtists] = useState<ChartArtistItem[]>([]);
  const [albums, setAlbums] = useState<ChartAlbumItem[]>([]);
  const [showAllTracks, setShowAllTracks] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // "Возможно, вы слышали" — Viral TikTok songs from SoundCloud
  const [viralTracks, setViralTracks] = useState<Track[]>([]);
  const [viralLoading, setViralLoading] = useState(true);
  const [viralRefreshing, setViralRefreshing] = useState(false);

  // Live beat-reactive kinetic refs for the "Сейчас играет" sphere (same engine as Моя волна!)
  const ringCanvasRef = useRef<HTMLCanvasElement>(null);
  const sphereGlowRef = useRef<HTMLDivElement>(null);
  const isPlayingRef = useRef(isPlaying);
  const isLightThemeRef = useRef(isLightTheme);
  const bloomColorRef = useRef(coverBloomColor);
  const styleRef = useRef(nowPlayingStyle);
  isPlayingRef.current = isPlaying;
  isLightThemeRef.current = isLightTheme;
  bloomColorRef.current = coverBloomColor;
  styleRef.current = nowPlayingStyle;

  useEffect(() => {
    if (settings.gameMode) return;
    let rafId = 0;
    let phase = 0;
    let smoothBass = 0;
    let prevBass = 0;
    let beatImpulse = 0;
    let activeBlend = 0;
    const shockwaves: Array<{ r: number; alpha: number; width: number }> = [];

    const draw = () => {
      const anyPlay = isPlayingRef.current;
      const style = styleRef.current;
      const intensity = settings.waveBeatIntensity ?? 1.2;

      activeBlend += ((anyPlay ? 1 : 0) - activeBlend) * (anyPlay ? 0.06 : 0.045);

      const freq = audioEngine.getFrequencyData();
      let bassSum = 0;
      for (let i = 0; i < 8; i++) bassSum += freq[i] || 0;
      const rawBass = anyPlay ? Math.min(1, bassSum / (8 * 195)) : 0;

      const attack = rawBass > smoothBass ? 0.30 : 0.065;
      smoothBass += (rawBass - smoothBass) * attack;

      const delta = rawBass - prevBass;
      prevBass = rawBass;
      if (anyPlay && delta > 0.06 && rawBass > 0.30) {
        beatImpulse = Math.min(1, beatImpulse + delta * 2.5);
        if (style === 'pulse') {
          shockwaves.push({ r: 82, alpha: Math.min(0.75, 0.30 + rawBass * 0.48), width: 2.0 });
          if (shockwaves.length > 6) shockwaves.shift();
        }
      }
      beatImpulse *= 0.89;
      phase += 0.008 + (0.011 + smoothBass * 0.025) * activeBlend;

      if (sphereGlowRef.current) {
        const s = 1 + (smoothBass * 0.16 + beatImpulse * 0.11) * intensity * activeBlend;
        sphereGlowRef.current.style.transform = `scale(${s.toFixed(4)})`;
      }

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
            sw.r += 2.3 + smoothBass * 2.8;
            sw.alpha *= 0.948;
            if (sw.alpha < 0.015 || sw.r > w * 0.49) {
              shockwaves.splice(i, 1);
              continue;
            }
            ctx.beginPath();
            ctx.arc(cx, cy, sw.r, 0, Math.PI * 2);
            ctx.strokeStyle = light
              ? bloomRgba(baseColor, sw.alpha * 0.88)
              : `rgba(255, 255, 255, ${(sw.alpha * 0.78).toFixed(3)})`;
            ctx.lineWidth = sw.width;
            ctx.stroke();
          }

          if (style === 'nebula') {
            // Fluid harmonic orbital waves (exact My Wave Nebula effect)
            for (let r = 0; r < 3; r++) {
              const baseR = 108 + r * 30 + smoothBass * (13 + r * 5) * intensity;
              ctx.beginPath();
              const steps = 96;
              for (let s = 0; s <= steps; s++) {
                const ang = (s / steps) * Math.PI * 2;
                const wobble =
                  Math.sin(ang * (3 + r) + phase * (r % 2 === 0 ? 1 : -1)) * (3 + smoothBass * 12 * intensity) +
                  Math.cos(ang * 2 - phase * 0.7) * (1.8 + beatImpulse * 7 * intensity);
                const rad = baseR + wobble;
                const x = cx + Math.cos(ang) * rad;
                const y = cy + Math.sin(ang) * rad;
                if (s === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
              }
              ctx.closePath();
              ctx.strokeStyle = light
                ? bloomRgba(baseColor, 0.28 + r * 0.08)
                : r === 0
                  ? `rgba(255, 255, 255, ${(0.24 + smoothBass * 0.28).toFixed(3)})`
                  : bloomRgba(baseColor, 0.34 + (3 - r) * 0.10);
              ctx.lineWidth = r === 0 ? 1.8 : 1.3;
              ctx.stroke();
            }
          } else if (style === 'pulse') {
            // Crisp concentric kinetic rings that breathe & flash on bass hits + shockwaves
            for (let r = 0; r < 3; r++) {
              const rad = 104 + r * 34 + (smoothBass * 18 + beatImpulse * 12) * intensity * (0.7 + r * 0.2);
              ctx.beginPath();
              ctx.arc(cx, cy, rad, 0, Math.PI * 2);
              ctx.strokeStyle = light
                ? bloomRgba(baseColor, 0.25 + (2 - r) * 0.12 + beatImpulse * 0.22)
                : r === 0
                  ? `rgba(255, 255, 255, ${(0.26 + beatImpulse * 0.38).toFixed(3)})`
                  : bloomRgba(baseColor, 0.32 + (2 - r) * 0.10 + beatImpulse * 0.24);
              ctx.lineWidth = r === 0 ? 2.0 : 1.25;
              ctx.stroke();
            }
          } else {
            // Minimal: one ultra-clean breathing halo ring
            const rad = 122 + (smoothBass * 14 + beatImpulse * 9) * intensity;
            ctx.beginPath();
            ctx.arc(cx, cy, rad, 0, Math.PI * 2);
            ctx.strokeStyle = light
              ? bloomRgba(baseColor, 0.32 + beatImpulse * 0.22)
              : `rgba(255, 255, 255, ${(0.22 + beatImpulse * 0.26).toFixed(3)})`;
            ctx.lineWidth = 1.4;
            ctx.stroke();
          }
        }
      }

      rafId = requestAnimationFrame(draw);
    };
    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [settings.gameMode, settings.waveBeatIntensity]);

  const loadViralTracks = async (force = false) => {
    if (!window.norzi?.getViralTiktokTracks) {
      setViralLoading(false);
      return;
    }
    if (force) setViralRefreshing(true);
    else setViralLoading(true);
    try {
      const list = await window.norzi.getViralTiktokTracks(force);
      setViralTracks(Array.isArray(list) ? list : []);
      if (force) setToast('Подборка «Возможно, вы слышали» обновлена');
    } catch {
      // keep existing
    } finally {
      setViralLoading(false);
      setViralRefreshing(false);
    }
  };

  useEffect(() => {
    loadViralTracks(false);
  }, []);

  const loadCharts = async (r: ChartRegion, p: ChartPeriod, force = false) => {
    if (!window.norzi?.getCharts) return;
    if (force) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await window.norzi.getCharts(r, p, force);
      const list: Track[] = res?.tracks || [];
      setTracks(list);
      setPlaylists(res?.playlists || []);
      setArtists(res?.artists || []);
      setAlbums(res?.albums || []);

      // Warm first 3 chart tracks for instant start
      for (const wt of list.slice(0, 3)) {
        if (wt?.sourceUrl) {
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

  const handleOpenSearchQuery = async (query: string) => {
    setSearch(query, 'all');
    await setActiveView('search');
    runSearch(query, 'all');
  };

  const top10Tracks = tracks.slice(0, 10);
  const extraTracks = tracks.slice(10, 50);
  const top10Playlists = playlists.slice(0, 10);
  const top10Artists = artists.slice(0, 10);
  const top10Albums = albums.slice(0, 10);

  return (
    <div className="relative h-full overflow-hidden">
      <CosmicParticlesBackdrop />
      <div className="relative z-10 h-full overflow-y-auto overflow-x-hidden sidebar-safe-inset">
      <div className="px-6 sm:px-8 pt-6 pb-24 max-w-[1440px] mx-auto space-y-10">

        {/* ==================== 1. СЕЙЧАС ИГРАЕТ (Небула / Импульс / Минимал) ==================== */}
        <section>
          <TiltCard3D
            maxTilt={3}
            lift={2}
            glowColor={bloomRgba(coverBloomColor, nowPlayingStyle === 'minimal' ? 0.08 : 0.16)}
            borderGlowColor={bloomRgba(coverBloomColor, nowPlayingStyle === 'minimal' ? 0.35 : 0.60)}
            style={{
              boxShadow: isLightTheme
                ? `0 24px 64px rgba(0,0,0,0.08), 0 0 70px ${bloomRgba(coverBloomColor, nowPlayingStyle === 'minimal' ? 0.10 : 0.18)}`
                : `0 32px 86px rgba(0,0,0,0.68), 0 0 ${nowPlayingStyle === 'minimal' ? '44px' : '96px'} ${bloomRgba(coverBloomColor, nowPlayingStyle === 'minimal' ? 0.14 : 0.26)}`
            }}
            className={`relative rounded-[36px] overflow-hidden border p-7 sm:p-10 min-h-[340px] sm:min-h-[385px] flex flex-col justify-between ${
              isLightTheme
                ? 'bg-white/75 border-black/[0.08] backdrop-blur-2xl'
                : 'bg-[#07070c]/82 border-white/[0.10] backdrop-blur-2xl'
            }`}
          >
            {/* Style-adaptive Cosmic Bloom Layers */}
            {nowPlayingStyle === 'nebula' && (
              <>
                <div
                  style={{
                    background: `radial-gradient(ellipse 75% 92% at 22% 56%, ${bloomRgba(
                      coverBloomColor,
                      isLightTheme ? 0.38 : 0.50
                    )} 0%, ${bloomRgba(coverBloomColor, isLightTheme ? 0.14 : 0.20)} 46%, transparent 78%)`,
                    transition: 'background 0.9s ease'
                  }}
                  className="pointer-events-none absolute inset-0 z-0"
                />
                <motion.div
                  animate={{ rotate: [0, 360] }}
                  transition={{ duration: 42, repeat: Infinity, ease: 'linear' }}
                  style={{
                    background: `conic-gradient(from 0deg at 24% 56%, ${bloomRgba(coverBloomColor, 0.22)}, transparent 35%, ${bloomRgba(coverBloomColor, 0.18)} 68%, transparent 100%)`
                  }}
                  className="pointer-events-none absolute -inset-24 z-0 blur-[72px] opacity-80"
                />
                <div
                  style={{
                    background: `radial-gradient(circle at 86% 52%, ${bloomRgba(
                      coverBloomColor,
                      isLightTheme ? 0.22 : 0.28
                    )} 0%, transparent 56%)`,
                    transition: 'background 0.9s ease'
                  }}
                  className="pointer-events-none absolute inset-0 z-0"
                />
              </>
            )}

            {nowPlayingStyle === 'pulse' && (
              <>
                <div
                  style={{
                    background: `radial-gradient(circle at 22% 56%, ${bloomRgba(
                      coverBloomColor,
                      isLightTheme ? 0.42 : 0.52
                    )} 0%, ${bloomRgba(coverBloomColor, 0.12)} 42%, transparent 70%)`,
                    transition: 'background 0.8s ease'
                  }}
                  className="pointer-events-none absolute inset-0 z-0"
                />
                <div
                  style={{
                    background: `radial-gradient(circle at 86% 56%, ${bloomRgba(
                      coverBloomColor,
                      0.26
                    )} 0%, transparent 48%)`,
                    transition: 'background 0.8s ease'
                  }}
                  className="pointer-events-none absolute inset-0 z-0"
                />
              </>
            )}

            {nowPlayingStyle === 'minimal' && (
              <div
                style={{
                  background: `radial-gradient(ellipse 62% 72% at 22% 56%, ${bloomRgba(
                    coverBloomColor,
                    isLightTheme ? 0.20 : 0.24
                  )} 0%, transparent 72%)`,
                  transition: 'background 0.9s ease'
                }}
                className="pointer-events-none absolute inset-0 z-0"
              />
            )}

            {/* Top Header Row: Title in Druk Wide + Style Picker (Небула / Импульс / Минимал) */}
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-4 mb-6">
              <h2
                style={{ fontFamily: "'Druk Wide Bold', sans-serif" }}
                className={`text-2xl sm:text-4xl tracking-tight ${
                  isLightTheme ? 'text-zinc-950' : 'text-white'
                }`}
              >
                Сейчас играет
              </h2>

              <div className="inline-flex p-1 rounded-2xl bg-black/35 backdrop-blur-xl border border-white/[0.10]">
                {(
                  [
                    { id: 'nebula', label: 'Небула' },
                    { id: 'pulse', label: 'Импульс' },
                    { id: 'minimal', label: 'Минимал' }
                  ] as const
                ).map((st) => {
                  const active = nowPlayingStyle === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => updateSettings({ nowPlayingStyle: st.id })}
                      className={`relative px-3.5 py-1.5 rounded-xl text-[11px] font-semibold transition-colors ${
                        active
                          ? 'text-black'
                          : isLightTheme
                            ? 'text-zinc-600 hover:text-black'
                            : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="now-playing-style-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-xl bg-white"
                        />
                      )}
                      <span className="relative z-10">{st.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Main Row: Left (Sphere + Cover + Track Info) | Right (Big Play/Pause Button) */}
            <div className="relative z-10 flex flex-col sm:flex-row items-center justify-between gap-8 sm:gap-10 my-auto">
              {/* Left: Cosmic Sphere + Cover + Title/Artist */}
              <div className="flex items-center gap-7 sm:gap-9 min-w-0 w-full sm:w-auto">
                <div className="relative shrink-0 w-44 h-44 sm:w-52 sm:h-52 flex items-center justify-center">
                  {/* Beat-reactive glowing cosmic sphere behind cover */}
                  <div
                    ref={sphereGlowRef}
                    style={{
                      background: `radial-gradient(circle, ${bloomRgba(
                        coverBloomColor,
                        nowPlayingStyle === 'minimal' ? 0.45 : 0.85
                      )} 0%, ${bloomRgba(
                        coverBloomColor,
                        nowPlayingStyle === 'minimal' ? 0.14 : 0.34
                      )} 48%, transparent 74%)`,
                      transition: 'background 0.8s ease'
                    }}
                    className="pointer-events-none absolute -inset-8 rounded-full blur-[34px] will-change-transform"
                  />

                  {/* Live Kinetic Waves / Shockwaves Canvas (exact My Wave Nebula/Pulse/Minimal engine) */}
                  <canvas
                    ref={ringCanvasRef}
                    width={440}
                    height={440}
                    className="pointer-events-none absolute w-[360px] h-[360px] sm:w-[400px] sm:h-[400px] left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-[1]"
                  />

                  {/* Crisp Track Cover */}
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={currentTrack?.id || 'idle-now-playing'}
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.92 }}
                      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                      style={{
                        boxShadow: `0 22px 56px rgba(0,0,0,0.62), 0 0 38px ${bloomRgba(coverBloomColor, 0.38)}`
                      }}
                      className="relative z-10 w-36 h-36 sm:w-44 sm:h-44 rounded-[28px] overflow-hidden border border-white/20 bg-zinc-900 flex items-center justify-center"
                    >
                      {currentTrack?.coverUrl ? (
                        <img
                          src={currentTrack.coverUrl}
                          alt={currentTrack.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Music2 className="w-12 h-12 text-zinc-500" />
                      )}
                    </motion.div>
                  </AnimatePresence>
                </div>

                <div className="min-w-0 flex-1 space-y-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`text-2xl sm:text-3xl font-bold truncate leading-tight ${
                        isLightTheme ? 'text-zinc-950' : 'text-white'
                      }`}
                    >
                      {currentTrack ? currentTrack.title : 'Музыка на паузе'}
                    </div>
                    {currentTrack && nextUpTrack && (
                      <button
                        type="button"
                        data-no-3d="true"
                        onClick={() => playTrack(nextUpTrack, queue)}
                        title={`Включить следующий: ${nextUpTrack.title} — ${nextUpTrack.artist}`}
                        className={`hidden md:inline-flex items-center gap-2 shrink-0 max-w-[230px] opacity-45 hover:opacity-95 blur-[0.8px] hover:blur-0 transition-all duration-250 cursor-pointer group/next ${
                          isLightTheme ? 'text-zinc-700 hover:text-black' : 'text-zinc-300 hover:text-white'
                        }`}
                      >
                        <ArrowRight className="w-4 h-4 shrink-0 transition-transform duration-200 group-hover/next:translate-x-0.5" />
                        <span className="text-sm sm:text-base font-semibold truncate">
                          {nextUpTrack.title}
                        </span>
                      </button>
                    )}
                  </div>
                  {currentTrack ? (
                    <ArtistCredits
                      artist={currentTrack.artist}
                      title={currentTrack.title}
                      showAvatars
                      avatarSizeClass="w-5 h-5"
                      textClassName={`text-sm sm:text-base font-medium ${
                        isLightTheme ? 'text-zinc-600 hover:text-black' : 'text-zinc-300 hover:text-white'
                      }`}
                      onSelectArtist={(name) => openArtistProfile(name)}
                    />
                  ) : (
                    <p className={`text-xs sm:text-sm ${isLightTheme ? 'text-zinc-500' : 'text-zinc-400'}`}>
                      Нажмите кнопку справа, чтобы запустить «Мою волну»
                    </p>
                  )}
                </div>
              </div>

              {/* Right: Big Theme-Adaptive Play / Pause Button */}
              <motion.button
                type="button"
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.94 }}
                onClick={() => {
                  if (currentTrack) {
                    togglePlay();
                  } else {
                    startWave();
                  }
                }}
                style={{
                  boxShadow: isLightTheme
                    ? `0 18px 46px rgba(0,0,0,0.22), 0 0 42px ${bloomRgba(coverBloomColor, 0.35)}`
                    : `0 18px 52px rgba(0,0,0,0.62), 0 0 54px ${bloomRgba(coverBloomColor, 0.48)}`
                }}
                className={`shrink-0 w-24 h-24 sm:w-28 sm:h-28 rounded-full flex items-center justify-center transition-colors ${
                  isLightTheme
                    ? 'bg-zinc-950 text-white hover:bg-zinc-800'
                    : 'bg-white text-black hover:bg-zinc-100'
                }`}
                title={currentTrack ? (isPlaying ? 'Пауза' : 'Воспроизвести') : 'Запустить Мою волну'}
              >
                {currentTrack && isPlaying ? (
                  <Pause className="w-9 h-9 sm:w-10 sm:h-10 fill-current" />
                ) : (
                  <Play className="w-9 h-9 sm:w-10 sm:h-10 fill-current ml-1" />
                )}
              </motion.button>
            </div>
          </TiltCard3D>
        </section>

        {/* ==================== 2. ВОЗМОЖНО, ВЫ СЛЫШАЛИ (RU TikTok хиты из SoundCloud под ваш вкус) ==================== */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl sm:text-3xl font-druk tracking-tight text-white">
              Возможно, вы слышали
            </h2>

            <div className="flex items-center gap-2">
              {viralTracks.length > 0 && (
                <button
                  type="button"
                  onClick={() => playTrack(viralTracks[0], viralTracks)}
                  className="px-3.5 py-2 rounded-xl bg-white text-black hover:bg-zinc-200 text-xs font-bold flex items-center gap-1.5 transition-colors shadow-lg"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Слушать все
                </button>
              )}
              <button
                type="button"
                onClick={() => loadViralTracks(true)}
                disabled={viralRefreshing}
                className="p-2 rounded-xl mono-surface text-zinc-300 hover:text-white transition-colors"
                title="Обновить подборку"
              >
                <RefreshCw className={`w-4 h-4 ${viralRefreshing ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {viralLoading && viralTracks.length === 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {Array.from({ length: 10 }).map((_, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl mono-surface p-3 space-y-2.5 animate-pulse"
                >
                  <div className="aspect-square rounded-xl bg-white/[0.06]" />
                  <div className="h-3.5 w-3/4 rounded bg-white/[0.06]" />
                  <div className="h-2.5 w-1/2 rounded bg-white/[0.04]" />
                </div>
              ))}
            </div>
          ) : viralTracks.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {viralTracks.slice(0, 10).map((t) => {
                const isCur = currentTrack?.id === t.id;
                return (
                  <TiltCard3D
                    key={t.id}
                    maxTilt={8}
                    lift={4}
                    glowColor="rgba(255,255,255,0.10)"
                    borderGlowColor="rgba(255,255,255,0.42)"
                    onClick={() => {
                      if (isCur) togglePlay();
                      else playTrack(t, viralTracks);
                    }}
                    className={`group rounded-2xl mono-surface p-3 cursor-pointer transition-colors ${
                      isCur ? 'ring-1 ring-white/40 bg-white/[0.08]' : ''
                    }`}
                  >
                    <div className="relative aspect-square rounded-xl overflow-hidden bg-zinc-900 mb-3 border border-white/[0.08]">
                      {t.coverUrl ? (
                        <img
                          src={t.coverUrl}
                          alt={t.title}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Music2 className="w-8 h-8 text-zinc-600" />
                        </div>
                      )}
                      <div
                        className={`absolute inset-0 bg-black/40 flex items-center justify-center transition-opacity ${
                          isCur ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                        }`}
                      >
                        <div className="w-11 h-11 rounded-full bg-white text-black flex items-center justify-center shadow-xl">
                          {isCur && isPlaying ? (
                            <Pause className="w-5 h-5 fill-current" />
                          ) : (
                            <Play className="w-5 h-5 fill-current ml-0.5" />
                          )}
                        </div>
                      </div>
                      <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded-md bg-black/70 backdrop-blur-md text-[10px] font-mono text-zinc-200">
                        {formatDuration(t.duration)}
                      </span>
                    </div>

                    <div className="flex items-start justify-between gap-1.5">
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-white truncate">{t.title}</div>
                        <div className="mt-0.5">
                          <ArtistCredits
                            artist={t.artist}
                            title={t.title}
                            textClassName="text-[11px] text-zinc-400 hover:text-white"
                            onSelectArtist={(name) => openArtistProfile(name)}
                            stopPropagation
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleLike(t);
                          }}
                          className={`p-1 rounded-lg hover:bg-white/10 ${t.isLiked ? 'text-rose-400' : 'text-zinc-400 hover:text-white'}`}
                          title="Нравится"
                        >
                          <Heart className={`w-3.5 h-3.5 ${t.isLiked ? 'fill-current' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            addToQueue(t);
                          }}
                          className="p-1 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white"
                          title="В очередь"
                        >
                          <ListPlus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </TiltCard3D>
                );
              })}
            </div>
          ) : null}
        </section>

        {/* ==================== 3. ЧАРТЫ ==================== */}
        <div className="space-y-6">
        {/* Header + Controls */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-3xl font-druk tracking-tight text-white">Чарты</h1>

          <div className="flex flex-wrap items-center gap-2">
            {/* Play All */}
            {tracks.length > 0 && (
              <button
                onClick={() => playTrack(tracks[0], tracks)}
                className="px-3.5 py-2 rounded-xl bg-white text-black hover:bg-zinc-200 text-xs font-bold flex items-center gap-1.5 transition-colors shadow-lg"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Слушать топ
              </button>
            )}

            {/* Region Switcher */}
            <div className="inline-flex p-1 rounded-2xl mono-surface">
              {[
                { id: 'ru' as ChartRegion, label: 'Россия', icon: <Flame className="w-3.5 h-3.5" /> },
                { id: 'global' as ChartRegion, label: 'Запад', icon: <Globe className="w-3.5 h-3.5" /> }
              ].map((item) => {
                const active = region === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setRegion(item.id)}
                    className={`relative px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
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
                { id: 'month' as ChartPeriod, label: 'Месяц' },
                { id: 'year' as ChartPeriod, label: 'Год' }
              ].map((item) => {
                const active = period === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setPeriod(item.id)}
                    className={`relative px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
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
            <p className="text-xs">Загружаем чарты ({region === 'ru' ? 'Россия' : 'Запад'})...</p>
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
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-6"
            >
              {/* ==================== 4-COLUMN DOTIFY-STYLE CHARTS GRID ==================== */}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                {/* COLUMN 1: ТРЕКИ */}
                <TiltCard3D
                  maxTilt={4}
                  lift={2}
                  glowColor="rgba(255,255,255,0.07)"
                  borderGlowColor="rgba(255,255,255,0.28)"
                  className="rounded-[24px] bg-black/50 border border-white/[0.07] p-4 flex flex-col"
                >
                  <div className="flex items-center justify-between px-1.5 pb-3 mb-1 border-b border-white/[0.06]">
                    <span className="text-xs font-semibold text-zinc-400 tracking-wide">Треки</span>
                    <span className="text-[10px] font-mono text-zinc-600">TOP 10</span>
                  </div>

                  <div className="space-y-1">
                    {top10Tracks.map((t, idx) => {
                      const rank = idx + 1;
                      const active = currentTrack?.id === t.id;
                      const trend = getRankTrend(t.id, rank);
                      return (
                        <div
                          key={t.id}
                          onMouseEnter={() => t.sourceUrl && window.norzi?.prefetchStream(t.sourceUrl)}
                          onClick={() => handlePlayChartTrack(t)}
                          className={`group flex items-center gap-2.5 px-1.5 py-1.5 rounded-xl cursor-pointer transition-colors ${
                            active ? 'bg-white/[0.11]' : 'hover:bg-white/[0.06]'
                          }`}
                        >
                          <div className="w-5 flex flex-col items-center justify-center shrink-0 gap-0.5">
                            <span
                              className={`text-xs font-mono font-bold leading-none ${
                                active ? 'text-white' : rank <= 3 ? 'text-zinc-200' : 'text-zinc-500'
                              }`}
                            >
                              {rank}
                            </span>
                            <TrendIndicator trend={trend} />
                          </div>

                          <div className="relative w-10 h-10 rounded-lg overflow-hidden bg-zinc-900 shrink-0 flex items-center justify-center border border-white/[0.06]">
                            {t.coverUrl ? (
                              <img
                                src={t.coverUrl}
                                alt=""
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                                }}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Music2 className="w-4 h-4 text-zinc-600" />
                            )}
                            <div
                              className={`absolute inset-0 bg-black/55 flex items-center justify-center transition-opacity ${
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
                            <div className="flex items-center gap-1">
                              <p className="text-[12.5px] font-semibold text-white truncate leading-tight">
                                {t.title}
                              </p>
                              {isTrackExplicit(t) && (
                                <span className="px-1 py-0.2 rounded text-[8px] font-mono font-bold bg-white/10 text-zinc-300 shrink-0">
                                  E
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 leading-tight">
                              <ArtistCredits
                                artist={t.artist}
                                title={t.title}
                                textClassName="text-[11px] text-zinc-400 hover:text-white"
                                onSelectArtist={(name) => openArtistProfile(name)}
                                stopPropagation
                              />
                            </div>
                          </div>

                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleLike(t);
                            }}
                            className={`p-1 rounded-md transition-opacity shrink-0 ${
                              t.isLiked
                                ? 'opacity-100 text-white'
                                : 'opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-white'
                            }`}
                            title="В любимые"
                          >
                            <Heart className={`w-3.5 h-3.5 ${t.isLiked ? 'fill-white' : ''}`} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </TiltCard3D>

                {/* COLUMN 2: ПЛЕЙЛИСТЫ */}
                <TiltCard3D
                  maxTilt={4}
                  lift={2}
                  glowColor="rgba(255,255,255,0.07)"
                  borderGlowColor="rgba(255,255,255,0.28)"
                  className="rounded-[24px] bg-black/50 border border-white/[0.07] p-4 flex flex-col"
                >
                  <div className="flex items-center justify-between px-1.5 pb-3 mb-1 border-b border-white/[0.06]">
                    <span className="text-xs font-semibold text-zinc-400 tracking-wide">Плейлисты</span>
                    <span className="text-[10px] font-mono text-zinc-600">TOP 10</span>
                  </div>

                  <div className="space-y-1">
                    {top10Playlists.map((pl, idx) => {
                      const rank = idx + 1;
                      const trend = getRankTrend(pl.id, rank);
                      return (
                        <div
                          key={pl.id}
                          onClick={() => handleOpenSearchQuery(pl.query || pl.title)}
                          className="group flex items-center gap-2.5 px-1.5 py-1.5 rounded-xl cursor-pointer hover:bg-white/[0.06] transition-colors"
                        >
                          <div className="w-5 flex flex-col items-center justify-center shrink-0 gap-0.5">
                            <span
                              className={`text-xs font-mono font-bold leading-none ${
                                rank <= 3 ? 'text-zinc-200' : 'text-zinc-500'
                              }`}
                            >
                              {rank}
                            </span>
                            <TrendIndicator trend={trend} />
                          </div>

                          <div className="relative w-10 h-10 rounded-lg overflow-hidden bg-zinc-900 shrink-0 flex items-center justify-center border border-white/[0.06]">
                            {pl.coverUrl ? (
                              <img
                                src={pl.coverUrl}
                                alt=""
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                                }}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <ListMusic className="w-4 h-4 text-zinc-600" />
                            )}
                            <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                              <Play className="w-3.5 h-3.5 text-white fill-current ml-0.5" />
                            </div>
                          </div>

                          <div className="min-w-0 flex-1">
                            <p className="text-[12.5px] font-semibold text-white truncate leading-tight">
                              {pl.title}
                            </p>
                            <p className="text-[11px] text-zinc-400 truncate leading-tight mt-0.5">
                              {pl.author}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </TiltCard3D>

                {/* COLUMN 3: ИСПОЛНИТЕЛИ */}
                <TiltCard3D
                  maxTilt={4}
                  lift={2}
                  glowColor="rgba(255,255,255,0.07)"
                  borderGlowColor="rgba(255,255,255,0.28)"
                  className="rounded-[24px] bg-black/50 border border-white/[0.07] p-4 flex flex-col"
                >
                  <div className="flex items-center justify-between px-1.5 pb-3 mb-1 border-b border-white/[0.06]">
                    <span className="text-xs font-semibold text-zinc-400 tracking-wide">Исполнители</span>
                    <span className="text-[10px] font-mono text-zinc-600">TOP 10</span>
                  </div>

                  <div className="space-y-1">
                    {top10Artists.map((art, idx) => {
                      const rank = idx + 1;
                      const trend = getRankTrend(art.id, rank);
                      return (
                        <div
                          key={art.id}
                          onClick={() => openArtistProfile(art.name)}
                          className="group flex items-center gap-2.5 px-1.5 py-1.5 rounded-xl cursor-pointer hover:bg-white/[0.06] transition-colors"
                        >
                          <div className="w-5 flex flex-col items-center justify-center shrink-0 gap-0.5">
                            <span
                              className={`text-xs font-mono font-bold leading-none ${
                                rank <= 3 ? 'text-zinc-200' : 'text-zinc-500'
                              }`}
                            >
                              {rank}
                            </span>
                            <TrendIndicator trend={trend} />
                          </div>

                          <div className="relative w-10 h-10 rounded-full overflow-hidden bg-zinc-900 shrink-0 flex items-center justify-center border border-white/[0.10]">
                            {art.avatarUrl ? (
                              <img
                                src={art.avatarUrl}
                                alt={art.name}
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                                }}
                                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                              />
                            ) : (
                              <User className="w-4 h-4 text-zinc-600" />
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <p className="text-[12.5px] font-semibold text-white truncate leading-tight group-hover:text-white">
                              {art.name}
                            </p>
                            <p className="text-[11px] text-zinc-500 truncate leading-tight mt-0.5">
                              {formatFollowersRu(art.followers)}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </TiltCard3D>

                {/* COLUMN 4: АЛЬБОМЫ */}
                <TiltCard3D
                  maxTilt={4}
                  lift={2}
                  glowColor="rgba(255,255,255,0.07)"
                  borderGlowColor="rgba(255,255,255,0.28)"
                  className="rounded-[24px] bg-black/50 border border-white/[0.07] p-4 flex flex-col"
                >
                  <div className="flex items-center justify-between px-1.5 pb-3 mb-1 border-b border-white/[0.06]">
                    <span className="text-xs font-semibold text-zinc-400 tracking-wide">Альбомы</span>
                    <span className="text-[10px] font-mono text-zinc-600">TOP 10</span>
                  </div>

                  <div className="space-y-1">
                    {top10Albums.map((alb, idx) => {
                      const rank = idx + 1;
                      const trend = getRankTrend(alb.id, rank);
                      return (
                        <div
                          key={alb.id}
                          onClick={() => handleOpenSearchQuery(`${alb.artist} ${alb.title}`)}
                          className="group flex items-center gap-2.5 px-1.5 py-1.5 rounded-xl cursor-pointer hover:bg-white/[0.06] transition-colors"
                        >
                          <div className="w-5 flex flex-col items-center justify-center shrink-0 gap-0.5">
                            <span
                              className={`text-xs font-mono font-bold leading-none ${
                                rank <= 3 ? 'text-zinc-200' : 'text-zinc-500'
                              }`}
                            >
                              {rank}
                            </span>
                            <TrendIndicator trend={trend} />
                          </div>

                          <div className="relative w-10 h-10 rounded-lg overflow-hidden bg-zinc-900 shrink-0 flex items-center justify-center border border-white/[0.06]">
                            {alb.coverUrl ? (
                              <img
                                src={alb.coverUrl}
                                alt=""
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                                }}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Disc3 className="w-4 h-4 text-zinc-600" />
                            )}
                            <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                              <Play className="w-3.5 h-3.5 text-white fill-current ml-0.5" />
                            </div>
                          </div>

                          <div className="min-w-0 flex-1">
                            <p className="text-[12.5px] font-semibold text-white truncate leading-tight">
                              {alb.title}
                            </p>
                            <p className="text-[11px] text-zinc-400 truncate leading-tight mt-0.5">
                              {alb.artist}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </TiltCard3D>
              </div>

              {/* ==================== EXPANDABLE #11 - #50 TRACKS ==================== */}
              {extraTracks.length > 0 && (
                <div className="space-y-3">
                  <button
                    onClick={() => setShowAllTracks((v) => !v)}
                    className="w-full py-2.5 px-4 rounded-2xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.07] text-xs font-semibold text-zinc-300 hover:text-white flex items-center justify-center gap-2 transition-colors"
                  >
                    {showAllTracks ? (
                      <>
                        <ChevronUp className="w-4 h-4" />
                        Скрыть позиции #11–#{tracks.length}
                      </>
                    ) : (
                      <>
                        <ChevronDown className="w-4 h-4" />
                        Показать весь чарт треков (#11–#{tracks.length})
                      </>
                    )}
                  </button>

                  <AnimatePresence>
                    {showAllTracks && (
                      <motion.section
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.22 }}
                        className="rounded-[24px] bg-black/50 border border-white/[0.07] p-4 space-y-1"
                      >
                        {extraTracks.map((t, idx) => {
                          const rank = idx + 11;
                          const active = currentTrack?.id === t.id;
                          return (
                            <div
                              key={t.id}
                              onMouseEnter={() => t.sourceUrl && window.norzi?.prefetchStream(t.sourceUrl)}
                              onClick={() => handlePlayChartTrack(t)}
                              className={`group flex items-center gap-3 px-3 py-2 rounded-xl cursor-pointer transition-colors ${
                                active ? 'bg-white/[0.10]' : 'hover:bg-white/[0.05]'
                              }`}
                            >
                              <span
                                className={`w-7 text-center text-xs font-mono font-bold shrink-0 ${
                                  active ? 'text-white' : 'text-zinc-500'
                                }`}
                              >
                                {rank}
                              </span>

                              <div className="relative w-9 h-9 rounded-lg overflow-hidden bg-zinc-900 shrink-0 flex items-center justify-center">
                                {t.coverUrl ? (
                                  <img src={t.coverUrl} alt="" className="w-full h-full object-cover" />
                                ) : (
                                  <Music2 className="w-4 h-4 text-zinc-600" />
                                )}
                                <div
                                  className={`absolute inset-0 bg-black/50 flex items-center justify-center transition-opacity ${
                                    active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                                  }`}
                                >
                                  {active && isPlaying ? (
                                    <Pause className="w-3.5 h-3.5 text-white fill-current" />
                                  ) : (
                                    <Play className="w-3.5 h-3.5 text-white fill-current ml-0.5" />
                                  )}
                                </div>
                              </div>

                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-semibold text-white truncate">{t.title}</p>
                                <ArtistCredits
                                  artist={t.artist}
                                  title={t.title}
                                  textClassName="text-[11px] text-zinc-400 hover:text-white"
                                  onSelectArtist={(name) => openArtistProfile(name)}
                                  stopPropagation
                                />
                              </div>

                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
                              >
                                <button
                                  onClick={() => toggleLike(t)}
                                  className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white"
                                  title="В любимые"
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
                            </div>
                          );
                        })}
                      </motion.section>
                    )}
                  </AnimatePresence>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        )}
        </div>
      </div>
      </div>
    </div>
  );
};
