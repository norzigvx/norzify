import React from 'react';
import { motion } from 'framer-motion';
import { Download, Heart, Music2, Plus, Users } from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import { CosmicParticlesBackdrop } from '../CosmicParticlesBackdrop';
import { TiltCard3D } from '../TiltCard3D';
import { isLightThemeId, isNoBloomTheme } from '../../utils/themeColors';

function bloomRgba(color: string | null | undefined, alpha: number): string {
  const a = Math.max(0, Math.min(1, alpha));
  if (!color) return `rgba(148, 163, 255, ${a})`;
  const rgb = color.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgb) return `rgba(${rgb[1]}, ${rgb[2]}, ${rgb[3]}, ${a})`;
  const hex = color.replace('#', '').trim();
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }
  return `rgba(148, 163, 255, ${a})`;
}

export const PlaylistsHubView: React.FC = () => {
  const {
    playlists,
    coverBloomColor,
    settings,
    setActiveView,
    openPlaylistModal,
    setSpotifyImportModalOpen
  } = usePlayerStore();

  const isLightTheme = isLightThemeId(settings.theme);
  const noBloom = isNoBloomTheme(settings.theme);

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* Full-bleed 3D Cosmic Starfield & Nebula Bloom (flows seamlessly behind sidebar) */}
      <CosmicParticlesBackdrop starCount={135} dustCount={42} />
      {!noBloom && (
        <div
          aria-hidden="true"
          style={{
            background: `radial-gradient(ellipse 64% 48% at 50% 24%, ${bloomRgba(
              coverBloomColor,
              isLightTheme ? 0.24 : 0.30
            )} 0%, ${bloomRgba(coverBloomColor, 0.08)} 48%, transparent 76%)`,
            transition: 'background 0.9s ease'
          }}
          className="pointer-events-none absolute inset-0 z-0"
        />
      )}

      <div className="relative z-10 h-full overflow-y-auto overflow-x-hidden sidebar-safe-inset">
        <div className="min-h-full px-6 sm:px-10 py-10 pb-24 max-w-[1320px] mx-auto flex flex-col items-center justify-center gap-10">
          {/* Centered Hero Heading */}
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="text-center space-y-2.5 pt-4"
          >
            <h1
              style={{ fontFamily: "'Druk Wide Bold', sans-serif" }}
              className="text-3xl sm:text-5xl tracking-tight text-white drop-shadow-[0_10px_40px_rgba(0,0,0,0.6)]"
            >
              Ваши плейлисты
            </h1>
            <div className="text-xs font-mono text-zinc-400">
              {playlists.length} плейлистов
            </div>
          </motion.div>

          {/* 3D Grid of Large Playlist Covers + Big Create (+) Card */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="w-full grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5 sm:gap-6"
          >
            {playlists.map((pl, idx) => {
              const isLikes = pl.id === 'my-likes';
              return (
                <motion.div
                  key={pl.id}
                  initial={{ opacity: 0, y: 20, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.38, delay: Math.min(idx * 0.04, 0.32), ease: [0.22, 1, 0.36, 1] }}
                >
                  <TiltCard3D
                    maxTilt={11}
                    lift={6}
                    glowColor={bloomRgba(coverBloomColor, 0.18)}
                    borderGlowColor={bloomRgba(coverBloomColor, 0.65)}
                    onClick={() => setActiveView('playlist', pl.id)}
                    style={{
                      boxShadow: isLightTheme
                        ? '0 18px 42px rgba(0,0,0,0.08)'
                        : `0 22px 54px rgba(0,0,0,0.62), 0 0 34px ${bloomRgba(coverBloomColor, 0.10)}`
                    }}
                    className="group h-full rounded-[26px] mono-surface p-4 cursor-pointer flex flex-col gap-3.5 transition-colors"
                  >
                    <div className="relative aspect-square w-full rounded-[20px] overflow-hidden border border-white/[0.10] bg-zinc-950/90 flex items-center justify-center">
                      {isLikes ? (
                        <div className="w-full h-full bg-gradient-to-br from-rose-500/35 via-fuchsia-500/20 to-zinc-950 flex items-center justify-center">
                          <Heart className="w-16 h-16 text-white fill-white drop-shadow-[0_0_24px_rgba(244,63,94,0.7)] group-hover:scale-110 transition-transform duration-300" />
                        </div>
                      ) : pl.coverUrl ? (
                        <img
                          src={pl.coverUrl}
                          alt={pl.name}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-white/[0.08] via-white/[0.02] to-transparent flex items-center justify-center">
                          <Music2 className="w-14 h-14 text-zinc-500 group-hover:text-white group-hover:scale-105 transition-all duration-300" />
                        </div>
                      )}

                      {pl.isSharedFromFriend && (
                        <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-black/70 backdrop-blur-md border border-cyan-400/30 text-[10px] font-semibold text-cyan-300 flex items-center gap-1">
                          <Users className="w-3 h-3" />
                          <span>@{pl.sharedByUsername}</span>
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 px-0.5">
                      <div className="text-base font-bold text-white truncate leading-snug">
                        {pl.name}
                      </div>
                      <div className="text-xs text-zinc-400 mt-0.5">
                        {pl.trackCount} {pl.trackCount === 1 ? 'трек' : pl.trackCount >= 2 && pl.trackCount <= 4 ? 'трека' : 'треков'}
                      </div>
                    </div>
                  </TiltCard3D>
                </motion.div>
              );
            })}

            {/* Big Create New Playlist (+) Card */}
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.38, delay: Math.min(playlists.length * 0.04, 0.36), ease: [0.22, 1, 0.36, 1] }}
            >
              <TiltCard3D
                maxTilt={11}
                lift={6}
                glowColor={bloomRgba(coverBloomColor, 0.22)}
                borderGlowColor={bloomRgba(coverBloomColor, 0.78)}
                onClick={() => openPlaylistModal()}
                className="group h-full min-h-[260px] rounded-[26px] border-2 border-dashed border-white/[0.18] hover:border-white/45 bg-white/[0.03] hover:bg-white/[0.06] backdrop-blur-2xl p-4 cursor-pointer flex flex-col items-center justify-center gap-4 transition-all"
              >
                <div
                  style={
                    noBloom
                      ? undefined
                      : { boxShadow: `0 0 38px ${bloomRgba(coverBloomColor, 0.25)}` }
                  }
                  className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-white/[0.08] group-hover:bg-white group-hover:text-black border border-white/20 flex items-center justify-center text-white transition-all duration-300 group-hover:scale-110"
                >
                  <Plus className="w-10 h-10 sm:w-12 sm:h-12 stroke-[2.2]" />
                </div>
                <div className="text-center">
                  <div className="text-base font-bold text-white">Создать плейлист</div>
                  <div className="text-xs text-zinc-400 mt-0.5">Новая коллекция треков</div>
                </div>
              </TiltCard3D>
            </motion.div>

            {/* Big Import Playlist Card (right next to Create Playlist) */}
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.38, delay: Math.min((playlists.length + 1) * 0.04, 0.40), ease: [0.22, 1, 0.36, 1] }}
            >
              <TiltCard3D
                maxTilt={11}
                lift={6}
                glowColor={bloomRgba(coverBloomColor, 0.22)}
                borderGlowColor={bloomRgba(coverBloomColor, 0.78)}
                onClick={() => setSpotifyImportModalOpen(true)}
                className="group h-full min-h-[260px] rounded-[26px] border-2 border-dashed border-white/[0.18] hover:border-white/45 bg-white/[0.03] hover:bg-white/[0.06] backdrop-blur-2xl p-4 cursor-pointer flex flex-col items-center justify-center gap-4 transition-all"
              >
                <div
                  style={
                    noBloom
                      ? undefined
                      : { boxShadow: `0 0 38px ${bloomRgba(coverBloomColor, 0.25)}` }
                  }
                  className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-white/[0.08] group-hover:bg-white group-hover:text-black border border-white/20 flex items-center justify-center text-white transition-all duration-300 group-hover:scale-110"
                >
                  <Download className="w-9 h-9 sm:w-11 sm:h-11 stroke-[2.1]" />
                </div>
                <div className="text-center">
                  <div className="text-base font-bold text-white">Импорт плейлиста</div>
                  <div className="text-xs text-zinc-400 mt-0.5">Spotify, Яндекс, YouTube</div>
                </div>
              </TiltCard3D>
            </motion.div>
          </motion.div>
        </div>
      </div>
    </div>
  );
};
