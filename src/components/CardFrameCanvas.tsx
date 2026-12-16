import React, { useEffect, useRef } from 'react';
import type { CardFrameId } from './ProfileFrames';
import { DELUXE_CARD_FRAME_IDS, renderDeluxeCardFrame } from './CardFrameDeluxe';
import { usePlayerStore } from '../store/usePlayerStore';

const ANIMATED_CARD_IDS = new Set<string>([
  'angel-wings-white',
  'angel-wings-noir',
  'eclipse-horizon',
  'liquid-symbiote',
  'astral-celestial',
  'white-roses-drift',
  'archive-eyes',
  'silver-serpent',
  'chrome-tribal',
  'ember-veil',
  ...DELUXE_CARD_FRAME_IDS
]);

export const CANVAS_CARD_FRAME_IDS = new Set<string>([
  // 10 Animated
  'angel-wings-white',
  'angel-wings-noir',
  'eclipse-horizon',
  'liquid-symbiote',
  'astral-celestial',
  'white-roses-drift',
  'archive-eyes',
  'silver-serpent',
  'chrome-tribal',
  'ember-veil',
  // 10 Static
  'angel-silk',
  'noir-lace-doll',
  'barbed-archive',
  'cathedral-noir',
  'ivory-roses-frame',
  'oxblood-velvet',
  'silver-chains-card',
  'frost-halo-white',
  'ink-calligraphy',
  'obsidian-crown',
  // 20 New Volumetric Discord-Style Deluxe Card Frames
  ...DELUXE_CARD_FRAME_IDS
]);

function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

interface FeatherPalette {
  base: string;
  mid: string;
  tip: string;
  rim: string;
  stroke: string;
  barb: string;
  shaft: string;
  shadow: string;
}

const WHITE_FEATHER: FeatherPalette = {
  base: '#cbd5e1',
  mid: '#f1f5f9',
  tip: '#ffffff',
  rim: '#ffffff',
  stroke: 'rgba(148,163,184,0.55)',
  barb: 'rgba(203,213,225,0.52)',
  shaft: '#ffffff',
  shadow: 'rgba(255,255,255,0.55)'
};

const NOIR_FEATHER: FeatherPalette = {
  base: '#070709',
  mid: '#1f1f24',
  tip: '#52525b',
  rim: '#f4f4f5',
  stroke: 'rgba(228,228,231,0.45)',
  barb: 'rgba(161,161,170,0.34)',
  shaft: '#e4e4e7',
  shadow: 'rgba(0,0,0,0.9)'
};

interface RosePalette {
  deep: string;
  mid: string;
  light: string;
  rim: string;
  edge: string;
  leafDark: string;
  leafLight: string;
  ink: string;
}

const WHITE_ROSE: RosePalette = {
  deep: '#475569',
  mid: '#cbd5e1',
  light: '#f1f5f9',
  rim: '#ffffff',
  edge: 'rgba(51,65,85,0.5)',
  leafDark: '#1e293b',
  leafLight: '#64748b',
  ink: '#0f172a'
};

const SEPIA_ROSE: RosePalette = {
  deep: '#451a03',
  mid: '#a89078',
  light: '#e7dcc8',
  rim: '#faf5eb',
  edge: 'rgba(69,26,3,0.48)',
  leafDark: '#292524',
  leafLight: '#78716c',
  ink: '#1c1917'
};

const WINE_ROSE: RosePalette = {
  deep: '#3b0714',
  mid: '#881337',
  light: '#be123c',
  rim: '#fda4af',
  edge: '#1c0a10',
  leafDark: '#18181b',
  leafLight: '#3f3f46',
  ink: '#09090b'
};

// ==================== HIGH-CRAFT DRAWING PRIMITIVES ====================

function drawStarGlint(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color = '#ffffff', alpha = 1) {
  if (r <= 0.4 || alpha <= 0.02) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  ctx.shadowColor = color;
  ctx.shadowBlur = r * 1.4;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(0, 0, r * 0.68, 0);
  ctx.quadraticCurveTo(0, 0, 0, r);
  ctx.quadraticCurveTo(0, 0, -r * 0.68, 0);
  ctx.quadraticCurveTo(0, 0, 0, -r);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFeather(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  wid: number,
  angle: number,
  pal: FeatherPalette
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  const g = ctx.createLinearGradient(0, 0, len, 0);
  g.addColorStop(0, pal.base);
  g.addColorStop(0.5, pal.mid);
  g.addColorStop(0.86, pal.tip);
  g.addColorStop(1, pal.rim);

  ctx.shadowColor = pal.shadow;
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 1.5;

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * 0.28, -wid * 0.85, len * 0.72, -wid * 0.72, len, -wid * 0.06);
  ctx.bezierCurveTo(len * 0.78, wid * 0.65, len * 0.28, wid * 0.72, 0, 0);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = pal.stroke;
  ctx.lineWidth = 0.85;
  ctx.stroke();

  // Individual feather barbs
  ctx.strokeStyle = pal.barb;
  ctx.lineWidth = 0.6;
  const steps = Math.max(6, Math.floor(len / 6.5));
  for (let i = 2; i < steps; i++) {
    const f = i / steps;
    const px = len * f;
    const hw = Math.sin(f * Math.PI) * wid * 0.5;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px + 3, -hw);
    ctx.moveTo(px, 0);
    ctx.lineTo(px + 3, hw * 0.86);
    ctx.stroke();
  }

  // Central shaft
  ctx.strokeStyle = pal.shaft;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.5, -wid * 0.05, len * 0.94, -wid * 0.02);
  ctx.stroke();
  ctx.restore();
}

// Animated unfurling/flapping multi-tier angel or noir wing!
function drawAnimatedWing(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  side: 1 | -1,
  scale: number,
  pal: FeatherPalette,
  tSec: number
) {
  // Smooth hypnotic 6.2s breathing / unfurling loop
  const phase = (tSec * (Math.PI * 2)) / 6.2;
  const openAmt = 0.5 + 0.5 * Math.sin(phase); // 0 -> folded slightly, 1 -> majestically spread!

  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(side * scale, scale);
  // Entire wing subtly lifts & rotates open
  ctx.rotate(-0.14 - openAmt * 0.24);

  // Tier 1: Long primary flight feathers (each feather fans open with trailing phase wave!)
  for (let i = 0; i < 10; i++) {
    const f = i / 9;
    const wave = Math.sin(phase - f * 0.65);
    const fan = 0.5 + 0.5 * wave;
    const angle = -1.08 + f * (0.85 + fan * 0.36);
    const len = (62 + Math.sin(f * Math.PI * 0.82 + 0.3) * 42) * (0.93 + fan * 0.12);
    const wid = 11.5 + (1 - f) * 4;
    drawFeather(ctx, 4 + f * 12, -2 + f * 6, len, wid, angle, pal);
  }
  // Tier 2: Secondary coverts
  for (let i = 0; i < 8; i++) {
    const f = i / 7;
    const wave = Math.sin(phase - f * 0.45 - 0.3);
    const fan = 0.5 + 0.5 * wave;
    const angle = -0.95 + f * (0.78 + fan * 0.3);
    const len = (40 + Math.sin(f * Math.PI * 0.88 + 0.2) * 24) * (0.94 + fan * 0.1);
    const wid = 9.5 + (1 - f) * 3;
    drawFeather(ctx, 2 + f * 9, -1 + f * 4, len, wid, angle, pal);
  }
  // Tier 3: Soft shoulder plumes
  for (let i = 0; i < 6; i++) {
    const f = i / 5;
    const angle = -0.82 + f * (0.75 + openAmt * 0.22);
    const len = 24 + Math.sin(f * Math.PI) * 12;
    drawFeather(ctx, f * 6, f * 3, len, 7.5, angle, pal);
  }

  ctx.restore();
}

