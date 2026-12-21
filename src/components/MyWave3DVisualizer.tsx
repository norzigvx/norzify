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
  /** Ref to the My Wave panel container so pointer coordinates are tracked seamlessly even over child buttons */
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
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      width = parent.clientWidth;
      height = parent.clientHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    // Spring-damper cursor state (normalized -1..1, active 0..1)
    const ptr = {
      tx: 0,
      ty: 0,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      activeTarget: 0,
      active: 0,
      rippleEnergy: 0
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
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      const moveDelta = Math.hypot(nx - ptr.tx, ny - ptr.ty);
      ptr.tx = nx;
      ptr.ty = ny;
      ptr.activeTarget = 1;
      ptr.rippleEnergy = Math.min(1.4, ptr.rippleEnergy + moveDelta * 2.4);
    };

    const onPointerLeave = () => {
      ptr.activeTarget = 0;
      ptr.tx = 0;
      ptr.ty = 0;
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave, { passive: true });

    let time = 0;
    let smoothBass = 0;
    let smoothMid = 0;
    let smoothHigh = 0;
    let smoothR = 210;
    let smoothG = 214;
    let smoothB = 224;

    const RIBBONS = 15;
    const SEGMENTS = 56;

    const render = () => {
      if (document.hidden) {
        rafId = requestAnimationFrame(render);
        return;
      }

      const st = stateRef.current;
      const isMinimal = isMinimalTheme(st.theme);
      const noBloom = isNoBloomTheme(st.theme);
      const isLight = isLightThemeId(st.theme);

      // Resolve target RGB for the current theme
      let targetRgb: [number, number, number];
      if (isMinimal) {
        const pal = getMinimalPalette(st.theme);
        targetRgb = parseRgb(pal.btnBg);
      } else if (isCoverDrivenTheme(st.theme)) {
        targetRgb = parseRgb(st.coverBloomColor || '#FFFFFF');
      } else {
        targetRgb = parseRgb(getThemeBloomColor(st.theme, st.customTheme) || '#FFFFFF');
      }

      // Silky color interpolation on track/theme transitions
      smoothR += (targetRgb[0] - smoothR) * 0.045;
      smoothG += (targetRgb[1] - smoothG) * 0.045;
      smoothB += (targetRgb[2] - smoothB) * 0.045;

      // Audio frequency analysis
      const freq = audioEngine.getFrequencyData();
      let bassSum = 0;
      for (let i = 0; i < 8; i++) bassSum += freq[i] || 0;
      let midSum = 0;
      for (let i = 8; i < 28; i++) midSum += freq[i] || 0;
      let highSum = 0;
      for (let i = 28; i < 48; i++) highSum += freq[i] || 0;

      const rawBass = st.isPlaying ? Math.min(1, bassSum / (8 * 190)) : 0;
      const rawMid = st.isPlaying ? Math.min(1, midSum / (20 * 165)) : 0;
      const rawHigh = st.isPlaying ? Math.min(1, highSum / (20 * 145)) : 0;

      smoothBass += (rawBass - smoothBass) * (rawBass > smoothBass ? 0.24 : 0.06);
      smoothMid += (rawMid - smoothMid) * 0.12;
      smoothHigh += (rawHigh - smoothHigh) * 0.14;

      // Spring-damper cursor physics
      const stiffness = 0.065;
      const damping = 0.80;
      ptr.vx = (ptr.vx + (ptr.tx - ptr.x) * stiffness) * damping;
      ptr.vy = (ptr.vy + (ptr.ty - ptr.y) * stiffness) * damping;
      ptr.x += ptr.vx;
      ptr.y += ptr.vy;
      ptr.active += (ptr.activeTarget - ptr.active) * 0.075;
      ptr.rippleEnergy *= 0.945;

      const intensity = Math.max(0.4, Math.min(2.0, st.beatIntensity));
      time += 0.011 + smoothBass * 0.018 * intensity + ptr.rippleEnergy * 0.008;

      ctx.clearRect(0, 0, width, height);
      if (width < 40 || height < 40) {
        rafId = requestAnimationFrame(render);
        return;
      }

      const r = Math.round(smoothR);
      const g = Math.round(smoothG);
      const b = Math.round(smoothB);

      // 3D camera parameters (tilts smoothly toward cursor in 3D space)
      const camYaw = ptr.x * 0.16 * ptr.active;
      const camPitch = 0.34 + ptr.y * 0.10 * ptr.active;
      const cosYaw = Math.cos(camYaw);
      const sinYaw = Math.sin(camYaw);
      const cosPitch = Math.cos(camPitch);
      const sinPitch = Math.sin(camPitch);

      const fov = Math.max(width, height) * 0.92;
      const centerX = width * 0.5;
      const horizonY = height * 0.54;
      const waveAmp = (22 + smoothBass * 46 * intensity + smoothMid * 18 * intensity) * (height / 540);
      const bloomScale = Math.max(0.4, Math.min(1.8, st.waveBloomMult));

      // Draw ribbons back-to-front for natural 3D depth sorting
      for (let row = RIBBONS - 1; row >= 0; row--) {
        const depthNorm = row / (RIBBONS - 1); // 0 = nearest front, 1 = farthest back
        const zWorld = 1.25 + depthNorm * 3.1; // depth into screen
        const rowPhase = row * 0.42;

        // Cursor target depth in world space
        const cursorZNorm = (ptr.y + 1) * 0.5; // 0..1
        const dzCursor = depthNorm - cursorZNorm;

        const ptsX = new Float32Array(SEGMENTS + 1);
        const ptsY = new Float32Array(SEGMENTS + 1);

        for (let col = 0; col <= SEGMENTS; col++) {
          const u = col / SEGMENTS; // 0..1
          const xNorm = u * 2 - 1; // -1..1
          const xWorld = xNorm * 3.4;

          // Multi-harmonic travelling 3D wave surface
          const primaryWave = Math.sin(xNorm * 3.4 - time * 1.35 + rowPhase);
          const secondaryWave = Math.cos(xNorm * 6.2 + time * 0.95 - rowPhase * 1.4) * 0.42;
          const harmonicCrest =
            Math.sin(xNorm * 11.5 - time * 2.1 + rowPhase * 0.7) * (0.14 + smoothHigh * 0.35);

          // Frequency-band envelope along X (stronger in center/mid-sides, smooth taper at extreme edges)
          const edgeFade = Math.sin(u * Math.PI);
          const binIdx = Math.min(44, Math.floor(Math.abs(xNorm) * 28));
          const localFreq = st.isPlaying ? ((freq[binIdx] || 0) / 255) * 0.75 * intensity : 0;

          // Cursor 3D gravitational lift + concentric kinetic ripple
          const dxCursor = xNorm - ptr.x;
          const distSq = dxCursor * dxCursor * 1.4 + dzCursor * dzCursor * 2.8;
          const cursorLift =
            ptr.active *
            Math.exp(-distSq * 3.6) *
            (0.85 + ptr.rippleEnergy * 0.55) *
            Math.cos(Math.sqrt(distSq) * 8.5 - time * 3.2);

          const yRaw =
            (primaryWave + secondaryWave + harmonicCrest) * 0.36 * (0.45 + edgeFade * 0.55) +
            localFreq * 0.45 * edgeFade +
            cursorLift * 0.55;

          const yWorld = (yRaw * waveAmp) / 145 + (depthNorm - 0.5) * 0.28;

          // Rotate in 3D camera space (yaw around Y, pitch around X)
          const rx = xWorld * cosYaw - (zWorld - 2.6) * sinYaw;
          const rz1 = xWorld * sinYaw + (zWorld - 2.6) * cosYaw + 2.6;
          const ry = yWorld * cosPitch - (rz1 - 2.6) * sinPitch;
          const rz = Math.max(0.55, yWorld * sinPitch + (rz1 - 2.6) * cosPitch + 2.6);

          const persp = fov / (rz * 2.15);
          ptsX[col] = centerX + rx * persp;
          ptsY[col] = horizonY - ry * persp;
        }

        const nearness = 1 - depthNorm; // 1 = front, 0 = far
        const baseAlpha = isMinimal
          ? isLight
            ? 0.08 + nearness * 0.24
            : 0.08 + nearness * 0.30
          : isLight
            ? 0.12 + nearness * 0.34
            : 0.10 + nearness * 0.44;

        ctx.beginPath();
        ctx.moveTo(ptsX[0], ptsY[0]);
        for (let col = 1; col < SEGMENTS; col++) {
          const xc = (ptsX[col] + ptsX[col + 1]) * 0.5;
          const yc = (ptsY[col] + ptsY[col + 1]) * 0.5;
          ctx.quadraticCurveTo(ptsX[col], ptsY[col], xc, yc);
        }
        ctx.lineTo(ptsX[SEGMENTS], ptsY[SEGMENTS]);

        // Subtle silk ribbon fill ONLY on bloom themes (zero gradients on Minimal themes!)
        if (!noBloom && row % 2 === 0 && nearness > 0.25) {
          ctx.save();
          ctx.lineTo(ptsX[SEGMENTS], height);
          ctx.lineTo(ptsX[0], height);
          ctx.closePath();
          const fillGrad = ctx.createLinearGradient(0, horizonY - 90, 0, height);
          fillGrad.addColorStop(
            0,
            `rgba(${r}, ${g}, ${b}, ${(nearness * (isLight ? 0.055 : 0.085) * bloomScale).toFixed(3)})`
          );
          fillGrad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
          ctx.fillStyle = fillGrad;
          ctx.fill();
          ctx.restore();

          // Re-trace clean top stroke
          ctx.beginPath();
          ctx.moveTo(ptsX[0], ptsY[0]);
          for (let col = 1; col < SEGMENTS; col++) {
            const xc = (ptsX[col] + ptsX[col + 1]) * 0.5;
            const yc = (ptsY[col] + ptsY[col + 1]) * 0.5;
            ctx.quadraticCurveTo(ptsX[col], ptsY[col], xc, yc);
          }
          ctx.lineTo(ptsX[SEGMENTS], ptsY[SEGMENTS]);
        }

        ctx.save();
        if (!noBloom && nearness > 0.35) {
          ctx.shadowColor = `rgba(${r}, ${g}, ${b}, ${(0.55 * nearness).toFixed(3)})`;
          ctx.shadowBlur = (10 + nearness * 14) * bloomScale;
        } else {
          ctx.shadowBlur = 0;
        }
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${Math.min(0.88, baseAlpha).toFixed(3)})`;
        ctx.lineWidth = 0.85 + nearness * (noBloom ? 1.05 : 1.45);
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.restore();
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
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
