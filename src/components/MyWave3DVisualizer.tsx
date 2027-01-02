import React, { useEffect, useRef } from 'react';
import { audioEngine, usePlayerStore } from '../store/usePlayerStore';
import {
  getMinimalPalette,
  getThemeBloomColor,
  isCoverDrivenTheme,
  isLightThemeId,
  isMinimalTheme,
  isNoBloomTheme
} from '../utils/themeColors';

interface MyWave3DVisualizerProps {
  containerRef: React.RefObject<HTMLDivElement | null>;
}

function parseRgb(color: string | null | undefined): [number, number, number] {
  const c = (color || '').trim();
  const rgbMatch = c.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgbMatch) {
    return [parseInt(rgbMatch[1], 10), parseInt(rgbMatch[2], 10), parseInt(rgbMatch[3], 10)];
  }
  const hex = c.replace('#', '');
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    return [
      parseInt(hex.slice(0, 2), 16),
      parseInt(hex.slice(2, 4), 16),
      parseInt(hex.slice(4, 6), 16)
    ];
  }
  return [220, 224, 240];
}

export const MyWave3DVisualizer: React.FC<MyWave3DVisualizerProps> = ({ containerRef }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const theme = usePlayerStore((s) => s.settings.theme);
  const customTheme = usePlayerStore((s) => s.settings.customTheme);
  const gameMode = usePlayerStore((s) => s.settings.gameMode);
  const beatIntensity = usePlayerStore((s) => s.settings.waveBeatIntensity ?? 1.2);
  const waveBloomMult = usePlayerStore((s) => s.settings.waveBloomIntensity ?? 1.1);
  const coverBloomColor = usePlayerStore((s) => s.coverBloomColor);
  const isPlaying = usePlayerStore((s) => s.isPlaying);

  const stateRef = useRef({
    theme,
    customTheme,
    beatIntensity,
    waveBloomMult,
    coverBloomColor,
    isPlaying
  });
  stateRef.current = {
    theme,
    customTheme,
    beatIntensity,
    waveBloomMult,
    coverBloomColor,
    isPlaying
  };

  useEffect(() => {
    if (gameMode) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = parent.clientWidth;
      height = parent.clientHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    // Critically-damped smooth pointer state (no jitter, pure silk follow)
    const ptr = {
      tx: 0,
      ty: 0,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      activeTarget: 0,
      active: 0
    };

    const onPointerMove = (e: PointerEvent) => {
      const host = containerRef.current || canvas.parentElement;
      if (!host) return;
      const rect = host.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const inside =
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom;
      if (!inside) {
        ptr.activeTarget = 0;
        return;
      }
      ptr.tx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ptr.ty = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      ptr.activeTarget = 1;
    };

    const onPointerLeave = () => {
      ptr.activeTarget = 0;
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave, { passive: true });

    // Clean, spacious 5-ribbon 3D wave — zero GC allocations per frame
    const RIBBONS = 5;
    const SEGMENTS = 44;
    const ptsX = new Float32Array(SEGMENTS + 1);
    const ptsY = new Float32Array(SEGMENTS + 1);

    let lastNow = performance.now();
    let time = 0;
    let playBlend = stateRef.current.isPlaying ? 1 : 0;
    let smoothBass = 0;
    let smoothMid = 0;
    let smoothR = 205;
    let smoothG = 210;
    let smoothB = 220;

    const render = (now: number) => {
      if (document.hidden) {
        rafId = 0;
        lastNow = now;
        return;
      }
      rafId = requestAnimationFrame(render);
      if (width < 40 || height < 40) {
        lastNow = now;
        return;
      }

      // Clamped delta-time (seconds) for locked, stutter-free 60fps physics
      const dt = Math.min(0.033, Math.max(0.004, (now - lastNow) * 0.001));
      lastNow = now;

      const st = stateRef.current;
      const isMinimal = isMinimalTheme(st.theme);
      const noBloom = isNoBloomTheme(st.theme);
      const isLight = isLightThemeId(st.theme);

      // Resolve theme-accurate target color
      let targetRgb: [number, number, number];
      if (isMinimal) {
        targetRgb = parseRgb(getMinimalPalette(st.theme).btnBg);
      } else if (isCoverDrivenTheme(st.theme)) {
        targetRgb = parseRgb(st.coverBloomColor || '#FFFFFF');
      } else {
        targetRgb = parseRgb(getThemeBloomColor(st.theme, st.customTheme) || '#FFFFFF');
      }

      // Smooth exponential color crossfade
      const colorLerp = 1 - Math.exp(-dt * 2.8);
      smoothR += (targetRgb[0] - smoothR) * colorLerp;
      smoothG += (targetRgb[1] - smoothG) * colorLerp;
      smoothB += (targetRgb[2] - smoothB) * colorLerp;

      // Smooth play/pause transition (выкл <-> вкл) over ~1.1s
      const targetPlay = st.isPlaying ? 1 : 0;
      playBlend += (targetPlay - playBlend) * (1 - Math.exp(-dt * 2.6));

      // Audio reactivity (heavily smoothed so it glides instead of jittering)
      const freq = audioEngine.getFrequencyData();
      let bassSum = 0;
      for (let i = 0; i < 8; i++) bassSum += freq[i] || 0;
      let midSum = 0;
      for (let i = 8; i < 24; i++) midSum += freq[i] || 0;

      const rawBass = playBlend > 0.01 ? Math.min(1, bassSum / (8 * 210)) * playBlend : 0;
      const rawMid = playBlend > 0.01 ? Math.min(1, midSum / (16 * 185)) * playBlend : 0;

      const bassRate = rawBass > smoothBass ? 7.5 : 3.2;
      smoothBass += (rawBass - smoothBass) * (1 - Math.exp(-dt * bassRate));
      smoothMid += (rawMid - smoothMid) * (1 - Math.exp(-dt * 4.5));

      // Critically-damped smooth pointer physics (gentle, organic water follow)
      const activeRate = ptr.activeTarget > ptr.active ? 4.2 : 2.2;
      ptr.active += (ptr.activeTarget - ptr.active) * (1 - Math.exp(-dt * activeRate));
      const targetX = ptr.activeTarget > 0 ? ptr.tx : 0;
      const targetY = ptr.activeTarget > 0 ? ptr.ty : 0;
      const stiffness = 24;
      const damping = 9.8;
      const ax = (targetX - ptr.x) * stiffness - ptr.vx * damping;
      const ay = (targetY - ptr.y) * stiffness - ptr.vy * damping;
      ptr.vx += ax * dt;
      ptr.vy += ay * dt;
      ptr.x += ptr.vx * dt;
      ptr.y += ptr.vy * dt;

      // Calm, fluid wave speed (slow idle tide -> gentle active flow)
      const intensity = Math.max(0.5, Math.min(1.6, st.beatIntensity));
      time += dt * (0.36 + playBlend * 0.28 + smoothBass * 0.26 * intensity);

      ctx.clearRect(0, 0, width, height);

      const r = Math.round(smoothR);
      const g = Math.round(smoothG);
      const b = Math.round(smoothB);

      // Gentle 3D perspective camera tilt toward cursor
      const camYaw = ptr.x * 0.11 * ptr.active;
      const camPitch = 0.26 + ptr.y * 0.065 * ptr.active;
      const cosYaw = Math.cos(camYaw);
      const sinYaw = Math.sin(camYaw);
      const cosPitch = Math.cos(camPitch);
      const sinPitch = Math.sin(camPitch);

      const fov = Math.max(width, height) * 0.96;
      const centerX = width * 0.5;
      const horizonY = height * 0.53;
      // Smooth amplitude scaling between paused (calm) and playing (alive)
      const idleAmp = 0.42 + playBlend * 0.58;
      const waveAmp =
        (24 * idleAmp + smoothBass * 34 * intensity + smoothMid * 12 * intensity) * (height / 540);
      const bloomGain = Math.max(0.35, Math.min(1.25, st.waveBloomMult * 0.72));

      // Draw 5 sculpted 3D silk ribbons back-to-front (NO ctx.shadowBlur -> 100% locked 60fps!)
      for (let row = RIBBONS - 1; row >= 0; row--) {
        const depthNorm = row / (RIBBONS - 1); // 0 = front, 1 = back
        const nearness = 1 - depthNorm;
        const zWorld = 1.45 + depthNorm * 2.5;
        const rowPhase = row * 0.92;
        const cursorZNorm = (ptr.y + 1) * 0.5;
        const dzCursor = depthNorm - cursorZNorm;

        for (let col = 0; col <= SEGMENTS; col++) {
          const u = col / SEGMENTS;
          const xNorm = u * 2 - 1;
          const xWorld = xNorm * 3.35;

          // Smooth, wide, flowing harmonic curves (zero harsh jitter)
          const w1 = Math.sin(xNorm * 2.5 - time * 1.1 + rowPhase);
          const w2 = Math.cos(xNorm * 4.2 + time * 0.68 - rowPhase * 0.85) * 0.36;
          const edgeFade = Math.sin(u * Math.PI);

          // Velvety Gaussian magnetic swell under cursor (no jagged oscillation)
          const dxCursor = xNorm - ptr.x;
          const distSq = dxCursor * dxCursor * 1.35 + dzCursor * dzCursor * 2.4;
          const cursorSwell = ptr.active * Math.exp(-distSq * 2.6) * (0.62 - ptr.y * 0.18);

          const yRaw =
            (w1 + w2) * 0.42 * (0.35 + edgeFade * 0.65) +
            cursorSwell * 0.68 * (0.4 + edgeFade * 0.6);

          const yWorld = (yRaw * waveAmp) / 145 + (depthNorm - 0.5) * 0.24;

          // 3D perspective projection
          const dz = zWorld - 2.6;
          const rx = xWorld * cosYaw - dz * sinYaw;
          const rz1 = xWorld * sinYaw + dz * cosYaw + 2.6;
          const ry = yWorld * cosPitch - (rz1 - 2.6) * sinPitch;
          const rz = Math.max(0.65, yWorld * sinPitch + (rz1 - 2.6) * cosPitch + 2.6);

          const persp = fov / (rz * 2.15);
          ptsX[col] = centerX + rx * persp;
          ptsY[col] = horizonY - ry * persp;
        }

        // Build smooth quadratic path once
        const traceWave = () => {
          ctx.beginPath();
          ctx.moveTo(ptsX[0], ptsY[0]);
          for (let col = 1; col < SEGMENTS; col++) {
            const xc = (ptsX[col] + ptsX[col + 1]) * 0.5;
            const yc = (ptsY[col] + ptsY[col + 1]) * 0.5;
            ctx.quadraticCurveTo(ptsX[col], ptsY[col], xc, yc);
          }
          ctx.lineTo(ptsX[SEGMENTS], ptsY[SEGMENTS]);
        };

        // Soft silk veil fill ONLY on bloom themes (restrained, subtle opacity)
        if (!noBloom && nearness > 0.2) {
          traceWave();
          ctx.lineTo(ptsX[SEGMENTS], height);
          ctx.lineTo(ptsX[0], height);
          ctx.closePath();
          const fillAlpha = (isLight ? 0.035 : 0.052) * nearness * bloomGain * (0.65 + playBlend * 0.35);
          const fillGrad = ctx.createLinearGradient(0, horizonY - 80, 0, height);
          fillGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${fillAlpha.toFixed(3)})`);
          fillGrad.addColorStop(0.75, `rgba(${r}, ${g}, ${b}, 0)`);
          ctx.fillStyle = fillGrad;
          ctx.fill();
        }

        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // GPU-fast 2-pass restrained bloom (ZERO ctx.shadowBlur!) ONLY on bloom themes
        if (!noBloom) {
          const haloAlpha = (isLight ? 0.05 : 0.085) * nearness * bloomGain * (0.65 + playBlend * 0.35);
          traceWave();
          ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${haloAlpha.toFixed(3)})`;
          ctx.lineWidth = 5.5 + nearness * 4.5;
          ctx.stroke();
        }

        // Crisp core 3D contour stroke
        const coreAlpha = isMinimal
          ? (isLight ? 0.10 + nearness * 0.24 : 0.10 + nearness * 0.28) * (0.75 + playBlend * 0.25)
          : (isLight ? 0.14 + nearness * 0.32 : 0.14 + nearness * 0.38) * (0.7 + playBlend * 0.3);

        traceWave();
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${Math.min(0.68, coreAlpha).toFixed(3)})`;
        ctx.lineWidth = 1.0 + nearness * 0.9;
        ctx.stroke();
      }
    };

    const onVis = () => {
      if (document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!rafId) {
        resize();
        rafId = requestAnimationFrame(render);
      }
    };
    const onWake = () => {
      if (!document.hidden && !rafId) {
        resize();
        rafId = requestAnimationFrame(render);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', onWake);
    window.addEventListener('norzify:wake-canvases', onWake);

    if (!document.hidden) rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', onWake);
      window.removeEventListener('norzify:wake-canvases', onWake);
    };
  }, [gameMode, containerRef]);

  if (gameMode) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none select-none z-[3]"
    />
  );
};
