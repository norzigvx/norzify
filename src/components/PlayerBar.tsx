import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Heart,
  Plus,
  Volume2,
  Volume1,
  VolumeX,
  ListMusic,
  SlidersHorizontal,
  Mic2,
  Maximize2,
  Music2,
  Loader2,
  Gauge,
  Moon,
  Sparkles,
  Waves,
  Speaker,
  Orbit,
  Zap,
  Rewind,
  RotateCcw,
  Headphones,
  Monitor,
  Bluetooth,
  Check,
  RefreshCw,
  ThumbsDown
} from 'lucide-react';
import { audioEngine, usePlayerStore } from '../store/usePlayerStore';
import { formatDuration, isTrackExplicit, extractReleaseYear, openTrackSourceUrl } from '../utils/format';
import { SourceBadge } from './SourceBadge';
import { CloudProfile, getCloudFriendships } from '../services/cloudService';

interface ParsedOutputDevice {
  deviceId: string;
  title: string;
  driver: string;
  kind: 'headphones' | 'bluetooth' | 'monitor' | 'speaker';
}

function parseAudioDevice(d: MediaDeviceInfo): ParsedOutputDevice {
  const raw = (d.label || '').trim();
  const lower = raw.toLowerCase();

  let kind: ParsedOutputDevice['kind'] = 'speaker';
  if (/headphone|headset|наушник|гарнитур|airpods|buds|earphone|marshall|hyperx|logitech g/.test(lower)) {
    kind = 'headphones';
  } else if (/bluetooth|hands-free|stereo|bth/.test(lower)) {
    kind = 'bluetooth';
  } else if (/hdmi|display|nvidia|amd|radeon|monitor|lg |samsung|asus|msi|acer|aoc/.test(lower)) {
    kind = 'monitor';
  }

  let title = raw || 'Аудиовыход';
  let driver = d.deviceId === 'default' ? 'Системное по умолчанию' : 'Аудиодрайвер';

  if (d.deviceId === 'default') {
    const cleaned = raw.replace(/^(По умолчанию|Default)\s*[-–—]\s*/i, '').trim();
    const pIdx = cleaned.indexOf('(');
    if (pIdx > 0 && cleaned.endsWith(')')) {
      title = `По умолчанию · ${cleaned.slice(0, pIdx).trim()}`;
      driver = cleaned.slice(pIdx + 1, -1).trim();
    } else {
      title = 'Системное устройство';
      driver = cleaned || 'По умолчанию в Windows';
    }
  } else {
    const pIdx = raw.indexOf('(');
    if (pIdx > 0 && raw.endsWith(')')) {
      title = raw.slice(0, pIdx).trim();
      driver = raw.slice(pIdx + 1, -1).trim();
    }
  }

  return { deviceId: d.deviceId, title, driver, kind };
}

function isLightColor(color: string): boolean {
  const hex = (color || '#ffffff').trim();
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!m) return true;
  const r = parseInt(m[1], 16);
  const g = parseInt(m[2], 16);
  const b = parseInt(m[3], 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.58;
}

function getDeepCapsuleFillColor(palette: { primary: [number, number, number] } | null, isLight = false): string {
  if (isLight) {
    if (!palette?.primary) return 'rgb(228, 232, 238)';
    const [r, g, b] = palette.primary;
    // Soft pastel tint of the cover art for light themes
    const lr = Math.round(255 - (255 - r) * 0.22);
    const lg = Math.round(255 - (255 - g) * 0.22);
    const lb = Math.round(255 - (255 - b) * 0.22);
    return `rgb(${lr}, ${lg}, ${lb})`;
  }
  if (!palette?.primary) return 'rgb(28, 30, 36)';
  const [r, g, b] = palette.primary;
  // Compute perceived brightness and normalize down to a rich deep dark tint (never bright/white!)
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
  if (sat < 0.12) {
    // Neutral / monochrome / white cover -> clean dark graphite tint
    return 'rgb(30, 32, 38)';
  }
  // Keep cover hue & saturation rich, target max channel ~56 for deep dark cover color (like screenshot!)
  const targetPeak = 56;
  const scale = maxC > 0 ? targetPeak / maxC : 0.22;
  const dr = Math.max(8, Math.min(68, Math.round(r * scale)));
  const dg = Math.max(8, Math.min(68, Math.round(g * scale)));
  const db = Math.max(8, Math.min(68, Math.round(b * scale)));
  return `rgb(${dr}, ${dg}, ${db})`;
}

const artistAvatarMemCache = new Map<string, string | null>();

function buildWaveformHeights(seedStr: string, count = 44): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < count; i++) {
    hash = Math.imul(hash ^ (i + 17), 16777619);
    const n = ((hash >>> 0) % 100) / 100;
    const envelope = 0.55 + 0.45 * Math.sin((i / (count - 1)) * Math.PI);
    bars.push(Math.round((24 + n * 76) * envelope));
  }
  return bars;
}