function drawVintageRose(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  pal: RosePalette,
  seed: number,
  sway = 0
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(sway);

  // Shaded leaves
  for (let l = 0; l < 4; l++) {
    const la = hash(seed + l * 7) * Math.PI * 2;
    ctx.save();
    ctx.rotate(la);
    const lg = ctx.createLinearGradient(0, 0, radius * 1.55, 0);
    lg.addColorStop(0, pal.leafDark);
    lg.addColorStop(1, pal.leafLight);
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(radius * 0.45, 0);
    ctx.quadraticCurveTo(radius * 1.08, -radius * 0.4, radius * 1.58, 0);
    ctx.quadraticCurveTo(radius * 1.08, radius * 0.4, radius * 0.45, 0);
    ctx.fill();
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 0.75;
    ctx.stroke();
    ctx.restore();
  }

  ctx.shadowColor = 'rgba(0,0,0,0.62)';
  ctx.shadowBlur = 8;

  const rings = [
    { count: 7, r: radius * 0.7, pw: radius * 0.5, ph: radius * 0.38 },
    { count: 6, r: radius * 0.44, pw: radius * 0.38, ph: radius * 0.28 },
    { count: 5, r: radius * 0.24, pw: radius * 0.26, ph: radius * 0.2 },
    { count: 3, r: radius * 0.1, pw: radius * 0.16, ph: radius * 0.13 }
  ];

  rings.forEach((ring, rIdx) => {
    for (let i = 0; i < ring.count; i++) {
      const a = (i / ring.count) * Math.PI * 2 + rIdx * 0.65 + (hash(seed + rIdx * 13 + i) - 0.5) * 0.25;
      ctx.save();
      ctx.rotate(a);
      ctx.translate(ring.r, 0);
      const g = ctx.createRadialGradient(-ring.pw * 0.35, 0, 0.8, 0, 0, ring.pw * 1.15);
      g.addColorStop(0, pal.deep);
      g.addColorStop(0.52, pal.mid);
      g.addColorStop(0.88, pal.light);
      g.addColorStop(1, pal.rim);
      ctx.beginPath();
      ctx.ellipse(0, 0, ring.ph, ring.pw, 0, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = pal.edge;
      ctx.lineWidth = 0.75;
      ctx.stroke();
      ctx.restore();
    }
  });

  ctx.fillStyle = pal.deep;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.11, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = pal.rim;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.08, 0.2, Math.PI * 1.65);
  ctx.stroke();
  ctx.restore();
}

// Animated blinking + glancing monochrome archive eye!
function drawLiveArchiveEye(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rot: number,
  tSec: number,
  seed: number
) {
  // Natural staggered blink cycle (each eye blinks once every ~5.5-8.5s)
  const period = 5.5 + hash(seed) * 3.2;
  const localT = (tSec + hash(seed + 9) * period) % period;
  let openness = 1;
  if (localT < 0.26) {
    // Smooth close -> open blink curve
    openness = Math.abs(Math.cos((localT / 0.26) * Math.PI));
    openness = Math.max(0.05, openness);
  }
  const curRy = ry * openness;
  // Subtle eerie gaze drift left/right
  const gazeX = Math.sin(tSec * 0.65 + seed * 1.7) * rx * 0.22;
  const gazeY = Math.cos(tSec * 0.45 + seed * 2.3) * ry * 0.1;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);

  // Soft dark shadow socket
  const aura = ctx.createRadialGradient(0, 0, rx * 0.2, 0, 0, rx * 1.35);
  aura.addColorStop(0, 'rgba(5,5,8,0.92)');
  aura.addColorStop(0.65, 'rgba(5,5,8,0.55)');
  aura.addColorStop(1, 'rgba(5,5,8,0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 1.35, ry * 1.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Sclera clipped inside eyelids
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-rx, 0);
  ctx.quadraticCurveTo(0, -curRy * 1.18, rx, 0);
  ctx.quadraticCurveTo(0, curRy * 1.18, -rx, 0);
  ctx.closePath();

  const sg = ctx.createRadialGradient(0, -curRy * 0.1, rx * 0.08, 0, 0, rx);
  sg.addColorStop(0, '#ffffff');
  sg.addColorStop(0.68, '#d4d4d8');
  sg.addColorStop(1, '#52525b');
  ctx.fillStyle = sg;
  ctx.fill();
  ctx.clip();

  // Moving iris + pupil
  const ir = ry * 0.72;
  const ig = ctx.createRadialGradient(gazeX, gazeY, ir * 0.15, gazeX, gazeY, ir);
  ig.addColorStop(0, '#09090b');
  ig.addColorStop(0.55, '#27272a');
  ig.addColorStop(0.82, '#a1a1aa');
  ig.addColorStop(1, '#09090b');
  ctx.fillStyle = ig;
  ctx.beginPath();
  ctx.arc(gazeX, gazeY, ir, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#040406';
  ctx.beginPath();
  ctx.arc(gazeX, gazeY, ir * 0.44, 0, Math.PI * 2);
  ctx.fill();

  // Crisp glossy catchlights
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(gazeX - ir * 0.28, gazeY - ir * 0.25, ir * 0.18, ir * 0.11, -0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(gazeX + ir * 0.22, gazeY + ir * 0.2, ir * 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Crisp inked eyelid outlines
  ctx.strokeStyle = '#040406';
  ctx.lineWidth = Math.max(1.5, ry * 0.14);
  ctx.beginPath();
  ctx.moveTo(-rx, 0);
  ctx.quadraticCurveTo(0, -curRy * 1.18, rx, 0);
  ctx.quadraticCurveTo(0, curRy * 1.18, -rx, 0);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(244,244,245,0.6)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-rx * 0.82, -curRy * 0.14);
  ctx.quadraticCurveTo(0, -curRy * 1.38, rx * 0.82, -curRy * 0.14);
  ctx.stroke();

  ctx.restore();
}

// Smooth volumetric drifting smoke/fire cloud ribbon (continuous layered fog, zero individual dots!)
function drawSoftSmokeBand(
  ctx: CanvasRenderingContext2D,
  x0: number,
  x1: number,
  yBase: number,
  puffRadius: number,
  count: number,
  colors: { inner: string; mid: string; outer: string },
  tSec: number,
  speed: number,
  seed: number
) {
  const span = x1 - x0;
  ctx.save();
  // Continuous misty atmospheric base gradient so puffs blend seamlessly into one cloud mass
  const baseGrad = ctx.createLinearGradient(0, yBase - puffRadius * 0.9, 0, yBase + puffRadius * 0.9);
  baseGrad.addColorStop(0, colors.outer);
  baseGrad.addColorStop(0.5, colors.mid);
  baseGrad.addColorStop(1, colors.outer);
  ctx.fillStyle = baseGrad;
  ctx.beginPath();
  ctx.ellipse(x0 + span / 2, yBase, span * 0.5, puffRadius * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();

  const total = Math.max(count, 24);
  for (let i = 0; i < total; i++) {
    const f = i / Math.max(1, total - 1);
    const drift = ((f + tSec * speed * (0.65 + hash(seed + i) * 0.35)) % 1.08) - 0.04;
    const edgeFade = Math.sin(Math.max(0, Math.min(1, drift)) * Math.PI);
    if (edgeFade <= 0.03) continue;

    const px = x0 + drift * span;
    const py = yBase + Math.sin(tSec * 1.1 + i * 1.9 + seed) * puffRadius * 0.24 + (hash(seed + i * 3) - 0.5) * puffRadius * 0.35;
    const r = puffRadius * (0.95 + hash(seed + i * 5) * 0.75) * (0.6 + edgeFade * 0.45);

    ctx.save();
    ctx.globalAlpha *= Math.min(1, edgeFade * 1.15) * 0.78;
    const g = ctx.createRadialGradient(px, py - r * 0.12, r * 0.04, px, py, r);
    g.addColorStop(0, colors.inner);
    g.addColorStop(0.45, colors.mid);
    g.addColorStop(1, colors.outer);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(px, py, r * 1.65, r * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

// Flickering volumetric flame tongue
function drawFlameTongue(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  tSec: number,
  seed: number,
  pal: { core: string; mid: string; tip: string }
) {
  const sway = Math.sin(tSec * 3.1 + seed * 2.1) * w * 0.55 + Math.cos(tSec * 5.2 + seed) * w * 0.25;
  const hPulse = h * (0.8 + 0.3 * Math.sin(tSec * 2.6 + seed * 3.7));
  ctx.save();
  const g = ctx.createLinearGradient(x, y, x + sway, y - hPulse);
  g.addColorStop(0, pal.core);
  g.addColorStop(0.48, pal.mid);
  g.addColorStop(1, pal.tip);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.5, y);
  ctx.bezierCurveTo(x - w * 0.65, y - hPulse * 0.45, x + sway * 0.5 - w * 0.2, y - hPulse * 0.75, x + sway, y - hPulse);
  ctx.bezierCurveTo(x + sway * 0.5 + w * 0.25, y - hPulse * 0.68, x + w * 0.65, y - hPulse * 0.4, x + w * 0.5, y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// Liquid chrome blade with optional sweeping light reflection
function drawChromeShape(
  ctx: CanvasRenderingContext2D,
  pathFn: (c: CanvasRenderingContext2D) => void,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  sweepPhase = 0.5
) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.8)';
  ctx.shadowBlur = 9;
  ctx.shadowOffsetY = 2.5;

  const s = 0.15 + 0.7 * (0.5 + 0.5 * Math.sin(sweepPhase));
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, '#52525b');
  g.addColorStop(Math.max(0.05, s - 0.18), '#18181b');
  g.addColorStop(s, '#ffffff');
  g.addColorStop(Math.min(0.95, s + 0.14), '#71717a');
  g.addColorStop(1, '#e4e4e7');

  ctx.beginPath();
  pathFn(ctx);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.82)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.restore();
}

function drawChainLink(ctx: CanvasRenderingContext2D, x: number, y: number, rot: number, rw: number, rh: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.shadowColor = 'rgba(0,0,0,0.75)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1.5;
  const g = ctx.createLinearGradient(-rw, -rh, rw, rh);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.35, '#a1a1aa');
  g.addColorStop(0.68, '#27272a');
  g.addColorStop(1, '#e4e4e7');
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = Math.max(3, rh * 0.9);
  ctx.beginPath();
  ctx.roundRect(-rw, -rh, rw * 2, rh * 2, rh);
  ctx.stroke();
  ctx.strokeStyle = g;
  ctx.lineWidth = Math.max(1.8, rh * 0.54);
  ctx.beginPath();
  ctx.roundRect(-rw, -rh, rw * 2, rh * 2, rh);
  ctx.stroke();
  ctx.restore();
}

function drawBarbedWireSegment(ctx: CanvasRenderingContext2D, pts: Array<{ x: number; y: number }>, sc: number) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.82)';
  ctx.shadowBlur = 5;
  for (let strand = 0; strand < 2; strand++) {
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
      const nx = -Math.sin(ang);
      const ny = Math.cos(ang);
      const o0 = Math.sin(i * 0.95 + strand * Math.PI) * 2.8 * sc;
      const o1 = Math.sin((i + 1) * 0.95 + strand * Math.PI) * 2.8 * sc;
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 4 * sc;
      ctx.beginPath();
      ctx.moveTo(p0.x + nx * o0, p0.y + ny * o0);
      ctx.lineTo(p1.x + nx * o1, p1.y + ny * o1);
      ctx.stroke();
      ctx.strokeStyle = (i + strand) % 2 === 0 ? '#e4e4e7' : '#52525b';
      ctx.lineWidth = 1.9 * sc;
      ctx.beginPath();
      ctx.moveTo(p0.x + nx * o0, p0.y + ny * o0);
      ctx.lineTo(p1.x + nx * o1, p1.y + ny * o1);
      ctx.stroke();

      if (strand === 1 && i % 3 === 1) {
        const bx = (p0.x + p1.x) / 2;
        const by = (p0.y + p1.y) / 2;
        for (let b = 0; b < 4; b++) {
          const ba = ang + 0.55 + b * (Math.PI / 2);
          const bl = (8.5 + hash(i * 7 + b) * 5) * sc;
          ctx.strokeStyle = '#09090b';
          ctx.lineWidth = 2.6 * sc;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(ba) * bl, by + Math.sin(ba) * bl);
          ctx.stroke();
          ctx.strokeStyle = '#f4f4f5';
          ctx.lineWidth = 1.1 * sc;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(ba) * bl, by + Math.sin(ba) * bl);
          ctx.stroke();
        }
      }
    }
  }
  ctx.restore();
}

