import React, { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { usePlayerStore } from '../store/usePlayerStore';
import { getSolidThemePalette, isNoBloomTheme as checkNoBloomTheme } from '../utils/themeColors';

interface ShootingStarItem {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  life: number;
  maxLife: number;
  width: number;
}

const CosmosShootingStars: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 1.25);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });

    const stars: ShootingStarItem[] = [];
    let nextSpawnAt = performance.now() + 450;

    const spawnStar = () => {
      const startX = width * (0.25 + Math.random() * 0.85);
      const startY = -10 + Math.random() * (height * 0.42);
      const angle = (Math.PI * 0.72) + (Math.random() - 0.5) * 0.14; // diagonal down-left
      const speed = 7.5 + Math.random() * 6.5;
      stars.push({
        x: startX,
        y: startY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        len: 95 + Math.random() * 95,
        life: 0,
        maxLife: 48 + Math.random() * 34,
        width: 1.1 + Math.random() * 0.8
      });
    };

    spawnStar();

    const tick = (now: number) => {
      rafId = 0;
      if (document.hidden) return;
      ctx.clearRect(0, 0, width, height);

      if (now >= nextSpawnAt && stars.length < 6) {
        spawnStar();
        nextSpawnAt = now + 900 + Math.random() * 1700;
      }

      for (let i = stars.length - 1; i >= 0; i--) {
        const s = stars[i];
        s.x += s.vx;
        s.y += s.vy;
        s.life += 1;

        const prog = s.life / s.maxLife;
        if (prog >= 1 || s.x < -200 || s.y > height + 200) {
          stars.splice(i, 1);
          continue;
        }

        const alpha = prog < 0.16 ? prog / 0.16 : prog > 0.65 ? (1 - prog) / 0.35 : 1;
        const speedMag = Math.hypot(s.vx, s.vy) || 1;
        const tailX = s.x - (s.vx / speedMag) * s.len * Math.min(1, prog * 2.5);
        const tailY = s.y - (s.vy / speedMag) * s.len * Math.min(1, prog * 2.5);

        const grad = ctx.createLinearGradient(s.x, s.y, tailX, tailY);
        grad.addColorStop(0, `rgba(255, 255, 255, ${(0.95 * alpha).toFixed(3)})`);
        grad.addColorStop(0.28, `rgba(220, 235, 255, ${(0.45 * alpha).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(tailX, tailY);
        ctx.strokeStyle = grad;
        ctx.lineWidth = s.width;
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(s.x, s.y, s.width * 1.15, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.92 * alpha).toFixed(3)})`;
        ctx.fill();
      }

      rafId = requestAnimationFrame(tick);
    };

    const onVis = () => {
      if (document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!rafId) {
        resize();
        nextSpawnAt = performance.now() + 300;
        rafId = requestAnimationFrame(tick);
      }
    };
    const onWake = () => {
      if (!document.hidden && !rafId) {
        resize();
        nextSpawnAt = performance.now() + 300;
        rafId = requestAnimationFrame(tick);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', onWake);
    window.addEventListener('norzify:wake-canvases', onWake);

    if (!document.hidden) rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', onWake);
      window.removeEventListener('norzify:wake-canvases', onWake);
    };
  }, []);

  return <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />;
};