export const PlayerBar: React.FC = () => {
  const {
    currentTrack,
    trackDirection,
    isPlaying,
    isLoadingTrack,
    currentTime,
    duration,
    buffered,
    volume,
    muted,
    volumeHudVisible,
    outputDeviceId,
    setOutputDevice,
    shuffle,
    repeat,
    playlists,
    settings,
    coverBloomColor,
    coverPalette,
    togglePlay,
    nextTrack,
    prevTrack,
    seek,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    toggleLike,
    dislikeTrack,
    addTrackToPlaylist,
    openPlaylistModal,
    openArtistProfile,
    setImmersiveOpen,
    setEqModalOpen,
    setQueueDrawerOpen,
    setLyricsDrawerOpen,
    queueDrawerOpen,
    lyricsDrawerOpen,
    eqModalOpen,
    playbackRate,
    preservePitch,
    setPlaybackSpeed,
    audioFx,
    toggleAudioFx,
    updateAudioFxParams,
    resetAudioFx,
    sleepTimerEnd,
    sleepTimerTrackEnd,
    setSleepTimer,
    openFriendProfile,
    user
  } = usePlayerStore();

  const [sameTrackFriends, setSameTrackFriends] = useState<CloudProfile[]>([]);

  // Check if any online friend is currently listening to the exact same track
  useEffect(() => {
    if (!user || !currentTrack) {
      setSameTrackFriends([]);
      return;
    }
    let cancelled = false;
    const norm = (s: string) => (s || '').toLowerCase().replace(/[^a-zа-яё0-9]+/gi, '').trim();
    const myTitle = norm(currentTrack.title);
    const myArtist = norm(currentTrack.artist);

    const check = () => {
      getCloudFriendships()
        .then((list) => {
          if (cancelled) return;
          const now = Date.now();
          const matched: CloudProfile[] = [];
          for (const f of list) {
            if (f.direction !== 'accepted') continue;
            const fr = f.friend;
            if (!fr.last_seen || now - new Date(fr.last_seen).getTime() > 95 * 1000) continue;
            if (!fr.is_playing || !fr.current_track) continue;
            const ft = fr.current_track;
            if (
              ft.id === currentTrack.id ||
              (myTitle.length >= 3 && norm(ft.title) === myTitle && norm(ft.artist) === myArtist)
            ) {
              matched.push(fr);
            }
          }
          setSameTrackFriends(matched);
        })
        .catch(() => {});
    };

    check();
    const iv = setInterval(check, 25000);
    return () => {
      cancelled = true;
      clearInterval(iv);
    };
  }, [user?.id, currentTrack?.id]);

  const barRef = useRef<HTMLDivElement>(null);
  const capsuleRef = useRef<HTMLElement>(null);
  const capsulePointerIdRef = useRef<number | null>(null);
  const capsuleLastSeekTimeRef = useRef<number>(0);
  const durationRef = useRef(duration);
  const seekRef = useRef(seek);
  durationRef.current = duration;
  seekRef.current = seek;

  const [isDragging, setIsDragging] = useState(false);
  const [dragTime, setDragTime] = useState(0);
  const [capsuleDragging, setCapsuleDragging] = useState(false);
  const [capsuleDragTime, setCapsuleDragTime] = useState(0);
  const [smoothTime, setSmoothTime] = useState(currentTime);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [hoverPct, setHoverPct] = useState(0);
  const [plPickerOpen, setPlPickerOpen] = useState(false);
  const [fxMenuOpen, setFxMenuOpen] = useState(false);
  const [outputMenuOpen, setOutputMenuOpen] = useState(false);
  const [outputDevices, setOutputDevices] = useState<ParsedOutputDevice[]>([]);
  const [devicesLoading, setDevicesLoading] = useState(false);
  const [artistAvatarUrl, setArtistAvatarUrl] = useState<string | null>(null);
  const [waveAmps, setWaveAmps] = useState<number[]>(() => new Array(44).fill(0));

  const showArtistAvatar = settings.miniPlayerShowArtistAvatar ?? true;

  useEffect(() => {
    const artistName = currentTrack?.artist?.trim();
    if (!artistName || !showArtistAvatar) {
      setArtistAvatarUrl(null);
      return;
    }
    const key = artistName.toLowerCase();
    if (artistAvatarMemCache.has(key)) {
      setArtistAvatarUrl(artistAvatarMemCache.get(key) || null);
      return;
    }
    let cancelled = false;
    setArtistAvatarUrl(null);
    window.norzi
      ?.getArtistAvatar(artistName)
      .then((url) => {
        artistAvatarMemCache.set(key, url || null);
        if (!cancelled) setArtistAvatarUrl(url || null);
      })
      .catch(() => {
        if (!cancelled) setArtistAvatarUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [currentTrack?.artist, showArtistAvatar]);

  const loadOutputDevices = async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    setDevicesLoading(true);
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const outs = list
        .filter((d) => d.kind === 'audiooutput' && d.deviceId !== 'communications')
        .map(parseAudioDevice);
      setOutputDevices(outs);
    } catch {
      // ignore permission/enumeration errors
    } finally {
      setDevicesLoading(false);
    }
  };

  useEffect(() => {
    loadOutputDevices();
    const handler = () => loadOutputDevices();
    navigator.mediaDevices?.addEventListener?.('devicechange', handler);
    return () => {
      navigator.mediaDevices?.removeEventListener?.('devicechange', handler);
    };
  }, []);

  const activeOutputDevice =
    outputDevices.find((d) => d.deviceId === outputDeviceId) || outputDevices[0] || null;

  const activeFxCount =
    (audioFx.reverb ? 1 : 0) +
    (audioFx.bassBoost ? 1 : 0) +
    (audioFx.audio8D ? 1 : 0) +
    (audioFx.slowed ? 1 : 0) +
    (audioFx.nightcore ? 1 : 0);
  const fxAccent = coverBloomColor || '#FFFFFF';
  const fxAccentText = isLightColor(fxAccent) ? '#000000' : '#FFFFFF';

  const calcFromClientX = (clientX: number) => {
    const el = barRef.current;
    const dur = durationRef.current;
    if (!el || !dur || !Number.isFinite(dur) || dur <= 0) return { time: 0, pct: 0, valid: false };
    const rect = el.getBoundingClientRect();
    if (rect.width <= 1) return { time: 0, pct: 0, valid: false };
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return { time: ratio * dur, pct: ratio * 100, valid: true };
  };

  // Silky 60fps progress time sync for capsule-fill so the background fill glides smoothly from 0% to 100%
  useEffect(() => {
    setSmoothTime(currentTime);
  }, [currentTime, currentTrack?.id]);

  useEffect(() => {
    if ((settings.progressStyle || 'pulse') !== 'capsule-fill' || !isPlaying || capsuleDragging) return;
    let rafId = 0;
    const loop = () => {
      const live = audioEngine.getCurrentTime();
      if (Number.isFinite(live)) {
        setSmoothTime(live);
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [settings.progressStyle, isPlaying, capsuleDragging]);

  // Beat-reactive Mirror Waveform animation (60fps smoothed FFT mirrored from center)
  useEffect(() => {
    if ((settings.progressStyle || 'pulse') !== 'waveform') return;
    let rafId = 0;
    const halfCount = 22;
    const smooth = new Float32Array(halfCount);
    let lastPush = 0;

    const tick = (now: number) => {
      const freq = audioEngine.getFrequencyData();
      const active = isPlaying && freq && freq.length > 0;
      for (let i = 0; i < halfCount; i++) {
        // Low/bass frequencies near center (i = 0), highs toward edges (i = halfCount - 1)
        const binIdx = Math.min((freq?.length || 1) - 1, Math.floor(i * 1.6) + 1);
        const raw = active ? (freq[binIdx] || 0) / 255 : 0;
        const target = active ? Math.pow(raw, 1.15) : 0;
        const lerp = target > smooth[i] ? 0.36 : 0.14;
        smooth[i] += (target - smooth[i]) * lerp;
      }

      if (now - lastPush >= 28) {
        lastPush = now;
        // Mirror: left side goes outer->center (high->bass), right side goes center->outer (bass->high)
        const mirrored = new Array<number>(halfCount * 2);
        for (let i = 0; i < halfCount; i++) {
          const val = smooth[i];
          mirrored[halfCount - 1 - i] = val;
          mirrored[halfCount + i] = val;
        }
        setWaveAmps(mirrored);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [settings.progressStyle, isPlaying]);

  useEffect(() => {
    if (!isDragging) return;
    let lastValidTime = dragTime;
    const onMove = (e: PointerEvent) => {
      const { time, pct, valid } = calcFromClientX(e.clientX);
      if (!valid) return;
      lastValidTime = time;
      setDragTime(time);
      setHoverTime(time);
      setHoverPct(pct);
    };
    const finishDrag = (clientX?: number) => {
      let target = lastValidTime;
      if (typeof clientX === 'number') {
        const res = calcFromClientX(clientX);
        if (res.valid) target = res.time;
      }
      setIsDragging(false);
      setHoverTime(null);
      if (Number.isFinite(target) && durationRef.current > 0) {
        seekRef.current(Math.max(0, Math.min(durationRef.current, target)));
      }
    };
    const onUp = (e: PointerEvent) => finishDrag(e.clientX);
    const onCancel = () => finishDrag();
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('blur', onCancel);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('blur', onCancel);
    };
  }, [isDragging]);

  useEffect(() => {
    if (!plPickerOpen) return;
    const close = () => setPlPickerOpen(false);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [plPickerOpen]);

  const handleBarPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const { time, pct, valid } = calcFromClientX(e.clientX);
    if (!valid) return;
    e.preventDefault();
    setIsDragging(true);
    setDragTime(time);
    setHoverTime(time);
    setHoverPct(pct);
  };

  const handleBarPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDragging) return;
    const { time, pct, valid } = calcFromClientX(e.clientX);
    if (!valid) return;
    setHoverTime(time);
    setHoverPct(pct);
  };

  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const progressStyle = settings.progressStyle || 'pulse';
  const isCapsuleFill = progressStyle === 'capsule-fill';
  const isTopEdge = progressStyle === 'top-edge';
  const isGlow = progressStyle === 'glow';
  const activeTime = isCapsuleFill
    ? capsuleDragging
      ? capsuleDragTime
      : smoothTime
    : isDragging
      ? dragTime
      : currentTime;
  const displayTime = Math.max(0, Math.min(safeDuration, Number.isFinite(activeTime) ? activeTime : 0));
  const progressPct = safeDuration > 0 ? Math.max(0, Math.min(100, (displayTime / safeDuration) * 100)) : 0;
  const bufferedPct = Math.max(0, Math.min(100, buffered * 100));
  const volPct = Math.round((muted ? 0 : volume) * 100);

  const isLightTheme = settings.theme === 'pure-white' || settings.theme.startsWith('white-');
  const barFillColor = isLightTheme ? '#09090b' : '#ffffff';
  const barMutedBarColor = isLightTheme ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.20)';
  const barHoverBarColor = isLightTheme ? 'rgba(0,0,0,0.38)' : 'rgba(255,255,255,0.48)';
  const isFloating = settings.miniPlayerStyle === 'floating' || isCapsuleFill;
  const isCompact = settings.miniPlayerStyle === 'compact' || isCapsuleFill || isTopEdge;
  const isVinyl = settings.coverShape === 'vinyl' || isCapsuleFill;
  const barOpacity = settings.miniPlayerOpacity ?? 0.85;
  const barBlur = settings.miniPlayerBlur ?? true;
  const showCover = settings.miniPlayerShowCover ?? true;
  const showSource = settings.miniPlayerShowSource ?? true;
  const glowBorder = settings.miniPlayerGlowBorder ?? false;
  const capsuleFillColor = React.useMemo(
    () => getDeepCapsuleFillColor(coverPalette, isLightTheme),
    [coverPalette, isLightTheme]
  );
  const waveformBars = React.useMemo(
    () => buildWaveformHeights(currentTrack?.id || 'norzify-wave', 44),
    [currentTrack?.id]
  );

  // From-scratch rock-solid Pointer Capture scrubbing for Capsule-Fill (windowed, maximized, fullscreen, any zoom!)
  const calcCapsulePos = (el: HTMLElement, clientX: number) => {
    const dur = durationRef.current;
    if (!dur || !Number.isFinite(dur) || dur <= 0) return { time: 0, pct: 0, valid: false };
    const rect = el.getBoundingClientRect();
    if (rect.width <= 2) return { time: 0, pct: 0, valid: false };
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return { time: ratio * dur, pct: ratio * 100, valid: true };
  };

  const handleCapsulePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (!isCapsuleFill) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, a, [data-no-seek="true"]')) return;
    const pos = calcCapsulePos(e.currentTarget, e.clientX);
    if (!pos.valid) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if pointer capture unavailable
    }
    capsulePointerIdRef.current = e.pointerId;
    capsuleLastSeekTimeRef.current = pos.time;
    setCapsuleDragging(true);
    setCapsuleDragTime(pos.time);
    setHoverTime(pos.time);
    setHoverPct(pos.pct);
  };

  const handleCapsulePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!isCapsuleFill) return;
    if (capsulePointerIdRef.current !== null && capsulePointerIdRef.current === e.pointerId) {
      const pos = calcCapsulePos(e.currentTarget, e.clientX);
      if (!pos.valid) return;
      capsuleLastSeekTimeRef.current = pos.time;
      setCapsuleDragTime(pos.time);
      setHoverTime(pos.time);
      setHoverPct(pos.pct);
      return;
    }
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, a, [data-no-seek="true"]')) {
      setHoverTime(null);
      return;
    }
    const pos = calcCapsulePos(e.currentTarget, e.clientX);
    if (!pos.valid) return;
    setHoverTime(pos.time);
    setHoverPct(pos.pct);
  };

  const finishCapsuleScrub = (el: HTMLElement, pointerId: number, clientX?: number) => {
    if (capsulePointerIdRef.current !== pointerId) return;
    capsulePointerIdRef.current = null;
    try {
      if (el.hasPointerCapture(pointerId)) el.releasePointerCapture(pointerId);
    } catch {
      // ignore
    }
    let targetTime = capsuleLastSeekTimeRef.current;
    if (typeof clientX === 'number') {
      const pos = calcCapsulePos(el, clientX);
      if (pos.valid) targetTime = pos.time;
    }
    setCapsuleDragging(false);
    setHoverTime(null);
    if (Number.isFinite(targetTime) && durationRef.current > 0) {
      const clamped = Math.max(0, Math.min(durationRef.current, targetTime));
      setSmoothTime(clamped);
      seekRef.current(clamped);
    }
  };

  return (
    <footer
      ref={isCapsuleFill ? capsuleRef : undefined}
      data-player-bar="true"
      data-capsule-fill-bar={isCapsuleFill ? 'true' : undefined}
      onPointerDown={isCapsuleFill ? handleCapsulePointerDown : undefined}
      onPointerMove={isCapsuleFill ? handleCapsulePointerMove : undefined}
      onPointerUp={isCapsuleFill ? (e) => finishCapsuleScrub(e.currentTarget, e.pointerId, e.clientX) : undefined}
      onPointerCancel={isCapsuleFill ? (e) => finishCapsuleScrub(e.currentTarget, e.pointerId) : undefined}
      onLostPointerCapture={isCapsuleFill ? (e) => finishCapsuleScrub(e.currentTarget, e.pointerId) : undefined}
      onPointerLeave={isCapsuleFill ? () => capsulePointerIdRef.current === null && setHoverTime(null) : undefined}
      style={
        isCapsuleFill
          ? {
              borderColor: isLightTheme ? 'rgba(0, 0, 0, 0.10)' : 'rgba(255, 255, 255, 0.08)',
              boxShadow: isLightTheme ? '0 12px 32px rgba(0, 0, 0, 0.10)' : '0 14px 38px rgba(0, 0, 0, 0.65)'
            }
          : glowBorder && currentTrack
            ? {
                borderColor: `${coverBloomColor}`,
                boxShadow: `0 0 28px -6px ${coverBloomColor}`
              }
            : { borderColor: 'var(--surface-border)' }
      }
      className={`relative shrink-0 z-30 transition-[height,border-radius,margin,padding] duration-300 ${
        barBlur && !isCapsuleFill ? 'backdrop-blur-2xl' : ''
      } ${
        isCapsuleFill
          ? 'grid grid-cols-[1fr_auto_1fr] items-center gap-3 h-[62px] mx-4 mb-3 px-3.5 rounded-full border cursor-pointer select-none touch-none'
          : isFloating
            ? 'flex items-center justify-between gap-4 h-[82px] mx-4 mb-3 px-5 rounded-2xl border shadow-2xl'
            : isTopEdge
              ? 'flex items-center justify-between gap-4 h-[68px] px-5 border-t'
              : isCompact
                ? 'flex items-center justify-between gap-4 h-[72px] px-5 border-t'
                : 'flex items-center justify-between gap-4 h-[90px] px-5 border-t'
      }`}
    >
      {/* Dedicated Theme-Adaptive Background Layer so controls stay 100% crisp at any opacity */}
      <div
        style={{
          background: isCapsuleFill ? (isLightTheme ? '#ffffff' : '#070709') : 'var(--bar-bg)',
          opacity: isCapsuleFill ? 0.96 : barOpacity
        }}
        className="absolute inset-0 rounded-[inherit] pointer-events-none -z-20 transition-opacity duration-300"
      />

      {/* Capsule-Fill Clean Solid Deep Cover-Color Progress (zero glow, crisp flat edge, 0% -> 100%) */}
      {isCapsuleFill && (
        <div className="absolute inset-0 rounded-full overflow-hidden pointer-events-none -z-10">
          <div
            style={{
              width: `${progressPct}%`,
              backgroundColor: capsuleFillColor
            }}
            className="absolute inset-y-0 left-0"
          />
        </div>
      )}

      {/* Capsule-Fill Floating Scrub Time Tooltip */}
      {isCapsuleFill && (
        <AnimatePresence>
          {hoverTime !== null && (
            <motion.div
              initial={{ opacity: 0, y: 6, scale: 0.9 }}
              animate={{ opacity: 1, y: capsuleDragging ? -4 : 0, scale: capsuleDragging ? 1.05 : 1 }}
              exit={{ opacity: 0, y: 4, scale: 0.9 }}
              transition={{ duration: 0.12 }}
              style={{ left: `${Math.max(4, Math.min(96, hoverPct))}%` }}
              className="absolute -top-9 -translate-x-1/2 px-2.5 py-1 rounded-lg bg-white text-black font-bold text-[10px] font-mono pointer-events-none shadow-xl flex items-center gap-1.5 whitespace-nowrap z-50"
            >
              <span>{formatDuration(hoverTime)}</span>
              <span className="opacity-50">/</span>
              <span className="opacity-75">{formatDuration(safeDuration)}</span>
            </motion.div>
          )}
        </AnimatePresence>
      )}

      {/* Top-Edge Compact Interactive Progress Bar along top border (clean, no glow) */}
      {isTopEdge && (
        <div
          ref={barRef}
          onPointerDown={handleBarPointerDown}
          onPointerMove={handleBarPointerMove}
          onPointerLeave={() => !isDragging && setHoverTime(null)}
          className="absolute -top-1.5 inset-x-0 h-3.5 cursor-pointer group touch-none z-40 flex items-center"
        >
          <AnimatePresence>
            {hoverTime !== null && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.9 }}
                transition={{ duration: 0.12 }}
                style={{ left: `${Math.max(3, Math.min(97, hoverPct))}%` }}
                className="absolute -top-8 -translate-x-1/2 px-2.5 py-1 rounded-lg bg-white text-black font-bold text-[10px] font-mono pointer-events-none shadow-xl whitespace-nowrap"
              >
                {formatDuration(hoverTime)} · {Math.round(hoverPct)}%
              </motion.div>
            )}
          </AnimatePresence>
          <div className="w-full h-[3px] group-hover:h-[5px] bg-white/12 transition-[height] relative overflow-hidden">
            <div style={{ width: `${bufferedPct}%` }} className="absolute inset-y-0 left-0 bg-white/20" />
            <div
              style={{
                width: `${progressPct}%`,
                backgroundColor: barFillColor
              }}
              className="absolute inset-y-0 left-0"
            />
          </div>
          <div
            style={{ left: `${progressPct}%`, backgroundColor: barFillColor }}
            className={`w-3 h-3 rounded-full absolute -translate-x-1/2 pointer-events-none transition-opacity ${
              isDragging ? 'opacity-100 scale-115' : 'opacity-0 group-hover:opacity-100'
            }`}
          />
        </div>
      )}
      {/* Floating Monochrome Volume HUD */}
      <AnimatePresence>
        {volumeHudVisible && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.94 }}
            transition={{ duration: 0.16 }}
            className="absolute -top-12 right-6 px-3.5 py-2 rounded-2xl bg-black/90 border border-white/15 backdrop-blur-xl flex items-center gap-2.5 shadow-2xl pointer-events-none"
          >
            {muted || volume === 0 ? (
              <VolumeX className="w-3.5 h-3.5 text-zinc-400" />
            ) : volume < 0.5 ? (
              <Volume1 className="w-3.5 h-3.5 text-white" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-white" />
            )}
            <div className="w-20 h-1 rounded-full bg-white/15 overflow-hidden">
              <div style={{ width: `${volPct}%` }} className="h-full bg-white rounded-full" />
            </div>
            <span className="text-[11px] font-mono text-white w-8 text-right">{volPct}%</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Left: Animated Cover + Marquee Title + Clickable Artist + [+] Playlist + Like + Dislike */}
      <div
        className={`flex items-center overflow-visible ${
          isCapsuleFill ? 'gap-2 min-w-0 max-w-full justify-self-start' : 'gap-3 w-[30%] min-w-[250px]'
        }`}
      >
        <AnimatePresence mode="wait" custom={trackDirection}>
          <motion.div
            key={currentTrack?.id || 'empty'}
            custom={trackDirection}
            initial={{ opacity: 0, x: trackDirection * 18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: trackDirection * -18 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className={`flex items-center gap-3 min-w-0 ${isCapsuleFill ? 'max-w-[240px]' : 'flex-1'}`}
          >
            {showCover && (
              <motion.button
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.95 }}
                animate={isVinyl && isPlaying ? { rotate: 360 } : { rotate: 0 }}
                transition={isVinyl && isPlaying ? { repeat: Infinity, duration: 9, ease: 'linear' } : { duration: 0.3 }}
                onClick={() => currentTrack && setImmersiveOpen(true)}
                className={`relative overflow-hidden bg-zinc-950 border border-white/[0.12] shrink-0 group ${
                  isCompact ? 'w-11 h-11' : 'w-14 h-14'
                } ${isVinyl ? 'rounded-full' : 'rounded-xl'}`}
                title="Полноэкранный режим"
              >
                <AnimatePresence mode="wait" initial={false}>
                  {currentTrack?.coverUrl ? (
                    <motion.img
                      key={currentTrack.coverUrl}
                      src={currentTrack.coverUrl}
                      alt={currentTrack.title}
                      initial={{ opacity: 0, scale: 1.08 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.96 }}
                      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                      className={`w-full h-full object-cover ${
                        settings.vinylSpin && isPlaying ? 'animate-vinyl-spin rounded-full' : ''
                      }`}
                    />
                  ) : (
                    <motion.div
                      key="no-cover"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="w-full h-full flex items-center justify-center"
                    >
                      <Music2 className="w-5 h-5 text-zinc-600" />
                    </motion.div>
                  )}
                </AnimatePresence>
                {currentTrack && (
                  <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                    <Maximize2 className="w-4 h-4 text-white" />
                  </div>
                )}
              </motion.button>
            )}

            <div className="min-w-0 flex-1 overflow-hidden">
              {currentTrack ? (
                <>
                  <div className="flex items-center gap-1.5 overflow-hidden">
                    <div className="overflow-hidden flex-1 min-w-0">
                      <span
                        className={`text-sm font-semibold text-white block ${
                          currentTrack.title.length > 26 ? 'animate-marquee' : 'truncate'
                        }`}
                      >
                        {currentTrack.title}
                      </span>
                    </div>
                    {isTrackExplicit(currentTrack) && (
                      <span className="px-1 py-0.5 rounded text-[9px] font-mono font-bold bg-red-500/15 text-red-400 border border-red-500/35 shrink-0 leading-none">
                        18+
                      </span>
                    )}
                    {sameTrackFriends.length > 0 && (
                      <div
                        className="flex items-center -space-x-1.5 shrink-0 ml-1"
                        title={`Сейчас тоже слушает: ${sameTrackFriends.map((f) => f.display_name).join(', ')}`}
                      >
                        {sameTrackFriends.slice(0, 3).map((fr) => (
                          <button
                            key={fr.id}
                            type="button"
                            onClick={() => openFriendProfile(fr.id)}
                            className="w-5 h-5 rounded-full overflow-hidden border border-emerald-400/80 bg-zinc-900 shadow hover:scale-115 transition-transform"
                          >
                            {fr.avatar_url ? (
                              <img src={fr.avatar_url} alt={fr.display_name} className="w-full h-full object-cover" />
                            ) : (
                              <span className="text-[8px] font-bold text-white flex items-center justify-center w-full h-full">
                                {(fr.display_name || '?')[0]}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                    <button
                      onClick={() => openArtistProfile(currentTrack.artist)}
                      className="inline-flex items-center gap-1.5 text-xs font-normal text-zinc-300/90 hover:text-white group/artist min-w-0 text-left transition-colors"
                      title="Открыть профиль исполнителя"
                    >
                      {showArtistAvatar && (
                        <span className="w-4 h-4 rounded-full overflow-hidden bg-white/[0.10] border border-white/15 shrink-0 flex items-center justify-center text-[8px] font-bold text-zinc-200 uppercase">
                          {artistAvatarUrl ? (
                            <img
                              src={artistAvatarUrl}
                              alt={currentTrack.artist}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            (currentTrack.artist || '?').charAt(0)
                          )}
                        </span>
                      )}
                      <span className="truncate group-hover/artist:underline">{currentTrack.artist}</span>
                    </button>
                    {extractReleaseYear(currentTrack.releaseDate) && !isCapsuleFill && (
                      <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                        · {extractReleaseYear(currentTrack.releaseDate)}
                      </span>
                    )}
                    {showSource && !isCapsuleFill && (
                      <SourceBadge
                        source={currentTrack.source}
                        compact
                        onClick={(e) => {
                          e.stopPropagation();
                          openTrackSourceUrl(currentTrack);
                        }}
                      />
                    )}
                  </div>
                </>
              ) : (
                <div className="text-xs text-zinc-500">Выберите трек или запустите «Мою волну»</div>
              )}
            </div>
          </motion.div>
        </AnimatePresence>

        {currentTrack && (
          <div className={`relative flex items-center shrink-0 ${isCapsuleFill ? 'gap-0.5 ml-1.5' : 'gap-1'}`}>
            {/* + Add to Playlist button directly LEFT of Like */}
            <motion.button
              whileTap={{ scale: 0.84 }}
              onClick={(e) => {
                e.stopPropagation();
                setPlPickerOpen((v) => !v);
              }}
              className={`p-2 rounded-lg transition-colors ${
                plPickerOpen ? 'bg-white text-black' : 'text-zinc-400 hover:text-white hover:bg-white/[0.08]'
              }`}
              title="Добавить в плейлист"
            >
              <Plus className="w-4 h-4" />
            </motion.button>

            {/* Playlist Picker Popover */}
            <AnimatePresence>
              {plPickerOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.95 }}
                  transition={{ duration: 0.14 }}
                  onClick={(e) => e.stopPropagation()}
                  className="absolute bottom-12 right-0 w-56 rounded-2xl bg-[#09090B]/95 backdrop-blur-2xl border border-white/15 shadow-2xl py-2 z-50 text-xs"
                >
                  <div className="px-3 pb-1.5 mb-1 border-b border-white/[0.08] text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                    Добавить в плейлист
                  </div>
                  <div className="max-h-48 overflow-y-auto">
                    {playlists.map((pl) => (
                      <button
                        key={pl.id}
                        onClick={() => {
                          addTrackToPlaylist(pl.id, currentTrack);
                          setPlPickerOpen(false);
                        }}
                        className="w-full px-3 py-2 flex items-center justify-between hover:bg-white/[0.08] text-left text-zinc-200 hover:text-white"
                      >
                        <span className="truncate">{pl.name}</span>
                        <span className="text-[10px] font-mono text-zinc-500 ml-2">{pl.trackCount}</span>
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={() => {
                      setPlPickerOpen(false);
                      openPlaylistModal(null);
                    }}
                    className="w-full px-3 py-2 mt-1 border-t border-white/[0.08] flex items-center gap-2 text-white hover:bg-white/[0.08] font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Новый плейлист
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Like Button */}
            <motion.button
              whileTap={{ scale: 0.8 }}
              onClick={() => toggleLike(currentTrack)}
              className="p-2 rounded-lg hover:bg-white/[0.08] transition-colors"
              title={currentTrack.isLiked ? 'Убрать из My Likes' : 'Добавить в My Likes'}
            >
              <Heart
                className={`w-4 h-4 transition-all ${
                  currentTrack.isLiked ? 'fill-white text-white scale-110' : 'text-zinc-400 hover:text-white'
                }`}
              />
            </motion.button>

            {/* Dislike Button (excludes track & similar style from My Wave) */}
            <motion.button
              whileTap={{ scale: 0.8 }}
              onClick={() => dislikeTrack(currentTrack)}
              className="p-2 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
              title="Не нравится (убрать этот и похожие треки из Моей волны)"
            >
              <ThumbsDown className="w-4 h-4" />
            </motion.button>
          </div>
        )}
      </div>

      {/* Center: Playback Controls + Drag-to-Seek Timeline */}
      <div
        className={`flex flex-col items-center ${
          isCapsuleFill ? 'gap-0 justify-self-center' : isTopEdge ? 'gap-0 flex-1 max-w-[540px]' : 'gap-1.5 flex-1 max-w-[540px]'
        }`}
      >
        <div className={`flex items-center ${isCapsuleFill ? 'gap-3' : 'gap-4'}`}>
          <motion.button
            whileTap={{ scale: 0.86 }}
            onClick={toggleShuffle}
            className={`p-1.5 rounded-lg transition-colors ${
              shuffle ? 'text-white bg-white/[0.12]' : 'text-zinc-500 hover:text-white'
            }`}
            title="Перемешать"
          >
            <Shuffle className="w-4 h-4" />
          </motion.button>

          <motion.button
            whileTap={{ scale: 0.84, x: -3 }}
            onClick={() => prevTrack()}
            className="p-1.5 text-zinc-300 hover:text-white transition-colors"
            title="Предыдущий"
          >
            <SkipBack className="w-5 h-5 fill-current" />
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.07 }}
            whileTap={{ scale: 0.9 }}
            onClick={() => togglePlay()}
            style={isCapsuleFill ? undefined : { boxShadow: '0 0 28px var(--accent-glow)' }}
            className={
              isCapsuleFill
                ? 'w-9 h-9 rounded-full text-white hover:bg-white/[0.12] flex items-center justify-center transition-colors'
                : 'w-10 h-10 rounded-full bg-white text-black flex items-center justify-center'
            }
            title={isPlaying ? 'Пауза' : 'Играть'}
          >
            <AnimatePresence mode="wait" initial={false}>
              {isLoadingTrack ? (
                <motion.span key="load" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }} transition={{ duration: 0.12 }}>
                  <Loader2 className="w-5 h-5 animate-spin" />
                </motion.span>
              ) : isPlaying ? (
                <motion.span key="pause" initial={{ opacity: 0, scale: 0.6, rotate: -25 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} exit={{ opacity: 0, scale: 0.6, rotate: 25 }} transition={{ duration: 0.14 }}>
                  <Pause className={isCapsuleFill ? 'w-6 h-6 fill-current' : 'w-5 h-5 fill-current'} />
                </motion.span>
              ) : (
                <motion.span key="play" initial={{ opacity: 0, scale: 0.6, rotate: 25 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} exit={{ opacity: 0, scale: 0.6, rotate: -25 }} transition={{ duration: 0.14 }}>
                  <Play className={isCapsuleFill ? 'w-6 h-6 fill-current ml-0.5' : 'w-5 h-5 fill-current ml-0.5'} />
                </motion.span>
              )}
            </AnimatePresence>
          </motion.button>

          <motion.button
            whileTap={{ scale: 0.84, x: 3 }}
            onClick={() => nextTrack(false)}
            className="p-1.5 text-zinc-300 hover:text-white transition-colors"
            title="Следующий"
          >
            <SkipForward className="w-5 h-5 fill-current" />
          </motion.button>

          <motion.button
            whileTap={{ scale: 0.86 }}
            onClick={cycleRepeat}
            className={`p-1.5 rounded-lg transition-colors ${
              repeat !== 'off' ? 'text-white bg-white/[0.12]' : 'text-zinc-500 hover:text-white'
            }`}
            title={`Повтор: ${repeat}`}
          >
            {repeat === 'one' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
          </motion.button>
        </div>

        {/* Inline Progress Bar (hidden in capsule-fill and top-edge modes since bar is integrated!) */}
        {!isCapsuleFill && !isTopEdge && (
          <div className="w-full flex items-center gap-3">
            <span
              className={`text-[11px] font-mono w-10 text-right transition-colors ${
                isDragging ? 'text-white font-bold' : 'text-zinc-400'
              }`}
            >
              {formatDuration(displayTime)}
            </span>

            <div
              ref={barRef}
              onPointerDown={handleBarPointerDown}
              onPointerMove={handleBarPointerMove}
              onPointerLeave={() => !isDragging && setHoverTime(null)}
              className="relative flex-1 h-6 flex items-center cursor-pointer group touch-none"
            >
              {/* Animated floating time & percent bubble */}
              <AnimatePresence>
                {hoverTime !== null && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.88 }}
                    animate={{ opacity: 1, y: isDragging ? -4 : 0, scale: isDragging ? 1.06 : 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.9 }}
                    transition={{ duration: 0.12 }}
                    style={{ left: `${hoverPct}%` }}
                    className="absolute -top-8 -translate-x-1/2 px-2.5 py-1 rounded-lg bg-white text-black font-bold text-[10px] font-mono pointer-events-none shadow-xl flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <span>{formatDuration(hoverTime)}</span>
                    <span className="opacity-50">·</span>
                    <span className="opacity-70">{Math.round(hoverPct)}%</span>
                  </motion.div>
                )}
              </AnimatePresence>

              {progressStyle === 'waveform' ? (
                /* Beat-Reactive Mirror Waveform Bars Progress (no glow!) */
                <div className="flex-1 h-6 flex items-center justify-between gap-[2px]">
                  {waveformBars.map((baseH, idx) => {
                    const barPosPct = ((idx + 0.5) / waveformBars.length) * 100;
                    const filled = barPosPct <= progressPct;
                    const hovered = hoverTime !== null && barPosPct <= hoverPct;
                    const beatBoost = waveAmps[idx] || 0;
                    const dynamicH = Math.min(100, Math.max(18, Math.round(baseH * 0.42 + beatBoost * 78)));
                    return (
                      <div
                        key={idx}
                        style={{
                          height: `${dynamicH}%`,
                          backgroundColor: filled
                            ? barFillColor
                            : hovered
                              ? barHoverBarColor
                              : barMutedBarColor
                        }}
                        className="flex-1 rounded-full transition-[background-color] duration-75"
                      />
                    );
                  })}
                </div>
              ) : progressStyle === 'segments' ? (
                /* Segmented Pill Blocks Progress (no glow!) */
                <div className="flex-1 h-2 flex items-center gap-1">
                  {Array.from({ length: 28 }).map((_, idx) => {
                    const segStart = (idx / 28) * 100;
                    const segEnd = ((idx + 1) / 28) * 100;
                    const fillRatio = Math.max(0, Math.min(1, (progressPct - segStart) / (segEnd - segStart)));
                    return (
                      <div
                        key={idx}
                        className="flex-1 h-full rounded-full bg-white/15 overflow-hidden relative"
                      >
                        <div
                          style={{
                            width: `${fillRatio * 100}%`,
                            backgroundColor: barFillColor
                          }}
                          className="h-full rounded-full"
                        />
                      </div>
                    );
                  })}
                </div>
              ) : (
                /* Glow (ONLY when progressStyle === 'glow') / Обычный ('pulse') / Minimal */
                <>
                  {progressStyle !== 'minimal' && (
                    <div className="w-1.5 h-1.5 rounded-full bg-white/50 shrink-0 mr-1.5" />
                  )}

                  <div
                    className={`flex-1 rounded-full bg-white/15 relative transition-[height] duration-150 ${
                      progressStyle === 'minimal'
                        ? isDragging
                          ? 'h-1.5'
                          : 'h-[3px] group-hover:h-1'
                        : isDragging
                          ? 'h-2.5'
                          : 'h-1.5 group-hover:h-2'
                    }`}
                  >
                    <div className="absolute inset-0 rounded-full overflow-hidden pointer-events-none">
                      <div
                        style={{ width: `${bufferedPct}%` }}
                        className="absolute inset-y-0 left-0 bg-white/25 rounded-full"
                      />
                    </div>
                    {isGlow && progressPct > 0.3 && (
                      <div
                        style={{
                          width: `${progressPct}%`,
                          backgroundColor: fxAccent,
                          filter: 'blur(7px)',
                          opacity: isDragging ? 0.95 : 0.78
                        }}
                        className="absolute -inset-y-1 left-0 rounded-full pointer-events-none"
                      />
                    )}
                    <div
                      style={{
                        width: `${progressPct}%`,
                        backgroundColor: barFillColor,
                        boxShadow: isGlow
                          ? `0 0 12px ${fxAccent}, 0 0 24px ${fxAccent}cc, 0 0 6px ${barFillColor}`
                          : undefined
                      }}
                      className="absolute inset-y-0 left-0 rounded-full"
                    />
                  </div>

                  {progressStyle !== 'minimal' && (
                    <div className="w-1.5 h-1.5 rounded-full bg-white/30 shrink-0 ml-1.5" />
                  )}

                  <motion.div
                    animate={{
                      scale: isDragging ? 1.25 : 1,
                      opacity: isDragging ? 1 : undefined
                    }}
                    transition={{ type: 'spring', stiffness: 450, damping: 24 }}
                    style={{
                      left:
                        progressStyle === 'minimal'
                          ? `${progressPct}%`
                          : `calc(10px + (100% - 20px) * ${progressPct / 100})`,
                      boxShadow: isGlow ? `0 0 14px ${fxAccent}, 0 0 24px ${fxAccent}` : undefined
                    }}
                    className={`w-3.5 h-3.5 rounded-full bg-white absolute -translate-x-1/2 pointer-events-none transition-opacity ${
                      isDragging
                        ? isGlow
                          ? 'opacity-100 ring-4 ring-white/25'
                          : 'opacity-100'
                        : 'opacity-0 group-hover:opacity-100'
                    }`}
                  />
                </>
              )}
            </div>

            <span className="text-[11px] font-mono text-zinc-400 w-10">
              {formatDuration(duration)}
            </span>
          </div>
        )}
      </div>

      {/* Right: Audio FX, Lyrics, Queue, EQ, Output, Volume, Fullscreen */}
      <div
        data-no-seek="true"
        className={`flex items-center justify-end relative ${
          isCapsuleFill
            ? 'gap-0.5 px-2 py-1 rounded-full bg-black/45 border border-white/[0.08] shrink-0 justify-self-end'
            : 'gap-1.5 w-[33%] min-w-[285px]'
        }`}
      >
        {/* Real-Time Audio FX Studio Button (to the left of Speed) */}
        <div className="relative">
          <motion.button
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.9 }}
            onClick={() => {
              setFxMenuOpen((v) => !v);
              setOutputMenuOpen(false);
            }}
            style={
              activeFxCount > 0 || fxMenuOpen
                ? {
                    backgroundColor: fxAccent,
                    color: fxAccentText,
                    boxShadow: `0 0 22px ${fxAccent}75`
                  }
                : undefined
            }
            className={`p-2 rounded-lg transition-all flex items-center justify-center relative ${
              activeFxCount > 0 || fxMenuOpen
                ? ''
                : 'text-zinc-400 hover:text-white hover:bg-white/[0.08]'
            }`}
            title="Аудио-эффекты: Reverb, Bass Boost, 8D Audio, Slowed, Nightcore"
          >
            <Sparkles className="w-4 h-4" />
          </motion.button>

          <AnimatePresence>
            {fxMenuOpen && (
              <motion.div
                initial={{ opacity: 0, y: 18, scale: 0.92, filter: 'blur(8px)' }}
                animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: 12, scale: 0.94, filter: 'blur(6px)' }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                style={{
                  borderColor: `${fxAccent}35`,
                  boxShadow: `0 25px 70px rgba(0,0,0,0.88), 0 0 45px ${fxAccent}26`
                }}
                className="absolute bottom-12 right-0 w-[348px] rounded-3xl bg-[#08080b]/95 backdrop-blur-2xl border overflow-hidden z-50 origin-bottom-right"
              >
                {/* Cover-Color Bloom Backdrop inside panel */}
                <div className="absolute inset-0 pointer-events-none overflow-hidden">
                  {currentTrack?.coverUrl && (
                    <img
                      src={currentTrack.coverUrl}
                      alt=""
                      className="w-full h-full object-cover opacity-15 blur-3xl scale-125"
                    />
                  )}
                  <div
                    style={{
                      background: `radial-gradient(circle at 20% 0%, ${fxAccent}45 0%, transparent 62%), radial-gradient(circle at 88% 100%, ${fxAccent}30 0%, transparent 60%)`
                    }}
                    className="absolute inset-0"
                  />
                </div>

                <div className="relative z-10 p-4 space-y-3.5">
                  {/* Header */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        style={{ backgroundColor: fxAccent, boxShadow: `0 0 12px ${fxAccent}` }}
                        className="w-2 h-2 rounded-full"
                      />
                      <span className="text-xs font-druk tracking-wide text-white">AUDIO FX</span>
                      <span className="text-[10px] text-zinc-400 font-mono">
                        {activeFxCount > 0 ? `${activeFxCount} актив.` : 'Real-Time'}
                      </span>
                    </div>
                    {activeFxCount > 0 && (
                      <button
                        onClick={resetAudioFx}
                        className="px-2.5 py-1 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-[10px] text-zinc-200 flex items-center gap-1 transition-colors"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Сброс
                      </button>
                    )}
                  </div>

                  {/* Combinable FX Cards */}
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      {
                        key: 'reverb' as const,
                        label: 'Reverb',
                        sub: 'Студийный зал',
                        icon: <Waves className="w-4 h-4" />,
                        active: audioFx.reverb
                      },
                      {
                        key: 'bassBoost' as const,
                        label: 'Bass Boost',
                        sub: 'Глубокий бас',
                        icon: <Speaker className="w-4 h-4" />,
                        active: audioFx.bassBoost
                      },
                      {
                        key: 'audio8D' as const,
                        label: '8D Audio',
                        sub: 'Объём 360°',
                        icon: <Orbit className="w-4 h-4" />,
                        active: audioFx.audio8D
                      },
                      {
                        key: 'slowed' as const,
                        label: 'Slowed',
                        sub: audioFx.nightcore ? 'Заменит Nightcore' : '0.82x · Атмосфера',
                        icon: <Rewind className="w-4 h-4" />,
                        active: audioFx.slowed
                      },
                      {
                        key: 'nightcore' as const,
                        label: 'Nightcore',
                        sub: audioFx.slowed ? 'Заменит Slowed' : '1.24x · Драйв',
                        icon: <Zap className="w-4 h-4" />,
                        active: audioFx.nightcore
                      }
                    ].map((item, idx) => (
                      <motion.button
                        key={item.key}
                        whileTap={{ scale: 0.96 }}
                        onClick={() => toggleAudioFx(item.key)}
                        style={
                          item.active
                            ? {
                                backgroundColor: fxAccent,
                                color: fxAccentText,
                                borderColor: fxAccent,
                                boxShadow: `0 0 24px ${fxAccent}55`
                              }
                            : undefined
                        }
                        className={`p-3 rounded-2xl border text-left transition-all flex items-center gap-2.5 ${
                          idx === 4 ? 'col-span-2' : ''
                        } ${
                          item.active
                            ? ''
                            : 'bg-white/[0.04] border-white/[0.09] text-white hover:bg-white/[0.09] hover:border-white/20'
                        }`}
                      >
                        <div
                          style={
                            item.active
                              ? {
                                  backgroundColor: isLightColor(fxAccent)
                                    ? 'rgba(0,0,0,0.14)'
                                    : 'rgba(255,255,255,0.18)'
                                }
                              : undefined
                          }
                          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                            item.active ? '' : 'bg-white/[0.07] text-zinc-300'
                          }`}
                        >
                          {item.icon}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold truncate">{item.label}</div>
                          <div
                            className={`text-[10px] truncate ${
                              item.active ? 'opacity-80' : 'text-zinc-400'
                            }`}
                          >
                            {item.sub}
                          </div>
                        </div>
                      </motion.button>
                    ))}
                  </div>

                  {/* Live Intensity Sliders for active DSP effects */}
                  <AnimatePresence initial={false}>
                    {(audioFx.reverb || audioFx.bassBoost || audioFx.audio8D) && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="space-y-2.5 pt-2.5 border-t border-white/10">
                          {audioFx.reverb && (
                            <div className="flex items-center gap-2.5">
                              <span className="text-[10px] text-zinc-300 w-16 shrink-0">Reverb</span>
                              <input
                                type="range"
                                min={0.15}
                                max={0.9}
                                step={0.05}
                                value={audioFx.reverbAmount}
                                onChange={(e) =>
                                  updateAudioFxParams({ reverbAmount: parseFloat(e.target.value) })
                                }
                                style={{ accentColor: fxAccent }}
                                className="flex-1 h-1 cursor-pointer"
                              />
                              <span className="text-[10px] font-mono text-zinc-300 w-8 text-right">
                                {Math.round(audioFx.reverbAmount * 100)}%
                              </span>
                            </div>
                          )}
                          {audioFx.bassBoost && (
                            <div className="flex items-center gap-2.5">
                              <span className="text-[10px] text-zinc-300 w-16 shrink-0">Bass</span>
                              <input
                                type="range"
                                min={3}
                                max={14}
                                step={0.5}
                                value={audioFx.bassDb}
                                onChange={(e) =>
                                  updateAudioFxParams({ bassDb: parseFloat(e.target.value) })
                                }
                                style={{ accentColor: fxAccent }}
                                className="flex-1 h-1 cursor-pointer"
                              />
                              <span className="text-[10px] font-mono text-zinc-300 w-8 text-right">
                                +{audioFx.bassDb}dB
                              </span>
                            </div>
                          )}
                          {audioFx.audio8D && (
                            <div className="flex items-center gap-2.5">
                              <span className="text-[10px] text-zinc-300 w-16 shrink-0">8D Скорость</span>
                              <input
                                type="range"
                                min={0.07}
                                max={0.4}
                                step={0.01}
                                value={audioFx.speed8D}
                                onChange={(e) =>
                                  updateAudioFxParams({ speed8D: parseFloat(e.target.value) })
                                }
                                style={{ accentColor: fxAccent }}
                                className="flex-1 h-1 cursor-pointer"
                              />
                              <span className="text-[10px] font-mono text-zinc-300 w-8 text-right">
                                {Math.round(audioFx.speed8D * 100)}
                              </span>
                            </div>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Embedded Playback Speed Control inside AUDIO FX */}
                  <div className="pt-2.5 border-t border-white/[0.08] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                        Скорость
                      </span>
                      <span className="text-[10px] font-mono font-bold text-white">
                        {playbackRate.toFixed(2).replace(/\.00$/, '.0')}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.6}
                      max={1.6}
                      step={0.05}
                      value={playbackRate}
                      onChange={(e) => setPlaybackSpeed(parseFloat(e.target.value), preservePitch)}
                      style={{ accentColor: fxAccent }}
                      className="w-full h-1 cursor-pointer"
                    />
                    <div className="grid grid-cols-5 gap-1">
                      {[
                        { label: '0.8x', rate: 0.8, pitch: false },
                        { label: '0.9x', rate: 0.9, pitch: true },
                        { label: '1.0x', rate: 1.0, pitch: true },
                        { label: '1.15x', rate: 1.15, pitch: true },
                        { label: '1.25x', rate: 1.25, pitch: false }
                      ].map((opt) => {
                        const active = Math.abs(playbackRate - opt.rate) < 0.01;
                        return (
                          <button
                            key={opt.label}
                            onClick={() => setPlaybackSpeed(opt.rate, opt.pitch)}
                            style={active ? { backgroundColor: fxAccent, color: fxAccentText } : undefined}
                            className={`py-1 rounded-lg text-[10px] font-mono font-semibold transition-colors ${
                              active ? '' : 'bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <button
          onClick={() => setLyricsDrawerOpen(!lyricsDrawerOpen)}
          className={`p-2 rounded-lg transition-colors ${
            lyricsDrawerOpen ? 'text-black bg-white' : 'text-zinc-400 hover:text-white hover:bg-white/[0.08]'
          }`}
          title="Текст песни"
        >
          <Mic2 className="w-4 h-4" />
        </button>

        <button
          onClick={() => setQueueDrawerOpen(!queueDrawerOpen)}
          className={`p-2 rounded-lg transition-colors ${
            queueDrawerOpen ? 'text-black bg-white' : 'text-zinc-400 hover:text-white hover:bg-white/[0.08]'
          }`}
          title="Очередь воспроизведения"
        >
          <ListMusic className="w-4 h-4" />
        </button>

        {!isCapsuleFill && (
          <button
            onClick={() => setEqModalOpen(!eqModalOpen)}
            className={`p-2 rounded-lg transition-colors ${
              eqModalOpen ? 'text-black bg-white' : 'text-zinc-400 hover:text-white hover:bg-white/[0.08]'
            }`}
            title="10-полосный эквалайзер и Crossfade"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
        )}

        <div className="flex items-center gap-2 ml-1 relative">
          <motion.button
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.9 }}
            onClick={() => {
              const next = !outputMenuOpen;
              setOutputMenuOpen(next);
              setFxMenuOpen(false);
              if (next) loadOutputDevices();
            }}
            style={
              outputMenuOpen || outputDeviceId !== 'default'
                ? {
                    backgroundColor: fxAccent,
                    color: fxAccentText,
                    boxShadow: `0 0 18px ${fxAccent}70`
                  }
                : undefined
            }
            className={`p-1.5 rounded-lg transition-all flex items-center justify-center ${
              outputMenuOpen || outputDeviceId !== 'default'
                ? ''
                : 'text-zinc-400 hover:text-white hover:bg-white/[0.08]'
            }`}
            title={
              activeOutputDevice
                ? `Вывод звука: ${activeOutputDevice.title} (${activeOutputDevice.driver})`
                : 'Устройство вывода звука'
            }
          >
            {activeOutputDevice?.kind === 'headphones' ? (
              <Headphones className="w-3.5 h-3.5" />
            ) : activeOutputDevice?.kind === 'bluetooth' ? (
              <Bluetooth className="w-3.5 h-3.5" />
            ) : activeOutputDevice?.kind === 'monitor' ? (
              <Monitor className="w-3.5 h-3.5" />
            ) : (
              <Speaker className="w-3.5 h-3.5" />
            )}
          </motion.button>

          <AnimatePresence>
            {outputMenuOpen && (
              <motion.div
                initial={{ opacity: 0, y: 18, scale: 0.92, filter: 'blur(8px)' }}
                animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: 12, scale: 0.94, filter: 'blur(6px)' }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                style={{
                  borderColor: `${fxAccent}35`,
                  boxShadow: `0 25px 70px rgba(0,0,0,0.88), 0 0 45px ${fxAccent}26`
                }}
                className="absolute bottom-12 right-0 w-[348px] rounded-3xl bg-[#08080b]/95 backdrop-blur-2xl border overflow-hidden z-50 origin-bottom-right"
              >
                {/* Cover-Color Bloom Backdrop inside panel */}
                <div className="absolute inset-0 pointer-events-none overflow-hidden">
                  {currentTrack?.coverUrl && (
                    <img
                      src={currentTrack.coverUrl}
                      alt=""
                      className="w-full h-full object-cover opacity-15 blur-3xl scale-125"
                    />
                  )}
                  <div
                    style={{
                      background: `radial-gradient(circle at 20% 0%, ${fxAccent}45 0%, transparent 62%), radial-gradient(circle at 88% 100%, ${fxAccent}30 0%, transparent 60%)`
                    }}
                    className="absolute inset-0"
                  />
                </div>

                <div className="relative z-10 p-4 space-y-3">
                  {/* Header */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        style={{ backgroundColor: fxAccent, boxShadow: `0 0 12px ${fxAccent}` }}
                        className="w-2 h-2 rounded-full"
                      />
                      <span className="text-xs font-druk tracking-wide text-white">OUTPUT</span>
                      <span className="text-[10px] text-zinc-400 font-mono">
                        {outputDevices.length} устр.
                      </span>
                    </div>
                    <button
                      onClick={loadOutputDevices}
                      className="px-2.5 py-1 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-[10px] text-zinc-200 flex items-center gap-1 transition-colors"
                      title="Обновить список устройств"
                    >
                      <RefreshCw className={`w-3 h-3 ${devicesLoading ? 'animate-spin' : ''}`} />
                      Обновить
                    </button>
                  </div>

                  {/* Output Device Cards */}
                  <div className="space-y-1.5 max-h-[260px] overflow-y-auto pr-0.5">
                    {outputDevices.length === 0 ? (
                      <div className="py-6 text-center text-xs text-zinc-400">
                        Устройства вывода не найдены
                      </div>
                    ) : (
                      outputDevices.map((dev) => {
                        const isSelected =
                          outputDeviceId === dev.deviceId ||
                          (outputDeviceId === 'default' && dev.deviceId === 'default');
                        const DevIcon =
                          dev.kind === 'headphones'
                            ? Headphones
                            : dev.kind === 'bluetooth'
                              ? Bluetooth
                              : dev.kind === 'monitor'
                                ? Monitor
                                : Speaker;

                        return (
                          <motion.button
                            key={dev.deviceId}
                            whileHover={{ scale: 1.015 }}
                            whileTap={{ scale: 0.985 }}
                            onClick={async () => {
                              try {
                                await setOutputDevice(dev.deviceId);
                                setOutputMenuOpen(false);
                              } catch {}
                            }}
                            style={
                              isSelected
                                ? {
                                    backgroundColor: `${fxAccent}22`,
                                    borderColor: `${fxAccent}80`,
                                    boxShadow: `0 0 22px ${fxAccent}25`
                                  }
                                : undefined
                            }
                            className={`w-full flex items-center gap-3 p-2.5 rounded-2xl border text-left transition-all ${
                              isSelected
                                ? 'text-white'
                                : 'bg-white/[0.04] border-white/[0.08] text-zinc-300 hover:bg-white/[0.09] hover:border-white/15'
                            }`}
                          >
                            <div
                              style={
                                isSelected
                                  ? {
                                      backgroundColor: fxAccent,
                                      color: fxAccentText,
                                      boxShadow: `0 0 14px ${fxAccent}66`
                                    }
                                  : undefined
                              }
                              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                                isSelected ? '' : 'bg-white/[0.06] text-zinc-400'
                              }`}
                            >
                              <DevIcon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-semibold truncate text-white">
                                {dev.title}
                              </div>
                              <div className="text-[10px] text-zinc-400 font-mono truncate">
                                {dev.driver}
                              </div>
                            </div>
                            {isSelected && (
                              <span
                                style={{ color: fxAccent }}
                                className="shrink-0"
                              >
                                <Check className="w-4 h-4" />
                              </span>
                            )}
                          </motion.button>
                        );
                      })
                    )}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <button
            onClick={toggleMute}
            className="text-zinc-400 hover:text-white transition-colors"
            title="Звук"
          >
            {muted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={muted ? 0 : volume}
            onChange={(e) => setVolume(parseFloat(e.target.value))}
            className={`${isCapsuleFill ? 'w-14' : 'w-20'} accent-white h-1 cursor-pointer`}
          />
        </div>

        <button
          onClick={() => currentTrack && setImmersiveOpen(true)}
          className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors"
          title="Полноэкранный режим"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
      </div>
    </footer>
  );
};
