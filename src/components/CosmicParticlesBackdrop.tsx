import React, { useEffect, useRef } from 'react';
import { usePlayerStore } from '../store/usePlayerStore';
import { isLightThemeId, isMinimalTheme } from '../utils/themeColors';

interface DustParticle {
  x: number;
  y: number;
  z: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
  twinklePhase: number;
  twinkleSpeed: number;
  isDust: boolean;
}

interface CosmicParticlesBackdropProps {
  starCount?: number;
  dustCount?: number;
  className?: string;
}

export const CosmicParticlesBackdrop: React.FC<CosmicParticlesBackdropProps> = ({
  starCount = 95,
  dustCount = 32,
  className = ''
}) => {
  const gameMode = usePlayerStore((s) => s.settings.gameMode);
  const cosmicDust = usePlayerStore((s) => s.settings.cosmicDust ?? true);
  const theme = usePlayerStore((s) => s.settings.theme);
  const isMinimal = isMinimalTheme(theme);
  const isLight = isLightThemeId(theme);
  const themeStateRef = useRef({ isMinimal, isLight });
  themeStateRef.current = { isMinimal, isLight };
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mouseRef = useRef({ x: 0, y: 0, tx: 0, ty: 0 });

  useEffect(() => {
    if (gameMode || !cosmicDust) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      // Soft glowing stars & dust look identical at DPR 1 while using 3x less canvas RAM
      const dpr = 1;
      width = parent.clientWidth;
      height = parent.clientHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    const particles: DustParticle[] = [];
    for (let i = 0; i < starCount; i++) {
      particles.push({
        x: Math.random(),
        y: Math.random(),
        z: 0.25 + Math.random() * 0.9,
        r: 0.6 + Math.random() * 1.4,
        vx: (Math.random() - 0.5) * 0.00004,
        vy: -0.00002 - Math.random() * 0.00005,
        alpha: 0.2 + Math.random() * 0.65,
        twinklePhase: Math.random() * Math.PI * 2,
        twinkleSpeed: 0.008 + Math.random() * 0.02,
        isDust: false
      });
    }
    for (let i = 0; i < dustCount; i++) {
      particles.push({
        x: Math.random(),
        y: Math.random(),
        z: 0.4 + Math.random() * 1.1,
        r: 1.8 + Math.random() * 3.8,
        vx: (Math.random() - 0.5) * 0.00008,
        vy: (Math.random() - 0.5) * 0.00006,
        alpha: 0.045 + Math.random() * 0.12,
        twinklePhase: Math.random() * Math.PI * 2,
        twinkleSpeed: 0.004 + Math.random() * 0.01,
        isDust: true
      });
    }

    const onMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      mouseRef.current.tx = ((e.clientX - rect.left) / rect.width - 0.5) * 22;
      mouseRef.current.ty = ((e.clientY - rect.top) / rect.height - 0.5) * 22;
    };
    window.addEventListener('mousemove', onMove, { passive: true });

    let t = 0;
    const render = () => {
      animId = 0;
      if (document.hidden) return;
      t += 1;
      mouseRef.current.x += (mouseRef.current.tx - mouseRef.current.x) * 0.05;
      mouseRef.current.y += (mouseRef.current.ty - mouseRef.current.y) * 0.05;

      ctx.clearRect(0, 0, width, height);

      const { isMinimal: curMinimal, isLight: curLight } = themeStateRef.current;
      if (!curMinimal) {
        const g1 = ctx.createRadialGradient(
          width * 0.18 + mouseRef.current.x * 1.4,
          height * 0.14 + mouseRef.current.y * 1.4,
          10,
          width * 0.18,
          height * 0.14,
          Math.max(width, height) * 0.55
        );
        g1.addColorStop(0, 'rgba(255, 255, 255, 0.04)');
        g1.addColorStop(0.5, 'rgba(148, 163, 184, 0.015)');
        g1.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g1;
        ctx.fillRect(0, 0, width, height);

        const g2 = ctx.createRadialGradient(
          width * 0.84 - mouseRef.current.x * 1.1,
          height * 0.78 - mouseRef.current.y * 1.1,
          10,
          width * 0.84,
          height * 0.78,
          Math.max(width, height) * 0.5
        );
        g2.addColorStop(0, 'rgba(226, 232, 240, 0.03)');
        g2.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g2;
        ctx.fillRect(0, 0, width, height);
      }

      const rgb = curLight ? '20,20,28' : '255,255,255';
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < -0.05) p.x = 1.05;
        if (p.x > 1.05) p.x = -0.05;
        if (p.y < -0.05) p.y = 1.05;
        if (p.y > 1.05) p.y = -0.05;

        const px = p.x * width + mouseRef.current.x * p.z;
        const py = p.y * height + mouseRef.current.y * p.z;
        const twinkle = 0.65 + 0.35 * Math.sin(t * p.twinkleSpeed + p.twinklePhase);
        const a = p.alpha * twinkle * (curLight ? 0.55 : 1);

        if (p.isDust) {
          const dg = ctx.createRadialGradient(px, py, 0, px, py, p.r * 2.8);
          dg.addColorStop(0, `rgba(${rgb},${a.toFixed(3)})`);
          dg.addColorStop(1, `rgba(${rgb},0)`);
          ctx.fillStyle = dg;
          ctx.beginPath();
          ctx.arc(px, py, p.r * 2.8, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(${rgb},${a.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(px, py, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      animId = requestAnimationFrame(render);
    };

    const onVis = () => {
      if (document.hidden) {
        if (animId) {
          cancelAnimationFrame(animId);
          animId = 0;
        }
      } else if (!animId) {
        resize();
        animId = requestAnimationFrame(render);
      }
    };
    const onWake = () => {
      if (!document.hidden && !animId) {
        resize();
        animId = requestAnimationFrame(render);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', onWake);
    window.addEventListener('norzify:wake-canvases', onWake);

    if (!document.hidden) animId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      window.removeEventListener('mousemove', onMove);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', onWake);
      window.removeEventListener('norzify:wake-canvases', onWake);
    };
  }, [gameMode, cosmicDust, starCount, dustCount]);

  if (gameMode || !cosmicDust) return null;

  return (
    <canvas
      ref={canvasRef}
      className={`absolute inset-0 w-full h-full pointer-events-none select-none z-0 ${className}`}
    />
  );
};
