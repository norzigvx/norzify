import React, { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface SplashScreenProps {
  visible: boolean;
}

const BRAND_LETTERS = ['N', 'O', 'R', 'Z', 'I', 'F', 'Y'];

interface Star3D {
  x: number;
  y: number;
  z: number;
  size: number;
  baseAlpha: number;
  twinklePhase: number;
  twinkleSpeed: number;
  tint: string;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  life: number;
  maxLife: number;
}

/**
 * Full-bleed 60 FPS deep-space canvas:
 * - 3D depth-parallax starfield decelerating smoothly into tranquil orbit
 * - Delicate cosmic dust motes lit from below by the rising white sphere
 * - Subtle high-altitude micro-meteors
 */
const SplashCosmicCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let w = window.innerWidth;
    let h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const stars: Star3D[] = Array.from({ length: 220 }, (_, i) => {
      const tintRoll = i % 10;
      const tint =
        tintRoll === 0
          ? '216, 232, 255'
          : tintRoll === 1
            ? '255, 246, 236'
            : '255, 255, 255';
      return {
        x: (Math.random() - 0.5) * 2.25,
        y: (Math.random() - 0.5) * 2.25,
        z: 0.14 + Math.random() * 0.86,
        size: 0.48 + Math.random() * 1.42,
        baseAlpha: 0.26 + Math.random() * 0.72,
        twinklePhase: Math.random() * Math.PI * 2,
        twinkleSpeed: 1.4 + Math.random() * 2.4,
        tint
      };
    });

    const motes = Array.from({ length: 42 }, () => ({
      x: 0.08 + Math.random() * 0.84,
      y: 0.34 + Math.random() * 0.68,
      r: 0.85 + Math.random() * 2.0,
      vy: -0.00018 - Math.random() * 0.0003,
      vx: (Math.random() - 0.5) * 0.0001,
      alpha: 0.06 + Math.random() * 0.15,
      phase: Math.random() * Math.PI * 2
    }));

    const shooters: ShootingStar[] = [];
    const startTs = performance.now();
    let lastTs = startTs;
    let nextShooterAt = startTs + 520;

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const elapsed = (now - startTs) / 1000;

      ctx.clearRect(0, 0, w, h);

      // Smooth orbital arrival deceleration
      const arrivalBoost = Math.exp(-elapsed * 2.1) * 0.15;
      const zSpeed = 0.012 + arrivalBoost;

      const cx = w * 0.5;
      const cy = h * 0.38;
      const spread = Math.max(w, h) * 0.72;

      // 1. 3D Parallax Starfield
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        s.z -= zSpeed * dt;
        if (s.z <= 0.06) {
          s.x = (Math.random() - 0.5) * 2.25;
          s.y = (Math.random() - 0.5) * 2.25;
          s.z = 0.96 + Math.random() * 0.04;
        }
        const inv = 1 / s.z;
        const sx = cx + s.x * inv * spread * 0.42;
        const sy = cy + s.y * inv * spread * 0.42;
        if (sx < -20 || sx > w + 20 || sy < -20 || sy > h + 20) continue;

        const depthFactor = Math.max(0, Math.min(1, 1.12 - s.z));
        const twinkle = 0.68 + 0.32 * Math.sin(elapsed * s.twinkleSpeed + s.twinklePhase);
        const alpha = s.baseAlpha * depthFactor * twinkle;
        const radius = Math.max(0.45, s.size * (0.45 + depthFactor * 0.85));

        if (arrivalBoost > 0.032 && depthFactor > 0.46) {
          const prevInv = 1 / (s.z + zSpeed * dt * 2.1);
          const px = cx + s.x * prevInv * spread * 0.42;
          const py = cy + s.y * prevInv * spread * 0.42;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(sx, sy);
          ctx.strokeStyle = `rgba(${s.tint}, ${(alpha * 0.48).toFixed(3)})`;
          ctx.lineWidth = radius * 0.78;
          ctx.lineCap = 'round';
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(sx, sy, radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${s.tint}, ${alpha.toFixed(3)})`;
        ctx.fill();

        if (radius > 1.5 && alpha > 0.54) {
          const glint = radius * 3.4;
          const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, glint);
          grad.addColorStop(0, `rgba(${s.tint}, ${(alpha * 0.4).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(sx, sy, glint, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 2. Horizon-lit dust motes drifting upward
      const sphereRise = Math.min(1, elapsed / 1.6);
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        m.x += m.vx + Math.sin(elapsed * 0.8 + m.phase) * 0.000045;
        m.y += m.vy;
        if (m.y < 0.14) {
          m.y = 1.02;
          m.x = 0.1 + Math.random() * 0.8;
        }
        const mx = m.x * w;
        const my = m.y * h;
        const horizonLit = Math.max(0, 1 - Math.abs(m.y - 0.8) * 1.9) * sphereRise;
        const ma = m.alpha * (0.28 + horizonLit * 1.55);
        const mg = ctx.createRadialGradient(mx, my, 0, mx, my, m.r * 3.0);
        mg.addColorStop(0, `rgba(255, 255, 255, ${Math.min(0.62, ma).toFixed(3)})`);
        mg.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(mx, my, m.r * 3.0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Delicate high-altitude shooting star
      if (now >= nextShooterAt && shooters.length < 2) {
        const fromLeft = Math.random() > 0.45;
        shooters.push({
          x: fromLeft ? w * (0.08 + Math.random() * 0.4) : w * (0.55 + Math.random() * 0.35),
          y: h * (0.06 + Math.random() * 0.2),
          vx: (fromLeft ? 1 : -1) * (440 + Math.random() * 210),
          vy: 120 + Math.random() * 85,
          len: 72 + Math.random() * 64,
          life: 0,
          maxLife: 0.54 + Math.random() * 0.28
        });
        nextShooterAt = now + 950 + Math.random() * 1150;
      }
      for (let i = shooters.length - 1; i >= 0; i--) {
        const sh = shooters[i];
        sh.life += dt;
        sh.x += sh.vx * dt;
        sh.y += sh.vy * dt;
        if (sh.life >= sh.maxLife) {
          shooters.splice(i, 1);
          continue;
        }
        const p = sh.life / sh.maxLife;
        const a = Math.sin(p * Math.PI) * 0.62;
        const spd = Math.hypot(sh.vx, sh.vy) || 1;
        const tx = sh.x - (sh.vx / spd) * sh.len;
        const ty = sh.y - (sh.vy / spd) * sh.len;
        const sg = ctx.createLinearGradient(sh.x, sh.y, tx, ty);
        sg.addColorStop(0, `rgba(255,255,255,${a.toFixed(3)})`);
        sg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = sg;
        ctx.lineWidth = 1.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sh.x, sh.y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
      }

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />;
};

/**
 * Giant White Bloom Celestial Sphere:
 * - Centered symmetrically at the bottom horizon via stationary flex container
 * - Emerges physically from below the bottom border (104% -> 75%) with sculpted non-linear momentum
 * - Rotates a full 360° with silky S-curve inertia ([0.58, 0.02, 0.16, 1]) so the turn is visibly hypnotic
 * - Radiates an atmospheric pure-white bloom corona behind the logo lockup
 */
const RisingBloomSphere: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center overflow-visible"
    >
      <motion.div
        initial={{ y: '104%', scale: 0.88 }}
        animate={{ y: '75.5%', scale: 1 }}
        exit={{ y: '98%', scale: 1.1, transition: { duration: 0.56, ease: [0.32, 0, 0.2, 1] } }}
        transition={{ duration: 1.95, ease: [0.32, 0.04, 0.14, 1] }}
        className="relative w-[min(126vw,1280px)] h-[min(126vw,1280px)] shrink-0 flex items-center justify-center will-change-transform"
      >
        {/* 1. Wide Atmospheric Pure-White Bloom Corona radiating symmetrically upward */}
        <motion.div
          initial={{ scale: 0.72, opacity: 0.16 }}
          animate={{ scale: [0.96, 1.05, 0.99], opacity: [0.86, 1, 0.92] }}
          transition={{
            scale: { duration: 4.8, repeat: Infinity, ease: 'easeInOut' },
            opacity: { duration: 1.75, ease: [0.28, 0.06, 0.16, 1] }
          }}
          style={{
            background:
              'radial-gradient(circle at 50% 42%, rgba(255,255,255,0.74) 0%, rgba(242,247,255,0.34) 30%, rgba(255,255,255,0.11) 52%, rgba(255,255,255,0) 72%)'
          }}
          className="absolute -inset-[22%] rounded-full blur-[86px]"
        />

        {/* 2. Intense Tight Eclipse Rim Halo along the top crest */}
        <motion.div
          initial={{ opacity: 0.1, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1.65, ease: [0.28, 0.06, 0.16, 1] }}
          style={{
            background:
              'radial-gradient(ellipse 68% 36% at 50% 5%, rgba(255,255,255,0.96) 0%, rgba(255,255,255,0.44) 34%, rgba(255,255,255,0) 68%)'
          }}
          className="absolute -inset-[6%] rounded-full blur-[32px]"
        />

        {/* 3. Symmetrical Gossamer Orbital Horizon Halo (centered with inset-x, zero translate-x conflict!) */}
        <motion.div
          initial={{ opacity: 0, rotate: -7, scale: 0.9 }}
          animate={{ opacity: 0.52, rotate: 0, scale: 1 }}
          transition={{ duration: 1.85, delay: 0.2, ease: [0.28, 0.06, 0.16, 1] }}
          className="absolute -left-[6%] -right-[6%] top-[-2.5%] h-[20%] pointer-events-none"
        >
          <svg viewBox="0 0 1200 220" className="w-full h-full overflow-visible" fill="none">
            <defs>
              <linearGradient id="norzi-orbit-ring" x1="0%" y1="50%" x2="100%" y2="50%">
                <stop offset="0%" stopColor="rgba(255,255,255,0)" />
                <stop offset="18%" stopColor="rgba(255,255,255,0.20)" />
                <stop offset="50%" stopColor="rgba(255,255,255,0.78)" />
                <stop offset="82%" stopColor="rgba(255,255,255,0.20)" />
                <stop offset="100%" stopColor="rgba(255,255,255,0)" />
              </linearGradient>
            </defs>
            <motion.ellipse
              cx="600"
              cy="126"
              rx="540"
              ry="74"
              pathLength={1}
              strokeDasharray="1"
              stroke="url(#norzi-orbit-ring)"
              strokeWidth="1.25"
              initial={{ strokeDashoffset: 1, opacity: 0 }}
              animate={{ strokeDashoffset: 0, opacity: 1 }}
              transition={{ duration: 1.55, delay: 0.25, ease: [0.32, 0.04, 0.14, 1] }}
            />
          </svg>
        </motion.div>

        {/* 4. THE ROTATING 360° CELESTIAL WHITE SPHERE (Silky non-linear S-curve full 360° sweep!) */}
        <motion.div
          initial={{ rotate: -25 }}
          animate={{ rotate: 335 }}
          transition={{
            duration: 2.25,
            ease: [0.58, 0.02, 0.16, 1]
          }}
          style={{
            boxShadow:
              '0 -18px 110px rgba(255, 255, 255, 0.68), 0 -4px 36px rgba(255, 255, 255, 0.94), inset 0 8px 46px rgba(255, 255, 255, 0.96), inset 0 -140px 210px rgba(5, 7, 14, 0.94)'
          }}
          className="relative w-full h-full rounded-full overflow-hidden will-change-transform"
        >
          {/* Core Volumetric Pearl-White Sphere Base */}
          <div
            style={{
              background:
                'radial-gradient(circle at 50% 8%, #ffffff 0%, #f5f8ff 12%, #d8e2f5 25%, #737e98 44%, #181b26 66%, #040508 86%)'
            }}
            className="absolute inset-0 rounded-full"
          />

          {/* Sculpted Rotating Pearl Caustics, Crescent Shimmer & Celestial Meridians (clearly shows the 360° sweep) */}
          <svg viewBox="0 0 800 800" className="absolute inset-0 w-full h-full" fill="none">
            <defs>
              <radialGradient id="sphere-caustic-a" cx="28%" cy="18%" r="52%">
                <stop offset="0%" stopColor="rgba(255,255,255,0.98)" />
                <stop offset="36%" stopColor="rgba(232,242,255,0.46)" />
                <stop offset="100%" stopColor="rgba(255,255,255,0)" />
              </radialGradient>
              <radialGradient id="sphere-caustic-b" cx="76%" cy="32%" r="46%">
                <stop offset="0%" stopColor="rgba(255,255,255,0.62)" />
                <stop offset="48%" stopColor="rgba(216,228,252,0.18)" />
                <stop offset="100%" stopColor="rgba(255,255,255,0)" />
              </radialGradient>
              <radialGradient id="sphere-shadow-lobe" cx="62%" cy="74%" r="48%">
                <stop offset="0%" stopColor="rgba(8,10,18,0.58)" />
                <stop offset="65%" stopColor="rgba(8,10,18,0.18)" />
                <stop offset="100%" stopColor="rgba(8,10,18,0)" />
              </radialGradient>
              <linearGradient id="sphere-arc-bright" x1="10%" y1="0%" x2="90%" y2="100%">
                <stop offset="0%" stopColor="rgba(255,255,255,0.78)" />
                <stop offset="42%" stopColor="rgba(255,255,255,0.22)" />
                <stop offset="100%" stopColor="rgba(255,255,255,0)" />
              </linearGradient>
              <linearGradient id="sphere-ribbon" x1="0%" y1="20%" x2="100%" y2="80%">
                <stop offset="0%" stopColor="rgba(255,255,255,0)" />
                <stop offset="35%" stopColor="rgba(255,255,255,0.34)" />
                <stop offset="65%" stopColor="rgba(240,246,255,0.18)" />
                <stop offset="100%" stopColor="rgba(255,255,255,0)" />
              </linearGradient>
            </defs>

            {/* Volumetric light & shadow topography turning 360° with the sphere */}
            <circle cx="255" cy="155" r="310" fill="url(#sphere-caustic-a)" />
            <circle cx="590" cy="255" r="265" fill="url(#sphere-caustic-b)" />
            <circle cx="485" cy="590" r="290" fill="url(#sphere-shadow-lobe)" />

            {/* Soft silk luminous band sweeping across the hemisphere */}
            <path
              d="M 40 310 C 210 155, 550 140, 765 295 C 580 220, 240 245, 40 310 Z"
              fill="url(#sphere-ribbon)"
            />

            {/* Delicate gossamer celestial meridian arcs */}
            <ellipse
              cx="400"
              cy="400"
              rx="388"
              ry="146"
              transform="rotate(-24 400 400)"
              stroke="url(#sphere-arc-bright)"
              strokeWidth="1.5"
              opacity="0.72"
            />
            <ellipse
              cx="400"
              cy="400"
              rx="384"
              ry="242"
              transform="rotate(28 400 400)"
              stroke="url(#sphere-arc-bright)"
              strokeWidth="1.2"
              opacity="0.52"
            />
            <ellipse
              cx="400"
              cy="400"
              rx="206"
              ry="386"
              transform="rotate(14 400 400)"
              stroke="url(#sphere-arc-bright)"
              strokeWidth="1.1"
              opacity="0.44"
            />
          </svg>

          {/* Subtle Rotating Specular Limb Highlight */}
          <div
            style={{
              background:
                'conic-gradient(from 215deg at 50% 50%, rgba(255,255,255,0.06) 0deg, rgba(255,255,255,0.95) 68deg, rgba(255,255,255,0.22) 158deg, rgba(255,255,255,0.05) 260deg, rgba(255,255,255,0.06) 360deg)',
              WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 2.5px), #000 calc(100% - 1px))',
              mask: 'radial-gradient(farthest-side, transparent calc(100% - 2.5px), #000 calc(100% - 1px))'
            }}
            className="absolute inset-0 rounded-full"
          />
        </motion.div>

        {/* 5. Stationary Pure-White Eclipse Horizon Rim locked to the top crest */}
        <div
          style={{
            background:
              'radial-gradient(ellipse 62% 14% at 50% 0.8%, rgba(255,255,255,0.98) 0%, rgba(255,255,255,0.48) 38%, transparent 74%)'
          }}
          className="absolute inset-0 rounded-full pointer-events-none"
        />
      </motion.div>
    </div>
  );
};

export const SplashScreen: React.FC<SplashScreenProps> = ({ visible }) => {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="norzify-splash"
          data-theme="oled"
          initial={{ opacity: 1 }}
          exit={{
            opacity: 0,
            scale: 1.045,
            transition: { duration: 0.58, ease: [0.22, 1, 0.36, 1] }
          }}
          style={{ backgroundColor: '#020204' }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden select-none"
        >
          {/* Layer 1: 60 FPS 3D Parallax Cosmic Starfield & Volumetric Dust */}
          <SplashCosmicCanvas />

          {/* Deep-space atmospheric vignette */}
          <div
            aria-hidden="true"
            style={{
              background:
                'radial-gradient(ellipse 90% 62% at 50% 26%, rgba(255,255,255,0.03) 0%, rgba(2,2,4,0) 64%), radial-gradient(ellipse 100% 100% at 50% 50%, transparent 56%, rgba(0,0,0,0.74) 100%)'
            }}
            className="pointer-events-none absolute inset-0"
          />

          {/* Layer 2: Giant White Bloom Sphere rising symmetrically from below & turning 360° */}
          <RisingBloomSphere />

          {/* Layer 3: Sculpted Logo Lockup floating cleanly in dark space ABOVE the white horizon */}
          <motion.div
            initial={{ y: -42 }}
            animate={{ y: -96 }}
            exit={{ y: -130, scale: 1.06, opacity: 0, transition: { duration: 0.46, ease: [0.22, 1, 0.36, 1] } }}
            transition={{ duration: 1.85, ease: [0.28, 0.06, 0.16, 1] }}
            className="relative z-10 flex flex-col items-center"
          >
            {/* Signature Norzify Double-Wave Emblem */}
            <motion.div
              initial={{ scale: 0.74, y: 18 }}
              animate={{ scale: 1, y: 0 }}
              transition={{ duration: 1.25, ease: [0.26, 0.06, 0.16, 1] }}
              className="relative w-20 h-20 sm:w-[90px] sm:h-[90px] flex items-center justify-center mb-6"
            >
              {/* Soft pure-white radial aura behind emblem */}
              <motion.div
                aria-hidden="true"
                initial={{ scale: 0.35, opacity: 0 }}
                animate={{ scale: [0.95, 1.14, 1.02], opacity: [0.42, 0.82, 0.62] }}
                transition={{ duration: 2.3, ease: [0.26, 0.06, 0.16, 1] }}
                style={{
                  background:
                    'radial-gradient(circle, rgba(255,255,255,0.44) 0%, rgba(255,255,255,0.12) 45%, transparent 72%)'
                }}
                className="absolute -inset-7 rounded-full blur-2xl pointer-events-none"
              />

              <svg viewBox="0 0 100 100" className="w-full h-full overflow-visible" fill="none">
                <defs>
                  <linearGradient id="norzi-logo-stroke" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#FFFFFF" />
                    <stop offset="55%" stopColor="#F4F7FF" />
                    <stop offset="100%" stopColor="#CDD8F0" />
                  </linearGradient>
                  <filter id="norzi-logo-glow" x="-40%" y="-40%" width="180%" height="180%">
                    <feGaussianBlur stdDeviation="2.5" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>

                {/* Crisp outer circular halo that sweeps 360° around the emblem */}
                <motion.circle
                  cx="50"
                  cy="50"
                  r="44"
                  pathLength={1}
                  strokeDasharray="1"
                  stroke="rgba(255,255,255,0.26)"
                  strokeWidth="1.2"
                  initial={{ strokeDashoffset: 1, rotate: -110 }}
                  animate={{ strokeDashoffset: 0, rotate: 0 }}
                  style={{ transformOrigin: '50px 50px' }}
                  transition={{ duration: 1.35, delay: 0.1, ease: [0.28, 0.06, 0.16, 1] }}
                />

                {/* Upper signature Norzify wave stroke */}
                <motion.path
                  d="M 22 41 C 32 29, 41 29, 50 41 C 59 53, 68 53, 78 41"
                  pathLength={1}
                  strokeDasharray="1"
                  stroke="url(#norzi-logo-stroke)"
                  strokeWidth="5.4"
                  strokeLinecap="round"
                  filter="url(#norzi-logo-glow)"
                  initial={{ strokeDashoffset: 1, opacity: 0.15 }}
                  animate={{ strokeDashoffset: 0, opacity: 1 }}
                  transition={{ duration: 1.05, delay: 0.16, ease: [0.32, 0.05, 0.18, 1] }}
                />

                {/* Lower signature Norzify wave stroke */}
                <motion.path
                  d="M 22 59 C 32 47, 41 47, 50 59 C 59 71, 68 71, 78 59"
                  pathLength={1}
                  strokeDasharray="1"
                  stroke="url(#norzi-logo-stroke)"
                  strokeWidth="5.4"
                  strokeLinecap="round"
                  filter="url(#norzi-logo-glow)"
                  initial={{ strokeDashoffset: 1, opacity: 0.15 }}
                  animate={{ strokeDashoffset: 0, opacity: 1 }}
                  transition={{ duration: 1.05, delay: 0.34, ease: [0.32, 0.05, 0.18, 1] }}
                />
              </svg>
            </motion.div>

            {/* Masked Kinetic Wordmark — outer drop-shadow (ZERO clipped boxes around letters!) */}
            <div
              style={{
                filter: 'drop-shadow(0 0 24px rgba(255,255,255,0.28)) drop-shadow(0 8px 28px rgba(0,0,0,0.68))'
              }}
              className="relative px-4"
            >
              <motion.div
                initial={{ letterSpacing: '0.34em' }}
                animate={{ letterSpacing: '0.18em' }}
                transition={{ duration: 1.35, delay: 0.36, ease: [0.26, 0.06, 0.16, 1] }}
                style={{ fontFamily: "'Druk Wide Bold', sans-serif" }}
                className="flex items-center justify-center text-4xl sm:text-[54px] font-bold uppercase text-white leading-none"
              >
                {BRAND_LETTERS.map((ch, idx) => (
                  <span key={idx} className="inline-block overflow-hidden py-1">
                    <motion.span
                      initial={{ y: '118%' }}
                      animate={{ y: '0%' }}
                      transition={{
                        duration: 0.92,
                        delay: 0.38 + idx * 0.058,
                        ease: [0.26, 0.06, 0.16, 1]
                      }}
                      className="inline-block"
                    >
                      {ch}
                    </motion.span>
                  </span>
                ))}
              </motion.div>
            </div>

            {/* Layer 4: Silky Luminous Hairline Progress Beam sitting cleanly above the white horizon */}
            <motion.div
              initial={{ opacity: 0, scaleX: 0.72 }}
              animate={{ opacity: 1, scaleX: 1 }}
              transition={{ duration: 0.65, delay: 0.25, ease: [0.26, 0.06, 0.16, 1] }}
              className="relative w-52 sm:w-64 h-[2px] rounded-full bg-white/[0.14] mt-8 overflow-visible"
            >
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 2.05, delay: 0.25, ease: [0.42, 0.04, 0.18, 1] }}
                style={{
                  transformOrigin: 'left center',
                  background:
                    'linear-gradient(90deg, rgba(255,255,255,0.20) 0%, rgba(255,255,255,0.92) 74%, #FFFFFF 100%)',
                  boxShadow: '0 0 14px rgba(255,255,255,0.78)'
                }}
                className="relative h-full w-full rounded-full"
              >
                <span
                  style={{
                    boxShadow: '0 0 12px 3px rgba(255,255,255,0.96), 0 0 24px 6px rgba(255,255,255,0.5)'
                  }}
                  className="absolute right-0 top-1/2 -translate-y-1/2 w-[5px] h-[5px] rounded-full bg-white"
                />
              </motion.div>
            </motion.div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
