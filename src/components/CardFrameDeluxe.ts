import type { CardFrameId } from './ProfileFrames';

export const DELUXE_CARD_FRAME_IDS = new Set<string>([
  'pastel-bows-card',
  'bunny-pastel-card',
  'angel-pink-card',
  'kitten-lace-card',
  'noir-butterflies-card',
  'archive-silver-wing-card',
  'noir-ribbon-chrome-card',
  'manga-chain-spiral-card',
  'obsidian-thorn-rose-card',
  'smoke-silver-filigree-card',
  'graphite-chrome-shards-card',
  'crimson-velvet-bows-card',
  'scarlet-thorn-crown-card',
  'ruby-gothic-wings-card',
  'emerald-vine-crystal-card',
  'jade-cyber-sigil-card',
  'sapphire-celestial-card',
  'cyber-amethyst-shard-card',
  'inferno-flame-card',
  'blue-hellfire-card'
]);

function h01(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function drawRoundedPerimeter(
  ctx: CanvasRenderingContext2D,
  L: number,
  T: number,
  W: number,
  H: number,
  rad: number
) {
  const r = Math.min(rad, W * 0.45, H * 0.45);
  ctx.beginPath();
  ctx.moveTo(L + r, T);
  ctx.lineTo(L + W - r, T);
  ctx.quadraticCurveTo(L + W, T, L + W, T + r);
  ctx.lineTo(L + W, T + H - r);
  ctx.quadraticCurveTo(L + W, T + H, L + W - r, T + H);
  ctx.lineTo(L + r, T + H);
  ctx.quadraticCurveTo(L, T + H, L, T + H - r);
  ctx.lineTo(L, T + r);
  ctx.quadraticCurveTo(L, T, L + r, T);
  ctx.closePath();
}

function drawRimGlow(
  ctx: CanvasRenderingContext2D,
  L: number,
  T: number,
  W: number,
  H: number,
  rad: number,
  strokeColor: string,
  glowColor: string,
  lineWidth = 1.6
) {
  ctx.save();
  drawRoundedPerimeter(ctx, L, T, W, H, rad);
  ctx.shadowColor = glowColor;
  ctx.shadowBlur = 16;
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
  ctx.restore();
}

function drawSparkleStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  alpha: number
) {
  if (alpha <= 0.02 || r <= 0.4) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.shadowColor = color;
  ctx.shadowBlur = r * 2.4;
  ctx.fillStyle = color;
  ctx.beginPath();
  const ir = r * 0.22;
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4;
    const rad = i % 2 === 0 ? r : ir;
    const px = Math.cos(ang) * rad;
    const py = Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

interface WingColors {
  base: string;
  mid: string;
  tip: string;
  rim: string;
  shaft: string;
  shadow: string;
}

function drawSingleFeather(
  ctx: CanvasRenderingContext2D,
  len: number,
  wid: number,
  curve: number,
  pal: WingColors
) {
  ctx.save();
  const g = ctx.createLinearGradient(0, 0, len, curve);
  g.addColorStop(0, pal.base);
  g.addColorStop(0.58, pal.mid);
  g.addColorStop(0.92, pal.tip);
  g.addColorStop(1, pal.rim);

  ctx.shadowColor = pal.shadow;
  ctx.shadowBlur = 9;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * 0.3, -wid, len * 0.78, -wid * 0.65 + curve * 0.5, len, curve);
  ctx.bezierCurveTo(len * 0.74, wid * 0.72 + curve * 0.65, len * 0.28, wid * 0.85, 0, 0);
  ctx.closePath();
  ctx.fill();

  // Soft rim highlight
  ctx.shadowBlur = 0;
  ctx.strokeStyle = pal.rim;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 0.85;
  ctx.stroke();

  // Central quill shaft
  ctx.globalAlpha = 0.72;
  ctx.strokeStyle = pal.shaft;
  ctx.lineWidth = Math.max(0.7, wid * 0.08);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.52, curve * 0.35, len * 0.94, curve * 0.96);
  ctx.stroke();

  // Subtle barb texture lines
  ctx.globalAlpha = 0.25;
  ctx.lineWidth = 0.65;
  for (let i = 1; i <= 5; i++) {
    const f = i / 6;
    const bx = len * f;
    const by = curve * f * f;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + len * 0.09, by - wid * (1 - f * 0.55) * 0.7);
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + len * 0.09, by + wid * (1 - f * 0.55) * 0.7);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draws a grand, lush, multi-layered volumetric wing spanning outward from (ox, oy).
 * dir = 1 (right wing), -1 (left wing).
 */
function drawGrandWing(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  dir: 1 | -1,
  scale: number,
  flapAngle: number,
  pal: WingColors
) {
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(dir, 1);
  ctx.rotate(flapAngle);

  // Back primary flight feathers (10 long dramatic feathers)
  for (let i = 9; i >= 0; i--) {
    const f = i / 9;
    const ang = -0.46 + f * 1.18;
    const len = (118 - Math.abs(f - 0.28) * 52) * scale;
    const wid = (13.5 - f * 3.5) * scale;
    const curve = (-14 + f * 26) * scale;
    ctx.save();
    ctx.translate(f * 16 * scale, f * 7 * scale);
    ctx.rotate(ang);
    drawSingleFeather(ctx, len, wid, curve, pal);
    ctx.restore();
  }

  // Front layered covert feathers (7 plush shorter feathers for real 3D depth)
  for (let i = 6; i >= 0; i--) {
    const f = i / 6;
    const ang = -0.34 + f * 0.98;
    const len = (68 - f * 24) * scale;
    const wid = (11.5 - f * 2.5) * scale;
    const curve = (-8 + f * 15) * scale;
    ctx.save();
    ctx.translate((6 + f * 14) * scale, (3 + f * 5) * scale);
    ctx.rotate(ang);
    drawSingleFeather(ctx, len, wid, curve, pal);
    ctx.restore();
  }

  ctx.restore();
}

interface BowColors {
  light: string;
  mid: string;
  dark: string;
  rim: string;
  gemLight: string;
  gemDark: string;
}

/**
 * Draws a lush volumetric 3D satin ribbon bow with fluttering tails & faceted heart gem.
 */