// ==================== MASTER NATIVE-RES FRAME RENDERER ====================

function renderCardFrameToCanvas(
  ctx: CanvasRenderingContext2D,
  frameId: CardFrameId,
  W: number,
  H: number,
  L: number,
  T: number,
  cardW: number,
  cardH: number,
  tSec: number
) {
  ctx.clearRect(0, 0, W, H);
  if (renderDeluxeCardFrame(ctx, frameId, L, T, cardW, cardH, tSec)) {
    return;
  }
  const R = L + cardW;
  const B = T + cardH;
  const cx = L + cardW / 2;
  const rad = Math.min(28, cardH * 0.22);
  // True aspect-ratio-preserving scale (NEVER stretched!)
  const sc = Math.max(0.36, Math.min(1.08, cardH / 245));

  const strokeRim = (color: string, lw = 2.2, glow?: string) => {
    ctx.save();
    if (glow) {
      ctx.shadowColor = glow;
      ctx.shadowBlur = 14 * sc;
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.2, lw * sc);
    ctx.beginPath();
    ctx.roundRect(L, T, cardW, cardH, rad);
    ctx.stroke();
    ctx.restore();
  };

  // ==================== 10 LIVE ANIMATED CARD FRAMES ====================

  if (frameId === 'angel-wings-white' || frameId === 'angel-wings-noir') {
    const isWhite = frameId === 'angel-wings-white';
    const pal = isWhite ? WHITE_FEATHER : NOIR_FEATHER;
    const pulse = 0.5 + 0.5 * Math.sin((tSec * Math.PI * 2) / 6.2);

    // Radiant breathing halo aura above top center
    const auraR = (150 + pulse * 36) * sc;
    const aura = ctx.createRadialGradient(cx, T, 4, cx, T, auraR);
    aura.addColorStop(0, isWhite ? `rgba(255,255,255,${0.72 + pulse * 0.22})` : `rgba(244,244,245,${0.48 + pulse * 0.2})`);
    aura.addColorStop(0.5, isWhite ? 'rgba(255,255,255,0.18)' : 'rgba(161,161,170,0.12)');
    aura.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, T, auraR, 0, Math.PI * 2);
    ctx.fill();

    // Soft glowing card rim
    strokeRim(
      isWhite ? `rgba(255,255,255,${0.65 + pulse * 0.28})` : `rgba(228,228,231,${0.55 + pulse * 0.25})`,
      2.4,
      isWhite ? '#ffffff' : '#d4d4d8'
    );

    // REAL UNFURLING / FLAPPING WINGS!
    drawAnimatedWing(ctx, cx - 10 * sc, T + 4 * sc, -1, 0.92 * sc, pal, tSec);
    drawAnimatedWing(ctx, cx + 10 * sc, T + 4 * sc, 1, 0.92 * sc, pal, tSec);

    // Central pulsing celestial star burst
    drawStarGlint(ctx, cx, T, (16 + pulse * 6) * sc, '#ffffff', 0.95);

    // Slowly drifting luminous falling feathers & rising light motes
    const moteCount = Math.max(8, Math.round(14 * sc));
    for (let i = 0; i < moteCount; i++) {
      const cycle = (tSec * (0.14 + hash(i) * 0.08) + hash(i + 50)) % 1;
      const alpha = Math.sin(cycle * Math.PI);
      const mx = L + (0.08 + hash(i + 17) * 0.84) * cardW + Math.sin(tSec + i) * 10 * sc;
      const my = T + 8 * sc - cycle * 58 * sc;
      if (i % 4 === 0) {
        ctx.save();
        ctx.globalAlpha = alpha * 0.85;
        drawFeather(ctx, mx, my, 18 * sc, 4.5 * sc, Math.sin(tSec * 1.2 + i) * 0.6 - 0.4, pal);
        ctx.restore();
      } else {
        drawStarGlint(ctx, mx, my, (3 + hash(i + 3) * 4.5) * sc, '#ffffff', alpha * 0.9);
      }
    }
    return;
  }

  if (frameId === 'eclipse-horizon') {
    const pulse = 0.5 + 0.5 * Math.sin((tSec * Math.PI * 2) / 5.5);

    // Smooth billowing volumetric charcoal & amber clouds along top & bottom (zero hard edges!)
    drawSoftSmokeBand(
      ctx,
      L - 10 * sc,
      R + 10 * sc,
      T - 8 * sc,
      36 * sc,
      22,
      { inner: 'rgba(180,83,9,0.52)', mid: 'rgba(42,16,8,0.72)', outer: 'rgba(0,0,0,0)' },
      tSec,
      0.018,
      11
    );
    drawSoftSmokeBand(
      ctx,
      L - 8 * sc,
      R + 8 * sc,
      B + 6 * sc,
      26 * sc,
      16,
      { inner: 'rgba(146,64,14,0.36)', mid: 'rgba(28,12,8,0.62)', outer: 'rgba(0,0,0,0)' },
      tSec,
      -0.014,
      23
    );

    // Blazing Eclipse Orb on top-right with live swirling solar flame corona!
    const ex = R - Math.min(cardW * 0.22, 170 * sc);
    const ey = T - 6 * sc;
    const eRad = 26 * sc;

    // Outer pulsing golden aura
    const cg = ctx.createRadialGradient(ex, ey, eRad * 0.75, ex, ey, eRad * (2.6 + pulse * 0.45));
    cg.addColorStop(0, 'rgba(255,251,235,0.98)');
    cg.addColorStop(0.38, 'rgba(245,158,11,0.78)');
    cg.addColorStop(0.7, 'rgba(180,83,9,0.28)');
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(ex, ey, eRad * 3.1, 0, Math.PI * 2);
    ctx.fill();

    // Animated solar flare tongues dancing around the eclipse corona
    for (let f = 0; f < 10; f++) {
      const ang = (f / 10) * Math.PI * 2 + tSec * 0.28;
      ctx.save();
      ctx.translate(ex + Math.cos(ang) * eRad * 0.92, ey + Math.sin(ang) * eRad * 0.92);
      ctx.rotate(ang + Math.PI / 2);
      drawFlameTongue(ctx, 0, 0, 12 * sc, (16 + pulse * 10) * sc, tSec, f * 3.1, {
        core: 'rgba(255,251,235,0.9)',
        mid: 'rgba(245,158,11,0.7)',
        tip: 'rgba(234,88,12,0)'
      });
      ctx.restore();
    }

    // Pitch-black moon core
    ctx.fillStyle = '#060403';
    ctx.beginPath();
    ctx.arc(ex, ey, eRad, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = Math.max(1.5, 2.5 * sc);
    ctx.beginPath();
    ctx.arc(ex, ey, eRad + 0.5, 0, Math.PI * 2);
    ctx.stroke();

    // Rising glowing embers along top & bottom
    for (let i = 0; i < 16; i++) {
      const cyc = (tSec * (0.18 + hash(i) * 0.14) + hash(i + 30)) % 1;
      const a = Math.sin(cyc * Math.PI);
      const px = L + hash(i + 7) * cardW + Math.sin(tSec * 2 + i) * 8 * sc;
      const py = T + 4 * sc - cyc * 52 * sc;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = i % 2 === 0 ? '#fde68a' : '#f59e0b';
      ctx.shadowColor = '#f59e0b';
      ctx.shadowBlur = 8 * sc;
      ctx.beginPath();
      ctx.arc(px, py, (1.4 + hash(i + 12) * 2.2) * sc, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    strokeRim(`rgba(251,191,36,${0.48 + pulse * 0.25})`, 1.8, '#f59e0b');
    return;
  }

  if (frameId === 'liquid-symbiote') {
    // Living writhing pitch-black glossy symbiote tendrils along top, upper sides & bottom!
    const drawTendrilEdge = (
      x0: number,
      y0: number,
      x1: number,
      y1: number,
      outX: number,
      outY: number,
      count: number,
      seed: number
    ) => {
      // Glossy dark base mass
      ctx.save();
      ctx.lineCap = 'round';
      ctx.shadowColor = 'rgba(0,0,0,0.9)';
      ctx.shadowBlur = 10 * sc;
      ctx.strokeStyle = '#050507';
      ctx.lineWidth = 13 * sc;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Living undulating tentacles reaching outward!
      for (let i = 0; i < count; i++) {
        const f = i / Math.max(1, count - 1);
        const bx = x0 + (x1 - x0) * f;
        const by = y0 + (y1 - y0) * f;
        const wave = Math.sin(tSec * 1.7 + i * 1.4 + seed);
        const wave2 = Math.cos(tSec * 1.2 + i * 2.1 + seed);
        const len = (14 + hash(seed + i) * 28 + wave * 6) * sc;
        const curl = wave * 12 * sc;
        const baseW = (3.5 + hash(seed + i * 3) * 4.5) * sc;

        const tipX = bx + outX * len + outY * curl;
        const tipY = by + outY * len - outX * curl;
        const midX = (bx + tipX) / 2 + outY * wave2 * 8 * sc;
        const midY = (by + tipY) / 2 - outX * wave2 * 8 * sc;

        ctx.fillStyle = '#050507';
        ctx.beginPath();
        ctx.moveTo(bx - outY * baseW, by + outX * baseW);
        ctx.quadraticCurveTo(midX - outY * baseW * 0.4, midY + outX * baseW * 0.4, tipX, tipY);
        ctx.quadraticCurveTo(midX + outY * baseW * 0.35, midY - outX * baseW * 0.35, bx + outY * baseW, by - outX * baseW);
        ctx.closePath();
        ctx.fill();

        // Crisp liquid white chrome specular highlight riding along each tendril
        ctx.strokeStyle = 'rgba(255,255,255,0.78)';
        ctx.lineWidth = Math.max(0.8, 1.35 * sc);
        ctx.beginPath();
        ctx.moveTo(bx + outX * 2 * sc, by + outY * 2 * sc);
        ctx.quadraticCurveTo(midX, midY, (midX + tipX) / 2, (midY + tipY) / 2);
        ctx.stroke();
      }
      ctx.restore();
    };

    const topCount = Math.max(14, Math.round(cardW / (22 * sc)));
    drawTendrilEdge(L + 8, T, R - 8, T, 0, -1, topCount, 1);
    drawTendrilEdge(L + 8, B, R - 8, B, 0, 1, Math.round(topCount * 0.8), 20);
    const sideLen = Math.min(cardH * 0.52, 130 * sc);
    drawTendrilEdge(L, T + 8, L, T + sideLen, -1, 0, 7, 40);
    drawTendrilEdge(R, T + 8, R, T + sideLen, 1, 0, 7, 60);
    return;
  }

  if (frameId === 'astral-celestial') {
    const sweep = (tSec * Math.PI * 2) / 7;
    strokeRim('#09090b', 7.5);
    strokeRim('rgba(244,244,245,0.85)', 2.2, 'rgba(255,255,255,0.35)');

    // Sculpted Gothic Noir Arch Pediment across top
    const archW = Math.min(cardW * 0.72, 460 * sc);
    drawChromeShape(
      ctx,
      (g) => {
        g.moveTo(cx - archW / 2, T + 2);
        g.quadraticCurveTo(cx, T - 46 * sc, cx + archW / 2, T + 2);
        g.lineTo(cx + archW / 2 - 28 * sc, T + 4);
        g.quadraticCurveTo(cx, T - 24 * sc, cx - archW / 2 + 28 * sc, T + 4);
      },
      cx - archW / 2,
      T - 46 * sc,
      cx + archW / 2,
      T + 4,
      sweep
    );

    // LIVE SLOWLY ROTATING CELESTIAL ASTROLABE MEDALLION AT TOP CENTER!
    const my = T - 18 * sc;
    const mr = 22 * sc;
    ctx.save();
    ctx.translate(cx, my);
    ctx.fillStyle = '#09090b';
    ctx.strokeStyle = '#f4f4f5';
    ctx.lineWidth = 2 * sc;
    ctx.beginPath();
    ctx.arc(0, 0, mr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Rotating engraved star-wheel inside medallion
    ctx.save();
    ctx.rotate(tSec * 0.35);
    ctx.strokeStyle = 'rgba(244,244,245,0.55)';
    ctx.lineWidth = 1.1 * sc;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * mr * 0.72, Math.sin(a) * mr * 0.72);
      ctx.lineTo(Math.cos(a) * mr * 1.18, Math.sin(a) * mr * 1.18);
      ctx.stroke();
    }
    ctx.restore();

    // Luminous silver crescent moon
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 10 * sc;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-2 * sc, 0, mr * 0.55, 0.38, Math.PI * 2 - 0.38);
    ctx.arc(4 * sc, -1.5 * sc, mr * 0.44, Math.PI * 2 - 0.55, 0.55, true);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Twinkling cardinal diamond star glints
    const tw1 = 0.55 + 0.45 * Math.sin(tSec * 1.8);
    const tw2 = 0.55 + 0.45 * Math.sin(tSec * 1.8 + 2.1);
    drawStarGlint(ctx, L, T + cardH / 2, 11 * sc, '#ffffff', tw1);
    drawStarGlint(ctx, R, T + cardH / 2, 11 * sc, '#ffffff', tw2);
    drawStarGlint(ctx, cx, B, 12 * sc, '#ffffff', tw1);
    drawStarGlint(ctx, cx - archW * 0.28, T - 10 * sc, 7 * sc, '#ffffff', tw2);
    drawStarGlint(ctx, cx + archW * 0.28, T - 10 * sc, 7 * sc, '#ffffff', tw1);
    return;
  }

  if (frameId === 'white-roses-drift') {
    strokeRim('rgba(226,232,240,0.48)', 1.8, 'rgba(255,255,255,0.2)');
    const sway = Math.sin(tSec * 0.9) * 0.04;

    // Sculpted vintage white rose garlands at Top-Left & Bottom-Right (true 1:1 circles!)
    const tl: Array<[number, number, number]> = [
      [L + 14 * sc, T + 4 * sc, 26 * sc],
      [L + 54 * sc, T - 4 * sc, 22 * sc],
      [L + 92 * sc, T, 18 * sc],
      [L + 126 * sc, T + 2 * sc, 13 * sc],
      [L + 2 * sc, T + 42 * sc, 19 * sc],
      [L, T + 76 * sc, 14 * sc]
    ];
    const br: Array<[number, number, number]> = [
      [R - 14 * sc, B - 4 * sc, 26 * sc],
      [R - 54 * sc, B + 4 * sc, 22 * sc],
      [R - 92 * sc, B, 18 * sc],
      [R - 126 * sc, B - 2 * sc, 13 * sc],
      [R - 2 * sc, B - 42 * sc, 19 * sc],
      [R, B - 76 * sc, 14 * sc]
    ];
    tl.forEach(([x, y, r], i) => drawVintageRose(ctx, x, y, r, WHITE_ROSE, i * 11, sway));
    br.forEach(([x, y, r], i) => drawVintageRose(ctx, x, y, r, WHITE_ROSE, 90 + i * 11, -sway));

    // CONTINUOUSLY FALLING & TUMBLING TRANSLUCENT WHITE PETALS!
    for (let i = 0; i < 12; i++) {
      const cyc = (tSec * (0.11 + hash(i) * 0.07) + hash(i + 41)) % 1;
      const a = Math.sin(cyc * Math.PI) * 0.9;
      const px = L + (0.04 + hash(i + 13) * 0.92) * cardW + Math.sin(tSec * 1.4 + i) * 18 * sc;
      const py = T - 14 * sc + cyc * 72 * sc;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(px, py);
      ctx.rotate(tSec * (0.7 + hash(i + 2) * 0.8) + i);
      const pg = ctx.createRadialGradient(-2 * sc, -1 * sc, 0.5, 0, 0, 7 * sc);
      pg.addColorStop(0, '#ffffff');
      pg.addColorStop(0.7, '#e2e8f0');
      pg.addColorStop(1, '#94a3b8');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.ellipse(0, 0, 6.5 * sc, 4 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    return;
  }

  if (frameId === 'archive-eyes') {
    // Soft smoky monochrome ink clouds along top & bottom (ZERO rectangular hard edge!)
    drawSoftSmokeBand(
      ctx,
      L - 6 * sc,
      R + 6 * sc,
      T - 8 * sc,
      32 * sc,
      20,
      { inner: 'rgba(12,12,16,0.92)', mid: 'rgba(5,5,8,0.78)', outer: 'rgba(0,0,0,0)' },
      tSec,
      0.012,
      5
    );
    drawSoftSmokeBand(
      ctx,
      L - 6 * sc,
      R + 6 * sc,
      B + 5 * sc,
      24 * sc,
      16,
      { inner: 'rgba(12,12,16,0.88)', mid: 'rgba(5,5,8,0.72)', outer: 'rgba(0,0,0,0)' },
      tSec,
      -0.01,
      31
    );

    // REAL BLINKING & GLANCING ARCHIVE EYES!
    const topEyes: Array<[number, number, number, number, number]> = [
      [cx, T - 12 * sc, 36 * sc, 16 * sc, 0],
      [cx - cardW * 0.16, T - 8 * sc, 24 * sc, 11 * sc, -0.14],
      [cx + cardW * 0.16, T - 8 * sc, 24 * sc, 11 * sc, 0.14],
      [cx - cardW * 0.31, T - 4 * sc, 19 * sc, 9 * sc, -0.2],
      [cx + cardW * 0.31, T - 4 * sc, 19 * sc, 9 * sc, 0.2],
      [cx - cardW * 0.08, T - 28 * sc, 14 * sc, 6.5 * sc, 0.08],
      [cx + cardW * 0.08, T - 28 * sc, 14 * sc, 6.5 * sc, -0.08]
    ];
    const botEyes: Array<[number, number, number, number, number]> = [
      [cx, B + 5 * sc, 24 * sc, 10.5 * sc, 0],
      [cx - cardW * 0.22, B + 4 * sc, 18 * sc, 8 * sc, 0.1],
      [cx + cardW * 0.22, B + 4 * sc, 18 * sc, 8 * sc, -0.1]
    ];
    topEyes.forEach(([x, y, rx, ry, rot], idx) => drawLiveArchiveEye(ctx, x, y, rx, ry, rot, tSec, idx + 1));
    botEyes.forEach(([x, y, rx, ry, rot], idx) => drawLiveArchiveEye(ctx, x, y, rx, ry, rot, tSec, idx + 20));
    return;
  }

  if (frameId === 'silver-serpent') {
    strokeRim('rgba(228,228,231,0.34)', 1.6);

    // REAL LIVING UNDULATING NOIR EASTERN DRAGON!
    const segs = 34;
    const spine: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const sx = L + 18 * sc + f * (cardW - 36 * sc);
      const sy = T - 10 * sc - Math.sin(f * Math.PI * 2.2 - tSec * 1.15) * 18 * sc;
      spine.push({ x: sx, y: sy });
    }

    const trace = (pts: Array<{ x: number; y: number }>) => {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length - 1; i++) {
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + pts[i + 1].x) / 2, (pts[i].y + pts[i + 1].y) / 2);
      }
      ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
    };

    // Rippling white dorsal mane feathers
    for (let i = 1; i < spine.length - 2; i += 2) {
      const p0 = spine[i];
      const p1 = spine[i + 1];
      const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
      drawFeather(ctx, p0.x, p0.y - 9 * sc, 20 * sc, 5 * sc, ang - 1.1 + Math.sin(tSec * 2 + i) * 0.14, WHITE_FEATHER);
    }

    // Continuous sinuous scaled serpent body
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 10 * sc;
    trace(spine);
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 24 * sc;
    ctx.stroke();

    ctx.shadowBlur = 0;
    const bg = ctx.createLinearGradient(L, T - 30 * sc, R, T + 12 * sc);
    bg.addColorStop(0, '#18181b');
    bg.addColorStop(0.35, '#52525b');
    bg.addColorStop(0.6, '#18181b');
    bg.addColorStop(0.88, '#71717a');
    bg.addColorStop(1, '#09090b');
    trace(spine);
    ctx.strokeStyle = bg;
    ctx.lineWidth = 18 * sc;
    ctx.stroke();

    // Ribbed ivory belly plates
    trace(spine.map((p) => ({ x: p.x, y: p.y + 5.5 * sc })));
    ctx.strokeStyle = 'rgba(228,228,231,0.78)';
    ctx.lineWidth = 5 * sc;
    ctx.setLineDash([3 * sc, 4 * sc]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Dorsal silver gleam
    trace(spine.map((p) => ({ x: p.x, y: p.y - 5.5 * sc })));
    ctx.strokeStyle = 'rgba(255,255,255,0.62)';
    ctx.lineWidth = 1.8 * sc;
    ctx.stroke();
    ctx.restore();

    // Sculpted fierce dragon head riding the upper-right crest
    const headPt = spine[Math.floor(segs * 0.78)];
    ctx.save();
    ctx.translate(headPt.x, headPt.y - 6 * sc);
    ctx.rotate(Math.sin(tSec * 1.15) * 0.08);
    drawChromeShape(
      ctx,
      (g) => {
        g.moveTo(-26 * sc, -4 * sc);
        g.quadraticCurveTo(-8 * sc, -22 * sc, 16 * sc, -15 * sc);
        g.lineTo(42 * sc, -3 * sc);
        g.lineTo(28 * sc, 7 * sc);
        g.lineTo(36 * sc, 13 * sc);
        g.quadraticCurveTo(10 * sc, 20 * sc, -20 * sc, 11 * sc);
      },
      -26 * sc,
      -22 * sc,
      42 * sc,
      20 * sc,
      tSec * 0.8
    );
    // Swept horns
    drawChromeShape(
      ctx,
      (g) => {
        g.moveTo(-8 * sc, -14 * sc);
        g.quadraticCurveTo(-24 * sc, -36 * sc, -42 * sc, -38 * sc);
        g.quadraticCurveTo(-22 * sc, -24 * sc, -2 * sc, -10 * sc);
      },
      -42 * sc,
      -38 * sc,
      -2 * sc,
      -10 * sc,
      tSec
    );
    // Waving silver whiskers
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5 * sc;
    const ww = Math.sin(tSec * 2.4) * 10 * sc;
    ctx.beginPath();
    ctx.moveTo(32 * sc, -1 * sc);
    ctx.bezierCurveTo(50 * sc, -16 * sc + ww, 62 * sc, 12 * sc - ww, 80 * sc, -4 * sc + ww);
    ctx.stroke();
    // Glowing dragon eye
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 9 * sc;
    ctx.beginPath();
    ctx.ellipse(9 * sc, -6 * sc, 5.5 * sc, 2.4 * sc, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Swaying tapered tail along bottom right
    const tailLen = Math.min(cardW * 0.45, 360 * sc);
    for (let i = 0; i < 18; i++) {
      const f0 = i / 18;
      const f1 = (i + 1) / 18;
      const x0 = R - 14 * sc - f0 * tailLen;
      const x1 = R - 14 * sc - f1 * tailLen;
      const y0 = B + 3 * sc + Math.sin(f0 * Math.PI * 1.6 + tSec * 1.4) * 9 * sc;
      const y1 = B + 3 * sc + Math.sin(f1 * Math.PI * 1.6 + tSec * 1.4) * 9 * sc;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = ((1 - f0) * 16 + 3) * sc;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      ctx.strokeStyle = '#52525b';
      ctx.lineWidth = ((1 - f0) * 10 + 1.5) * sc;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
    return;
  }

  if (frameId === 'chrome-tribal') {
    const sweep = tSec * 1.15;
    strokeRim('rgba(244,244,245,0.45)', 1.8, 'rgba(255,255,255,0.18)');

    // Sculpted Y2K Liquid Chrome Wing Crest on top with continuously sweeping metallic light!
    const cw = Math.min(cardW * 0.56, 380 * sc);
    drawChromeShape(
      ctx,
      (g) => {
        g.moveTo(cx - cw / 2, T + 3 * sc);
        g.bezierCurveTo(cx - cw * 0.34, T - 32 * sc, cx - cw * 0.14, T - 20 * sc, cx, T - 44 * sc);
        g.bezierCurveTo(cx + cw * 0.14, T - 20 * sc, cx + cw * 0.34, T - 32 * sc, cx + cw / 2, T + 3 * sc);
        g.bezierCurveTo(cx + cw * 0.28, T - 8 * sc, cx + cw * 0.12, T - 2 * sc, cx, T + 9 * sc);
        g.bezierCurveTo(cx - cw * 0.12, T - 2 * sc, cx - cw * 0.28, T - 8 * sc, cx - cw / 2, T + 3 * sc);
      },
      cx - cw / 2,
      T - 44 * sc,
      cx + cw / 2,
      T + 10 * sc,
      sweep
    );

    // 4 Razor Y2K Liquid Chrome Corner Blades
    const cornerPts: Array<[number, number, number, number]> = [
      [L, T, 1, 1],
      [R, T, -1, 1],
      [L, B, 1, -1],
      [R, B, -1, -1]
    ];
    cornerPts.forEach(([x, y, sx, sy], idx) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(sx, sy);
      drawChromeShape(
        ctx,
        (g) => {
          g.moveTo(-6 * sc, 64 * sc);
          g.bezierCurveTo(-12 * sc, 28 * sc, -8 * sc, -2 * sc, 10 * sc, -10 * sc);
          g.bezierCurveTo(36 * sc, -14 * sc, 72 * sc, -10 * sc, 96 * sc, -2 * sc);
          g.bezierCurveTo(64 * sc, 5 * sc, 30 * sc, 5 * sc, 13 * sc, 14 * sc);
          g.bezierCurveTo(5 * sc, 30 * sc, 4 * sc, 52 * sc, -6 * sc, 64 * sc);
        },
        -12 * sc,
        -14 * sc,
        96 * sc,
        64 * sc,
        sweep + idx * 0.8
      );
      ctx.restore();
    });

    // Flaring Y2K chrome 4-point stars
    const g1 = 0.55 + 0.45 * Math.sin(tSec * 2.1);
    const g2 = 0.55 + 0.45 * Math.sin(tSec * 2.1 + 2.4);
    drawStarGlint(ctx, cx, T - 22 * sc, (14 + g1 * 6) * sc, '#ffffff', 0.95);
    drawStarGlint(ctx, L + 12 * sc, T + 10 * sc, 9 * sc, '#ffffff', g2);
    drawStarGlint(ctx, R - 12 * sc, B - 10 * sc, 9 * sc, '#ffffff', g1);
    return;
  }

  if (frameId === 'ember-veil') {
    // Billowing dark charcoal smoke + LIVE RISING CRIMSON/OXBLOOD FLAMES & SPARKS!
    drawSoftSmokeBand(
      ctx,
      L - 8 * sc,
      R + 8 * sc,
      T - 6 * sc,
      30 * sc,
      18,
      { inner: 'rgba(136,19,55,0.48)', mid: 'rgba(24,14,18,0.78)', outer: 'rgba(0,0,0,0)' },
      tSec,
      0.015,
      7
    );
    drawSoftSmokeBand(
      ctx,
      L - 8 * sc,
      R + 8 * sc,
      B + 5 * sc,
      24 * sc,
      14,
      { inner: 'rgba(136,19,55,0.42)', mid: 'rgba(20,12,15,0.72)', outer: 'rgba(0,0,0,0)' },
      tSec,
      -0.015,
      17
    );

    // Flickering archival oxblood/crimson flame tongues along top edge!
    const flameN = Math.max(10, Math.round(cardW / (34 * sc)));
    for (let i = 0; i < flameN; i++) {
      const f = (i + 0.5) / flameN;
      const edgeScale = Math.sin(f * Math.PI);
      const fx = L + f * cardW;
      drawFlameTongue(ctx, fx, T + 4 * sc, 18 * sc, (20 + edgeScale * 26) * sc, tSec, i * 2.3, {
        core: 'rgba(253,164,175,0.82)',
        mid: 'rgba(190,18,60,0.65)',
        tip: 'rgba(76,5,25,0)'
      });
    }

    // Rising glowing sparks
    for (let i = 0; i < 18; i++) {
      const cyc = (tSec * (0.2 + hash(i) * 0.14) + hash(i + 22)) % 1;
      const a = Math.sin(cyc * Math.PI);
      const px = L + hash(i + 5) * cardW + Math.sin(tSec * 2.2 + i) * 10 * sc;
      const py = T + 4 * sc - cyc * 58 * sc;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = i % 2 === 0 ? '#fda4af' : '#f43f5e';
      ctx.shadowColor = '#f43f5e';
      ctx.shadowBlur = 8 * sc;
      ctx.beginPath();
      ctx.arc(px, py, (1.4 + hash(i + 8) * 2.4) * sc, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    strokeRim('rgba(244,63,94,0.45)', 1.8, '#e11d48');
    return;
  }

  // ==================== 10 HIGH-RES STATIC CARD FRAMES (ZERO STRETCH!) ====================

  if (frameId === 'angel-silk') {
    strokeRim('rgba(255,255,255,0.84)', 2.4, 'rgba(255,255,255,0.42)');
    // Draped pearl chains
    for (let s = 0; s < 2; s++) {
      const x0 = s === 0 ? L + 18 * sc : cx;
      const x1 = s === 0 ? cx : R - 18 * sc;
      const n = Math.max(10, Math.round((x1 - x0) / (15 * sc)));
      for (let i = 0; i <= n; i++) {
        const f = i / n;
        const px = x0 + (x1 - x0) * f;
        const py = T + Math.sin(f * Math.PI) * 20 * sc;
        const pg = ctx.createRadialGradient(px - 1 * sc, py - 1 * sc, 0.4, px, py, 3.8 * sc);
        pg.addColorStop(0, '#ffffff');
        pg.addColorStop(0.65, '#e2e8f0');
        pg.addColorStop(1, '#64748b');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(px, py, 3.5 * sc, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    drawAnimatedWing(ctx, cx - 10 * sc, T + 2 * sc, -1, 0.68 * sc, WHITE_FEATHER, 0.8);
    drawAnimatedWing(ctx, cx + 10 * sc, T + 2 * sc, 1, 0.68 * sc, WHITE_FEATHER, 0.8);
    drawStarGlint(ctx, cx, T, 15 * sc, '#ffffff');
    drawStarGlint(ctx, L + 12 * sc, T + 12 * sc, 9 * sc, '#ffffff');
    drawStarGlint(ctx, R - 12 * sc, T + 12 * sc, 9 * sc, '#ffffff');
    return;
  }

  if (frameId === 'noir-lace-doll') {
    // Scalloped Victorian Gothic lace down both sides
    const step = Math.max(12, 18 * sc);
    for (let y = T + step; y <= B - step; y += step) {
      [-1, 1].forEach((side) => {
        const sx = side === -1 ? L - 1 * sc : R + 1 * sc;
        ctx.fillStyle = '#09090b';
        ctx.strokeStyle = '#f4f4f5';
        ctx.lineWidth = 1.4 * sc;
        ctx.beginPath();
        ctx.arc(sx, y, 8.5 * sc, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e4e4e7';
        ctx.beginPath();
        ctx.arc(sx + side * 3 * sc, y, 2 * sc, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    drawChromeShape(
      ctx,
      (g) => {
        g.moveTo(L - 4 * sc, T + 2);
        g.bezierCurveTo(L + cardW * 0.2, T - 32 * sc, cx - cardW * 0.14, T - 38 * sc, cx, T - 40 * sc);
        g.bezierCurveTo(cx + cardW * 0.14, T - 38 * sc, R - cardW * 0.2, T - 32 * sc, R + 4 * sc, T + 2);
        g.lineTo(R - 24 * sc, T + 6 * sc);
        g.quadraticCurveTo(cx, T - 14 * sc, L + 24 * sc, T + 6 * sc);
      },
      L,
      T - 40 * sc,
      R,
      T + 6 * sc,
      0.5
    );
    strokeRim('#f4f4f5', 2);
    return;
  }

  if (frameId === 'barbed-archive') {
    const stepX = Math.max(14, 22 * sc);
    const topPts: Array<{ x: number; y: number }> = [];
    const botPts: Array<{ x: number; y: number }> = [];
    for (let x = L; x <= R; x += stepX) {
      topPts.push({ x, y: T + Math.sin(x * 0.04) * 4 * sc });
      botPts.push({ x, y: B + Math.cos(x * 0.04) * 4 * sc });
    }
    topPts.push({ x: R, y: T });
    botPts.push({ x: R, y: B });
    drawBarbedWireSegment(ctx, topPts, sc);
    drawBarbedWireSegment(ctx, botPts, sc);
    return;
  }

  if (frameId === 'cathedral-noir') {
    strokeRim('#09090b', 8);
    strokeRim('#d4d4d8', 2.2);
    const aw = Math.min(cardW * 0.72, 480 * sc);
    drawChromeShape(
      ctx,
      (g) => {
        g.moveTo(cx - aw / 2, T + 3);
        g.quadraticCurveTo(cx - aw * 0.2, T - 34 * sc, cx, T - 50 * sc);
        g.quadraticCurveTo(cx + aw * 0.2, T - 34 * sc, cx + aw / 2, T + 3);
        g.lineTo(cx + aw / 2 - 26 * sc, T + 3);
        g.quadraticCurveTo(cx, T - 26 * sc, cx - aw / 2 + 26 * sc, T + 3);
      },
      cx - aw / 2,
      T - 50 * sc,
      cx + aw / 2,
      T + 4,
      0.45
    );
    [L, R].forEach((x) => {
      drawChromeShape(
        ctx,
        (g) => {
          g.moveTo(x - 7 * sc, T + 6 * sc);
          g.lineTo(x, T - 34 * sc);
          g.lineTo(x + 7 * sc, T + 6 * sc);
          g.lineTo(x + 5 * sc, B + 6 * sc);
          g.lineTo(x - 5 * sc, B + 6 * sc);
        },
        x - 8 * sc,
        T - 34 * sc,
        x + 8 * sc,
        B + 6 * sc,
        0.6
      );
    });
    return;
  }

  if (frameId === 'ivory-roses-frame') {
    strokeRim('rgba(214,204,184,0.68)', 2);
    const spots: Array<[number, number, number]> = [
      [L + 14 * sc, T + 4 * sc, 24 * sc],
      [L + 50 * sc, T - 3 * sc, 18 * sc],
      [L + 4 * sc, T + 38 * sc, 17 * sc],
      [R - 14 * sc, T + 4 * sc, 24 * sc],
      [R - 50 * sc, T - 3 * sc, 18 * sc],
      [R - 4 * sc, T + 38 * sc, 17 * sc],
      [L + 14 * sc, B - 4 * sc, 21 * sc],
      [L + 48 * sc, B + 3 * sc, 16 * sc],
      [R - 14 * sc, B - 4 * sc, 21 * sc],
      [R - 48 * sc, B + 3 * sc, 16 * sc]
    ];
    spots.forEach(([x, y, r], i) => drawVintageRose(ctx, x, y, r, SEPIA_ROSE, 200 + i * 7));
    return;
  }

  if (frameId === 'oxblood-velvet') {
    strokeRim('#1f050d', 8);
    strokeRim('#be123c', 2.4, 'rgba(190,18,60,0.42)');
    const cw = Math.min(cardW * 0.48, 320 * sc);
    drawChromeShape(
      ctx,
      (g) => {
        g.moveTo(cx - cw / 2, T + 2);
        g.quadraticCurveTo(cx, T - 36 * sc, cx + cw / 2, T + 2);
        g.quadraticCurveTo(cx, T - 10 * sc, cx - cw / 2, T + 2);
      },
      cx - cw / 2,
      T - 36 * sc,
      cx + cw / 2,
      T + 4,
      0.55
    );
    // Garnet diamond centerpiece
    ctx.fillStyle = '#9f1239';
    ctx.strokeStyle = '#fda4af';
    ctx.lineWidth = 1.6 * sc;
    ctx.beginPath();
    ctx.moveTo(cx, T - 32 * sc);
    ctx.lineTo(cx + 14 * sc, T - 14 * sc);
    ctx.lineTo(cx, T + 4 * sc);
    ctx.lineTo(cx - 14 * sc, T - 14 * sc);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    drawVintageRose(ctx, L + 16 * sc, T + 5 * sc, 22 * sc, WINE_ROSE, 301);
    drawVintageRose(ctx, R - 16 * sc, T + 5 * sc, 22 * sc, WINE_ROSE, 302);
    drawVintageRose(ctx, L + 16 * sc, B - 5 * sc, 18 * sc, WINE_ROSE, 303);
    drawVintageRose(ctx, R - 16 * sc, B - 5 * sc, 18 * sc, WINE_ROSE, 304);
    return;
  }

  if (frameId === 'silver-chains-card') {
    const nx = Math.max(12, Math.round(cardW / (22 * sc)));
    for (let i = 0; i <= nx; i++) {
      const f = i / nx;
      const x = L + f * cardW;
      const sag = Math.sin(f * Math.PI * 2) * 7 * sc;
      drawChainLink(ctx, x, T + sag, Math.cos(f * Math.PI * 2) * 0.14, 11 * sc, 5 * sc);
      drawChainLink(ctx, x, B - sag * 0.5, -Math.cos(f * Math.PI * 2) * 0.1, 11 * sc, 5 * sc);
    }
    const ny = Math.max(5, Math.round(cardH / (22 * sc)));
    for (let i = 1; i < ny; i++) {
      const y = T + (i / ny) * cardH;
      drawChainLink(ctx, L, y, Math.PI / 2, 10.5 * sc, 4.8 * sc);
      drawChainLink(ctx, R, y, Math.PI / 2, 10.5 * sc, 4.8 * sc);
    }
    return;
  }

  if (frameId === 'frost-halo-white') {
    strokeRim('rgba(240,249,255,0.88)', 2.4, 'rgba(186,230,253,0.72)');
    const drawShard = (x: number, y: number, len: number, wid: number, ang: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      const g = ctx.createLinearGradient(0, 0, len, 0);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.55, '#bae6fd');
      g.addColorStop(1, 'rgba(224,242,254,0.85)');
      ctx.fillStyle = g;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1 * sc;
      ctx.beginPath();
      ctx.moveTo(0, -wid);
      ctx.lineTo(len, 0);
      ctx.lineTo(0, wid);
      ctx.lineTo(-wid * 0.45, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };
    const n = Math.max(9, Math.round(cardW / (46 * sc)));
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n;
      drawShard(L + f * cardW, T, (18 + hash(i * 5) * 24) * sc, (4 + hash(i * 9) * 4) * sc, -Math.PI / 2 + (hash(i) - 0.5) * 0.8);
    }
    [
      [L, T],
      [R, T],
      [L, B],
      [R, B]
    ].forEach(([x, y], ci) => {
      for (let k = 0; k < 4; k++) {
        drawShard(x, y, (20 + hash(ci * 11 + k) * 20) * sc, 4.5 * sc, hash(ci * 19 + k) * Math.PI * 2);
      }
      drawStarGlint(ctx, x, y, 12 * sc, '#ffffff');
    });
    return;
  }

  if (frameId === 'ink-calligraphy') {
    const drawBrush = (x0: number, y0: number, x1: number, y1: number, seed: number) => {
      ctx.lineCap = 'round';
      for (let b = 0; b < 7; b++) {
        ctx.strokeStyle = b < 4 ? '#070709' : 'rgba(24,24,27,0.62)';
        ctx.lineWidth = (1.8 + hash(seed + b) * 4.5) * sc;
        ctx.beginPath();
        ctx.moveTo(x0 + (hash(seed + b * 2) - 0.5) * 9 * sc, y0 + (hash(seed + b * 3) - 0.5) * 9 * sc);
        ctx.quadraticCurveTo(
          (x0 + x1) / 2 + (hash(seed + b * 5) - 0.5) * 14 * sc,
          (y0 + y1) / 2 + (hash(seed + b * 7) - 0.5) * 14 * sc,
          x1 + (hash(seed + b * 11) - 0.5) * 9 * sc,
          y1 + (hash(seed + b * 13) - 0.5) * 9 * sc
        );
        ctx.stroke();
      }
    };
    drawBrush(L - 6 * sc, T, R + 6 * sc, T, 1);
    drawBrush(L - 6 * sc, B, R + 6 * sc, B, 20);
    drawBrush(L, T - 4 * sc, L, T + cardH * 0.55, 40);
    drawBrush(R, B - cardH * 0.55, R, B + 4 * sc, 60);
    // Archival red hanko seal at top-right
    const s = 22 * sc;
    ctx.fillStyle = '#b91c1c';
    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 1.3 * sc;
    ctx.beginPath();
    ctx.roundRect(R - s * 1.4, T - s * 0.65, s, s, 3 * sc);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#fee2e2';
    ctx.lineWidth = 1.2 * sc;
    ctx.strokeRect(R - s * 1.4 + 3.5 * sc, T - s * 0.65 + 3.5 * sc, s - 7 * sc, s - 7 * sc);
    return;
  }

  if (frameId === 'obsidian-crown') {
    strokeRim('#09090b', 8);
    strokeRim('#a1a1aa', 2);
    const spikes = 5;
    const step = Math.min(48 * sc, (cardW * 0.66) / (spikes * 2));
    for (let i = -spikes; i <= spikes; i++) {
      const x = cx + i * step;
      const h = (42 - Math.abs(i) * 5) * sc;
      drawChromeShape(
        ctx,
        (g) => {
          g.moveTo(x - 13 * sc, T + 3 * sc);
          g.lineTo(x, T - h);
          g.lineTo(x + 13 * sc, T + 3 * sc);
          g.lineTo(x, T + 9 * sc);
        },
        x - 13 * sc,
        T - h,
        x + 13 * sc,
        T + 9 * sc,
        0.5 + i * 0.08
      );
    }
    for (let i = -3; i <= 3; i++) {
      const x = cx + i * step * 1.3;
      const h = (20 - Math.abs(i) * 2.5) * sc;
      drawChromeShape(
        ctx,
        (g) => {
          g.moveTo(x - 11 * sc, B - 2 * sc);
          g.lineTo(x, B + h);
          g.lineTo(x + 11 * sc, B - 2 * sc);
        },
        x - 11 * sc,
        B - 2 * sc,
        x + 11 * sc,
        B + h,
        0.4
      );
    }
  }
}

/**
 * Native-resolution, zero-stretch, live-animated Canvas2D Profile Card Frame component.
 * Uses ResizeObserver to match the exact card dimensions at devicePixelRatio, and IntersectionObserver
 * to pause off-screen animations so the Settings catalog stays 60fps.
 */
export const CardFrameCanvas: React.FC<{ frameId: CardFrameId }> = ({ frameId }) => {
  const gameMode = usePlayerStore((s) => s.settings.gameMode);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;

    const isAnim = !gameMode && ANIMATED_CARD_IDS.has(frameId);
    let rafId = 0;
    let visible = true;
    let startTs = performance.now();
    let lastDrawTs = 0;

    let cardW = 0;
    let cardH = 0;
    let padX = 24;
    let padTop = 48;
    let padBot = 24;
    let totalW = 0;
    let totalH = 0;

    const syncSize = () => {
      // Use clientWidth/clientHeight (true layout dimensions, 100% immune to Framer Motion transform: scale()!)
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (w < 10 || h < 10) return false;
      cardW = w;
      cardH = h;
      padTop = Math.max(38, Math.min(84, Math.round(cardH * 0.34)));
      padBot = Math.max(16, Math.min(38, Math.round(cardH * 0.16)));
      padX = Math.max(20, Math.min(44, Math.round(cardW * 0.055)));
      totalW = cardW + padX * 2;
      totalH = cardH + padTop + padBot;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.style.left = `${-padX}px`;
      canvas.style.top = `${-padTop}px`;
      canvas.style.width = `${totalW}px`;
      canvas.style.height = `${totalH}px`;
      const pw = Math.max(1, Math.round(totalW * dpr));
      const ph = Math.max(1, Math.round(totalH * dpr));
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        renderCardFrameToCanvas(ctx, frameId, totalW, totalH, padX, padTop, cardW, cardH, (performance.now() - startTs) / 1000);
      }
      return true;
    };

    const tick = (now: number) => {
      if (!isAnim) return;
      rafId = requestAnimationFrame(tick);
      if (!visible || totalW < 10) return;
      // 30fps on small catalog tiles, silky 60fps on full Hero Profile Cards!
      const minDelta = cardW < 340 ? 33 : 16;
      if (now - lastDrawTs < minDelta) return;
      lastDrawTs = now;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderCardFrameToCanvas(ctx, frameId, totalW, totalH, padX, padTop, cardW, cardH, (now - startTs) / 1000);
    };

    const ro = new ResizeObserver(() => {
      syncSize();
    });
    ro.observe(host);

    const io = new IntersectionObserver(
      (entries) => {
        visible = entries.some((e) => e.isIntersecting);
      },
      { threshold: 0.01 }
    );
    io.observe(host);

    syncSize();
    if (isAnim) {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
    };
  }, [frameId, gameMode]);

  return (
    <div ref={hostRef} className="pointer-events-none select-none absolute inset-0 rounded-[inherit] z-20">
      <canvas ref={canvasRef} className="pointer-events-none select-none absolute z-20 max-w-none" aria-hidden="true" />
    </div>
  );
};
