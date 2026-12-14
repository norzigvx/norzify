import React from 'react';
import { motion } from 'framer-motion';
import { Play, Disc3, Music2, User } from 'lucide-react';
import { TasteShelf } from '../services/cloudService';
import { Track } from '../types';
import { TiltCard3D } from './TiltCard3D';

interface TasteShelfSectionProps {
  shelf: TasteShelf | null | undefined;
  accentColor: string;
  onPlayTrack: (track: Track, list: Track[]) => void;
  onOpenArtist: (artist: string) => void;
}

function colorAlpha(color: string, alpha: number): string {
  const c = (color || '#ffffff').trim();
  const rgb = c.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgb) return `rgba(${rgb[1]}, ${rgb[2]}, ${rgb[3]}, ${alpha})`;
  const hex = c.replace('#', '');
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return `rgba(255, 255, 255, ${alpha})`;
}

/** Large 3D Tilt Showcase Card with 1px cursor-lit border rim */
const ShelfTiltCard: React.FC<{
  coverUrl: string | null | undefined;
  title: string;
  subtitle?: string;
  kind: 'track' | 'album' | 'artist';
  accentColor: string;
  onClick: () => void;
}> = ({ coverUrl, title, subtitle, kind, accentColor, onClick }) => {
  return (
    <TiltCard3D
      maxTilt={15}
      lift={6}
      glowColor={colorAlpha(accentColor, 0.24)}
      borderGlowColor={colorAlpha(accentColor, 0.92)}
      onClick={onClick}
      className="group rounded-[24px] bg-white/[0.04] border border-white/[0.09] p-3.5 cursor-pointer overflow-hidden"
    >
      {/* Large Cover Art */}
      <div
        style={{ transform: 'translateZ(20px)' }}
        className={`relative z-10 w-full aspect-square overflow-hidden bg-zinc-950 border border-white/15 shadow-2xl flex items-center justify-center mb-3 ${
          kind === 'artist' ? 'rounded-full' : 'rounded-2xl'
        }`}
      >
        {coverUrl ? (
          <img src={coverUrl} alt={title} className="w-full h-full object-cover" />
        ) : kind === 'artist' ? (
          <User className="w-12 h-12 text-zinc-600" />
        ) : kind === 'album' ? (
          <Disc3 className="w-12 h-12 text-zinc-600" />
        ) : (
          <Music2 className="w-12 h-12 text-zinc-600" />
        )}

        {kind === 'track' && (
          <div className="absolute right-2.5 bottom-2.5 w-10 h-10 rounded-full bg-white text-black flex items-center justify-center opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all shadow-xl">
            <Play className="w-4 h-4 fill-current ml-0.5" />
          </div>
        )}
      </div>

      {/* Title & Subtitle Cleanly Underneath */}
      <div
        style={{ transform: 'translateZ(10px)' }}
        className={`relative z-10 min-w-0 px-0.5 ${kind === 'artist' ? 'text-center' : ''}`}
      >
        <div className="text-[13px] font-bold text-white truncate tracking-tight leading-snug">
          {title}
        </div>
        {subtitle && (
          <div className="text-[11px] text-zinc-400 truncate mt-0.5 leading-snug">
            {subtitle}
          </div>
        )}
      </div>
    </TiltCard3D>
  );
};

export const TasteShelfSection: React.FC<TasteShelfSectionProps> = ({
  shelf,
  accentColor,
  onPlayTrack,
  onOpenArtist
}) => {
  if (!shelf) return null;
  const hasAny =
    (shelf.tracks?.length || 0) > 0 ||
    (shelf.albums?.length || 0) > 0 ||
    (shelf.artists?.length || 0) > 0;
  if (!hasAny) return null;

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28 }}
      style={{
        borderColor: colorAlpha(accentColor, 0.26),
        boxShadow: `0 18px 46px rgba(0,0,0,0.38), 0 0 32px ${colorAlpha(accentColor, 0.12)}`
      }}
      className="relative rounded-[28px] mono-surface border p-6 space-y-6 overflow-hidden"
    >
      {/* Pure Settings-Controlled Bloom (no track cover blur!) */}
      <div
        style={{
          background: `radial-gradient(circle at 88% 12%, ${colorAlpha(accentColor, 0.26)} 0%, transparent 62%)`
        }}
        className="pointer-events-none absolute inset-0 transition-[background] duration-500"
      />

      <div className="relative z-10 flex items-center justify-between">
        <span
          style={{ fontFamily: "'Montserrat', sans-serif" }}
          className="text-xs font-bold uppercase tracking-[0.2em] text-zinc-300"
        >
          Полка вкуса
        </span>
      </div>

      <div className="relative z-10 space-y-6">
        {/* Pinned Tracks */}
        {shelf.tracks.length > 0 && (
          <div className="space-y-3">
            <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
              Любимые треки
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {shelf.tracks.map((tr) => (
                <ShelfTiltCard
                  key={tr.id}
                  coverUrl={tr.coverUrl}
                  title={tr.title}
                  subtitle={tr.artist}
                  kind="track"
                  accentColor={accentColor}
                  onClick={() => onPlayTrack(tr, shelf.tracks)}
                />
              ))}
            </div>
          </div>
        )}

        {/* Pinned Albums */}
        {shelf.albums.length > 0 && (
          <div className="space-y-3">
            <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
              Любимые альбомы
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {shelf.albums.map((alb) => (
                <ShelfTiltCard
                  key={alb.id}
                  coverUrl={alb.coverUrl}
                  title={alb.title}
                  subtitle={alb.artist}
                  kind="album"
                  accentColor={accentColor}
                  onClick={() => alb.artist && onOpenArtist(alb.artist)}
                />
              ))}
            </div>
          </div>
        )}

        {/* Pinned Artists */}
        {shelf.artists.length > 0 && (
          <div className="space-y-3">
            <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
              Любимые исполнители
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {shelf.artists.map((ar) => (
                <ShelfTiltCard
                  key={ar.name}
                  coverUrl={ar.avatarUrl}
                  title={ar.name}
                  subtitle="Исполнитель"
                  kind="artist"
                  accentColor={accentColor}
                  onClick={() => onOpenArtist(ar.name)}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </motion.section>
  );
};
