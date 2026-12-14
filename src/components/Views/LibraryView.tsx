import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  FolderPlus,
  Folder,
  Trash2,
  Search,
  Play,
  UploadCloud,
  HardDrive,
  Download,
  Disc3,
  X
} from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import { TrackList } from '../TrackList';
import { TiltCard3D } from '../TiltCard3D';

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

const CosmicLibraryBackdrop: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mouseRef = useRef({ x: 0, y: 0, tx: 0, ty: 0 });

  useEffect(() => {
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
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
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
    // Stars
    for (let i = 0; i < 110; i++) {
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
    // Soft cosmic dust clouds / motes
    for (let i = 0; i < 38; i++) {
      particles.push({
        x: Math.random(),
        y: Math.random(),
        z: 0.4 + Math.random() * 1.1,
        r: 1.8 + Math.random() * 3.8,
        vx: (Math.random() - 0.5) * 0.00008,
        vy: (Math.random() - 0.5) * 0.00006,
        alpha: 0.05 + Math.random() * 0.14,
        twinklePhase: Math.random() * Math.PI * 2,
        twinkleSpeed: 0.004 + Math.random() * 0.01,
        isDust: true
      });
    }

    const onMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      mouseRef.current.tx = ((e.clientX - rect.left) / rect.width - 0.5) * 24;
      mouseRef.current.ty = ((e.clientY - rect.top) / rect.height - 0.5) * 24;
    };
    window.addEventListener('mousemove', onMove, { passive: true });

    let t = 0;
    const render = () => {
      t += 1;
      mouseRef.current.x += (mouseRef.current.tx - mouseRef.current.x) * 0.05;
      mouseRef.current.y += (mouseRef.current.ty - mouseRef.current.y) * 0.05;

      ctx.clearRect(0, 0, width, height);

      // Subtle deep cosmic nebula wash
      const g1 = ctx.createRadialGradient(
        width * 0.18 + mouseRef.current.x * 1.4,
        height * 0.14 + mouseRef.current.y * 1.4,
        10,
        width * 0.18,
        height * 0.14,
        Math.max(width, height) * 0.55
      );
      g1.addColorStop(0, 'rgba(255, 255, 255, 0.045)');
      g1.addColorStop(0.5, 'rgba(148, 163, 184, 0.018)');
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
      g2.addColorStop(0, 'rgba(226, 232, 240, 0.035)');
      g2.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, width, height);

      // Stars & drifting cosmic dust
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
        const a = p.alpha * twinkle;

        if (p.isDust) {
          const dg = ctx.createRadialGradient(px, py, 0, px, py, p.r * 2.8);
          dg.addColorStop(0, `rgba(255,255,255,${a.toFixed(3)})`);
          dg.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = dg;
          ctx.beginPath();
          ctx.arc(px, py, p.r * 2.8, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(px, py, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      window.removeEventListener('mousemove', onMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full pointer-events-none select-none z-0"
    />
  );
};

export const LibraryView: React.FC = () => {
  const {
    library,
    offlineTracks,
    watchedFolders,
    addFolder,
    removeFolder,
    importDroppedFiles,
    playTrack
  } = usePlayerStore();
  const [filter, setFilter] = useState('');
  const [libTab, setLibTab] = useState<'all' | 'offline' | 'local'>('all');
  const [isDragOver, setIsDragOver] = useState(false);

  const combined = useMemo(() => {
    const map = new Map<string, (typeof library)[number]>();
    for (const t of library) map.set(t.id, t);
    for (const t of offlineTracks) map.set(t.id, t);
    return Array.from(map.values());
  }, [library, offlineTracks]);

  const filtered = useMemo(() => {
    const base =
      libTab === 'offline'
        ? offlineTracks
        : libTab === 'local'
          ? library
          : combined;
    const q = filter.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q)
    );
  }, [library, offlineTracks, combined, libTab, filter]);

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const paths = Array.from(e.dataTransfer.files)
      .map((f: any) => f.path as string)
      .filter(Boolean);
    if (paths.length > 0) {
      await importDroppedFiles(paths);
    }
  };

  return (
    <div
      className="relative h-full flex flex-col min-h-0 overflow-hidden"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragOver(false);
      }}
      onDrop={handleDrop}
    >
      {/* Live Cosmic Stars & Dust Canvas */}
      <CosmicLibraryBackdrop />

      <div className="relative z-10 h-full flex flex-col px-6 sm:px-8 pt-6 pb-4 min-h-0 max-w-[1440px] w-full mx-auto">
        {/* Top Cosmic 3D Hero Bar */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          className="grid grid-cols-1 lg:grid-cols-12 gap-4 mb-4 shrink-0"
        >
          {/* Main Title & Actions 3D Card */}
          <TiltCard3D
            maxTilt={5}
            lift={3}
            glowColor="rgba(255,255,255,0.09)"
            borderGlowColor="rgba(255,255,255,0.35)"
            className="lg:col-span-7 rounded-[26px] bg-black/55 backdrop-blur-2xl border border-white/[0.09] p-5 sm:p-6 flex flex-col justify-between gap-4 overflow-hidden"
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-mono uppercase tracking-[0.26em] text-zinc-400 mb-1.5">
                  Космическое хранилище · Локально & Оффлайн
                </p>
                <h1 className="text-3xl font-druk tracking-tight text-white">Медиатека</h1>
              </div>

              <div className="flex items-center gap-2">
                {filtered.length > 0 && (
                  <motion.button
                    whileTap={{ scale: 0.96 }}
                    onClick={() => playTrack(filtered[0], filtered)}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-black hover:bg-zinc-200 text-xs font-bold transition-colors shadow-[0_0_24px_rgba(255,255,255,0.2)]"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Слушать всё
                  </motion.button>
                )}
                <motion.button
                  whileTap={{ scale: 0.96 }}
                  onClick={() => addFolder()}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.13] border border-white/[0.12] text-xs font-semibold text-white transition-colors"
                >
                  <FolderPlus className="w-4 h-4 text-white" />
                  Добавить папку
                </motion.button>
              </div>
            </div>

            {/* 3 Cosmic Stat Pills */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-2xl bg-white/[0.04] border border-white/[0.07] px-3.5 py-2.5 flex items-center gap-2.5">
                <Disc3 className="w-4 h-4 text-zinc-300 shrink-0" />
                <div className="min-w-0">
                  <p className="text-base font-druk text-white leading-none">{combined.length}</p>
                  <p className="text-[10px] text-zinc-400 mt-1 truncate">Всего треков</p>
                </div>
              </div>

              <div className="rounded-2xl bg-white/[0.04] border border-white/[0.07] px-3.5 py-2.5 flex items-center gap-2.5">
                <Download className="w-4 h-4 text-zinc-300 shrink-0" />
                <div className="min-w-0">
                  <p className="text-base font-druk text-white leading-none">{offlineTracks.length}</p>
                  <p className="text-[10px] text-zinc-400 mt-1 truncate">Оффлайн кэш</p>
                </div>
              </div>

              <div className="rounded-2xl bg-white/[0.04] border border-white/[0.07] px-3.5 py-2.5 flex items-center gap-2.5">
                <HardDrive className="w-4 h-4 text-zinc-300 shrink-0" />
                <div className="min-w-0">
                  <p className="text-base font-druk text-white leading-none">{library.length}</p>
                  <p className="text-[10px] text-zinc-400 mt-1 truncate">С диска ({watchedFolders.length} пап.)</p>
                </div>
              </div>
            </div>
          </TiltCard3D>

          {/* Cosmic 3D Drag & Drop Orbital Portal */}
          <TiltCard3D
            maxTilt={6}
            lift={3}
            glowColor={isDragOver ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.08)'}
            borderGlowColor="rgba(255,255,255,0.45)"
            onClick={() => addFolder()}
            className={`lg:col-span-5 rounded-[26px] border border-dashed backdrop-blur-2xl p-5 sm:p-6 flex flex-col justify-center cursor-pointer transition-all ${
              isDragOver
                ? 'border-white bg-white/[0.12] shadow-[0_0_45px_rgba(255,255,255,0.18)]'
                : 'border-white/[0.16] bg-black/45 hover:border-white/[0.32]'
            }`}
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-white/[0.08] border border-white/[0.14] flex items-center justify-center shrink-0 shadow-[0_0_24px_rgba(255,255,255,0.1)]">
                <UploadCloud className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-white">
                  {isDragOver ? 'Отпустите файлы для импорта' : 'Перетащите треки или папки сюда'}
                </div>
                <div className="text-[11px] text-zinc-400 mt-1 leading-relaxed">
                  MP3, FLAC, WAV, OGG, M4A, OPUS — автоматическое чтение тегов и обложек
                </div>
              </div>
            </div>
          </TiltCard3D>
        </motion.div>

        {/* Watched Folders Chips */}
        {watchedFolders.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-3.5 shrink-0">
            {watchedFolders.map((folder) => (
              <TiltCard3D
                key={folder}
                maxTilt={6}
                lift={2}
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-black/50 backdrop-blur-xl border border-white/[0.09] text-xs text-zinc-300"
              >
                <Folder className="w-3.5 h-3.5 text-white shrink-0" />
                <span className="max-w-[260px] truncate font-mono text-[11px]">{folder}</span>
                <button
                  onClick={() => removeFolder(folder)}
                  className="text-zinc-500 hover:text-white transition-colors"
                  title="Удалить папку и её треки"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </TiltCard3D>
            ))}
          </div>
        )}

        {/* Controls Bar: Tabs + Search */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3.5 shrink-0">
          <div className="inline-flex p-1 rounded-2xl bg-black/55 backdrop-blur-xl border border-white/[0.08]">
            {(
              [
                { id: 'all', label: `Все (${combined.length})` },
                { id: 'offline', label: `Оффлайн (${offlineTracks.length})` },
                { id: 'local', label: `Локальные (${library.length})` }
              ] as const
            ).map((t) => {
              const active = libTab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setLibTab(t.id)}
                  className={`relative px-4 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                    active ? 'text-black' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="library-cosmic-tab-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-xl bg-white"
                    />
                  )}
                  <span className="relative z-10">{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-80">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Поиск по медиатеке..."
              className="w-full h-9 pl-9 pr-8 rounded-xl bg-black/55 backdrop-blur-xl border border-white/[0.10] focus:border-white/35 focus:outline-none text-xs text-white placeholder-zinc-500 transition-colors"
            />
            {filter && (
              <button
                onClick={() => setFilter('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Floating Cosmic Glass Track Container */}
        <div className="flex-1 min-h-0 flex flex-col rounded-[24px] bg-black/45 backdrop-blur-xl border border-white/[0.08] p-2.5 overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.45)]">
          <TrackList
            tracks={filtered}
            emptyText="Перетащите сюда локальные треки или нажмите «Добавить папку»"
          />
        </div>
      </div>
    </div>
  );
};
