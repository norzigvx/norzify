import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Play, ArrowLeft, Disc3, Users, Music2, Loader2, Headphones, FolderPlus, Bell, Check } from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import { ArtistAlbum } from '../../types';
import { formatPlays } from '../../utils/format';
import { TrackList } from '../TrackList';
import { upsertCloudPlaylist } from '../../services/cloudService';

function formatFollowers(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M подписчиков`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K подписчиков`;
  if (n > 0) return `${n} подписчиков`;
  return 'Исполнитель';
}

export const ArtistView: React.FC = () => {
  const { activeArtistProfile, isArtistLoading, user, settings, updateSettings, playTrack, setActiveView, refreshLibrary, setToast } =
    usePlayerStore();
  const [selectedAlbum, setSelectedAlbum] = useState<ArtistAlbum | null>(null);
  const [savingAlbumPl, setSavingAlbumPl] = useState(false);

  if (isArtistLoading) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-3 text-zinc-400">
        <Loader2 className="w-7 h-7 animate-spin text-white" />
        <span className="text-xs font-mono">Загружаем профиль исполнителя...</span>
      </div>
    );
  }

  if (!activeArtistProfile) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-3 text-zinc-400">
        <p className="text-sm">Профиль исполнителя не найден</p>
        <button
          onClick={() => setActiveView('search')}
          className="px-4 py-2 rounded-xl bg-white text-black text-xs font-semibold"
        >
          Вернуться в поиск
        </button>
      </div>
    );
  }

  const profile = activeArtistProfile;
  const shownTracks = selectedAlbum ? selectedAlbum.tracks : profile.tracks;

  return (
    <div className="h-full overflow-y-auto py-6 space-y-6 sidebar-safe-pad-x">
      {/* Artist Cinematic Hero */}
      <section className="relative rounded-3xl mono-surface overflow-hidden p-7 shrink-0">
        {profile.bannerUrl && (
          <img
            src={profile.bannerUrl}
            alt=""
            className="absolute inset-0 w-full h-full object-cover opacity-20 blur-3xl scale-110 pointer-events-none"
          />
        )}

        <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="flex items-center gap-6 min-w-0">
            <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-full overflow-hidden bg-zinc-950 border-2 border-white/20 shadow-2xl shrink-0 flex items-center justify-center">
              {profile.avatarUrl ? (
                <img src={profile.avatarUrl} alt={profile.name} className="w-full h-full object-cover" />
              ) : (
                <Music2 className="w-12 h-12 text-zinc-600" />
              )}
            </div>

            <div className="min-w-0">
              <button
                onClick={() => setActiveView('search')}
                className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400 hover:text-white mb-2 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Назад
              </button>
              <div className="flex items-center gap-2 text-[11px] font-mono text-zinc-300 mb-1">
                <Users className="w-3.5 h-3.5" />
                <span>{formatFollowers(profile.followers)}</span>
                <span>·</span>
                <span>{profile.tracks.length} треков</span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-bold font-display text-white truncate">
                {profile.name}
              </h1>
              {profile.bio && (
                <p className="text-xs text-zinc-400 mt-1.5 line-clamp-2 max-w-xl">{profile.bio}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {(() => {
              const followed = settings.followedArtists || [];
              const isFollowed = followed.some(
                (a) => a.name.toLowerCase() === profile.name.toLowerCase()
              );
              return (
                <motion.button
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.94 }}
                  onClick={() => {
                    const next = isFollowed
                      ? followed.filter((a) => a.name.toLowerCase() !== profile.name.toLowerCase())
                      : [
                          {
                            name: profile.name,
                            avatarUrl: profile.avatarUrl || null,
                            followedAt: Date.now()
                          },
                          ...followed
                        ];
                    updateSettings({ followedArtists: next });
                    setToast(
                      isFollowed
                        ? `Вы отписались от ${profile.name}`
                        : `Вы подписались на ${profile.name}`
                    );
                  }}
                  className={`h-12 px-5 rounded-2xl font-semibold text-xs flex items-center gap-2 transition-colors border ${
                    isFollowed
                      ? 'bg-white/[0.12] border-white/25 text-white hover:bg-white/[0.18]'
                      : 'bg-white/[0.05] border-white/15 text-zinc-200 hover:bg-white/[0.12] hover:text-white'
                  }`}
                >
                  {isFollowed ? <Check className="w-4 h-4 text-emerald-400" /> : <Bell className="w-4 h-4" />}
                  {isFollowed ? 'Вы подписаны' : 'Подписаться'}
                </motion.button>
              );
            })()}
            {profile.tracks.length > 0 && (
              <motion.button
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.94 }}
                onClick={() => playTrack(profile.tracks[0], profile.tracks)}
                className="h-12 px-6 rounded-2xl bg-white text-black font-semibold text-xs flex items-center gap-2 shadow-xl"
              >
                <Play className="w-4 h-4 fill-current" />
                Слушать всё
              </motion.button>
            )}
          </div>
        </div>
      </section>

      {/* Albums & Releases */}
      {profile.albums.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold font-display text-white flex items-center gap-2">
              <Disc3 className="w-4 h-4" />
              Альбомы и релизы
            </h2>
            {selectedAlbum && (
              <button
                onClick={() => setSelectedAlbum(null)}
                className="text-xs text-zinc-400 hover:text-white underline"
              >
                Показать все треки артиста
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
            {profile.albums.map((alb) => {
              const active = selectedAlbum?.id === alb.id;
              return (
                <motion.button
                  key={alb.id}
                  whileHover={{ y: -3 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => setSelectedAlbum(active ? null : alb)}
                  className={`p-3 rounded-2xl mono-surface text-left transition-all ${
                    active ? 'ring-2 ring-white bg-white/[0.12]' : 'hover:bg-white/[0.08]'
                  }`}
                >
                  <div className="aspect-square rounded-xl overflow-hidden bg-zinc-950 border border-white/[0.08] mb-2.5 flex items-center justify-center">
                    {alb.coverUrl ? (
                      <img src={alb.coverUrl} alt={alb.title} className="w-full h-full object-cover" />
                    ) : (
                      <Disc3 className="w-8 h-8 text-zinc-600" />
                    )}
                  </div>
                  <div className="text-xs font-semibold text-white truncate">{alb.title}</div>
                  <div className="text-[10px] font-mono text-zinc-400 mt-1 flex items-center justify-between gap-2">
                    <span>
                      {alb.year ? `${alb.year} · ` : ''}
                      {alb.trackCount} тр.
                    </span>
                    {alb.playbackCount ? (
                      <span className="inline-flex items-center gap-1 text-zinc-300">
                        <Headphones className="w-3 h-3" />
                        {formatPlays(alb.playbackCount)}
                      </span>
                    ) : null}
                  </div>
                </motion.button>
              );
            })}
          </div>
        </section>
      )}

      {/* Popular Tracks / Selected Album Tracks */}
      <section className="flex flex-col h-[480px] shrink-0">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-bold font-display text-white">
            {selectedAlbum ? `Альбом: ${selectedAlbum.title}` : 'Популярные треки'}
          </h2>
          {selectedAlbum && selectedAlbum.tracks.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => playTrack(selectedAlbum.tracks[0], selectedAlbum.tracks)}
                className="px-3.5 py-1.5 rounded-full bg-white text-black text-xs font-semibold flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Слушать альбом
              </button>
              <button
                disabled={savingAlbumPl}
                onClick={async () => {
                  if (!window.norzi || !selectedAlbum.tracks.length) return;
                  setSavingAlbumPl(true);
                  try {
                    const lastTrackCover =
                      [...selectedAlbum.tracks].reverse().find((t) => Boolean(t.coverUrl))?.coverUrl ||
                      selectedAlbum.coverUrl ||
                      null;
                    const created = await window.norzi.createPlaylist(
                      selectedAlbum.title,
                      `Альбом · ${profile.name}`,
                      lastTrackCover,
                      user?.id || 'guest'
                    );
                    if (created) {
                      for (const t of selectedAlbum.tracks) {
                        await window.norzi.addTrackToPlaylist(created.id, t);
                      }
                      await refreshLibrary();
                      if (user) {
                        upsertCloudPlaylist({
                          id: created.id,
                          name: created.name,
                          description: created.description,
                          coverUrl: lastTrackCover || created.coverUrl,
                          tracks: selectedAlbum.tracks
                        }).catch(() => {});
                      }
                      setToast(`Создан плейлист «${selectedAlbum.title}» (${selectedAlbum.tracks.length} треков)`);
                    }
                  } finally {
                    setSavingAlbumPl(false);
                  }
                }}
                className="px-3.5 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.12] disabled:opacity-40 text-white text-xs font-medium flex items-center gap-1.5 transition-colors"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                Создать как плейлист
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 min-h-0 flex flex-col">
          <TrackList
            tracks={shownTracks}
            allowDelete={false}
            emptyText="У этого исполнителя не найдено доступных треков"
          />
        </div>
      </section>
    </div>
  );
};
