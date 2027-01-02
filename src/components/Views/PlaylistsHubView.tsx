import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Download, Heart, Music2, Play, Plus, Users } from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import { CosmicParticlesBackdrop } from '../CosmicParticlesBackdrop';
import { TiltCard3D } from '../TiltCard3D';
import {
  getThemeBloomColor,
  isCoverDrivenTheme,
  isLightThemeId,
  isNoBloomTheme
} from '../../utils/themeColors';
import { extractCoverPalette } from '../../utils/colorExtractor';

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

function pluralPlaylists(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return `${n} плейлист`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${n} плейлиста`;
  return `${n} плейлистов`;
}

function pluralTracks(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return `${n} трек`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${n} трека`;
  return `${n} треков`;
}

export const PlaylistsHubView: React.FC = () => {
  const {
    playlists,
    coverBloomColor,
    settings,
    setActiveView,
    openPlaylistModal,
    setSpotifyImportModalOpen,
    playTrack
  } = usePlayerStore();

  const isLightTheme = isLightThemeId(settings.theme);
  const noBloom = isNoBloomTheme(settings.theme);
  const coverDriven = isCoverDrivenTheme(settings.theme);
  const baseBloom = coverDriven
    ? coverBloomColor || '#8B5CF6'
    : getThemeBloomColor(settings.theme, settings.customTheme) || '#8B5CF6';

  // Extract each playlist's own cover color so every playlist card gets its own signature bloom on non-minimal themes
  const [plColors, setPlColors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (noBloom) return;
    let cancelled = false;
    for (const pl of playlists) {
      if (pl.id === 'my-likes' || !pl.coverUrl || plColors[pl.id]) continue;
      extractCoverPalette(pl.coverUrl)
        .then((pal) => {
          if (!cancelled && pal?.cssPrimary) {
            setPlColors((prev) => (prev[pl.id] ? prev : { ...prev, [pl.id]: pal.cssPrimary }));
          }
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [playlists, noBloom]);

  const handleQuickPlayPlaylist = async (e: React.MouseEvent, playlistId: string) => {
    e.stopPropagation();
    if (!window.norzi?.getPlaylistTracks) {
      setActiveView('playlist', playlistId);
      return;
    }
    try {
      const tracks = await window.norzi.getPlaylistTracks(playlistId);
      if (Array.isArray(tracks) && tracks.length > 0) {
        playTrack(tracks[0], tracks);
        return;
      }
    } catch {
      // fall through
    }
    setActiveView('playlist', playlistId);
  };

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* Full-bleed 3D Cosmic Starfield & Theme/Cover Nebula Bloom */}
      <CosmicParticlesBackdrop starCount={135} dustCount={42} />
      {!noBloom && (
        <div
          aria-hidden="true"
          style={{
            background: `radial-gradient(ellipse 68% 48% at 50% 18%, ${bloomRgba(
              baseBloom,
              isLightTheme ? 0.22 : 0.34
            )} 0%, ${bloomRgba(baseBloom, isLightTheme ? 0.06 : 0.10)} 50%, transparent 78%)`,
            transition: 'background 0.9s ease'
          }}
          className="pointer-events-none absolute inset-0 z-0"
        />
      )}

      <div className="relative z-10 h-full overflow-y-auto overflow-x-hidden sidebar-safe-inset">
        <div className="min-h-full px-6 sm:px-10 py-10 pb-24 max-w-[1340px] mx-auto flex flex-col items-center justify-center gap-10">
          {/* Centered Hero Heading */}
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
            className="text-center space-y-2 pt-4"
          >
            <h1
              style={{ fontFamily: "'Druk Wide Bold', sans-serif" }}
              className={`text-3xl sm:text-5xl tracking-tight ${
                isLightTheme
                  ? 'text-zinc-950'
                  : noBloom
                    ? 'text-white'
                    : 'text-white drop-shadow-[0_10px_40px_rgba(0,0,0,0.6)]'
              }`}
            >
              Ваши плейлисты
            </h1>
            <div className={`text-sm font-medium ${isLightTheme ? 'text-zinc-500' : 'text-zinc-400'}`}>
              {pluralPlaylists(playlists.length)}
            </div>
          </motion.div>

          {/* Grid of Playlist Cards + Create + Import */}
          <motion.div
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.46, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
            className="w-full grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5 sm:gap-6"
          >
            {playlists.map((pl, idx) => {
              const isLikes = pl.id === 'my-likes';
              const plAccent = isLikes
                ? '#F43F5E'
                : plColors[pl.id] || baseBloom;

              return (
                <motion.div
                  key={pl.id}
                  initial={{ opacity: 0, y: 18, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.36, delay: Math.min(idx * 0.04, 0.32), ease: [0.22, 1, 0.36, 1] }}
                  className="relative group"
                >
                  {/* Per-playlist outer ambient bloom (non-minimal themes only) */}
                  {!noBloom && (
                    <div
                      aria-hidden="true"
                      style={{
                        background: `radial-gradient(circle at 50% 42%, ${bloomRgba(
                          plAccent,
                          isLightTheme ? 0.28 : 0.42
                        )} 0%, transparent 72%)`
                      }}
                      className="pointer-events-none absolute -inset-2 rounded-[32px] blur-2xl opacity-45 group-hover:opacity-90 transition-opacity duration-500"
                    />
                  )}

                  <TiltCard3D
                    maxTilt={noBloom ? 0 : 10}
                    lift={noBloom ? 0 : 6}
                    glowColor={noBloom ? 'transparent' : bloomRgba(plAccent, isLightTheme ? 0.16 : 0.22)}
                    borderGlowColor={noBloom ? 'transparent' : bloomRgba(plAccent, 0.72)}
                    onClick={() => setActiveView('playlist', pl.id)}
                    style={
                      noBloom
                        ? undefined
                        : {
                            boxShadow: isLightTheme
                              ? `0 18px 42px rgba(0,0,0,0.08), 0 8px 30px ${bloomRgba(plAccent, 0.16)}`
                              : `0 22px 54px rgba(0,0,0,0.68), 0 0 38px ${bloomRgba(plAccent, 0.20)}`
                          }
                    }
                    className={`relative h-full rounded-[26px] mono-surface p-4 cursor-pointer flex flex-col gap-3.5 overflow-hidden transition-all ${
                      noBloom
                        ? ''
                        : isLightTheme
                          ? 'border border-black/[0.08]'
                          : 'border border-white/[0.10]'
                    }`}
                  >
                    {/* Subtle internal cover-tinted ambient wash (non-minimal themes only) */}
                    {!noBloom && (
                      <div
                        aria-hidden="true"
                        style={{
                          background: `radial-gradient(ellipse 95% 75% at 50% 100%, ${bloomRgba(
                            plAccent,
                            isLightTheme ? 0.16 : 0.26
                          )} 0%, transparent 72%)`
                        }}
                        className="pointer-events-none absolute inset-0 opacity-75 group-hover:opacity-100 transition-opacity duration-500"
                      />
                    )}

                    <div
                      style={
                        !noBloom
                          ? {
                              boxShadow: `0 12px 30px ${bloomRgba(plAccent, isLightTheme ? 0.22 : 0.34)}`
                            }
                          : undefined
                      }
                      className="relative z-10 aspect-square w-full rounded-[20px] overflow-hidden border border-white/[0.10] bg-zinc-950/90 flex items-center justify-center"
                    >
                      {isLikes ? (
                        <div
                          data-keep-gradient="true"
                          className="w-full h-full bg-gradient-to-br from-rose-500/45 via-fuchsia-500/25 to-zinc-950 flex items-center justify-center"
                        >
                          <Heart className="w-16 h-16 text-white fill-white drop-shadow-[0_0_26px_rgba(244,63,94,0.8)] group-hover:scale-110 transition-transform duration-300" />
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

                      {/* Floating Play button on hover */}
                      {pl.trackCount > 0 && (
                        <button
                          type="button"
                          onClick={(e) => handleQuickPlayPlaylist(e, pl.id)}
                          title={`Слушать «${pl.name}»`}
                          style={
                            !noBloom
                              ? { boxShadow: `0 10px 26px rgba(0,0,0,0.45), 0 0 22px ${bloomRgba(plAccent, 0.55)}` }
                              : undefined
                          }
                          className="absolute bottom-3 right-3 w-11 h-11 rounded-full bg-white text-black flex items-center justify-center opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-250 hover:scale-105 active:scale-95 cursor-pointer"
                        >
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        </button>
                      )}

                      {pl.isSharedFromFriend && (
                        <div className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-black/70 backdrop-blur-md border border-white/15 text-[10px] font-semibold text-white flex items-center gap-1">
                          <Users className="w-3 h-3" />
                          <span>@{pl.sharedByUsername}</span>
                        </div>
                      )}
                    </div>

                    <div className="relative z-10 min-w-0 px-0.5">
                      <div
                        className={`text-[15px] font-bold truncate leading-snug ${
                          isLightTheme ? 'text-zinc-950' : 'text-white'
                        }`}
                      >
                        {pl.name}
                      </div>
                      <div className={`text-xs mt-0.5 font-medium ${isLightTheme ? 'text-zinc-500' : 'text-zinc-400'}`}>
                        {pluralTracks(pl.trackCount)}
                      </div>
                    </div>
                  </TiltCard3D>
                </motion.div>
              );
            })}

            {/* Create New Playlist (+) Card */}
            <motion.div
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.36, delay: Math.min(playlists.length * 0.04, 0.36), ease: [0.22, 1, 0.36, 1] }}
              className="relative group"
            >
              {!noBloom && (
                <div
                  aria-hidden="true"
                  style={{
                    background: `radial-gradient(circle at 50% 50%, ${bloomRgba(
                      baseBloom,
                      isLightTheme ? 0.18 : 0.28
                    )} 0%, transparent 70%)`
                  }}
                  className="pointer-events-none absolute -inset-1.5 rounded-[30px] blur-2xl opacity-0 group-hover:opacity-85 transition-opacity duration-500"
                />
              )}
              <TiltCard3D
                maxTilt={noBloom ? 0 : 10}
                lift={noBloom ? 0 : 6}
                glowColor={noBloom ? 'transparent' : bloomRgba(baseBloom, 0.22)}
                borderGlowColor={noBloom ? 'transparent' : bloomRgba(baseBloom, 0.72)}
                onClick={() => openPlaylistModal()}
                className={`relative h-full min-h-[260px] rounded-[26px] p-5 cursor-pointer flex flex-col items-center justify-center gap-4 transition-all ${
                  noBloom
                    ? 'mono-surface'
                    : isLightTheme
                      ? 'mono-surface border border-black/[0.08] hover:border-black/20'
                      : 'mono-surface border border-white/[0.12] hover:border-white/28'
                }`}
              >
                <div
                  style={
                    noBloom
                      ? undefined
                      : { boxShadow: `0 0 38px ${bloomRgba(baseBloom, isLightTheme ? 0.22 : 0.32)}` }
                  }
                  className={`w-20 h-20 rounded-full flex items-center justify-center transition-all duration-300 group-hover:scale-110 ${
                    isLightTheme
                      ? 'bg-black/[0.06] group-hover:bg-zinc-950 group-hover:text-white text-zinc-900'
                      : 'bg-white/[0.08] group-hover:bg-white group-hover:text-black text-white'
                  }`}
                >
                  <Plus className="w-10 h-10 stroke-[2.2]" />
                </div>
                <div className="text-center">
                  <div className={`text-[15px] font-bold ${isLightTheme ? 'text-zinc-950' : 'text-white'}`}>
                    Создать плейлист
                  </div>
                  <div className={`text-xs mt-0.5 ${isLightTheme ? 'text-zinc-500' : 'text-zinc-400'}`}>
                    Новая коллекция треков
                  </div>
                </div>
              </TiltCard3D>
            </motion.div>

            {/* Import Playlist Card */}
            <motion.div
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.36, delay: Math.min((playlists.length + 1) * 0.04, 0.40), ease: [0.22, 1, 0.36, 1] }}
              className="relative group"
            >
              {!noBloom && (
                <div
                  aria-hidden="true"
                  style={{
                    background: `radial-gradient(circle at 50% 50%, ${bloomRgba(
                      baseBloom,
                      isLightTheme ? 0.18 : 0.28
                    )} 0%, transparent 70%)`
                  }}
                  className="pointer-events-none absolute -inset-1.5 rounded-[30px] blur-2xl opacity-0 group-hover:opacity-85 transition-opacity duration-500"
                />
              )}
              <TiltCard3D
                maxTilt={noBloom ? 0 : 10}
                lift={noBloom ? 0 : 6}
                glowColor={noBloom ? 'transparent' : bloomRgba(baseBloom, 0.22)}
                borderGlowColor={noBloom ? 'transparent' : bloomRgba(baseBloom, 0.72)}
                onClick={() => setSpotifyImportModalOpen(true)}
                className={`relative h-full min-h-[260px] rounded-[26px] p-5 cursor-pointer flex flex-col items-center justify-center gap-4 transition-all ${
                  noBloom
                    ? 'mono-surface'
                    : isLightTheme
                      ? 'mono-surface border border-black/[0.08] hover:border-black/20'
                      : 'mono-surface border border-white/[0.12] hover:border-white/28'
                }`}
              >
                <div
                  style={
                    noBloom
                      ? undefined
                      : { boxShadow: `0 0 38px ${bloomRgba(baseBloom, isLightTheme ? 0.22 : 0.32)}` }
                  }
                  className={`w-20 h-20 rounded-full flex items-center justify-center transition-all duration-300 group-hover:scale-110 ${
                    isLightTheme
                      ? 'bg-black/[0.06] group-hover:bg-zinc-950 group-hover:text-white text-zinc-900'
                      : 'bg-white/[0.08] group-hover:bg-white group-hover:text-black text-white'
                  }`}
                >
                  <Download className="w-9 h-9 stroke-[2.1]" />
                </div>
                <div className="text-center">
                  <div className={`text-[15px] font-bold ${isLightTheme ? 'text-zinc-950' : 'text-white'}`}>
                    Импорт плейлиста
                  </div>
                  <div className={`text-xs mt-0.5 ${isLightTheme ? 'text-zinc-500' : 'text-zinc-400'}`}>
                    Spotify, Яндекс, YouTube
                  </div>
                </div>
              </TiltCard3D>
            </motion.div>
          </motion.div>
        </div>
      </div>
    </div>
  );
};