function drawSatinBow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  sc: number,
  t: number,
  pal: BowColors
) {
  const sway = Math.sin(t * 2.1) * 0.08;
  ctx.save();
  ctx.translate(cx, cy);

  // Fluttering silk tails
  for (const dir of [-1, 1] as const) {
    ctx.save();
    ctx.scale(dir, 1);
    ctx.rotate(sway * dir);
    const tg = ctx.createLinearGradient(0, 0, 32 * sc, 54 * sc);
    tg.addColorStop(0, pal.dark);
    tg.addColorStop(0.45, pal.mid);
    tg.addColorStop(0.85, pal.light);
    tg.addColorStop(1, pal.mid);
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.moveTo(4 * sc, 3 * sc);
    ctx.bezierCurveTo(22 * sc, 16 * sc, 36 * sc, 34 * sc, 42 * sc, 52 * sc);
    ctx.lineTo(29 * sc, 46 * sc);
    ctx.lineTo(22 * sc, 56 * sc);
    ctx.bezierCurveTo(16 * sc, 36 * sc, 10 * sc, 18 * sc, 0, 6 * sc);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = pal.rim;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 0.9 * sc;
    ctx.stroke();
    ctx.restore();
  }

  // Volumetric left & right satin loops
  for (const dir of [-1, 1] as const) {
    ctx.save();
    ctx.scale(dir, 1);
    ctx.rotate(sway * 0.45 * dir);
    const lg = ctx.createRadialGradient(22 * sc, -10 * sc, 2 * sc, 24 * sc, -4 * sc, 46 * sc);
    lg.addColorStop(0, pal.light);
    lg.addColorStop(0.55, pal.mid);
    lg.addColorStop(1, pal.dark);
    ctx.shadowColor = 'rgba(0,0,0,0.62)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(3 * sc, -2 * sc);
    ctx.bezierCurveTo(20 * sc, -30 * sc, 54 * sc, -24 * sc, 52 * sc, -2 * sc);
    ctx.bezierCurveTo(50 * sc, 18 * sc, 20 * sc, 18 * sc, 3 * sc, 4 * sc);
    ctx.closePath();
    ctx.fill();

    // Inner crease shadow for true 3D satin fold
    ctx.shadowBlur = 0;
    const cg = ctx.createLinearGradient(6 * sc, 0, 42 * sc, -4 * sc);
    cg.addColorStop(0, pal.dark);
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cg;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.moveTo(6 * sc, 0);
    ctx.quadraticCurveTo(26 * sc, -8 * sc, 42 * sc, -2 * sc);
    ctx.quadraticCurveTo(26 * sc, 6 * sc, 6 * sc, 2 * sc);
    ctx.closePath();
    ctx.fill();

    // Glossy specular sheen along upper fold
    ctx.globalAlpha = 0.65;
    ctx.strokeStyle = pal.rim;
    ctx.lineWidth = 1.4 * sc;
    ctx.beginPath();
    ctx.moveTo(10 * sc, -7 * sc);
    ctx.bezierCurveTo(24 * sc, -22 * sc, 44 * sc, -18 * sc, 46 * sc, -4 * sc);
    ctx.stroke();
    ctx.restore();
  }

  // Center silk knot
  const kg = ctx.createRadialGradient(-2 * sc, -3 * sc, 1, 0, 0, 14 * sc);
  kg.addColorStop(0, pal.light);
  kg.addColorStop(0.6, pal.mid);
  kg.addColorStop(1, pal.dark);
  ctx.fillStyle = kg;
  ctx.beginPath();
  ctx.ellipse(0, 1 * sc, 10 * sc, 11 * sc, 0, 0, Math.PI * 2);
  ctx.fill();

  // Faceted Heart Crystal Gem right in the center
  ctx.save();
  ctx.translate(0, 2 * sc);
  const hg = ctx.createRadialGradient(-2 * sc, -3 * sc, 1, 0, 0, 11 * sc);
  hg.addColorStop(0, '#ffffff');
  hg.addColorStop(0.35, pal.gemLight);
  hg.addColorStop(1, pal.gemDark);
  ctx.shadowColor = pal.gemLight;
  ctx.shadowBlur = 12;
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.moveTo(0, 8 * sc);
  ctx.bezierCurveTo(-11 * sc, 1 * sc, -11 * sc, -9 * sc, -4.5 * sc, -9 * sc);
  ctx.bezierCurveTo(-1.5 * sc, -9 * sc, 0, -6.5 * sc, 0, -5 * sc);
  ctx.bezierCurveTo(0, -6.5 * sc, 1.5 * sc, -9 * sc, 4.5 * sc, -9 * sc);
  ctx.bezierCurveTo(11 * sc, -9 * sc, 11 * sc, 1 * sc, 0, 8 * sc);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.globalAlpha = 0.8;
  ctx.lineWidth = 0.9 * sc;
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

interface VolumetricRoseColors {
  deep: string;
  mid: string;
  light: string;
  rim: string;
  leafDark: string;
  leafLight: string;
}

function drawVolumetricRose(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rot: number,
  pal: VolumetricRoseColors
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);

  // Back leaves
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.4;
    ctx.save();
    ctx.rotate(a);
    const lg = ctx.createLinearGradient(0, 0, radius * 1.65, 0);
    lg.addColorStop(0, pal.leafDark);
    lg.addColorStop(1, pal.leafLight);
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(radius * 0.4, 0);
    ctx.quadraticCurveTo(radius * 1.05, -radius * 0.48, radius * 1.62, 0);
    ctx.quadraticCurveTo(radius * 1.05, radius * 0.48, radius * 0.4, 0);
    ctx.fill();
    ctx.restore();
  }

  // 3 concentric spiral rings of sculpted petals
  const rings = [
    { count: 7, r: radius * 0.95, pr: radius * 0.56, c0: pal.deep, c1: pal.mid },
    { count: 6, r: radius * 0.62, pr: radius * 0.44, c0: pal.mid, c1: pal.light },
    { count: 5, r: radius * 0.30, pr: radius * 0.28, c0: pal.deep, c1: pal.rim }
  ];

  rings.forEach((ring, ri) => {
    for (let i = 0; i < ring.count; i++) {
      const a = (i / ring.count) * Math.PI * 2 + ri * 0.62;
      ctx.save();
      ctx.rotate(a);
      const px = ring.r * 0.48;
      const g = ctx.createRadialGradient(px + ring.pr * 0.35, 0, 1, px, 0, ring.pr * 1.3);
      g.addColorStop(0, ring.c1);
      g.addColorStop(0.72, ring.c0);
      g.addColorStop(1, pal.deep);
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 5;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(px, 0, ring.pr * 0.95, ring.pr * 0.72, 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = pal.rim;
      ctx.globalAlpha = ri === 0 ? 0.35 : 0.6;
      ctx.lineWidth = 0.75;
      ctx.stroke();
      ctx.restore();
    }
  });

  // Inner rose bud core
  const cg = ctx.createRadialGradient(-radius * 0.05, -radius * 0.05, 0.5, 0, 0, radius * 0.22);
  cg.addColorStop(0, pal.rim);
  cg.addColorStop(0.6, pal.mid);
  cg.addColorStop(1, pal.deep);
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Draws a hanging pearl garland or metallic chain between (x1,y1) and (x2,y2) with gentle physical sway.
 */
function drawDrapedChain(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  sag: number,
  steps: number,
  beadR: number,
  mode: 'pearl' | 'silver' | 'gold' | 'ruby',
  swayOffset = 0
) {
  const mx = (x1 + x2) * 0.5 + swayOffset;
  const my = (y1 + y2) * 0.5 + sag;

  // Fine connecting wire
  ctx.save();
  ctx.strokeStyle =
    mode === 'gold'
      ? 'rgba(253,224,71,0.5)'
      : mode === 'ruby'
        ? 'rgba(251,113,133,0.45)'
        : 'rgba(226,232,240,0.45)';
  ctx.lineWidth = Math.max(0.7, beadR * 0.35);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(mx, my, x2, y2);
  ctx.stroke();

  for (let i = 1; i < steps; i++) {
    const f = i / steps;
    const inv = 1 - f;
    const px = inv * inv * x1 + 2 * inv * f * mx + f * f * x2;
    const py = inv * inv * y1 + 2 * inv * f * my + f * f * y2;

    if (mode === 'pearl') {
      const g = ctx.createRadialGradient(px - beadR * 0.3, py - beadR * 0.35, 0.2, px, py, beadR);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.55, '#fce7f3');
      g.addColorStop(1, '#9d6b80');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, beadR, 0, Math.PI * 2);
      ctx.fill();
    } else if (mode === 'ruby') {
      const g = ctx.createRadialGradient(px - beadR * 0.25, py - beadR * 0.25, 0.2, px, py, beadR);
      g.addColorStop(0, '#ffe4e6');
      g.addColorStop(0.5, '#e11d48');
      g.addColorStop(1, '#4c0519');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, beadR, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Interlocked metallic oval link
      const tx = 2 * inv * (mx - x1) + 2 * f * (x2 - mx);
      const ty = 2 * inv * (my - y1) + 2 * f * (y2 - my);
      const ang = Math.atan2(ty, tx);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang);
      ctx.strokeStyle = i % 2 === 0 ? '#f4f4f5' : '#71717a';
      ctx.lineWidth = Math.max(1.1, beadR * 0.55);
      ctx.beginPath();
      ctx.ellipse(0, 0, beadR * 1.45, beadR * 0.72, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();
}

/**
 * Draws a live flapping gothic/pastel butterfly at (x, y).
 */
function drawButterfly(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  rot: number,
  flapPhase: number,
  wingDark: string,
  wingLight: string,
  rim: string
) {
  const flap = 0.42 + 0.58 * Math.abs(Math.sin(flapPhase));
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);

  for (const dir of [-1, 1] as const) {
    ctx.save();
    ctx.scale(dir * flap, 1);

    // Upper wing
    const ug = ctx.createRadialGradient(size * 0.45, -size * 0.3, 1, size * 0.45, -size * 0.2, size * 1.15);
    ug.addColorStop(0, wingLight);
    ug.addColorStop(0.62, wingDark);
    ug.addColorStop(1, '#09090b');
    ctx.shadowColor = rim;
    ctx.shadowBlur = 8;
    ctx.fillStyle = ug;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(size * 0.3, -size * 1.15, size * 1.35, -size * 0.95, size * 1.15, -size * 0.08);
    ctx.bezierCurveTo(size * 0.9, size * 0.16, size * 0.35, size * 0.12, 0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rim;
    ctx.lineWidth = 0.9;
    ctx.stroke();

    // Lower wing
    ctx.shadowBlur = 0;
    ctx.fillStyle = ug;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(size * 0.85, size * 0.08, size * 0.95, size * 0.85, size * 0.35, size * 0.92);
    ctx.bezierCurveTo(size * 0.1, size * 0.72, 0, size * 0.35, 0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rim;
    ctx.lineWidth = 0.8;
    ctx.stroke();

    ctx.restore();
  }

  // Body
  ctx.fillStyle = rim;
  ctx.beginPath();
  ctx.ellipse(0, 0, size * 0.1, size * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Draws a faceted 3D gemstone crystal cluster.
 */
function drawCrystalCluster(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  sc: number,
  baseRot: number,
  pal: { dark: string; mid: string; bright: string; glow: string }
) {
  const shards = [
    { ang: -0.45, len: 34, wid: 10 },
    { ang: 0.02, len: 48, wid: 13 },
    { ang: 0.42, len: 31, wid: 9 },
    { ang: -0.82, len: 22, wid: 7 },
    { ang: 0.78, len: 24, wid: 7 }
  ];
  ctx.save();
  ctx.translate(ox, oy);
  ctx.rotate(baseRot);
  for (const s of shards) {
    ctx.save();
    ctx.rotate(s.ang);
    const L = s.len * sc;
    const W = s.wid * sc;
    ctx.shadowColor = pal.glow;
    ctx.shadowBlur = 12;

    // Left lit facet
    const lg = ctx.createLinearGradient(-W, 0, 0, -L);
    lg.addColorStop(0, pal.mid);
    lg.addColorStop(1, pal.bright);
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-W * 0.65, -L * 0.25);
    ctx.lineTo(-W * 0.42, -L * 0.78);
    ctx.lineTo(0, -L);
    ctx.closePath();
    ctx.fill();

    // Right shaded facet
    const rg = ctx.createLinearGradient(0, -L, W, 0);
    rg.addColorStop(0, pal.mid);
    rg.addColorStop(1, pal.dark);
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -L);
    ctx.lineTo(W * 0.48, -L * 0.74);
    ctx.lineTo(W * 0.68, -L * 0.22);
    ctx.closePath();
    ctx.fill();

    // Crisp white specular ridge
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = 0.9 * sc;
    ctx.beginPath();
    ctx.moveTo(0, -L * 0.12);
    ctx.lineTo(0, -L);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/**
 * REALISTIC MULTI-LAYER VOLUMETRIC BURNING FIRE (Inferno Orange or Spectral Blue)
 * Uses layered additive turbulence tongues + hot core + rising live embers!
 */
function drawVolumetricBurningFire(
  ctx: CanvasRenderingContext2D,
  L: number,
  T: number,
  R: number,
  B: number,
  W: number,
  H: number,
  sc: number,
  t: number,
  variant: 'orange' | 'blue'
) {
  const isBlue = variant === 'blue';
  const cOuter = isBlue ? 'rgba(29, 78, 216, 0.52)' : 'rgba(185, 28, 28, 0.56)';
  const cMid = isBlue ? 'rgba(56, 189, 248, 0.72)' : 'rgba(249, 115, 22, 0.78)';
  const cCore = isBlue ? 'rgba(224, 242, 254, 0.92)' : 'rgba(254, 240, 138, 0.92)';
  const cRim = isBlue ? '#38bdf8' : '#fb923c';
  const cGlow = isBlue ? 'rgba(56, 189, 248, 0.72)' : 'rgba(249, 115, 22, 0.75)';

  // Charred metallic forged rim
  drawRimGlow(ctx, L, T, W, H, Math.min(26, H * 0.18), cRim, cGlow, 2.2 * sc);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Ambient heat halo along top edge
  const halo = ctx.createLinearGradient(0, T - 44 * sc, 0, T + 18 * sc);
  halo.addColorStop(0, 'rgba(0,0,0,0)');
  halo.addColorStop(0.55, isBlue ? 'rgba(37,99,235,0.22)' : 'rgba(220,38,38,0.22)');
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(L - 12 * sc, T - 44 * sc, W + 24 * sc, 62 * sc);

  // Continuous overlapping rising flame tongues across the entire top edge
  const count = Math.max(14, Math.min(44, Math.round(W / (17 * sc))));
  const layers = [
    { color: cOuter, hMul: 1.38, wMul: 1.45, speed: 3.1, blur: 10 * sc },
    { color: cMid, hMul: 0.96, wMul: 1.0, speed: 4.3, blur: 5 * sc },
    { color: cCore, hMul: 0.52, wMul: 0.55, speed: 5.6, blur: 2.5 * sc }
  ];

  for (const lay of layers) {
    ctx.save();
    ctx.shadowColor = cGlow;
    ctx.shadowBlur = lay.blur;
    ctx.fillStyle = lay.color;

    for (let i = 0; i <= count; i++) {
      const f = i / count;
      const x = L + f * W;
      const seed = i * 3.71;
      // Higher flames at corners & center crest for dramatic silhouette!
      const edgeBoost = 1 + 0.52 * Math.pow(Math.abs(f - 0.5) * 2, 2.2) + 0.35 * Math.exp(-Math.pow((f - 0.5) * 5, 2));
      const wave1 = Math.sin(t * lay.speed + seed) * 0.5 + 0.5;
      const wave2 = Math.cos(t * (lay.speed * 1.47) + seed * 1.9) * 0.5 + 0.5;
      const fh = (18 + 26 * wave1 + 12 * wave2) * edgeBoost * lay.hMul * sc;
      const fw = (14 + 8 * wave2) * lay.wMul * sc;
      const sway = Math.sin(t * (lay.speed * 0.9) + seed * 2.3) * 9 * sc;

      ctx.beginPath();
      ctx.moveTo(x - fw, T + 5 * sc);
      ctx.bezierCurveTo(
        x - fw * 0.72,
        T - fh * 0.42,
        x - fw * 0.15 + sway * 0.6,
        T - fh * 0.78,
        x + sway,
        T - fh
      );
      ctx.bezierCurveTo(
        x + fw * 0.25 + sway * 0.5,
        T - fh * 0.68,
        x + fw * 0.78,
        T - fh * 0.35,
        x + fw,
        T + 5 * sc
      );
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Side flame licks streaming up along left & right edges (upper 68% of card!)
  const sideCount = Math.max(5, Math.min(12, Math.round((H * 0.65) / (18 * sc))));
  for (const side of [-1, 1] as const) {
    const bx = side === -1 ? L : R;
    for (let i = 0; i < sideCount; i++) {
      const f = i / Math.max(1, sideCount - 1);
      const by = T + 10 * sc + f * H * 0.62;
      const falloff = 1 - f * 0.75;
      const seed = i * 5.3 + (side === 1 ? 31 : 0);
      const flicker = 0.65 + 0.35 * Math.sin(t * 5.2 + seed);
      const fh = (26 + 16 * flicker) * falloff * sc;
      const fw = (8 + 5 * flicker) * falloff * sc;
      const outX = side * (6 + 9 * Math.sin(t * 3.8 + seed)) * falloff * sc;

      const sg = ctx.createLinearGradient(bx, by + 4 * sc, bx + outX, by - fh);
      sg.addColorStop(0, cCore);
      sg.addColorStop(0.45, cMid);
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(bx - side * 2 * sc, by + 6 * sc);
      ctx.quadraticCurveTo(bx + side * fw, by - fh * 0.45, bx + outX, by - fh);
      ctx.quadraticCurveTo(bx - side * fw * 0.3, by - fh * 0.35, bx - side * 2 * sc, by + 6 * sc);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Rising glowing ember sparks
  const emberCount = W < 340 ? 16 : 36;
  for (let i = 0; i < emberCount; i++) {
    const prog = (t * (0.34 + h01(i + 1) * 0.35) + h01(i + 11)) % 1;
    const ex = L + h01(i + 23) * W + Math.sin(t * 3 + i * 2) * 14 * sc;
    const ey = T + 6 * sc - prog * 68 * sc;
    const ea = Math.sin(prog * Math.PI) * 0.95;
    const er = (1.1 + h01(i + 37) * 1.9) * (1 - prog * 0.45) * sc;
    ctx.fillStyle = isBlue ? `rgba(186, 230, 253, ${ea.toFixed(2)})` : `rgba(253, 224, 71, ${ea.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(ex, ey, er, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Draws a plush Discord-style cute animal head/ears resting atop the top edge of the card (like Ref #3!).
 */
function drawPlushPetTopper(
  ctx: CanvasRenderingContext2D,
  L: number,
  T: number,
  R: number,
  W: number,
  H: number,
  sc: number,
  t: number,
  kind: 'bunny' | 'kitten'
) {
  const cx = L + W * 0.5;
  const span = Math.min(W * 0.72, 340 * sc);
  const earTwitch = Math.sin(t * 2.4) * 0.055;
  const breathe = Math.sin(t * 1.8) * 1.8 * sc;

  // Soft blush rim around card
  drawRimGlow(
    ctx,
    L,
    T,
    W,
    H,
    Math.min(26, H * 0.18),
    'rgba(251, 207, 232, 0.72)',
    'rgba(244, 114, 182, 0.45)',
    2 * sc
  );

  ctx.save();

  // Fluffy plush ears rising ABOVE the top edge
  for (const dir of [-1, 1] as const) {
    ctx.save();
    const ex = cx + dir * span * 0.34;
    const ey = T - 8 * sc + breathe;
    ctx.translate(ex, ey);
    ctx.rotate(dir * (kind === 'bunny' ? 0.24 : 0.32) + earTwitch * dir);

    const earH = (kind === 'bunny' ? 56 : 36) * sc;
    const earW = (kind === 'bunny' ? 18 : 22) * sc;

    // Outer snowy plush fur
    const fg = ctx.createRadialGradient(0, -earH * 0.45, 2, 0, -earH * 0.4, earH);
    fg.addColorStop(0, '#ffffff');
    fg.addColorStop(0.75, '#fdf2f8');
    fg.addColorStop(1, '#f9a8d4');
    ctx.shadowColor = 'rgba(244, 114, 182, 0.45)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = fg;
    ctx.beginPath();
    if (kind === 'bunny') {
      ctx.ellipse(0, -earH * 0.48, earW, earH * 0.58, 0, 0, Math.PI * 2);
    } else {
      ctx.moveTo(-earW, 4 * sc);
      ctx.quadraticCurveTo(-earW * 0.65, -earH * 0.9, 0, -earH);
      ctx.quadraticCurveTo(earW * 0.65, -earH * 0.9, earW, 4 * sc);
      ctx.closePath();
    }
    ctx.fill();

    // Inner soft pink ear velvet
    ctx.shadowBlur = 0;
    const ig = ctx.createLinearGradient(0, -earH * 0.85, 0, 0);
    ig.addColorStop(0, '#fbcfe8');
    ig.addColorStop(1, '#f472b6');
    ctx.fillStyle = ig;
    ctx.beginPath();
    if (kind === 'bunny') {
      ctx.ellipse(0, -earH * 0.45, earW * 0.56, earH * 0.42, 0, 0, Math.PI * 2);
    } else {
      ctx.moveTo(-earW * 0.55, 0);
      ctx.quadraticCurveTo(-earW * 0.35, -earH * 0.62, 0, -earH * 0.72);
      ctx.quadraticCurveTo(earW * 0.35, -earH * 0.62, earW * 0.55, 0);
      ctx.closePath();
    }
    ctx.fill();
    ctx.restore();
  }

  // Fluffy cloud-like fur ridge resting across the top border
  const bodyG = ctx.createLinearGradient(cx, T - 32 * sc, cx, T + 12 * sc);
  bodyG.addColorStop(0, '#ffffff');
  bodyG.addColorStop(0.7, '#fff1f5');
  bodyG.addColorStop(1, '#fbcfe8');
  ctx.shadowColor = 'rgba(0,0,0,0.42)';
  ctx.shadowBlur = 14;
  ctx.fillStyle = bodyG;
  ctx.beginPath();
  ctx.moveTo(cx - span * 0.52, T + 6 * sc);
  ctx.bezierCurveTo(
    cx - span * 0.48,
    T - 26 * sc + breathe,
    cx + span * 0.48,
    T - 26 * sc + breathe,
    cx + span * 0.52,
    T + 6 * sc
  );
  // Soft scalloped plush fur bottom edge hugging the card
  const scallops = 7;
  for (let i = scallops - 1; i >= 0; i--) {
    const x1 = cx - span * 0.52 + ((i + 1) / scallops) * (span * 1.04);
    const x0 = cx - span * 0.52 + (i / scallops) * (span * 1.04);
    ctx.quadraticCurveTo((x0 + x1) * 0.5, T + 12 * sc, x0, T + 5 * sc);
  }
  ctx.closePath();
  ctx.fill();

  // Cute minimal plush paws gripping the top edge on left & right
  ctx.shadowBlur = 6;
  for (const dir of [-1, 1] as const) {
    const px = cx + dir * span * 0.3;
    const py = T + 4 * sc + breathe * 0.4;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = 'rgba(244, 114, 182, 0.55)';
    ctx.lineWidth = 1.1 * sc;
    ctx.beginPath();
    ctx.ellipse(px, py, 16 * sc, 10 * sc, dir * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Tiny paw toe lines
    ctx.beginPath();
    ctx.moveTo(px - 4 * sc, py + 2 * sc);
    ctx.lineTo(px - 5 * sc, py + 7 * sc);
    ctx.moveTo(px + 4 * sc, py + 2 * sc);
    ctx.lineTo(px + 5 * sc, py + 7 * sc);
    ctx.stroke();
  }

  // Soft blush cheeks + tiny bow/tiara detail
  ctx.shadowBlur = 0;
  for (const dir of [-1, 1] as const) {
    const bg = ctx.createRadialGradient(cx + dir * 24 * sc, T - 7 * sc + breathe, 1, cx + dir * 24 * sc, T - 7 * sc + breathe, 11 * sc);
    bg.addColorStop(0, 'rgba(244, 114, 182, 0.55)');
    bg.addColorStop(1, 'rgba(244, 114, 182, 0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(cx + dir * 24 * sc, T - 7 * sc + breathe, 11 * sc, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mini pearl bows on ears or center
  const bowPal: BowColors = {
    light: '#fff1f7',
    mid: '#f9a8d4',
    dark: '#be185d',
    rim: '#ffffff',
    gemLight: '#fbcfe8',
    gemDark: '#db2777'
  };
  if (kind === 'kitten') {
    drawSatinBow(ctx, cx - span * 0.28, T - 14 * sc + breathe, sc * 0.42, t, bowPal);
    drawSatinBow(ctx, cx + span * 0.28, T - 14 * sc + breathe, sc * 0.42, t + 1.2, bowPal);
  } else {
    drawSatinBow(ctx, cx, T - 15 * sc + breathe, sc * 0.48, t, bowPal);
  }

  // Side pearl lace drapes
  drawDrapedChain(ctx, L + 6 * sc, T + 12 * sc, L - 2 * sc, T + H * 0.45, 10 * sc, 7, 2.3 * sc, 'pearl', Math.sin(t * 1.6) * 2 * sc);
  drawDrapedChain(ctx, R - 6 * sc, T + 12 * sc, R + 2 * sc, T + H * 0.45, 10 * sc, 7, 2.3 * sc, 'pearl', -Math.sin(t * 1.6) * 2 * sc);

  // Twinkling sparkles
  for (let i = 0; i < 9; i++) {
    const sx = cx + (h01(i * 3 + 1) - 0.5) * span * 1.45;
    const sy = T - 8 * sc - h01(i * 5 + 2) * 44 * sc;
    const tw = 0.25 + 0.75 * Math.pow(Math.sin(t * 2.6 + i * 1.7) * 0.5 + 0.5, 2);
    drawSparkleStar(ctx, sx, sy, (4.2 + h01(i + 9) * 3.5) * sc, i % 2 === 0 ? '#fef08a' : '#fbcfe8', tw);
  }

  ctx.restore();
}

/**
 * Draws volumetric 3D ringed planets & drifting translucent nebula clouds above the card (like Ref #6!).
 */
function drawPlanetsAndClouds(
  ctx: CanvasRenderingContext2D,
  L: number,
  T: number,
  R: number,
  W: number,
  H: number,
  sc: number,
  t: number,
  variant: 'silver' | 'sapphire'
) {
  const isSapphire = variant === 'sapphire';
  const rimCol = isSapphire ? 'rgba(96, 165, 250, 0.75)' : 'rgba(226, 232, 240, 0.65)';
  const glowCol = isSapphire ? 'rgba(59, 130, 246, 0.55)' : 'rgba(203, 213, 225, 0.45)';
  drawRimGlow(ctx, L, T, W, H, Math.min(26, H * 0.18), rimCol, glowCol, 1.8 * sc);

  const bob1 = Math.sin(t * 1.1) * 3.2 * sc;
  const bob2 = Math.cos(t * 1.35) * 2.8 * sc;

  // Back ambient stellar mist behind planets
  ctx.save();
  const mist = ctx.createRadialGradient(L + W * 0.34, T - 12 * sc, 6, L + W * 0.34, T - 12 * sc, Math.min(W * 0.48, 220 * sc));
  mist.addColorStop(0, isSapphire ? 'rgba(96, 165, 250, 0.36)' : 'rgba(241, 245, 249, 0.28)');
  mist.addColorStop(0.55, isSapphire ? 'rgba(37, 99, 235, 0.14)' : 'rgba(148, 163, 184, 0.10)');
  mist.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = mist;
  ctx.fillRect(L - 20 * sc, T - 76 * sc, W + 40 * sc, 96 * sc);

  // Giant Ringed Saturn Planet (top-left/center-left)
  const p1x = L + Math.min(W * 0.28, 175 * sc);
  const p1y = T - 18 * sc + bob1;
  const p1r = 34 * sc;

  // Back half of planetary ring
  ctx.save();
  ctx.translate(p1x, p1y);
  ctx.rotate(-0.34);
  ctx.strokeStyle = isSapphire ? 'rgba(147, 197, 253, 0.55)' : 'rgba(226, 232, 240, 0.55)';
  ctx.lineWidth = 5.5 * sc;
  ctx.beginPath();
  ctx.ellipse(0, 0, p1r * 1.88, p1r * 0.46, 0, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 3D Shaded Planet Sphere
  ctx.save();
  const pg1 = ctx.createRadialGradient(p1x - p1r * 0.32, p1y - p1r * 0.34, 2, p1x, p1y, p1r);
  if (isSapphire) {
    pg1.addColorStop(0, '#e0f2fe');
    pg1.addColorStop(0.42, '#60a5fa');
    pg1.addColorStop(0.82, '#1e3a8a');
    pg1.addColorStop(1, '#090e24');
  } else {
    pg1.addColorStop(0, '#ffffff');
    pg1.addColorStop(0.45, '#cbd5e1');
    pg1.addColorStop(0.84, '#475569');
    pg1.addColorStop(1, '#0f172a');
  }
  ctx.shadowColor = glowCol;
  ctx.shadowBlur = 18;
  ctx.fillStyle = pg1;
  ctx.beginPath();
  ctx.arc(p1x, p1y, p1r, 0, Math.PI * 2);
  ctx.fill();

  // Subtle atmospheric cloud bands clipped to planet
  ctx.clip();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 4 * sc;
  for (let b = -2; b <= 2; b++) {
    ctx.beginPath();
    ctx.moveTo(p1x - p1r, p1y + b * 10 * sc - 4 * sc);
    ctx.quadraticCurveTo(p1x, p1y + b * 10 * sc + 5 * sc, p1x + p1r, p1y + b * 10 * sc - 3 * sc);
    ctx.stroke();
  }
  ctx.restore();

  // Front half of planetary ring (wraps in front of sphere for real 3D!)
  ctx.save();
  ctx.translate(p1x, p1y);
  ctx.rotate(-0.34);
  const rg = ctx.createLinearGradient(-p1r * 1.9, 0, p1r * 1.9, 0);
  rg.addColorStop(0, 'rgba(255,255,255,0.12)');
  rg.addColorStop(0.5, isSapphire ? 'rgba(224,242,254,0.88)' : 'rgba(255,255,255,0.88)');
  rg.addColorStop(1, 'rgba(255,255,255,0.18)');
  ctx.strokeStyle = rg;
  ctx.lineWidth = 6 * sc;
  ctx.beginPath();
  ctx.ellipse(0, 0, p1r * 1.88, p1r * 0.46, 0, 0, Math.PI);
  ctx.stroke();
  ctx.restore();

  // Secondary Moon / Crescent (top-right)
  const p2x = R - Math.min(W * 0.22, 130 * sc);
  const p2y = T - 16 * sc + bob2;
  const p2r = 17 * sc;
  const pg2 = ctx.createRadialGradient(p2x - p2r * 0.3, p2y - p2r * 0.3, 1, p2x, p2y, p2r);
  pg2.addColorStop(0, '#ffffff');
  pg2.addColorStop(0.55, isSapphire ? '#93c5fd' : '#cbd5e1');
  pg2.addColorStop(1, isSapphire ? '#1e3a8a' : '#334155');
  ctx.shadowColor = glowCol;
  ctx.shadowBlur = 14;
  ctx.fillStyle = pg2;
  ctx.beginPath();
  ctx.arc(p2x, p2y, p2r, 0, Math.PI * 2);
  ctx.fill();

  // Soft volumetric drifting clouds hugging top-left, top-right & side edges
  ctx.shadowBlur = 0;
  const cloudPuffs = [
    { x: L + 16 * sc, y: T + 8 * sc, r: 26 * sc },
    { x: L + 38 * sc, y: T - 4 * sc, r: 22 * sc },
    { x: L + 6 * sc, y: T + 34 * sc, r: 20 * sc },
    { x: p2x - 28 * sc, y: T - 2 * sc, r: 20 * sc },
    { x: R - 20 * sc, y: T + 4 * sc, r: 24 * sc },
    { x: R - 4 * sc, y: T + 28 * sc, r: 18 * sc }
  ];
  for (let i = 0; i < cloudPuffs.length; i++) {
    const cp = cloudPuffs[i];
    const drift = Math.sin(t * 0.8 + i * 1.4) * 5 * sc;
    const cg = ctx.createRadialGradient(cp.x + drift, cp.y, 2, cp.x + drift, cp.y, cp.r);
    cg.addColorStop(0, isSapphire ? 'rgba(224,242,254,0.48)' : 'rgba(248,250,252,0.46)');
    cg.addColorStop(0.55, isSapphire ? 'rgba(147,197,253,0.20)' : 'rgba(203,213,225,0.20)');
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cp.x + drift, cp.y, cp.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hanging celestial silver chains with stars on sapphire variant
  if (isSapphire) {
    drawDrapedChain(ctx, L + 18 * sc, T + 2 * sc, L + W * 0.25, T + 2 * sc, 16 * sc, 8, 2 * sc, 'silver');
    drawDrapedChain(ctx, R - W * 0.25, T + 2 * sc, R - 18 * sc, T + 2 * sc, 16 * sc, 8, 2 * sc, 'silver');
  }

  // Twinkling stars
  for (let i = 0; i < 16; i++) {
    const sx = L + h01(i * 4 + 3) * W;
    const sy = T - 4 * sc - h01(i * 6 + 1) * 56 * sc;
    const tw = 0.2 + 0.8 * Math.pow(Math.sin(t * 2.4 + i * 1.9) * 0.5 + 0.5, 2);
    drawSparkleStar(ctx, sx, sy, (2.8 + h01(i + 7) * 3.8) * sc, isSapphire ? '#bae6fd' : '#ffffff', tw);
  }

  ctx.restore();
}

/**
 * Renders any of the 20 Deluxe Volumetric Discord-Style Animated Profile Card Frames!
 */
export function renderDeluxeCardFrame(
  ctx: CanvasRenderingContext2D,
  frameId: CardFrameId,
  L: number,
  T: number,
  W: number,
  H: number,
  t: number
): boolean {
  if (!DELUXE_CARD_FRAME_IDS.has(frameId)) return false;

  const R = L + W;
  const B = T + H;
  const cx = L + W * 0.5;
  const rad = Math.min(26, H * 0.2);
  // Adaptive scale factor: crisp on small 200px friend/settings cards AND majestic on 1360px hero cards!
  const sc = Math.max(0.48, Math.min(1.18, Math.min(W / 540, H / 165)));

  switch (frameId) {
    // 1. Розовые Бантики и Жемчуг
    case 'pastel-bows-card': {
      drawRimGlow(ctx, L, T, W, H, rad, 'rgba(249,168,212,0.78)', 'rgba(244,114,182,0.52)', 2 * sc);
      const pal: BowColors = {
        light: '#fff5fa',
        mid: '#f9a8d4',
        dark: '#be185d',
        rim: '#ffffff',
        gemLight: '#fbcfe8',
        gemDark: '#db2777'
      };
      const sway = Math.sin(t * 1.5) * 3 * sc;
      // Draped pearl garlands across the top edge
      drawDrapedChain(ctx, L + 22 * sc, T + 2 * sc, cx - 22 * sc, T + 2 * sc, 18 * sc, 11, 2.7 * sc, 'pearl', sway);
      drawDrapedChain(ctx, cx + 22 * sc, T + 2 * sc, R - 22 * sc, T + 2 * sc, 18 * sc, 11, 2.7 * sc, 'pearl', -sway);
      // Side pearl & ribbon drapes
      drawDrapedChain(ctx, L + 4 * sc, T + 16 * sc, L + 2 * sc, T + H * 0.62, 12 * sc, 9, 2.5 * sc, 'pearl', sway * 0.6);
      drawDrapedChain(ctx, R - 4 * sc, T + 16 * sc, R - 2 * sc, T + H * 0.62, 12 * sc, 9, 2.5 * sc, 'pearl', -sway * 0.6);
      // Big center volumetric satin bow + corner mini bows
      drawSatinBow(ctx, cx, T - 4 * sc, sc * 1.05, t, pal);
      drawSatinBow(ctx, L + 18 * sc, T + 6 * sc, sc * 0.56, t + 1.1, pal);
      drawSatinBow(ctx, R - 18 * sc, T + 6 * sc, sc * 0.56, t + 2.2, pal);
      // Floating soft pink petals + sparkles
      for (let i = 0; i < 10; i++) {
        const p = (t * 0.16 + h01(i + 5)) % 1;
        const px = L + h01(i * 3 + 2) * W + Math.sin(t * 1.4 + i) * 16 * sc;
        const py = T - 26 * sc + p * (H * 0.72);
        const a = Math.sin(p * Math.PI) * 0.85;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(t * 0.9 + i);
        ctx.fillStyle = `rgba(251, 207, 232, ${a.toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(0, 0, 4.5 * sc, 2.4 * sc, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      return true;
    }

    // 2. Розовые Ушки и Кружево (Plush Bunny Topper)
    case 'bunny-pastel-card': {
      drawPlushPetTopper(ctx, L, T, R, W, H, sc, t, 'bunny');
      return true;
    }

    // 3. Розовые Крылья Ангела (Giant Seraph Pastel Wings)
    case 'angel-pink-card': {
      drawRimGlow(ctx, L, T, W, H, rad, 'rgba(251,207,232,0.82)', 'rgba(244,114,182,0.58)', 2 * sc);
      const wingPal: WingColors = {
        base: '#f472b6',
        mid: '#fbcfe8',
        tip: '#fff1f7',
        rim: '#ffffff',
        shaft: '#ffffff',
        shadow: 'rgba(244,114,182,0.55)'
      };
      const flap = Math.sin(t * 1.35) * 0.085;
      drawGrandWing(ctx, cx - 10 * sc, T - 4 * sc, -1, sc * 1.18, -flap, wingPal);
      drawGrandWing(ctx, cx + 10 * sc, T - 4 * sc, 1, sc * 1.18, flap, wingPal);
      drawSatinBow(ctx, cx, T - 2 * sc, sc * 0.78, t, {
        light: '#ffffff',
        mid: '#f9a8d4',
        dark: '#be185d',
        rim: '#ffffff',
        gemLight: '#fce7f3',
        gemDark: '#db2777'
      });
      // Soft falling pastel feathers & radiant sparkles
      for (let i = 0; i < 9; i++) {
        const p = (t * 0.14 + h01(i + 9)) % 1;
        const fx = L + h01(i * 4 + 1) * W + Math.sin(t * 1.2 + i * 2) * 18 * sc;
        const fy = T - 32 * sc + p * (H * 0.75);
        drawSparkleStar(ctx, fx, fy, 4.5 * sc, '#fce7f3', Math.sin(p * Math.PI) * 0.9);
      }
      return true;
    }

    // 4. Кошачьи Ушки и Бант (Plush Kitten Topper)
    case 'kitten-lace-card': {
      drawPlushPetTopper(ctx, L, T, R, W, H, sc, t, 'kitten');
      return true;
    }

    // 5. Чёрные Бабочки и Цепи (Live Flapping Butterflies + Swaying Silver Chains)
    case 'noir-butterflies-card': {
      drawRimGlow(ctx, L, T, W, H, rad, 'rgba(212,212,216,0.62)', 'rgba(255,255,255,0.22)', 1.8 * sc);
      const sway = Math.sin(t * 1.4) * 3.5 * sc;
      // Draped gothic silver chains along top & sides
      drawDrapedChain(ctx, L + 16 * sc, T + 2 * sc, cx, T - 4 * sc, 18 * sc, 10, 2.2 * sc, 'silver', sway);
      drawDrapedChain(ctx, cx, T - 4 * sc, R - 16 * sc, T + 2 * sc, 18 * sc, 10, 2.2 * sc, 'silver', -sway);
      drawDrapedChain(ctx, L + 2 * sc, T + 14 * sc, L - 4 * sc, T + H * 0.65, 11 * sc, 9, 2.1 * sc, 'silver', sway * 0.7);
      drawDrapedChain(ctx, R - 2 * sc, T + 14 * sc, R + 4 * sc, T + H * 0.65, 11 * sc, 9, 2.1 * sc, 'silver', -sway * 0.7);
      // Gothic center spire
      drawSparkleStar(ctx, cx, T - 10 * sc, 14 * sc, '#e4e4e7', 0.95);
      // 4 Live Flapping Gothic Butterflies
      drawButterfly(ctx, L + 24 * sc, T - 6 * sc + Math.sin(t * 2) * 4 * sc, 20 * sc, -0.35, t * 4.2, '#18181b', '#52525b', '#e4e4e7');
      drawButterfly(ctx, R - 24 * sc, T - 6 * sc + Math.cos(t * 2.1) * 4 * sc, 20 * sc, 0.35, t * 4.2 + 1.1, '#18181b', '#52525b', '#e4e4e7');
      drawButterfly(ctx, cx - W * 0.18, T - 20 * sc + Math.sin(t * 1.7 + 1) * 6 * sc, 14 * sc, -0.2, t * 5.0 + 2, '#27272a', '#71717a', '#f4f4f5');
      drawButterfly(ctx, cx + W * 0.18, T - 18 * sc + Math.cos(t * 1.8 + 2) * 6 * sc, 14 * sc, 0.22, t * 5.0 + 0.5, '#27272a', '#71717a', '#f4f4f5');
      return true;
    }

    // 6. Архивные Перья (Ч/Б) — Giant Monochrome Archangel Wings
    case 'archive-silver-wing-card': {
      drawRimGlow(ctx, L, T, W, H, rad, 'rgba(244,244,245,0.72)', 'rgba(255,255,255,0.34)', 1.9 * sc);
      const wingPal: WingColors = {
        base: '#18181b',
        mid: '#94a3b8',
        tip: '#f1f5f9',
        rim: '#ffffff',
        shaft: '#ffffff',
        shadow: 'rgba(0,0,0,0.75)'
      };
      const flap = Math.sin(t * 1.25) * 0.08;
      drawGrandWing(ctx, cx - 12 * sc, T - 5 * sc, -1, sc * 1.22, -flap, wingPal);
      drawGrandWing(ctx, cx + 12 * sc, T - 5 * sc, 1, sc * 1.22, flap, wingPal);
      drawSparkleStar(ctx, cx, T - 10 * sc, 17 * sc, '#ffffff', 0.95);
      for (let i = 0; i < 10; i++) {
        const sx = L + h01(i * 3 + 7) * W;
        const sy = T - 12 * sc - h01(i * 5 + 3) * 42 * sc;
        drawSparkleStar(ctx, sx, sy, 3.8 * sc, '#ffffff', 0.3 + 0.7 * (Math.sin(t * 2.2 + i) * 0.5 + 0.5));
      }
      return true;
    }

    // 7. Чёрно-Белые Ленты и Бант (Discord Noir Bow + Sculpted Ribbons/Claws like Ref #5!)
    case 'noir-ribbon-chrome-card': {
      drawRimGlow(ctx, L, T, W, H, rad, 'rgba(228,228,231,0.75)', 'rgba(255,255,255,0.28)', 2 * sc);
      // Flowing glossy white & obsidian silk ribbons draping over corners and down the sides
      for (const dir of [-1, 1] as const) {
        const startX = cx + dir * 24 * sc;
        const cornerX = dir === -1 ? L : R;
        const wave = Math.sin(t * 1.8 + dir) * 4 * sc;
        ctx.save();
        const rg = ctx.createLinearGradient(startX, T - 20 * sc, cornerX, T + H * 0.65);
        rg.addColorStop(0, '#ffffff');
        rg.addColorStop(0.38, '#52525b');
        rg.addColorStop(0.7, '#09090b');
        rg.addColorStop(1, '#e4e4e7');
        ctx.shadowColor = 'rgba(0,0,0,0.85)';
        ctx.shadowBlur = 12;
        ctx.strokeStyle = rg;
        ctx.lineWidth = 7.5 * sc;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(startX, T - 4 * sc);
        ctx.bezierCurveTo(
          cx + dir * W * 0.25,
          T - 26 * sc + wave,
          cornerX - dir * 16 * sc,
          T - 18 * sc - wave,
          cornerX + dir * 4 * sc,
          T + 12 * sc
        );
        ctx.bezierCurveTo(
          cornerX + dir * 12 * sc,
          T + H * 0.32,
          cornerX - dir * 4 * sc,
          T + H * 0.48,
          cornerX + dir * 3 * sc,
          T + H * 0.68
        );
        ctx.stroke();

        // Crisp white specular edge line
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255,255,255,0.78)';
        ctx.lineWidth = 1.4 * sc;
        ctx.stroke();
        ctx.restore();
      }
      // Glossy Noir Bow with Onyx Heart Gem right on top center
      drawSatinBow(ctx, cx, T - 5 * sc, sc * 1.05, t, {
        light: '#71717a',
        mid: '#18181b',
        dark: '#050507',
        rim: '#f4f4f5',
        gemLight: '#d4d4d8',
        gemDark: '#09090b'
      });
      return true;
    }

    // 8. Манга Цепи (Архив) — Heavy Linked Steel Chains & Swirls
    case 'manga-chain-spiral-card': {
      drawRimGlow(ctx, L, T, W, H, rad, 'rgba(244,244,245,0.7)', 'rgba(255,255,255,0.2)', 2 * sc);
      const sway = Math.sin(t * 1.5) * 4 * sc;
      // Double layered heavy draped chains across top & sides
      drawDrapedChain(ctx, L + 10 * sc, T - 2 * sc, cx, T - 8 * sc, 24 * sc, 11, 3.2 * sc, 'silver', sway);
      drawDrapedChain(ctx, cx, T - 8 * sc, R - 10 * sc, T - 2 * sc, 24 * sc, 11, 3.2 * sc, 'silver', -sway);
      drawDrapedChain(ctx, L - 2 * sc, T + 8 * sc, L - 6 * sc, B - 24 * sc, 14 * sc, 11, 3.0 * sc, 'silver', sway * 0.8);
      drawDrapedChain(ctx, R + 2 * sc, T + 8 * sc, R + 6 * sc, B - 24 * sc, 14 * sc, 11, 3.0 * sc, 'silver', -sway * 0.8);
      // Engraved corner spirals
      for (const [sx, sy] of [
        [L + 6 * sc, T + 2 * sc],
        [R - 6 * sc, T + 2 * sc],
        [cx, T - 10 * sc]
      ]) {
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(t * 0.45);
        ctx.strokeStyle = '#f4f4f5';
        ctx.shadowColor = 'rgba(0,0,0,0.85)';
        ctx.shadowBlur = 8;
        ctx.lineWidth = 2.2 * sc;
        ctx.beginPath();
        for (let a = 0; a < Math.PI * 3.6; a += 0.22) {
          const rr = (a / (Math.PI * 3.6)) * 13 * sc;
          const px = Math.cos(a) * rr;
          const py = Math.sin(a) * rr;
          if (a === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.restore();
      }
      return true;
    }

    // 9. Чёрная Готика и Розы (Volumetric Obsidian Roses + Thorns like Ref #4 in Noir!)
    case 'obsidian-thorn-rose-card': {
      drawRimGlow(ctx, L, T, W, H, rad, 'rgba(161,161,170,0.65)', 'rgba(255,255,255,0.2)', 1.8 * sc);
      // Twisted dark wrought-iron vine arch above the card
      ctx.save();
      ctx.strokeStyle = '#18181b';
      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = 10;
      ctx.lineWidth = 4 * sc;
      ctx.beginPath();
      ctx.moveTo(L - 4 * sc, T + H * 0.52);
      ctx.bezierCurveTo(L - 10 * sc, T - 14 * sc, cx - W * 0.25, T - 32 * sc, cx, T - 14 * sc);
      ctx.bezierCurveTo(cx + W * 0.25, T - 32 * sc, R + 10 * sc, T - 14 * sc, R + 4 * sc, T + H * 0.52);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(228,228,231,0.45)';
      ctx.lineWidth = 1.1 * sc;
      ctx.stroke();
      ctx.restore();

      const noirRose: VolumetricRoseColors = {
        deep: '#050507',
        mid: '#27272a',
        light: '#52525b',
        rim: '#e4e4e7',
        leafDark: '#09090b',
        leafLight: '#3f3f46'
      };
      const bob = Math.sin(t * 1.4) * 2 * sc;
      drawVolumetricRose(ctx, L + 22 * sc, T - 8 * sc + bob, 23 * sc, 0.2, noirRose);
      drawVolumetricRose(ctx, R - 22 * sc, T - 8 * sc - bob, 23 * sc, -0.2, noirRose);
      drawVolumetricRose(ctx, cx, T - 14 * sc + bob * 0.7, 19 * sc, 0.5, noirRose);
      drawVolumetricRose(ctx, cx - W * 0.22, T - 12 * sc, 13 * sc, -0.4, noirRose);
      drawVolumetricRose(ctx, cx + W * 0.22, T - 12 * sc, 13 * sc, 0.4, noirRose);
      return true;
    }

    // 10. Дымчатое Серебро — 3D Ringed Planets & Silver Clouds (Discord Space Style Ref #6!)
    case 'smoke-silver-filigree-card': {
      drawPlanetsAndClouds(ctx, L, T, R, W, H, sc, t, 'silver');
      return true;
    }

    // 11. Графитовый Хром — Sculpted Titanium Shards & Liquid Metal Blades
    case 'graphite-chrome-shards-card': {
      drawRimGlow(ctx, L, T, W, H, rad, 'rgba(148,163,184,0.75)', 'rgba(203,213,225,0.35)', 2 * sc);
      const pal = { dark: '#0f172a', mid: '#475569', bright: '#f8fafc', glow: 'rgba(226,232,240,0.55)' };
      const pulse = Math.sin(t * 2) * 2.5 * sc;
      drawCrystalCluster(ctx, cx, T + 4 * sc - pulse * 0.4, sc * 1.05, 0, pal);
      drawCrystalCluster(ctx, L + 16 * sc, T + 8 * sc, sc * 0.88, -0.68, pal);
      drawCrystalCluster(ctx, R - 16 * sc, T + 8 * sc, sc * 0.88, 0.68, pal);
      drawCrystalCluster(ctx, L + 6 * sc, T + H * 0.55, sc * 0.52, -1.45, pal);
      drawCrystalCluster(ctx, R - 6 * sc, T + H * 0.55, sc * 0.52, 1.45, pal);
      return true;
    }

    // 12. Алые Банты и Рубины (Gothic Crimson Velvet Bows + Hanging Rubies)
    case 'crimson-velvet-bows-card': {
      drawRimGlow(ctx, L, T, W, H, rad, 'rgba(244,63,94,0.8)', 'rgba(225,29,72,0.55)', 2 * sc);
      const pal: BowColors = {
        light: '#fda4af',
        mid: '#be123c',
        dark: '#4c0519',
        rim: '#ffe4e6',
        gemLight: '#fb7185',
        gemDark: '#881337'
      };
      const sway = Math.sin(t * 1.6) * 3.5 * sc;
      drawDrapedChain(ctx, L + 22 * sc, T + 2 * sc, cx - 20 * sc, T + 2 * sc, 18 * sc, 10, 2.7 * sc, 'ruby', sway);
      drawDrapedChain(ctx, cx + 20 * sc, T + 2 * sc, R - 22 * sc, T + 2 * sc, 18 * sc, 10, 2.7 * sc, 'ruby', -sway);
      drawDrapedChain(ctx, L + 3 * sc, T + 16 * sc, L + 1 * sc, T + H * 0.62, 12 * sc, 8, 2.6 * sc, 'ruby', sway * 0.6);
      drawDrapedChain(ctx, R - 3 * sc, T + 16 * sc, R - 1 * sc, T + H * 0.62, 12 * sc, 8, 2.6 * sc, 'ruby', -sway * 0.6);
      drawSatinBow(ctx, cx, T - 4 * sc, sc * 1.08, t, pal);
      drawSatinBow(ctx, L + 18 * sc, T + 6 * sc, sc * 0.58, t + 1.4, pal);
      drawSatinBow(ctx, R - 18 * sc, T + 6 * sc, sc * 0.58, t + 2.6, pal);
      return true;
    }

    // 13. Кровавые Тернии и Розы (Volumetric Scarlet Roses & Living Thorns)
    case 'scarlet-thorn-crown-card': {
      drawRimGlow(ctx, L, T, W, H, rad, 'rgba(225,29,72,0.82)', 'rgba(244,63,94,0.55)', 2 * sc);
      // Sculpted crimson-steel vine arch
      ctx.save();
      ctx.strokeStyle = '#3b0714';
      ctx.shadowColor = 'rgba(225,29,72,0.5)';
      ctx.shadowBlur = 10;
      ctx.lineWidth = 4.2 * sc;
      ctx.beginPath();
      ctx.moveTo(L - 4 * sc, T + H * 0.56);
      ctx.bezierCurveTo(L - 10 * sc, T - 14 * sc, cx - W * 0.25, T - 32 * sc, cx, T - 12 * sc);
      ctx.bezierCurveTo(cx + W * 0.25, T - 32 * sc, R + 10 * sc, T - 14 * sc, R + 4 * sc, T + H * 0.56);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(253,164,175,0.55)';
      ctx.lineWidth = 1.1 * sc;
      ctx.stroke();
      ctx.restore();

      const redRose: VolumetricRoseColors = {
        deep: '#4c0519',
        mid: '#be123c',
        light: '#f43f5e',
        rim: '#fecdd3',
        leafDark: '#1c1917',
        leafLight: '#52525b'
      };
      const bob = Math.sin(t * 1.5) * 2 * sc;
      drawVolumetricRose(ctx, L + 22 * sc, T - 8 * sc + bob, 24 * sc, 0.25, redRose);
      drawVolumetricRose(ctx, R - 22 * sc, T - 8 * sc - bob, 24 * sc, -0.25, redRose);
      drawVolumetricRose(ctx, cx, T - 14 * sc + bob * 0.6, 20 * sc, 0.4, redRose);
      drawVolumetricRose(ctx, cx - W * 0.22, T - 12 * sc, 13 * sc, -0.3, redRose);
      drawVolumetricRose(ctx, cx + W * 0.22, T - 12 * sc, 13 * sc, 0.3, redRose);
      // Drifting crimson rose petals
      for (let i = 0; i < 10; i++) {
        const p = (t * 0.17 + h01(i + 2)) % 1;
        const px = L + h01(i * 5 + 1) * W + Math.sin(t * 1.6 + i) * 16 * sc;
        const py = T - 24 * sc + p * (H * 0.78);
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(t * 1.1 + i);
        ctx.fillStyle = `rgba(244, 63, 94, ${(Math.sin(p * Math.PI) * 0.85).toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(0, 0, 4.8 * sc, 2.5 * sc, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      return true;
    }

    // 14. Рубиновые Крылья (Giant Crimson-Obsidian Wings)
    case 'ruby-gothic-wings-card': {
      drawRimGlow(ctx, L, T, W, H, rad, 'rgba(244,63,94,0.8)', 'rgba(225,29,72,0.58)', 2 * sc);
      const wingPal: WingColors = {
        base: '#2e0512',
        mid: '#be123c',
        tip: '#fb7185',
        rim: '#ffe4e6',
        shaft: '#fda4af',
        shadow: 'rgba(225,29,72,0.58)'
      };
      const flap = Math.sin(t * 1.4) * 0.09;
      drawGrandWing(ctx, cx - 10 * sc, T - 4 * sc, -1, sc * 1.2, -flap, wingPal);
      drawGrandWing(ctx, cx + 10 * sc, T - 4 * sc, 1, sc * 1.2, flap, wingPal);
      drawCrystalCluster(ctx, cx, T + 4 * sc, sc * 0.72, 0, {
        dark: '#4c0519',
        mid: '#e11d48',
        bright: '#ffe4e6',
        glow: 'rgba(244,63,94,0.8)'
      });
      for (let i = 0; i < 12; i++) {
        const p = (t * 0.25 + h01(i + 7)) % 1;
        const ex = L + h01(i * 3 + 1) * W;
        const ey = T + 6 * sc - p * 52 * sc;
        drawSparkleStar(ctx, ex, ey, 3.6 * sc, '#fda4af', Math.sin(p * Math.PI) * 0.9);
      }
      return true;
    }

    // 15. Изумрудные Кристаллы и Лозы
    case 'emerald-vine-crystal-card': {
      drawRimGlow(ctx, L, T, W, H, rad, 'rgba(52,211,153,0.78)', 'rgba(16,185,129,0.52)', 2 * sc);
      // Botanical silver-emerald vine arch
      ctx.save();
      ctx.strokeStyle = '#065f46';
      ctx.shadowColor = 'rgba(16,185,129,0.5)';
      ctx.shadowBlur = 10;
      ctx.lineWidth = 3.5 * sc;
      ctx.beginPath();
      ctx.moveTo(L - 3 * sc, T + H * 0.54);
      ctx.bezierCurveTo(L - 8 * sc, T - 12 * sc, cx - W * 0.25, T - 26 * sc, cx, T - 8 * sc);
      ctx.bezierCurveTo(cx + W * 0.25, T - 26 * sc, R + 8 * sc, T - 12 * sc, R + 3 * sc, T + H * 0.54);
      ctx.stroke();
      ctx.restore();

      const emPal = { dark: '#064e3b', mid: '#10b981', bright: '#d1fae5', glow: 'rgba(52,211,153,0.78)' };
      drawCrystalCluster(ctx, cx, T + 4 * sc, sc * 0.96, 0, emPal);
      drawCrystalCluster(ctx, L + 18 * sc, T + 8 * sc, sc * 0.82, -0.62, emPal);
      drawCrystalCluster(ctx, R - 18 * sc, T + 8 * sc, sc * 0.82, 0.62, emPal);
      // Rising emerald fireflies
      for (let i = 0; i < 14; i++) {
        const p = (t * 0.2 + h01(i + 4)) % 1;
        const fx = L + h01(i * 7 + 1) * W + Math.sin(t * 2 + i) * 12 * sc;
        const fy = T + 10 * sc - p * 54 * sc;
        drawSparkleStar(ctx, fx, fy, 3.8 * sc, '#6ee7b7', Math.sin(p * Math.PI) * 0.92);
      }
      return true;
    }

    // 16. Нефритовый Неон (Cyber Jade Hologram Blades)
    case 'jade-cyber-sigil-card': {
      drawRimGlow(ctx, L, T, W, H, rad, 'rgba(16,185,129,0.88)', 'rgba(52,211,153,0.68)', 2.2 * sc);
      const pal = { dark: '#022c22', mid: '#059669', bright: '#a7f3d0', glow: 'rgba(52,211,153,0.9)' };
      const hover = Math.sin(t * 2.4) * 4 * sc;
      drawCrystalCluster(ctx, cx, T + 2 * sc + hover * 0.5, sc * 1.05, 0, pal);
      drawCrystalCluster(ctx, L + 16 * sc, T + 6 * sc - hover * 0.4, sc * 0.85, -0.72, pal);
      drawCrystalCluster(ctx, R - 16 * sc, T + 6 * sc - hover * 0.4, sc * 0.85, 0.72, pal);
      // Energy pulse traveling along top rail
      const pulseX = L + ((t * 0.42) % 1) * W;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const pg = ctx.createRadialGradient(pulseX, T, 1, pulseX, T, 42 * sc);
      pg.addColorStop(0, 'rgba(167,243,208,0.95)');
      pg.addColorStop(0.5, 'rgba(16,185,129,0.35)');
      pg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(pulseX, T, 42 * sc, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return true;
    }

    // 17. Сапфировый Космос (3D Sapphire Planets, Moon & Clouds!)
    case 'sapphire-celestial-card': {
      drawPlanetsAndClouds(ctx, L, T, R, W, H, sc, t, 'sapphire');
      return true;
    }

    // 18. Кибер-Аметист (Iridescent Violet-Cobalt Shards & Energy Wings)
    case 'cyber-amethyst-shard-card': {
      drawRimGlow(ctx, L, T, W, H, rad, 'rgba(192,132,252,0.85)', 'rgba(139,92,246,0.68)', 2.2 * sc);
      const wingPal: WingColors = {
        base: '#2e1065',
        mid: '#7c3aed',
        tip: '#c084fc',
        rim: '#f5d0fe',
        shaft: '#e9d5ff',
        shadow: 'rgba(139,92,246,0.72)'
      };
      const flap = Math.sin(t * 1.8) * 0.075;
      drawGrandWing(ctx, cx - 14 * sc, T - 4 * sc, -1, sc * 1.05, -flap, wingPal);
      drawGrandWing(ctx, cx + 14 * sc, T - 4 * sc, 1, sc * 1.05, flap, wingPal);
      drawCrystalCluster(ctx, cx, T + 5 * sc, sc * 0.92, 0, {
        dark: '#3b0764',
        mid: '#9333ea',
        bright: '#f3e8ff',
        glow: 'rgba(192,132,252,0.9)'
      });
      for (let i = 0; i < 14; i++) {
        const sx = L + h01(i * 5 + 2) * W;
        const sy = T - 6 * sc - h01(i * 3 + 6) * 48 * sc;
        const tw = 0.25 + 0.75 * Math.pow(Math.sin(t * 3.1 + i * 1.6) * 0.5 + 0.5, 2);
        drawSparkleStar(ctx, sx, sy, 4.2 * sc, i % 2 === 0 ? '#e879f9' : '#93c5fd', tw);
      }
      return true;
    }

    // 19. Пламенная Панель (REAL Volumetric Burning Fire!)
    case 'inferno-flame-card': {
      drawVolumetricBurningFire(ctx, L, T, R, B, W, H, sc, t, 'orange');
      return true;
    }

    // 20. Синее Пламя (REAL Volumetric Spectral Blue Fire!)
    case 'blue-hellfire-card': {
      drawVolumetricBurningFire(ctx, L, T, R, B, W, H, sc, t, 'blue');
      return true;
    }

    default:
      return false;
  }
}
