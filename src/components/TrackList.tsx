import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  Play,
  Pause,
  Download,
  CheckCircle2,
  Heart,
  MoreHorizontal,
  Music2,
  ListPlus,
  ListStart,
  Tag,
  Trash2,
  FolderOpen,
  User,
  Headphones,
  GripVertical,
  Loader2,
  Radio
} from 'lucide-react';
import { Track } from '../types';
import { usePlayerStore } from '../store/usePlayerStore';
import { formatDuration, getDisplayPlays, isTrackExplicit, formatReleaseDate, openTrackSourceUrl } from '../utils/format';
import { SourceBadge } from './SourceBadge';
import { ArtistCredits } from './ArtistCredits';

interface TrackListProps {
  tracks: Track[];
  playlistId?: string;
  allowReorder?: boolean;
  allowDelete?: boolean;
  showPlays?: boolean;
  disableInternalScroll?: boolean;
  onReorder?: (ordered: Track[]) => void;
  emptyText?: string;
}

interface ContextMenuState {
  track: Track;
  x: number;
  y: number;
}

let globalHoverPrefetchTimer: ReturnType<typeof setTimeout> | null = null;
const hydratedPlaysCache = new Map<string, number>();
const attemptedPlayHydrateIds = new Set<string>();

export const TrackList: React.FC<TrackListProps> = ({
  tracks,
  playlistId,
  allowReorder = false,
  allowDelete = true,
  showPlays = true,
  disableInternalScroll = false,
  onReorder,
  emptyText = 'Список треков пуст'
}) => {
  const parentRef = useRef<HTMLDivElement>(null);
  const [ctxMenu, setCtxMenu] = useState<ContextMenuState | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [, setPlaysHydrateTick] = useState(0);

  const uniqueTracks = useMemo(() => {
    const seen = new Set<string>();
    const out: Track[] = [];
    for (const t of tracks) {
      if (!t?.id || seen.has(t.id)) continue;
      seen.add(t.id);
      out.push(t);
    }
    return out;
  }, [tracks]);

  const useAnimatedFlow = disableInternalScroll || uniqueTracks.length <= 120;

  const {
    currentTrack,
    isPlaying,
    isOnline,
    downloads,
    playlists,
    settings,
    playTrack,
    togglePlay,
    toggleLike,
    deleteTrack,
    showTrackInFolder,
    downloadTrackOffline,
    playNextInQueue,
    addToQueue,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    setEditingTrack,
    openArtistProfile,
    startWaveByTrack
  } = usePlayerStore();

  useEffect(() => {
    if (!ctxMenu) return;
    const close = () => setCtxMenu(null);
    window.addEventListener('click', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [ctxMenu]);

  // Auto-hydrate missing SoundCloud playbackCount (where track currently displays "—")
  useEffect(() => {
    if (!showPlays || !window.norzi?.hydrateTrackPlays) return;
    const missing = uniqueTracks
      .filter(
        (t) =>
          t.source === 'soundcloud' &&
          t.sourceUrl &&
          /^https?:\/\/(?:www\.|m\.)?soundcloud\.com\//i.test(t.sourceUrl) &&
          !(Number(t.playbackCount) > 0) &&
          !hydratedPlaysCache.has(t.id) &&
          !attemptedPlayHydrateIds.has(t.id)
      )
      .slice(0, 18)
      .map((t) => ({ id: t.id, sourceUrl: t.sourceUrl! }));

    if (missing.length === 0) return;
    for (const m of missing) attemptedPlayHydrateIds.add(m.id);

    let cancelled = false;
    window.norzi
      .hydrateTrackPlays(missing)
      .then((resolved) => {
        if (!resolved || typeof resolved !== 'object') return;
        let updated = false;
        for (const [id, plays] of Object.entries(resolved)) {
          if (Number(plays) > 0) {
            hydratedPlaysCache.set(id, Number(plays));
            updated = true;
          }
        }
        if (updated && !cancelled) {
          setPlaysHydrateTick((v) => v + 1);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [uniqueTracks, showPlays]);

  const openContextMenu = (e: React.MouseEvent, track: Track) => {
    e.preventDefault();
    e.stopPropagation();
    const menuW = 228;
    const menuH = 310;
    const x = Math.min(e.clientX, window.innerWidth - menuW - 12);
    const y = Math.min(e.clientY, window.innerHeight - menuH - 12);
    setCtxMenu({ track, x: Math.max(8, x), y: Math.max(8, y) });
  };

  const virtualizer = useVirtualizer({
    count: useAnimatedFlow ? 0 : uniqueTracks.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 58,
    overscan: 8
  });

  const handleDrop = (targetIdx: number) => {
    if (dragIdx === null || dragIdx === targetIdx || !onReorder) return;
    const next = [...uniqueTracks];
    const [moved] = next.splice(dragIdx, 1);
    next.splice(targetIdx, 0, moved);
    setDragIdx(null);
    onReorder(next);
  };

  if (uniqueTracks.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-zinc-500">
        <Music2 className="w-10 h-10 mb-3 opacity-35" />
        <p className="text-sm">{emptyText}</p>
      </div>
    );
  }

  const gridCols = showPlays
    ? 'grid-cols-[44px_1fr_104px_82px_88px_88px_44px]'
    : 'grid-cols-[44px_1fr_82px_88px_92px_44px]';

  const scheduleHoverPrefetch = (track: Track) => {
    if (!track.sourceUrl || track.localPath || !window.norzi) return;
    if (globalHoverPrefetchTimer) clearTimeout(globalHoverPrefetchTimer);
    globalHoverPrefetchTimer = setTimeout(() => {
      if (track.sourceUrl) window.norzi?.prefetchStream(track.sourceUrl);
    }, 90);
  };

  const renderRowInner = (track: Track, index: number) => {
    const isCurrent = currentTrack?.id === track.id;
    const dl = downloads[track.id];
    const isOfflineUnavailable = !isOnline && !track.isOfflineReady && track.source !== 'local';
    const explicit = isTrackExplicit(track);

    return (
      <div
        data-track-row="true"
        onMouseEnter={() => scheduleHoverPrefetch(track)}
        className={`track-row-item group relative h-[58px] grid ${gridCols} items-center gap-4 px-4 rounded-xl transition-colors cursor-pointer ${
          isCurrent
            ? 'bg-white/[0.10] border border-white/[0.18]'
            : 'hover:bg-white/[0.05] border border-transparent'
        } ${isOfflineUnavailable ? 'opacity-35' : ''}`}
      >
        {/* Index / Monochrome Animated EQ Bars / Play */}
        <div className="flex items-center justify-center">
          {allowReorder && (
            <GripVertical className="w-3.5 h-3.5 text-zinc-600 opacity-0 group-hover:opacity-100 -ml-2 mr-0.5 cursor-grab" />
          )}
          {isCurrent && isPlaying ? (
            <button onClick={() => togglePlay()} className="flex items-end gap-[2px] h-3.5">
              <span className="w-[3px] h-full bg-white rounded-full eq-bar-1" />
              <span className="w-[3px] h-full bg-zinc-400 rounded-full eq-bar-2" />
              <span className="w-[3px] h-full bg-white rounded-full eq-bar-3" />
            </button>
          ) : (
            <>
              <span
                className={`text-xs font-mono group-hover:hidden ${
                  isCurrent ? 'text-white font-bold' : 'text-zinc-500'
                }`}
              >
                {index + 1}
              </span>
              <button
                onClick={() => (isCurrent ? togglePlay() : playTrack(track, uniqueTracks))}
                className="hidden group-hover:flex items-center justify-center text-white"
              >
                {isCurrent && isPlaying ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current" />
                )}
              </button>
            </>
          )}
        </div>

        {/* Cover (Full Natural Color!) + Title + Artist */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-lg overflow-hidden bg-zinc-950 border border-white/[0.08] shrink-0 flex items-center justify-center">
            {track.coverUrl ? (
              <img src={track.coverUrl} alt={track.title} className="w-full h-full object-cover" loading="lazy" />
            ) : (
              <Music2 className="w-4 h-4 text-zinc-600" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <span className={`text-sm font-medium truncate ${isCurrent ? 'text-white font-semibold' : 'text-zinc-100'}`}>
                {track.title}
              </span>
              {explicit && (
                <span
                  className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-red-500/15 text-red-400 border border-red-500/35 shrink-0 leading-none"
                  title="Ненормативная лексика (18+)"
                >
                  18+
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 min-w-0">
              <ArtistCredits
                artist={track.artist}
                title={track.title}
                textClassName="text-xs text-zinc-400 hover:text-white"
                onSelectArtist={(name) => openArtistProfile(name)}
                stopPropagation
              />
              {Boolean(settings.showTrackReleaseDate) && formatReleaseDate(track.releaseDate) && (
                <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                  · {formatReleaseDate(track.releaseDate)}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Plays Count Column (hidden in OfflineVaultView) */}
        {showPlays && (
          <div className="flex items-center justify-end gap-1.5 text-[11px] font-mono text-zinc-400">
            <Headphones className="w-3 h-3 text-zinc-500 shrink-0" />
            <span className="truncate">
              {getDisplayPlays({
                ...track,
                playbackCount: Number(track.playbackCount) > 0 ? track.playbackCount : hydratedPlaysCache.get(track.id) || 0
              })}
            </span>
          </div>
        )}

        {/* Source SVG Logo (Clickable -> opens track on SoundCloud / YouTube / Folder) */}
        <div className="flex items-center justify-center">
          <SourceBadge
            source={track.source}
            onClick={(e) => {
              e.stopPropagation();
              openTrackSourceUrl(track);
            }}
          />
        </div>

        {/* Offline / Download status */}
        <div className="flex items-center justify-center">
          {track.isOfflineReady || track.source === 'local' ? (
            <span className="inline-flex items-center text-white" title="Доступно оффлайн">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          ) : dl && (dl.status === 'downloading' || dl.status === 'embedding') ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-white">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {Math.round(dl.progress)}%
            </span>
          ) : (
            <button
              onClick={(e) => {
                e.stopPropagation();
                downloadTrackOffline(track);
              }}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.10] transition-colors"
              title="Скачать в Оффлайн Музыку"
            >
              <Download className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Like (syncs with My Likes) + Duration */}
        <div className="flex items-center justify-end gap-2.5">
          <button
            onClick={(e) => {
              e.stopPropagation();
              toggleLike(track);
            }}
            className={`transition-opacity ${track.isLiked ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}
            title={track.isLiked ? 'Убрать из My Likes' : 'В My Likes'}
          >
            <Heart
              className={`w-3.5 h-3.5 ${
                track.isLiked ? 'fill-white text-white' : 'text-zinc-400 hover:text-white'
              }`}
            />
          </button>
          <span className="text-xs font-mono text-zinc-400">{formatDuration(track.duration)}</span>
        </div>

        {/* More Button (opens same context menu) */}
        <div className="flex justify-end">
          <button
            onClick={(e) => openContextMenu(e, track)}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08] opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className={disableInternalScroll ? 'flex flex-col' : 'flex flex-col flex-1 min-h-0'}>
      {/* Header row */}
      <div className={`grid ${gridCols} items-center gap-4 px-4 py-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500 border-b border-white/[0.08] shrink-0`}>
        <span className="text-center">#</span>
        <span>Название</span>
        {showPlays && <span className="text-right whitespace-nowrap">Просл.</span>}
        <span className="text-center whitespace-nowrap">Источник</span>
        <span className="text-center whitespace-nowrap">Скачать</span>
        <span className="text-right whitespace-nowrap">Время</span>
        <span />
      </div>

      {/* Normal Animated Flow (zero overlap + smooth spring reorder on Sort!) OR Virtualized for huge libraries */}
      {useAnimatedFlow ? (
        <div className={disableInternalScroll ? 'space-y-0.5 pt-1' : 'flex-1 overflow-y-auto space-y-0.5 pt-1'}>
          {uniqueTracks.map((track, idx) => (
            <motion.div
              key={track.id}
              layout
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                layout: { type: 'spring', stiffness: 420, damping: 34 },
                opacity: { duration: 0.2, delay: Math.min(idx, 12) * 0.018 },
                y: { duration: 0.2, delay: Math.min(idx, 12) * 0.018 }
              }}
              draggable={allowReorder}
              onDragStart={() => allowReorder && setDragIdx(idx)}
              onDragOver={(e) => allowReorder && e.preventDefault()}
              onDrop={() => allowReorder && handleDrop(idx)}
              onContextMenu={(e) => openContextMenu(e, track)}
              onMouseEnter={() => {
                if (track.sourceUrl && !track.localPath && isOnline) {
                  window.norzi?.prefetchStream(track.sourceUrl);
                }
              }}
              onDoubleClick={() => playTrack(track, uniqueTracks)}
            >
              {renderRowInner(track, idx)}
            </motion.div>
          ))}
        </div>
      ) : (
        <div ref={parentRef} className="flex-1 overflow-y-auto relative">
          <div style={{ height: virtualizer.getTotalSize(), position: 'relative', width: '100%' }}>
            {virtualizer.getVirtualItems().map((vRow) => {
              const track = uniqueTracks[vRow.index];
              if (!track) return null;
              return (
                <div
                  key={`${vRow.index}-${track.id}`}
                  draggable={allowReorder}
                  onDragStart={() => allowReorder && setDragIdx(vRow.index)}
                  onDragOver={(e) => allowReorder && e.preventDefault()}
                  onDrop={() => allowReorder && handleDrop(vRow.index)}
                  onContextMenu={(e) => openContextMenu(e, track)}
                  onMouseEnter={() => {
                    if (track.sourceUrl && !track.localPath && isOnline) {
                      window.norzi?.prefetchStream(track.sourceUrl);
                    }
                  }}
                  onDoubleClick={() => playTrack(track, uniqueTracks)}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    height: vRow.size,
                    transform: `translateY(${vRow.start}px)`
                  }}
                >
                  {renderRowInner(track, vRow.index)}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Floating Right-Click Context Menu (portaled to document.body above all panels) */}
      {ctxMenu &&
        createPortal(
          <div
            style={{ left: ctxMenu.x, top: ctxMenu.y }}
            onClick={(e) => e.stopPropagation()}
            className="fixed w-56 rounded-2xl bg-[#09090B]/95 backdrop-blur-2xl border border-white/15 shadow-[0_20px_60px_rgba(0,0,0,0.85)] py-1.5 z-[9999] text-xs"
          >
          <div className="px-3 py-1.5 border-b border-white/[0.08] mb-1">
            <div className="font-semibold text-white truncate">{ctxMenu.track.title}</div>
            <div className="text-[11px] text-zinc-500 truncate">{ctxMenu.track.artist}</div>
          </div>

          <button
            onClick={() => {
              playNextInQueue(ctxMenu.track);
              setCtxMenu(null);
            }}
            className="w-full px-3 py-2 flex items-center gap-2.5 hover:bg-white/[0.08] text-left text-zinc-200"
          >
            <ListStart className="w-3.5 h-3.5 text-white" />
            Играть следующим
          </button>

          <button
            onClick={() => {
              addToQueue(ctxMenu.track);
              setCtxMenu(null);
            }}
            className="w-full px-3 py-2 flex items-center gap-2.5 hover:bg-white/[0.08] text-left text-zinc-200"
          >
            <ListPlus className="w-3.5 h-3.5 text-zinc-300" />
            Добавить в очередь
          </button>

          <button
            onClick={() => {
              startWaveByTrack(ctxMenu.track);
              setCtxMenu(null);
            }}
            className="w-full px-3 py-2 flex items-center gap-2.5 hover:bg-white/[0.08] text-left text-zinc-200"
          >
            <Radio className="w-3.5 h-3.5 text-white" />
            Волна по треку
          </button>

          <button
            onClick={() => {
              openArtistProfile(ctxMenu.track.artist);
              setCtxMenu(null);
            }}
            className="w-full px-3 py-2 flex items-center gap-2.5 hover:bg-white/[0.08] text-left text-zinc-200"
          >
            <User className="w-3.5 h-3.5 text-white" />
            Профиль исполнителя
          </button>

          {ctxMenu.track.source !== 'local' && !ctxMenu.track.isOfflineReady && (
            <button
              onClick={() => {
                downloadTrackOffline(ctxMenu.track);
                setCtxMenu(null);
              }}
              className="w-full px-3 py-2 flex items-center gap-2.5 hover:bg-white/[0.08] text-left text-zinc-200"
            >
              <Download className="w-3.5 h-3.5 text-white" />
              Скачать в Оффлайн Музыку
            </button>
          )}

          {ctxMenu.track.localPath && (
            <button
              onClick={() => {
                showTrackInFolder(ctxMenu.track);
                setCtxMenu(null);
              }}
              className="w-full px-3 py-2 flex items-center gap-2.5 hover:bg-white/[0.08] text-left text-zinc-200"
            >
              <FolderOpen className="w-3.5 h-3.5 text-white" />
              Показать в папке
            </button>
          )}

          <button
            onClick={() => {
              setEditingTrack(ctxMenu.track);
              setCtxMenu(null);
            }}
            className="w-full px-3 py-2 flex items-center gap-2.5 hover:bg-white/[0.08] text-left text-zinc-200"
          >
            <Tag className="w-3.5 h-3.5 text-zinc-400" />
            Редактировать теги
          </button>

          {playlists.filter((p) => p.id !== 'my-likes').length > 0 && (
            <div className="border-t border-white/[0.08] my-1 pt-1">
              <div className="px-3 py-1 text-[10px] uppercase tracking-wider text-zinc-500">В плейлист</div>
              {playlists
                .filter((p) => p.id !== 'my-likes')
                .slice(0, 5)
                .map((pl) => (
                  <button
                    key={pl.id}
                    onClick={() => {
                      addTrackToPlaylist(pl.id, ctxMenu.track);
                      setCtxMenu(null);
                    }}
                    className="w-full px-3 py-1.5 hover:bg-white/[0.08] text-left truncate text-zinc-400 hover:text-white"
                  >
                    + {pl.name}
                  </button>
                ))}
            </div>
          )}

          {(playlistId || allowDelete) && (
            <div className="border-t border-white/[0.08] mt-1 pt-1">
              {playlistId && (
                <button
                  onClick={() => {
                    removeTrackFromPlaylist(playlistId, ctxMenu.track.id);
                    setCtxMenu(null);
                  }}
                  className="w-full px-3 py-2 flex items-center gap-2.5 hover:bg-white/[0.10] text-zinc-300 hover:text-white text-left"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Удалить из плейлиста
                </button>
              )}

              {allowDelete && (
                <button
                  onClick={() => {
                    deleteTrack(ctxMenu.track);
                    setCtxMenu(null);
                  }}
                  className="w-full px-3 py-2 flex items-center gap-2.5 hover:bg-white/[0.12] text-zinc-200 hover:text-white text-left"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Удалить из медиатеки
                </button>
              )}
            </div>
          )}
        </div>,
        document.body
      )}
    </div>
  );
};
