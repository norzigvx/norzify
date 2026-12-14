import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { RotateCcw, Pause, Play, ZoomIn, ZoomOut, Sparkles, Compass } from 'lucide-react';

export interface ConstellationArtist {
  artist: string;
  plays: number;
  coverUrl: string | null;
}

interface TasteConstellation3DProps {
  artists: ConstellationArtist[];
  accentColor: string;
  onSelectArtist: (artist: string) => void;
}

interface StarNode {
  index: number;
  artist: string;
  plays: number;
  sharePct: number;
  coverUrl: string | null;
  x: number;
  y: number;
  z: number;
  baseRadius: number;
  tier: 'core' | 'mid' | 'outer';
  phase: number;
}

interface BgStar {
  x: number;
  y: number;
  z: number;
  size: number;
  phase: number;
  speed: number;
}

function hexOrRgbToRgba(color: string, alpha: number): string {
  const a = Math.max(0, Math.min(1, alpha));
  const c = (color || '#ffffff').trim();
  const rgb = c.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgb) return `rgba(${rgb[1]}, ${rgb[2]}, ${rgb[3]}, ${a})`;
  const hex = c.replace('#', '');
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }
  return `rgba(255, 255, 255, ${a})`;
}

export const TasteConstellation3D: React.FC<TasteConstellation3DProps> = ({
  artists,
  accentColor,
  onSelectArtist
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [autoRotate, setAutoRotate] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [hovered, setHovered] = useState<{
    node: StarNode;
    screenX: number;
    screenY: number;
    avatarSrc: string | null;
  } | null>(null);

  const [resolvedAvatars, setResolvedAvatars] = useState<Record<string, string | null>>({});
  const imgCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());

  const autoRotateRef = useRef(autoRotate);
  const zoomRef = useRef(zoom);
  const accentRef = useRef(accentColor);
  autoRotateRef.current = autoRotate;
  zoomRef.current = zoom;
  accentRef.current = accentColor;

  // Camera state (kept in refs for 60fps zero-rerender loop)
  const rotRef = useRef({ rx: 0.24, ry: 0.4, vx: 0, vy: 0 });
  const dragRef = useRef({ active: false, moved: false, startX: 0, startY: 0, lastX: 0, lastY: 0 });
  const pointerRef = useRef<{ x: number; y: number; inside: boolean }>({ x: -999, y: -999, inside: false });
  const hoveredIdxRef = useRef<number>(-1);

  // Build 3D Fibonacci constellation nodes
  const { nodes, edges, bgStars } = useMemo(() => {
    const top = (artists || []).slice(0, 18);
    const totalPlays = Math.max(1, top.reduce((acc, a) => acc + (a.plays || 0), 0));
    const maxPlays = Math.max(1, top[0]?.plays || 1);

    const builtNodes: StarNode[] = top.map((item, idx) => {
      const ratio = (item.plays || 0) / maxPlays;
      const sharePct = Math.round(((item.plays || 0) / totalPlays) * 100);
      let x = 0;
      let y = 0;
      let z = 0;
      let tier: StarNode['tier'] = 'outer';

      if (idx === 0) {
        // #1 Artist glows at the luminous core of the galaxy
        x = 0;
        y = 0;
        z = 0;
        tier = 'core';
      } else {
        // Golden spiral 3D sphere distribution (guaranteed even spacing!)
        const n = Math.max(1, top.length - 1);
        const k = idx - 1;
        const phi = Math.acos(1 - (2 * (k + 0.5)) / n);
        const theta = Math.PI * (1 + Math.sqrt(5)) * (k + 1);
        const shellR = idx <= 5 ? 118 + (idx % 2) * 16 : 162 + ((idx * 19) % 34);
        x = shellR * Math.sin(phi) * Math.cos(theta);
        y = shellR * Math.cos(phi) * 0.82;
        z = shellR * Math.sin(phi) * Math.sin(theta);
        tier = idx <= 5 ? 'mid' : 'outer';
      }

      return {
        index: idx,
        artist: item.artist,
        plays: item.plays,
        sharePct,
        coverUrl: item.coverUrl,
        x,
        y,
        z,
        baseRadius: idx === 0 ? 27 : Math.max(13, Math.round(13 + ratio * 11)),
        tier,
        phase: idx * 1.37
      };
    });

    // Build meaningful 3D constellation edges (core spokes + nearest 3D neighbors)
    const edgeSet = new Set<string>();
    const builtEdges: Array<[number, number, number]> = [];
    const addEdge = (a: number, b: number) => {
      if (a === b) return;
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      if (edgeSet.has(key)) return;
      edgeSet.add(key);
      builtEdges.push([a, b, (a * 0.37 + b * 0.71) % 1]);
    };

    // Connect core #1 artist to mid-tier stars
    for (let i = 1; i < Math.min(builtNodes.length, 7); i++) {
      addEdge(0, i);
    }

    // Connect each star to its 2 nearest 3D neighbors
    for (let i = 1; i < builtNodes.length; i++) {
      const a = builtNodes[i];
      const dists: Array<{ j: number; d: number }> = [];
      for (let j = 1; j < builtNodes.length; j++) {
        if (i === j) continue;
        const b = builtNodes[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dz = a.z - b.z;
        dists.push({ j, d: dx * dx + dy * dy + dz * dz });
      }
      dists.sort((u, v) => u.d - v.d);
      if (dists[0]) addEdge(i, dists[0].j);
      if (dists[1]) addEdge(i, dists[1].j);
    }

    // 115 deep 3D parallax background stars
    const stars: BgStar[] = Array.from({ length: 115 }, (_, i) => {
      const s1 = Math.sin(i * 12.9898 + 1.1) * 43758.5453;
      const s2 = Math.sin(i * 78.233 + 3.7) * 24634.6345;
      const s3 = Math.sin(i * 39.425 + 6.3) * 18345.1234;
      const r1 = s1 - Math.floor(s1);
      const r2 = s2 - Math.floor(s2);
      const r3 = s3 - Math.floor(s3);
      const theta = r1 * Math.PI * 2;
      const phi = Math.acos(2 * r2 - 1);
      const rad = 240 + r3 * 160;
      return {
        x: rad * Math.sin(phi) * Math.cos(theta),
        y: rad * Math.cos(phi),
        z: rad * Math.sin(phi) * Math.sin(theta),
        size: r3 > 0.85 ? 2.1 : r3 > 0.45 ? 1.4 : 0.9,
        phase: r1 * 6.28,
        speed: 0.6 + r2 * 1.4
      };
    });

    return { nodes: builtNodes, edges: builtEdges, bgStars: stars };
  }, [artists]);

  // Resolve real artist avatars (high-res) and preload HTMLImageElements for 60fps Canvas drawing
  useEffect(() => {
    let cancelled = false;
    const loadImg = (key: string, url: string) => {
      if (imgCacheRef.current.has(key)) return;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (!cancelled) imgCacheRef.current.set(key, img);
      };
      img.src = url;
    };

    for (const n of nodes) {
      if (n.coverUrl) loadImg(n.artist, n.coverUrl);
    }

    if (window.norzi?.getArtistAvatar) {
      nodes.forEach((n) => {
        window.norzi
          ?.getArtistAvatar(n.artist)
          .then((av) => {
            if (cancelled || !av) return;
            setResolvedAvatars((prev) => ({ ...prev, [n.artist]: av }));
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
              if (!cancelled) imgCacheRef.current.set(n.artist, img);
            };
            img.src = av;
          })
          .catch(() => {});
      });
    }

    return () => {
      cancelled = true;
    };
  }, [nodes]);

  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  const bgStarsRef = useRef(bgStars);
  const resolvedAvatarsRef = useRef(resolvedAvatars);
  nodesRef.current = nodes;
  edgesRef.current = edges;
  bgStarsRef.current = bgStars;
  resolvedAvatarsRef.current = resolvedAvatars;

  // Main 60fps High-DPI 3D Canvas Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let rafId = 0;
    let width = container.clientWidth || 720;
    let height = container.clientHeight || 420;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = container.clientWidth || 720;
      height = container.clientHeight || 420;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const project = (x: number, y: number, z: number, rx: number, ry: number, zm: number) => {
      // Rotate Y then X
      const cosY = Math.cos(ry);
      const sinY = Math.sin(ry);
      const x1 = x * cosY - z * sinY;
      const z1 = x * sinY + z * cosY;

      const cosX = Math.cos(rx);
      const sinX = Math.sin(rx);
      const y2 = y * cosX - z1 * sinX;
      const z2 = y * sinX + z1 * cosX;

      const fov = 520 * zm;
      const camDist = 470;
      const scale = fov / Math.max(120, camDist + z2);
      return {
        sx: width / 2 + x1 * scale,
        sy: height / 2 + y2 * scale,
        z: z2,
        scale
      };
    };

    let t = 0;
    const render = () => {
      t += 0.016;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, width, height);

        // Camera physics: auto-orbit + drag inertia
        const rot = rotRef.current;
        if (!dragRef.current.active) {
          rot.ry += rot.vy;
          rot.rx += rot.vx;
          rot.vx *= 0.92;
          rot.vy *= 0.92;
          if (autoRotateRef.current && hoveredIdxRef.current === -1) {
            rot.ry += 0.0024;
          }
          rot.rx = Math.max(-1.15, Math.min(1.15, rot.rx));
        }

        const rx = rot.rx;
        const ry = rot.ry;
        const zm = zoomRef.current;
        const accent = accentRef.current;
        const curNodes = nodesRef.current;
        const curEdges = edgesRef.current;
        const curBg = bgStarsRef.current;

        // 1. Subtle 3D Deep Space Parallax Stars
        for (const s of curBg) {
          const p = project(s.x, s.y, s.z, rx * 0.55, ry * 0.55, zm);
          if (p.sx < -10 || p.sx > width + 10 || p.sy < -10 || p.sy > height + 10) continue;
          const twinkle = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * s.speed + s.phase));
          const depthA = Math.max(0.1, Math.min(0.85, (p.scale - 0.5) * 1.1));
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, s.size * Math.max(0.6, p.scale * 0.8), 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 255, 255, ${(twinkle * depthA * 0.72).toFixed(3)})`;
          ctx.fill();
        }

        // 2. Delicate 3D Equatorial Orbital Guide Rings
        for (let ringIdx = 0; ringIdx < 2; ringIdx++) {
          const ringR = ringIdx === 0 ? 128 : 185;
          ctx.beginPath();
          const steps = 72;
          for (let i = 0; i <= steps; i++) {
            const ang = (i / steps) * Math.PI * 2;
            const px = Math.cos(ang) * ringR;
            const pz = Math.sin(ang) * ringR;
            const py = ringIdx === 0 ? 0 : Math.sin(ang * 2) * 24;
            const p = project(px, py, pz, rx, ry, zm);
            if (i === 0) ctx.moveTo(p.sx, p.sy);
            else ctx.lineTo(p.sx, p.sy);
          }
          ctx.strokeStyle = ringIdx === 0 ? hexOrRgbToRgba(accent, 0.14) : 'rgba(255, 255, 255, 0.05)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        // 3. Project all artist nodes
        const projected = curNodes.map((node) => {
          const floatY = Math.sin(t * 0.9 + node.phase) * 3.5;
          const p = project(node.x, node.y + floatY, node.z, rx, ry, zm);
          return {
            node,
            sx: p.sx,
            sy: p.sy,
            z: p.z,
            scale: p.scale,
            radius: Math.max(8, node.baseRadius * p.scale)
          };
        });

        // Hit-test pointer (front-most star wins!)
        let hitIdx = -1;
        if (pointerRef.current.inside && !dragRef.current.active) {
          const mx = pointerRef.current.x;
          const my = pointerRef.current.y;
          const frontSorted = [...projected].sort((a, b) => a.z - b.z);
          for (const item of frontSorted) {
            const dx = mx - item.sx;
            const dy = my - item.sy;
            const hitR = item.radius + 9;
            if (dx * dx + dy * dy <= hitR * hitR) {
              hitIdx = item.node.index;
              break;
            }
          }
        }

        if (hitIdx !== hoveredIdxRef.current) {
          hoveredIdxRef.current = hitIdx;
          if (hitIdx >= 0) {
            const target = projected[hitIdx];
            const av = resolvedAvatarsRef.current[target.node.artist] || target.node.coverUrl;
            setHovered({
              node: target.node,
              screenX: target.sx,
              screenY: target.sy,
              avatarSrc: av
            });
          } else {
            setHovered(null);
          }
        } else if (hitIdx >= 0) {
          const target = projected[hitIdx];
          // Keep tooltip smoothly tracking the moving star without spamming setState unnecessarily
          if (Math.floor(t * 60) % 2 === 0) {
            const av = resolvedAvatarsRef.current[target.node.artist] || target.node.coverUrl;
            setHovered({
              node: target.node,
              screenX: target.sx,
              screenY: target.sy,
              avatarSrc: av
            });
          }
        }

        // Track connected set when hovering
        const connectedToHovered = new Set<number>();
        if (hitIdx >= 0) {
          connectedToHovered.add(hitIdx);
          for (const [a, b] of curEdges) {
            if (a === hitIdx) connectedToHovered.add(b);
            if (b === hitIdx) connectedToHovered.add(a);
          }
        }

        // 4. Draw Constellation Filaments + Traveling Energy Sparks
        for (const [aIdx, bIdx, seedOffset] of curEdges) {
          const pa = projected[aIdx];
          const pb = projected[bIdx];
          if (!pa || !pb) continue;

          const isHighlighted = hitIdx >= 0 && (aIdx === hitIdx || bIdx === hitIdx);
          const isDimmed = hitIdx >= 0 && !isHighlighted;
          const avgScale = (pa.scale + pb.scale) * 0.5;
          const baseAlpha = isHighlighted
            ? 0.72
            : isDimmed
              ? 0.05
              : Math.max(0.08, Math.min(0.28, avgScale * 0.22));

          ctx.beginPath();
          ctx.moveTo(pa.sx, pa.sy);
          ctx.lineTo(pb.sx, pb.sy);
          ctx.strokeStyle = isHighlighted
            ? hexOrRgbToRgba(accent, baseAlpha)
            : `rgba(255, 255, 255, ${baseAlpha.toFixed(3)})`;
          ctx.lineWidth = isHighlighted ? 1.7 : 0.9;
          ctx.stroke();

          // Traveling spark along active or core filaments
          if (isHighlighted || (hitIdx === -1 && (aIdx === 0 || bIdx === 0))) {
            const prog = (t * (isHighlighted ? 0.55 : 0.25) + seedOffset) % 1;
            const spX = pa.sx + (pb.sx - pa.sx) * prog;
            const spY = pa.sy + (pb.sy - pa.sy) * prog;
            ctx.beginPath();
            ctx.arc(spX, spY, isHighlighted ? 2.4 : 1.5, 0, Math.PI * 2);
            ctx.fillStyle = isHighlighted ? '#ffffff' : hexOrRgbToRgba(accent, 0.75);
            ctx.fill();
          }
        }

        // 5. Draw Artist Stars Back-to-Front (Painter's Algorithm)
        const backToFront = [...projected].sort((a, b) => b.z - a.z);
        for (const item of backToFront) {
          const { node, sx, sy, scale } = item;
          const isHov = node.index === hitIdx;
          const isConn = connectedToHovered.has(node.index);
          const dimFactor = hitIdx >= 0 && !isConn ? 0.26 : 1;
          const r = isHov ? item.radius * 1.24 : item.radius;

          ctx.save();
          ctx.globalAlpha = Math.max(0.2, Math.min(1, (0.42 + scale * 0.58) * dimFactor));

          // Outer Star Aura Bloom
          const auraR = r * (node.index === 0 ? 2.8 : isHov ? 2.6 : 1.95);
          const grad = ctx.createRadialGradient(sx, sy, r * 0.2, sx, sy, auraR);
          grad.addColorStop(0, hexOrRgbToRgba(accent, isHov || node.index === 0 ? 0.52 : 0.28));
          grad.addColorStop(0.55, hexOrRgbToRgba(accent, isHov ? 0.16 : 0.07));
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(sx, sy, auraR, 0, Math.PI * 2);
          ctx.fill();

          // Circular Clipped Artist Avatar
          const img = imgCacheRef.current.get(node.artist);
          ctx.save();
          ctx.beginPath();
          ctx.arc(sx, sy, r, 0, Math.PI * 2);
          ctx.clip();

          if (img && img.complete && img.naturalWidth > 0) {
            ctx.drawImage(img, sx - r, sy - r, r * 2, r * 2);
          } else {
            const bgGrad = ctx.createRadialGradient(sx - r * 0.3, sy - r * 0.3, 1, sx, sy, r);
            bgGrad.addColorStop(0, '#ffffff');
            bgGrad.addColorStop(0.5, accent);
            bgGrad.addColorStop(1, '#12121a');
            ctx.fillStyle = bgGrad;
            ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
          }
          ctx.restore();

          // Crisp Luminous Ring Border
          ctx.beginPath();
          ctx.arc(sx, sy, r, 0, Math.PI * 2);
          ctx.strokeStyle = isHov
            ? '#ffffff'
            : node.index === 0
              ? hexOrRgbToRgba(accent, 0.95)
              : 'rgba(255, 255, 255, 0.45)';
          ctx.lineWidth = isHov ? 2.4 : node.index === 0 ? 2 : 1.2;
          ctx.stroke();

          // Artist Name Label below foreground & prominent stars
          if (scale > 0.84 || isHov || node.index <= 4) {
            const labelAlpha = isHov ? 1 : Math.max(0.35, Math.min(0.92, (scale - 0.6) * 1.4));
            ctx.font = `${isHov || node.index === 0 ? '700' : '600'} ${isHov ? 12 : 10.5}px Montserrat, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            ctx.fillStyle = `rgba(255, 255, 255, ${(labelAlpha * dimFactor).toFixed(3)})`;
            ctx.shadowColor = 'rgba(0,0,0,0.9)';
            ctx.shadowBlur = 8;
            const shortName = node.artist.length > 18 ? `${node.artist.slice(0, 17)}…` : node.artist;
            ctx.fillText(shortName, sx, sy + r + 6);
            ctx.shadowBlur = 0;
          }

          ctx.restore();
        }

        ctx.restore();
      }
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  if (!artists || artists.length === 0) {
    return null;
  }

  return (
    <section
      style={{
        borderColor: hexOrRgbToRgba(accentColor, 0.25),
        boxShadow: `0 22px 60px rgba(0,0,0,0.45), 0 0 40px ${hexOrRgbToRgba(accentColor, 0.12)}`
      }}
      className="relative rounded-[28px] bg-[#050508]/95 border overflow-hidden"
    >
      {/* Cosmic Nebula Backdrop */}
      <div
        style={{
          background: `radial-gradient(circle at 22% 20%, ${hexOrRgbToRgba(accentColor, 0.22)} 0%, transparent 52%), radial-gradient(circle at 80% 78%, ${hexOrRgbToRgba(accentColor, 0.16)} 0%, transparent 55%)`
        }}
        className="pointer-events-none absolute inset-0"
      />

      {/* Top HUD Overlay */}
      <div className="relative z-20 flex flex-wrap items-center justify-between gap-3 px-6 pt-5 pb-2">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.2em] text-zinc-400">
            <Sparkles className="w-3 h-3" style={{ color: accentColor }} />
            <span>3D-Созвездие артистов</span>
          </div>
          <h2 className="text-lg font-druk text-white mt-0.5">Карта вкуса</h2>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAutoRotate((v) => !v)}
            className="h-8 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.10] text-[11px] font-medium text-zinc-200 flex items-center gap-1.5 transition-colors"
            title={autoRotate ? 'Пауза вращения' : 'Авто-вращение'}
          >
            {autoRotate ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span className="hidden sm:inline">{autoRotate ? 'Вращается' : 'На паузе'}</span>
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.45, +(z + 0.15).toFixed(2)))}
            className="w-8 h-8 rounded-xl bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.10] text-zinc-200 flex items-center justify-center transition-colors"
            title="Приблизить"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.7, +(z - 0.15).toFixed(2)))}
            className="w-8 h-8 rounded-xl bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.10] text-zinc-200 flex items-center justify-center transition-colors"
            title="Отдалить"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              rotRef.current = { rx: 0.24, ry: 0.4, vx: 0, vy: 0 };
              setZoom(1);
            }}
            className="w-8 h-8 rounded-xl bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.10] text-zinc-200 flex items-center justify-center transition-colors"
            title="Сбросить камеру"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Interactive 3D Canvas Stage */}
      <div
        ref={containerRef}
        onPointerDown={(e) => {
          dragRef.current = {
            active: true,
            moved: false,
            startX: e.clientX,
            startY: e.clientY,
            lastX: e.clientX,
            lastY: e.clientY
          };
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          pointerRef.current = {
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
            inside: true
          };
          if (dragRef.current.active) {
            const dx = e.clientX - dragRef.current.lastX;
            const dy = e.clientY - dragRef.current.lastY;
            if (
              Math.abs(e.clientX - dragRef.current.startX) > 4 ||
              Math.abs(e.clientY - dragRef.current.startY) > 4
            ) {
              dragRef.current.moved = true;
            }
            rotRef.current.ry += dx * 0.0075;
            rotRef.current.rx = Math.max(-1.15, Math.min(1.15, rotRef.current.rx + dy * 0.0075));
            rotRef.current.vy = dx * 0.0025;
            rotRef.current.vx = dy * 0.0025;
            dragRef.current.lastX = e.clientX;
            dragRef.current.lastY = e.clientY;
          }
        }}
        onPointerUp={(e) => {
          const wasClick = dragRef.current.active && !dragRef.current.moved;
          dragRef.current.active = false;
          try {
            (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
          } catch {}
          if (wasClick && hoveredIdxRef.current >= 0) {
            const clicked = nodesRef.current[hoveredIdxRef.current];
            if (clicked) onSelectArtist(clicked.artist);
          }
        }}
        onPointerLeave={() => {
          pointerRef.current.inside = false;
          hoveredIdxRef.current = -1;
          setHovered(null);
        }}
        className={`relative z-10 w-full h-[380px] sm:h-[430px] select-none ${
          hovered ? 'cursor-pointer' : dragRef.current.active ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        <canvas ref={canvasRef} className="w-full h-full block" />

        {/* Floating Glass Artist HUD Tooltip on Hover */}
        <AnimatePresence>
          {hovered && (
            <motion.div
              key={hovered.node.artist}
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              transition={{ duration: 0.14 }}
              style={{
                left: Math.min(
                  (containerRef.current?.clientWidth || 600) - 220,
                  Math.max(14, hovered.screenX + 20)
                ),
                top: Math.max(14, hovered.screenY - 38),
                borderColor: hexOrRgbToRgba(accentColor, 0.45),
                boxShadow: `0 16px 40px rgba(0,0,0,0.75), 0 0 26px ${hexOrRgbToRgba(accentColor, 0.25)}`
              }}
              className="pointer-events-none absolute z-30 w-52 p-3 rounded-2xl bg-[#0a0a10]/92 backdrop-blur-xl border flex items-center gap-3"
            >
              <div className="w-10 h-10 rounded-full overflow-hidden bg-zinc-900 border border-white/20 shrink-0">
                {hovered.avatarSrc && (
                  <img src={hovered.avatarSrc} alt="" className="w-full h-full object-cover" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-white truncate">{hovered.node.artist}</div>
                <div className="text-[10.5px] text-zinc-300 mt-0.5">
                  {hovered.node.plays} просл. · {hovered.node.sharePct}%
                </div>
                <div className="text-[9.5px] text-zinc-500 mt-0.5">Клик — открыть артиста</div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Bottom-Left Subtle Control Hint */}
        <div className="pointer-events-none absolute bottom-3 left-5 z-20 flex items-center gap-1.5 text-[10px] text-zinc-500">
          <Compass className="w-3 h-3" />
          <span>Тяните мышкой, чтобы вращать созвездие · Клик по звезде открывает артиста</span>
        </div>
      </div>
    </section>
  );
};
