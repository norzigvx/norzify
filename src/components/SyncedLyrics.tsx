import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Loader2, Mic2, Music2 } from 'lucide-react';
import { audioEngine, usePlayerStore } from '../store/usePlayerStore';
import { LyricsAnimStyle, LyricsResult } from '../types';

export type LyricsVariant = 'drawer' | 'fullscreen' | 'hero-center' | 'cinema';

interface SyncedLyricsProps {
  variant?: LyricsVariant;
  align?: 'left' | 'center';
  syncOffset?: number;
}

function smoothstep(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

export const SyncedLyrics: React.FC<SyncedLyricsProps> = ({
  variant = 'drawer',
  align = 'left',
  syncOffset = 0
}) => {
  const { currentTrack, currentTime, duration, isPlaying, seek, coverBloomColor, settings } = usePlayerStore();
  const lyricsAnim: LyricsAnimStyle = settings.lyricsAnim || 'fade-up';
  const [lyrics, setLyrics] = useState<LyricsResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [liveTime, setLiveTime] = useState(() => audioEngine.getCurrentTime() || currentTime);

  const containerRef = useRef<HTMLDivElement>(null);
  const lineRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const userScrollLockUntil = useRef(0);

  // Sync immediately on seek or track switch
  useEffect(() => {
    setLiveTime(audioEngine.getCurrentTime() || currentTime);
  }, [currentTime, currentTrack?.id]);

  // Direct 60fps hardware audio clock from AudioEngine (0ms drift, no timeupdate lag!)
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const hwTime = audioEngine.getCurrentTime();
      setLiveTime(hwTime);
      raf = requestAnimationFrame(tick);
    };
    if (isPlaying) {
      raf = requestAnimationFrame(tick);
    }
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, currentTrack?.id]);

  // Fetch synced lyrics whenever currentTrack changes
  useEffect(() => {
    if (!currentTrack || !window.norzi) {
      setLyrics(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setLyrics(null);
    lineRefs.current = [];

    const resolvedDur = Math.round(audioEngine.getDuration() || currentTrack.duration || duration || 0);
    window.norzi
      .getLyrics(currentTrack.title, currentTrack.artist, resolvedDur)
      .then((res) => {
        if (!cancelled) {
          setLyrics(res);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLyrics({ found: false, synced: false, lines: [], plainText: '' });
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [currentTrack?.id]);

  // Compensate visual scroll/render latency & WebAudio output buffer so active lines & words land ON the beat (never lagging behind)
  const outputLatency = audioEngine.getOutputLatency();
  const playbackRate = audioEngine.getPlaybackRate();
  const visualLead = Math.max(0.12, 0.28 - outputLatency * 0.5) * playbackRate;
  const effectiveTime = liveTime + syncOffset + visualLead;

  const activeIndex = useMemo(() => {
    if (!lyrics?.synced || lyrics.lines.length === 0) return -1;
    let idx = -1;
    for (let i = 0; i < lyrics.lines.length; i++) {
      if (lyrics.lines[i].time <= effectiveTime) idx = i;
      else break;
    }
    return idx;
  }, [lyrics, effectiveTime]);

  // Scroll ONLY the local lyrics container (never scrollIntoView, which can shift the Fullscreen top bar off-screen!)
  useEffect(() => {
    if (activeIndex < 0) return;
    if (Date.now() < userScrollLockUntil.current) return;
    const container = containerRef.current;
    const el = lineRefs.current[activeIndex];
    if (container && el) {
      const containerRect = container.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      const targetTop =
        container.scrollTop + (elRect.top - containerRect.top) - container.clientHeight / 2 + elRect.height / 2;
      container.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
    }
  }, [activeIndex, variant]);

  const onUserScroll = () => {
    userScrollLockUntil.current = Date.now() + 3500;
  };

  const isCentered = align === 'center' || variant === 'hero-center' || variant === 'cinema';

  const textSizeClass =
    variant === 'hero-center'
      ? 'text-3xl sm:text-[40px] leading-[1.28] font-bold tracking-tight'
      : variant === 'fullscreen'
        ? 'text-2xl sm:text-[31px] leading-[1.3] font-bold tracking-tight'
        : variant === 'cinema'
          ? 'text-xl sm:text-[26px] leading-[1.32] font-bold tracking-tight'
          : 'text-[20px] leading-[1.38] font-bold tracking-tight';

  const padClass =
    variant === 'hero-center'
      ? 'px-8 py-[30vh]'
      : variant === 'cinema'
        ? 'px-8 py-[10vh]'
        : variant === 'fullscreen'
          ? 'px-6 py-[24vh]'
          : 'px-6 py-[24vh]';

  if (!currentTrack) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center px-6 text-zinc-500">
        <Mic2 className="w-8 h-8 mb-3 opacity-50" />
        <div className="text-xs">Запустите трек, чтобы увидеть текст</div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-3 text-zinc-400">
        <Loader2 className="w-6 h-6 animate-spin text-white" />
        <div className="text-xs font-medium">Загружаем синхронный текст...</div>
      </div>
    );
  }

  if (!lyrics?.found) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center px-6 space-y-2.5">
        <div className="w-12 h-12 rounded-2xl bg-white/[0.06] border border-white/10 flex items-center justify-center">
          <Mic2 className="w-5 h-5 text-zinc-400" />
        </div>
        <div className="text-sm font-semibold text-white">Текст пока недоступен</div>
        <div className="text-xs text-zinc-500 max-w-xs">
          Для трека «{currentTrack.title}» синхронная лирика не найдена в базе.
        </div>
      </div>
    );
  }

  if (lyrics.instrumental) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center px-6 space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-white/[0.06] border border-white/10 flex items-center justify-center">
          <Music2 className="w-5 h-5 text-white" />
        </div>
        <div className="text-sm font-semibold text-white">Инструментальный трек</div>
        <div className="text-xs text-zinc-400">Наслаждайтесь музыкой без слов</div>
      </div>
    );
  }

  // Unsynced plain lyrics fallback
  if (!lyrics.synced) {
    return (
      <div
        style={{
          WebkitMaskImage: 'linear-gradient(180deg, transparent 0%, black 8%, black 92%, transparent 100%)',
          maskImage: 'linear-gradient(180deg, transparent 0%, black 8%, black 92%, transparent 100%)'
        }}
        className={`h-full overflow-y-auto px-7 py-10 space-y-3 ${isCentered ? 'text-center' : 'text-left'}`}
      >
        <div className="text-[10px] font-mono uppercase tracking-widest text-zinc-500 mb-3">
          Текст песни{lyrics.source ? ` · ${lyrics.source}` : ''}
        </div>
        {lyrics.plainText.split(/\r?\n/).map((line, i) => (
          <motion.p
            key={i}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: Math.min(i, 20) * 0.02 }}
            className={`${variant === 'drawer' ? 'text-base' : 'text-xl'} leading-relaxed font-semibold text-zinc-200`}
          >
            {line || '\u00A0'}
          </motion.p>
        ))}
      </div>
    );
  }

  // ==================== KINETIC LETTER-BY-LETTER SYNCHRONIZED LYRICS ====================
  const firstLineTime = lyrics.lines[0]?.time ?? 0;
  const inIntro = activeIndex === -1 && firstLineTime > 1.8;

  return (
    <div
      ref={containerRef}
      onWheel={onUserScroll}
      onTouchStart={onUserScroll}
      style={{
        WebkitMaskImage: 'linear-gradient(180deg, transparent 0%, black 15%, black 85%, transparent 100%)',
        maskImage: 'linear-gradient(180deg, transparent 0%, black 15%, black 85%, transparent 100%)'
      }}
      className={`relative h-full overflow-y-auto scroll-smooth ${padClass}`}
    >
      {/* Animated Intro Dots before first lyric line */}
      {inIntro && (
        <div className={`flex items-center gap-2.5 mb-7 ${isCentered ? 'justify-center' : 'pl-1'}`}>
          {[0, 0.2, 0.4].map((d, i) => (
            <motion.span
              key={i}
              animate={{ scale: [0.7, 1.3, 0.7], opacity: [0.3, 1, 0.3] }}
              transition={{ duration: 1.15, repeat: Infinity, delay: d, ease: 'easeInOut' }}
              className="w-2.5 h-2.5 rounded-full bg-white"
            />
          ))}
        </div>
      )}

      <div className={variant === 'hero-center' ? 'space-y-6' : variant === 'fullscreen' ? 'space-y-5' : 'space-y-4'}>
        {lyrics.lines.map((line, idx) => {
          const isActive = idx === activeIndex;
          const isPast = idx < activeIndex;
          const distance = Math.abs(idx - activeIndex);

          const nextTime = lyrics.lines[idx + 1]?.time ?? (duration || line.time + 4);
          // Tight vocal phrase timing calibrated to line duration and playback rate
          const rawDur = Math.max(0.4, nextTime - line.time);
          const estSpeechDur = Math.max(0.75, (line.text.length * 0.056) / playbackRate);
          const phraseDur = Math.max(0.4, Math.min(rawDur * 0.84, estSpeechDur));
          const lineProgress = isActive
            ? Math.max(0, Math.min(1, (effectiveTime - line.time) / phraseDur))
            : isPast
              ? 1
              : 0;

          if (!line.text) {
            if (!isActive) return <div key={idx} className="h-3" />;
            return (
              <div
                key={idx}
                ref={(el) => {
                  lineRefs.current[idx] = el as any;
                }}
                className={`flex items-center gap-2.5 py-3 ${isCentered ? 'justify-center' : 'pl-1'}`}
              >
                {[0, 0.2, 0.4].map((d, i) => (
                  <motion.span
                    key={i}
                    animate={{ scale: [0.75, 1.3, 0.75], opacity: [0.3, 1, 0.3] }}
                    transition={{ duration: 1.05, repeat: Infinity, delay: d, ease: 'easeInOut' }}
                    className="w-2.5 h-2.5 rounded-full bg-white"
                  />
                ))}
              </div>
            );
          }

          // Split into words while tracking global character index for silky letter-by-letter wave
          const words = line.text.split(' ');
          const totalChars = Math.max(1, line.text.length);
          let runningChar = 0;

          return (
            <motion.button
              key={`${idx}-${line.time}`}
              ref={(el) => {
                lineRefs.current[idx] = el;
              }}
              type="button"
              onClick={() => {
                userScrollLockUntil.current = 0;
                seek(Math.max(0, line.time - syncOffset));
              }}
              animate={{
                scale: isActive ? (lyricsAnim === 'minimal' ? 1.02 : 1.035) : 1,
                x: isActive && !isCentered ? (lyricsAnim === 'slide' ? 10 : 4) : 0,
                y: isActive && lyricsAnim === 'fade-up' ? -2 : 0,
                opacity: isActive ? 1 : isPast ? 0.24 : distance === 1 ? 0.48 : 0.24
              }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              style={{
                transformOrigin: isCentered ? 'center center' : 'left center',
                filter: !isActive && distance >= 2 ? 'blur(0.75px)' : 'blur(0px)'
              }}
              className={`block w-full rounded-2xl py-1 px-2 transition-[filter] duration-200 hover:!opacity-95 hover:!blur-none cursor-pointer ${
                isCentered ? 'text-center' : 'text-left'
              } ${textSizeClass}`}
            >
              {isActive && lyricsAnim === 'karaoke' ? (
                <span
                  style={{
                    backgroundImage: `linear-gradient(90deg, #FFFFFF ${Math.min(100, lineProgress * 112).toFixed(1)}%, rgba(255,255,255,0.32) ${Math.min(100, lineProgress * 112 + 10).toFixed(1)}%)`,
                    WebkitBackgroundClip: 'text',
                    backgroundClip: 'text',
                    color: 'transparent',
                    textShadow: `0 0 24px ${coverBloomColor || 'rgba(255,255,255,0.35)'}`
                  }}
                >
                  {line.text}
                </span>
              ) : isActive && lyricsAnim === 'fade-up' ? (
                <motion.span
                  key={`fadeup-${idx}`}
                  initial={{ opacity: 0.35, y: 8, filter: 'blur(2.5px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                  style={{
                    display: 'inline-block',
                    color: '#FFFFFF',
                    textShadow: `0 0 22px ${coverBloomColor || 'rgba(255,255,255,0.45)'}`
                  }}
                >
                  {line.text}
                </motion.span>
              ) : isActive && lyricsAnim === 'slide' ? (
                <motion.span
                  key={`slide-${idx}`}
                  initial={{ opacity: 0.25, x: isCentered ? 0 : -18, scale: 0.97 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                  style={{
                    display: 'inline-block',
                    color: '#FFFFFF',
                    textShadow: `0 0 24px ${coverBloomColor || 'rgba(255,255,255,0.5)'}`
                  }}
                >
                  {line.text}
                </motion.span>
              ) : isActive && lyricsAnim === 'minimal' ? (
                <span
                  style={{
                    color: '#FFFFFF',
                    textShadow: `0 0 18px ${coverBloomColor || 'rgba(255,255,255,0.35)'}`
                  }}
                >
                  {line.text}
                </span>
              ) : isActive && lyricsAnim === 'words' ? (
                <span
                  className={`inline-flex flex-wrap gap-x-[0.28em] gap-y-1 ${
                    isCentered ? 'justify-center' : 'justify-start'
                  }`}
                >
                  {words.map((word, wIdx) => {
                    // Start lighting word 0 right at line onset so words never feel behind the vocals
                    const wordPos = lineProgress * (words.length + 0.35) - wIdx + 0.28;
                    const lit = smoothstep(wordPos / 0.92);
                    const crest = Math.sin(lit * Math.PI);
                    const liftY = -2.8 * crest - 0.6 * lit;
                    const scale = 1 + 0.065 * crest;
                    return (
                      <span
                        key={wIdx}
                        style={{
                          display: 'inline-block',
                          opacity: 0.36 + 0.64 * lit,
                          color: '#FFFFFF',
                          transform: `translate3d(0, ${liftY.toFixed(2)}px, 0) scale(${scale.toFixed(3)})`,
                          textShadow:
                            lit > 0.25
                              ? `0 0 ${(20 * lit).toFixed(1)}px ${coverBloomColor || 'rgba(255,255,255,0.6)'}`
                              : 'none',
                          willChange: 'transform, opacity'
                        }}
                      >
                        {word}
                      </span>
                    );
                  })}
                </span>
              ) : isActive ? (
                <span
                  className={`inline-flex flex-wrap gap-x-[0.28em] gap-y-1 ${
                    isCentered ? 'justify-center' : 'justify-start'
                  }`}
                >
                  {words.map((word, wIdx) => {
                    const chars = Array.from(word);
                    const startChar = runningChar;
                    runningChar += chars.length + 1;
                    return (
                      <span key={wIdx} className="inline-flex whitespace-nowrap">
                        {chars.map((ch, cIdx) => {
                          const globalIdx = startChar + cIdx;
                          const wavePos = lineProgress * (totalChars + 2.4) - globalIdx;
                          const lit = smoothstep(wavePos / 2.6);
                          // Kinetic wave crest right as the playhead sweeps across this exact letter
                          const crest = Math.sin(lit * Math.PI);
                          const liftY = -2.8 * crest - 0.6 * lit;
                          const scale = 1 + 0.065 * crest;
                          const opacity = 0.32 + 0.68 * lit;

                          return (
                            <span
                              key={cIdx}
                              style={{
                                display: 'inline-block',
                                opacity,
                                color: '#FFFFFF',
                                transform: `translate3d(0, ${liftY.toFixed(2)}px, 0) scale(${scale.toFixed(3)})`,
                                textShadow:
                                  lit > 0.2
                                    ? `0 0 ${(22 * lit).toFixed(1)}px ${coverBloomColor || 'rgba(255,255,255,0.6)'}, 0 0 ${(10 * lit).toFixed(1)}px rgba(255,255,255,${(0.55 * lit).toFixed(2)})`
                                    : 'none',
                                willChange: 'transform, opacity'
                              }}
                            >
                              {ch}
                            </span>
                          );
                        })}
                      </span>
                    );
                  })}
                </span>
              ) : (
                <span className="text-white">{line.text}</span>
              )}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
};