export const AnimatedBackground: React.FC = () => {
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const coverBloomColor = usePlayerStore((s) => s.coverBloomColor);
  const settings = usePlayerStore((s) => s.settings);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const isMinimal = checkNoBloomTheme(settings.theme);

  // Zero-re-render GPU parallax via CSS variables coalesced to animation frames
  useEffect(() => {
    const el = rootRef.current;
    if (settings.gameMode || isMinimal) {
      if (el) {
        el.style.setProperty('--bg-ox', '0px');
        el.style.setProperty('--bg-oy', '0px');
      }
      return;
    }
    let raf = 0;
    let pendingX = 0;
    let pendingY = 0;
    const onMove = (e: MouseEvent) => {
      pendingX = (e.clientX / window.innerWidth - 0.5) * 24;
      pendingY = (e.clientY / window.innerHeight - 0.5) * 18;
      if (!raf) {
        raf = requestAnimationFrame(() => {
          raf = 0;
          const node = rootRef.current;
          if (!node) return;
          node.style.setProperty('--bg-ox', `${pendingX.toFixed(1)}px`);
          node.style.setProperty('--bg-oy', `${pendingY.toFixed(1)}px`);
        });
      }
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('mousemove', onMove);
    };
  }, [settings.gameMode, isMinimal]);

  if (isMinimal) {
    const pal = getSolidThemePalette(settings.theme);
    return (
      <div
        aria-hidden="true"
        className="fixed inset-0 -z-10 pointer-events-none"
        style={{ backgroundColor: pal.bg }}
      />
    );
  }

  const isGlowActive = settings.theme === 'glow' && Boolean(currentTrack);
  const isNoBloomTheme =
    settings.theme === 'spotify' ||
    settings.theme === 'soundcloud' ||
    settings.theme === 'yandex';

  const intensity = settings.bloomIntensity ?? 2.0;
  const bloomOpacity = isNoBloomTheme
    ? 0
    : Math.min(
        1,
        (isGlowActive
          ? isPlaying
            ? 1
            : 0.85
          : settings.bloom === 'off'
            ? 0
            : settings.bloom === 'vivid'
              ? isPlaying
                ? 1
                : 0.85
              : isPlaying
                ? 0.72
                : 0.55) * intensity
      );

  const bgPattern = settings.bgPattern || 'stars';
  const isGta6 = settings.theme === 'gta6';

  const coverBloomStrength = settings.coverBloomStrength ?? 0.3;
  const showCoverBloom = Boolean(
    currentTrack && settings.coverBloom && coverBloomStrength > 0 && !isGlowActive && !isNoBloomTheme
  );
  const coverBloomBaseOpacity = showCoverBloom
    ? Math.min(0.95, (isPlaying ? 0.54 : 0.4) * coverBloomStrength * (settings.theme === 'oled' ? 1.18 : 1.0))
    : 0;

  if (settings.gameMode) {
    return <div className="pointer-events-none fixed inset-0 z-0" style={{ background: 'var(--bg-base)' }} />;
  }

  return (
    <div
      ref={rootRef}
      style={{
        backgroundColor: 'var(--bg-base)',
        ['--bg-ox' as any]: '0px',
        ['--bg-oy' as any]: '0px'
      }}
      className="fixed inset-0 pointer-events-none overflow-hidden z-0 transition-colors duration-[3000ms] ease-out"
    >
      {/* Custom Theme Background Image / GIF with Smooth Aspect-Preserving Parallax */}
      {settings.theme === 'custom' && settings.customTheme?.backgroundUrl && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <img
            src={settings.customTheme.backgroundUrl}
            alt=""
            style={{
              transform: 'translate3d(calc(var(--bg-ox) * -0.65), calc(var(--bg-oy) * -0.65), 0) scale(1.06)'
            }}
            className="w-full h-full object-cover opacity-80 transition-transform duration-300 ease-out"
          />
          <div className="absolute inset-0 bg-black/45" />
        </div>
      )}

      {/* Full-App Immersive Blurred Cover Wash for Glow Theme (silky 3-second crossfade between tracks) */}
      <AnimatePresence initial={false}>
        {isGlowActive && currentTrack?.coverUrl && (
          <motion.div
            key={currentTrack.coverUrl}
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.34 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 3, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-0 overflow-hidden pointer-events-none"
          >
            <img
              src={currentTrack.coverUrl}
              alt=""
              className="w-full h-full object-cover scale-125 blur-[95px] saturate-[1.85] brightness-[0.82]"
            />
          </motion.div>
        )}
      </AnimatePresence>

      {settings.animatedBg && bgPattern === 'grid' && (
        <div
          style={{ transform: 'translate3d(calc(var(--bg-ox) * -1), calc(var(--bg-oy) * -1), 0) scale(1.06)' }}
          className="absolute -inset-12 mono-grid-bg transition-transform duration-300 ease-out opacity-90"
        />
      )}

      {settings.animatedBg && bgPattern === 'dots' && (
        <div
          style={{ transform: 'translate3d(calc(var(--bg-ox) * -1), calc(var(--bg-oy) * -1), 0) scale(1.06)' }}
          className="absolute -inset-12 bg-pattern-dots transition-transform duration-300 ease-out opacity-95"
        />
      )}

      {settings.animatedBg && bgPattern === 'diagonal' && (
        <div
          style={{ transform: 'translate3d(calc(var(--bg-ox) * -1), calc(var(--bg-oy) * -1), 0) scale(1.06)' }}
          className="absolute -inset-12 bg-pattern-diagonal transition-transform duration-300 ease-out opacity-85"
        />
      )}

      {settings.animatedBg && bgPattern === 'hex' && (
        <div
          style={{ transform: 'translate3d(calc(var(--bg-ox) * -1), calc(var(--bg-oy) * -1), 0) scale(1.06)' }}
          className="absolute -inset-12 bg-pattern-hex transition-transform duration-300 ease-out opacity-75"
        />
      )}

      {settings.animatedBg && bgPattern === 'waves' && (
        <div
          style={{ transform: 'translate3d(calc(var(--bg-ox) * -0.7), calc(var(--bg-oy) * -0.7), 0) scale(1.06)' }}
          className="absolute -inset-16 bg-pattern-waves transition-transform duration-300 ease-out opacity-85"
        />
      )}

      {settings.animatedBg && bgPattern === 'stars' && (
        <>
          <div
            style={{ transform: 'translate3d(calc(var(--bg-ox) * -0.5), calc(var(--bg-oy) * -0.5), 0) scale(1.06)' }}
            className="absolute -inset-12 bg-pattern-stars transition-transform duration-300 ease-out opacity-95"
          />
          <CosmosShootingStars />
        </>
      )}

      {settings.animatedBg && bgPattern === 'crosshair' && (
        <div
          style={{ transform: 'translate3d(calc(var(--bg-ox) * -1), calc(var(--bg-oy) * -1), 0) scale(1.06)' }}
          className="absolute -inset-12 bg-pattern-crosshair transition-transform duration-300 ease-out opacity-80"
        />
      )}

      {settings.animatedBg && bgPattern === 'scanlines' && (
        <div
          style={{ transform: 'translate3d(0, calc(var(--bg-oy) * -0.4), 0) scale(1.04)' }}
          className="absolute -inset-12 bg-pattern-scanlines transition-transform duration-300 ease-out opacity-75"
        />
      )}

      {settings.animatedBg && !isNoBloomTheme && bgPattern === 'aurora' && (
        <div
          style={{
            transform: 'translate3d(calc(var(--bg-ox) * -0.6), calc(var(--bg-oy) * -0.6), 0)',
            background:
              'conic-gradient(from 120deg at 50% 45%, var(--bloom-a), transparent 35%, var(--bloom-b), transparent 70%, var(--bloom-a))'
          }}
          className="absolute -inset-24 blur-[120px] opacity-40 animate-orb-a transition-transform duration-500 ease-out"
        />
      )}

      {/* GTA 6 · Vice City Scenic Backdrop (Sunset Horizon, Neon "Welcome to Vice City" & Swaying Palms) */}
      {isGta6 && (
        <div
          style={{ transform: 'translate3d(calc(var(--bg-ox) * 0.45), calc(var(--bg-oy) * 0.45), 0)' }}
          className="absolute inset-0 pointer-events-none overflow-hidden transition-transform duration-300 ease-out"
        >
          {/* Warm Miami Dusk Sky Gradient */}
          <div
            style={{
              background:
                'radial-gradient(ellipse 90% 60% at 50% 85%, rgba(251, 113, 133, 0.24) 0%, rgba(168, 85, 247, 0.16) 45%, transparent 78%), linear-gradient(180deg, rgba(11, 3, 22, 0.9) 0%, rgba(45, 10, 62, 0.42) 55%, rgba(236, 72, 153, 0.22) 100%)'
            }}
            className="absolute inset-0"
          />

          {/* Vice City Sunset Disc */}
          <div
            style={{
              background:
                'linear-gradient(180deg, rgba(253, 224, 71, 0.36) 0%, rgba(251, 146, 60, 0.28) 42%, rgba(255, 46, 147, 0.24) 100%)'
            }}
            className="absolute right-[10%] bottom-[16%] w-[260px] h-[260px] rounded-full blur-[2px] opacity-55"
          />

          {/* Left Swaying Palm Tree Silhouette */}
          <svg
            viewBox="0 0 320 420"
            className="absolute -bottom-6 -left-10 w-[300px] sm:w-[370px] h-auto text-[#090212]/90 animate-palm-left"
          >
            {/* Trunk */}
            <path
              d="M68,425 C78,325 104,235 142,148 L156,154 C124,240 102,328 94,425 Z"
              fill="currentColor"
            />
            {/* Fronds */}
            <g fill="currentColor" transform="translate(148,148)">
              <path d="M0,0 C-38,-34 -92,-38 -134,-8 C-92,-16 -46,-10 0,8 Z" />
              <path d="M0,0 C-54,-14 -108,8 -138,48 C-98,26 -50,14 0,10 Z" />
              <path d="M0,0 C-18,-52 -66,-86 -116,-80 C-74,-62 -36,-32 -4,4 Z" />
              <path d="M0,0 C18,-56 68,-82 118,-66 C74,-52 38,-28 6,4 Z" />
              <path d="M0,0 C48,-36 104,-32 142,4 C98,-10 48,-6 4,10 Z" />
              <path d="M0,0 C58,-8 106,24 128,68 C90,42 48,22 2,12 Z" />
            </g>
          </svg>

          {/* Right Swaying Twin Palm Silhouettes */}
          <svg
            viewBox="0 0 380 460"
            className="absolute -bottom-8 -right-8 w-[340px] sm:w-[430px] h-auto text-[#080210]/90 animate-palm-right"
          >
            {/* Tall Palm Trunk */}
            <path
              d="M275,465 C258,345 232,240 192,138 L178,144 C212,244 236,350 250,465 Z"
              fill="currentColor"
            />
            <g fill="currentColor" transform="translate(184,140)">
              <path d="M0,0 C-42,-38 -102,-42 -146,-10 C-98,-18 -48,-12 0,8 Z" />
              <path d="M0,0 C-60,-14 -116,12 -148,54 C-102,28 -52,16 0,10 Z" />
              <path d="M0,0 C-20,-58 -72,-94 -126,-86 C-80,-66 -40,-34 -4,4 Z" />
              <path d="M0,0 C22,-60 76,-88 128,-70 C80,-56 40,-30 6,4 Z" />
              <path d="M0,0 C52,-38 112,-34 152,6 C104,-10 52,-6 4,10 Z" />
              <path d="M0,0 C62,-6 112,26 134,74 C94,46 50,24 2,12 Z" />
            </g>
            {/* Smaller foreground palm */}
            <path
              d="M340,465 C330,382 312,315 288,255 L278,260 C300,318 314,385 322,465 Z"
              fill="currentColor"
              opacity="0.92"
            />
            <g fill="currentColor" transform="translate(282,256)" opacity="0.92">
              <path d="M0,0 C-30,-26 -72,-28 -102,-4 C-68,-12 -34,-8 0,6 Z" />
              <path d="M0,0 C-42,-8 -82,12 -102,42 C-70,22 -36,12 0,8 Z" />
              <path d="M0,0 C-12,-42 -50,-66 -88,-60 C-56,-46 -26,-22 -2,4 Z" />
              <path d="M0,0 C18,-42 54,-62 90,-48 C56,-38 28,-20 4,4 Z" />
              <path d="M0,0 C38,-26 78,-22 106,6 C72,-6 36,-4 2,8 Z" />
            </g>
          </svg>
        </div>
      )}

      {/* Theme Bloom Atmospheric Glow Orbs (pure radial-gradient, visually identical to blurred circles with 0 GPU blur textures) */}
      {bloomOpacity > 0.001 && (
        <div
          style={{
            transform: 'translate3d(calc(var(--bg-ox) * 0.8), calc(var(--bg-oy) * 0.8), 0)',
            opacity: bloomOpacity
          }}
          className="absolute inset-0 transition-opacity duration-[3000ms] ease-out"
        >
          <div
            style={{
              background: 'radial-gradient(circle at 50% 50%, var(--bloom-a) 0%, transparent 70%)'
            }}
            className={`absolute rounded-full animate-orb-a ${
              isGlowActive
                ? '-top-48 -left-40 w-[1060px] h-[1060px]'
                : '-top-56 left-[6%] w-[840px] h-[840px]'
            }`}
          />
          <div
            style={{
              background: 'radial-gradient(circle at 50% 50%, var(--bloom-b) 0%, transparent 70%)'
            }}
            className={`absolute rounded-full animate-orb-b ${
              isGlowActive
                ? '-bottom-56 -right-40 w-[1040px] h-[1040px]'
                : 'bottom-[-240px] right-[2%] w-[780px] h-[780px]'
            }`}
          />
          {isGlowActive && (
            <div
              style={{
                background: 'radial-gradient(ellipse 50% 50% at 50% 50%, var(--bloom-a) 0%, transparent 70%)'
              }}
              className="absolute top-[18%] left-1/2 -translate-x-1/2 w-[920px] h-[720px] rounded-full opacity-65"
            />
          )}
        </div>
      )}

      {/* Rich Cover-Color Bloom for OLED & all non-Glow themes (pure radial-gradient, zero offscreen GPU blur pass) */}
      {coverBloomBaseOpacity > 0.001 && (
        <>
          <div
            style={{
              opacity: coverBloomBaseOpacity,
              background: `radial-gradient(ellipse 86% 96% at 50% 104%, ${coverBloomColor} 0%, transparent 74%)`
            }}
            className="absolute inset-x-0 bottom-0 h-[72vh] transition-opacity duration-[2200ms] ease-out pointer-events-none"
          />
          <div
            style={{
              opacity: coverBloomBaseOpacity * 0.48,
              background: `radial-gradient(circle at 22% 18%, ${coverBloomColor} 0%, transparent 62%), radial-gradient(circle at 82% 28%, ${coverBloomColor} 0%, transparent 60%)`
            }}
            className="absolute inset-0 transition-opacity duration-[2200ms] ease-out pointer-events-none"
          />
        </>
      )}

      {/* Subtle Vignette for Dark Themes (softer in Glow so color breathes edge-to-edge) */}
      {settings.theme !== 'pure-white' && !settings.theme.startsWith('white-') && (
        <div
          style={{
            background: isGlowActive
              ? 'radial-gradient(ellipse 85% 75% at 50% 45%, transparent 30%, rgba(0, 0, 0, 0.56) 100%)'
              : 'radial-gradient(ellipse 80% 70% at 50% 40%, transparent 35%, rgba(0, 0, 0, 0.8) 100%)'
          }}
          className="absolute inset-0 transition-all duration-[3000ms]"
        />
      )}
    </div>
  );
};
