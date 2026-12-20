import React, { useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Play, ArrowLeft, Disc3, Users, Music2, Loader2, Headphones, FolderPlus, Bell, Check } from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import { ArtistAlbum, Track } from '../../types';
import { formatPlays } from '../../utils/format';
import { TrackList } from '../TrackList';
import { upsertCloudPlaylist } from '../../services/cloudService';

function formatFollowers(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M подписчиков`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K подписчиков`;
  if (n > 0) return `${n} подписчиков`;
  return 'Исполнитель';
}

function normalizeTitleKey(title: string, artist?: string): string {
  let s = (title || '').toLowerCase().replace(/ё/g, 'е');
  if (artist) {
    const ca = artist.toLowerCase().replace(/ё/g, 'е').trim();
    if (ca.length >= 2) {
      const esc = ca.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      s = s.replace(new RegExp(`^${esc}\\s*[-–—:|]\\s*`, 'i'), '');
    }
  }
  s = s.replace(/[([{【][^)\]}】]*[)\]}】]/g, ' ');
  s = s.replace(/\b(feat\.?|ft\.?|featuring|prod\.?\s*by)\b.*$/i, ' ');
  s = s.replace(/[^\p{L}\p{N}\s]/gu, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

function dedupTracksClient(list: Track[], artistName?: string): Track[] {
  const seenIds = new Set<string>();
  const seenTitles = new Set<string>();
  const out: Track[] = [];
  for (const t of list) {
    if (!t?.id || seenIds.has(t.id)) continue;
    const key = normalizeTitleKey(t.title, artistName || t.artist);
    if (key && seenTitles.has(key)) continue;
    seenIds.add(t.id);
    if (key) seenTitles.add(key);
    out.push(t);
  }
  return out;
}

export const ArtistView: React.FC = () => {
  const { activeArtistProfile, isArtistLoading, user, settings, updateSettings, playTrack, setActiveView, refreshLibrary, setToast } =
    usePlayerStore();
  const [selectedAlbum, setSelectedAlbum] = useState<ArtistAlbum | null>(null);
  const [resolvedAlbums, setResolvedAlbums] = useState<Record<string, Track[]>>({});
  const [loadingAlbumId, setLoadingAlbumId] = useState<string | null>(null);
  const [savingAlbumPl, setSavingAlbumPl] = useState(false);
  const tracksSectionRef = useRef<HTMLElement | null>(null);

  const scrollToTracks = () => {
    window.requestAnimationFrame(() => {
      tracksSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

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
          className="px-4 py-2 rounded-xl bg-white text-black text-xs font-semibold cursor-pointer"
        >
          Вернуться в поиск
        </button>
      </div>
    );
  }

  const profile = activeArtistProfile;
  const sortedArtistTracks = useMemo(() => {
    const sorted = [...profile.tracks].sort(
      (a, b) =>
        (Number(b.playbackCount || b.playCount || 0) || 0) -
        (Number(a.playbackCount || a.playCount || 0) || 0)
    );
    return dedupTracksClient(sorted, profile.name);
  }, [profile.tracks, profile.name]);

  // Split into Albums (left: >= 2 tracks) and Releases/Singles (right: single releases, or latest tracks fallback)
  const { albumsOnly, releasesOnly } = useMemo(() => {
    const albs: ArtistAlbum[] = [];
    const rels: ArtistAlbum[] = [];
    for (const item of profile.albums || []) {
      const isRel =
        item.kind === 'release' ||
        (item.kind !== 'album' && (item.trackCount <= 1 || (item.tracks?.length === 1 && item.trackCount <= 1)));
      if (isRel) rels.push({ ...item, kind: 'release' });
      else albs.push({ ...item, kind: 'album' });
    }
    // If no dedicated single releases came from metadata, populate Releases from artist's tracks
    if (rels.length === 0 && sortedArtistTracks.length > 0) {
      for (const tr of sortedArtistTracks.slice(0, 8)) {
        rels.push({
          id: `rel_tr_${tr.id}`,
          title: tr.title,
          artist: tr.artist,
          kind: 'release',
          coverUrl: tr.coverUrl,
          year: tr.releaseDate ? String(tr.releaseDate).slice(0, 4) : '',
          trackCount: 1,
          playbackCount: tr.playbackCount || tr.playCount || 0,
          tracks: [tr]
        });
      }
    }
    return { albumsOnly: albs, releasesOnly: rels };
  }, [profile.albums, sortedArtistTracks]);

  const selectedAlbumTracks = useMemo(() => {
    if (!selectedAlbum) return [];
    const raw = selectedAlbum.tracks?.length ? selectedAlbum.tracks : resolvedAlbums[selectedAlbum.id] || [];
    return dedupTracksClient(raw, profile.name);
  }, [selectedAlbum, resolvedAlbums, profile.name]);

  const shownTracks = selectedAlbum ? selectedAlbumTracks : sortedArtistTracks;

  const handleSelectItem = async (item: ArtistAlbum, isRelease: boolean) => {
    const alreadySelected = selectedAlbum?.id === item.id;
    if (alreadySelected && !isRelease) {
      setSelectedAlbum(null);
      return;
    }

    setSelectedAlbum(item);
    scrollToTracks();

    const localTracks = item.tracks?.length ? item.tracks : resolvedAlbums[item.id] || [];
    if (localTracks.length > 0) {
      if (isRelease) {
        playTrack(localTracks[0], localTracks);
      }
      return;
    }

    if (window.norzi?.getAlbumTracks) {
      setLoadingAlbumId(item.id);
      try {
        const fetched = await window.norzi.getAlbumTracks(item.id, profile.name);
        const clean = dedupTracksClient(fetched || [], profile.name);
        setResolvedAlbums((prev) => ({ ...prev, [item.id]: clean }));
        if (clean.length > 0) {
          if (isRelease) {
            playTrack(clean[0], clean);
          }
        } else {
          setToast(isRelease ? 'Не удалось найти релиз в SoundCloud' : 'Не удалось найти треки альбома в SoundCloud');
        }
      } catch {
        setResolvedAlbums((prev) => ({ ...prev, [item.id]: [] }));
      } finally {
        setLoadingAlbumId((cur) => (cur === item.id ? null : cur));
      }
    }
  };

  const renderCard = (item: ArtistAlbum, isRelease: boolean) => {
    const active = selectedAlbum?.id === item.id;
    return (
      <motion.button
        key={item.id}
        whileHover={{ y: -3 }}
        whileTap={{ scale: 0.97 }}
        onClick={() => handleSelectItem(item, isRelease)}
        className={`group p-2.5 rounded-2xl mono-surface text-left transition-all cursor-pointer ${
          active ? 'ring-2 ring-white bg-white/[0.12]' : 'hover:bg-white/[0.08]'
        }`}
      >
        <div className="relative aspect-square rounded-xl overflow-hidden bg-zinc-950 border border-white/[0.08] mb-2 flex items-center justify-center">
          {item.coverUrl ? (
            <img src={item.coverUrl} alt={item.title} className="w-full h-full object-cover" />
          ) : (
            <Disc3 className="w-8 h-8 text-zinc-600" />
          )}
          {isRelease && (
            <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
              <span className="w-9 h-9 rounded-full bg-white text-black flex items-center justify-center shadow-lg">
                <Play className="w-4 h-4 fill-current ml-0.5" />
              </span>
            </div>
          )}
        </div>
        <div className="text-xs font-semibold text-white truncate">{item.title}</div>
        <div className="text-[10px] font-mono text-zinc-400 mt-1 flex items-center justify-between gap-2">
          <span>
            {item.year ? `${item.year}` : ''}
            {!isRelease ? `${item.year ? ' · ' : ''}${item.trackCount} тр.` : item.year ? ' · Сингл' : 'Сингл'}
          </span>
          {item.playbackCount ? (
            <span className="inline-flex items-center gap-1 text-zinc-300">
              <Headphones className="w-3 h-3" />
              {formatPlays(item.playbackCount)}
            </span>
          ) : null}
        </div>
      </motion.button>
    );
  };

  return (
    <div className="h-full overflow-y-auto py-6 space-y-7 sidebar-safe-pad-x">
      {/* Artist Hero */}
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
                className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400 hover:text-white mb-2 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Назад
              </button>
              <div className="flex items-center gap-2 text-[11px] font-mono text-zinc-300 mb-1">
                <Users className="w-3.5 h-3.5" />
                <span>{formatFollowers(profile.followers)}</span>
                <span>·</span>
                <span>{sortedArtistTracks.length} треков</span>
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
                  className={`h-12 px-5 rounded-2xl font-semibold text-xs flex items-center gap-2 transition-colors border cursor-pointer ${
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
            {sortedArtistTracks.length > 0 && (
              <motion.button
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.94 }}
                onClick={() => playTrack(sortedArtistTracks[0], sortedArtistTracks)}
                className="h-12 px-6 rounded-2xl bg-white text-black font-semibold text-xs flex items-center gap-2 shadow-xl cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Слушать всё
              </motion.button>
            )}
          </div>
        </div>
      </section>

      {/* Split 2-Column Section: Albums (Left) | Releases (Right) */}
      {(albumsOnly.length > 0 || releasesOnly.length > 0) && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Left: Albums */}
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-2xl sm:text-3xl font-druk tracking-tight text-white">
                Альбомы
              </h2>
              <span className="text-[11px] font-mono text-zinc-500">{albumsOnly.length}</span>
            </div>
            {albumsOnly.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {albumsOnly.map((alb) => renderCard(alb, false))}
              </div>
            ) : (
              <div className="rounded-2xl mono-surface p-6 text-center text-xs text-zinc-500">
                Альбомы не найдены
              </div>
            )}
          </div>

          {/* Right: Releases / Singles */}
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-2xl sm:text-3xl font-druk tracking-tight text-white">
                Релизы
              </h2>
              <span className="text-[11px] font-mono text-zinc-500">{releasesOnly.length}</span>
            </div>
            {releasesOnly.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {releasesOnly.map((rel) => renderCard(rel, true))}
              </div>
            ) : (
              <div className="rounded-2xl mono-surface p-6 text-center text-xs text-zinc-500">
                Релизы не найдены
              </div>
            )}
          </div>
        </section>
      )}

      {/* Popular Tracks / Selected Album or Release Tracks (expands fully, smooth scroll target) */}
      <section ref={tracksSectionRef} className="flex flex-col pb-10 scroll-mt-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3.5">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-2xl sm:text-3xl font-druk tracking-tight text-white">
              {selectedAlbum
                ? `${selectedAlbum.kind === 'release' ? 'Релиз' : 'Альбом'}: ${selectedAlbum.title}`
                : 'Популярные треки'}
            </h2>
            {selectedAlbum && (
              <button
                onClick={() => setSelectedAlbum(null)}
                className="text-xs text-zinc-400 hover:text-white underline cursor-pointer"
              >
                Показать все треки
              </button>
            )}
          </div>
          {selectedAlbum && selectedAlbumTracks.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => playTrack(selectedAlbumTracks[0], selectedAlbumTracks)}
                className="px-3.5 py-1.5 rounded-full bg-white text-black text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                {selectedAlbum.kind === 'release' ? 'Слушать релиз' : 'Слушать альбом'}
              </button>
              <button
                disabled={savingAlbumPl}
                onClick={async () => {
                  if (!window.norzi || !selectedAlbumTracks.length) return;
                  setSavingAlbumPl(true);
                  try {
                    const lastTrackCover =
                      [...selectedAlbumTracks].reverse().find((t) => Boolean(t.coverUrl))?.coverUrl ||
                      selectedAlbum.coverUrl ||
                      null;
                    const created = await window.norzi.createPlaylist(
                      selectedAlbum.title,
                      `Альбом · ${profile.name}`,
                      lastTrackCover,
                      user?.id || 'guest'
                    );
                    if (created) {
                      for (const t of selectedAlbumTracks) {
                        await window.norzi.addTrackToPlaylist(created.id, t);
                      }
                      await refreshLibrary();
                      if (user) {
                        upsertCloudPlaylist({
                          id: created.id,
                          name: created.name,
                          description: created.description,
                          coverUrl: lastTrackCover || created.coverUrl,
                          tracks: selectedAlbumTracks
                        }).catch(() => {});
                      }
                      setToast(`Создан плейлист «${selectedAlbum.title}» (${selectedAlbumTracks.length} треков)`);
                    }
                  } finally {
                    setSavingAlbumPl(false);
                  }
                }}
                className="px-3.5 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.12] disabled:opacity-40 text-white text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                Создать как плейлист
              </button>
            </div>
          )}
        </div>

        {selectedAlbum && loadingAlbumId === selectedAlbum.id ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3 text-zinc-400">
            <Loader2 className="w-6 h-6 animate-spin text-white" />
            <span className="text-xs font-mono">Ищем треки в SoundCloud...</span>
          </div>
        ) : (
          <TrackList
            tracks={shownTracks}
            allowDelete={false}
            disableInternalScroll
            emptyText="У этого исполнителя не найдено доступных треков"
          />
        )}
      </section>
    </div>
  );
};
