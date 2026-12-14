import React, { useMemo, useState } from 'react';
import {
  Play,
  Shuffle,
  DownloadCloud,
  Search,
  Pencil,
  Trash2,
  Music2,
  Heart,
  ListPlus,
  ArrowUpDown,
  Copy,
  Sparkles,
  ImagePlus,
  Clock,
  CheckCircle2,
  Users,
  Lock
} from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import { TrackList } from '../TrackList';

type PlaylistSort = 'default' | 'title' | 'artist' | 'duration' | 'popular';

function formatTotalDuration(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h} ч ${m} мин`;
  return `${m} мин`;
}

export const PlaylistView: React.FC = () => {
  const {
    playlists,
    sharedPlaylists,
    activePlaylistId,
    activePlaylistTracks,
    playTrack,
    addManyToQueue,
    downloadPlaylistOffline,
    reorderPlaylistTracks,
    removeTrackFromPlaylist,
    setPlaylistCover,
    openPlaylistModal,
    deletePlaylist,
    setToast
  } = usePlayerStore();

  const [filter, setFilter] = useState('');
  const [sortBy, setSortBy] = useState<PlaylistSort>(() => {
    try {
      const saved = activePlaylistId ? localStorage.getItem(`norzi_pl_sort_${activePlaylistId}`) : null;
      if (saved === 'default' || saved === 'title' || saved === 'artist' || saved === 'duration' || saved === 'popular') {
        return saved;
      }
    } catch {}
    return 'default';
  });
  const [deduping, setDeduping] = useState(false);

  React.useEffect(() => {
    try {
      const saved = activePlaylistId ? localStorage.getItem(`norzi_pl_sort_${activePlaylistId}`) : null;
      if (saved === 'default' || saved === 'title' || saved === 'artist' || saved === 'duration' || saved === 'popular') {
        setSortBy(saved);
      } else {
        setSortBy('default');
      }
    } catch {
      setSortBy('default');
    }
  }, [activePlaylistId]);

  const playlist =
    playlists.find((p) => p.id === activePlaylistId) ||
    sharedPlaylists.find((p) => p.id === activePlaylistId);
  const isShared = Boolean(playlist?.isSharedFromFriend);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    let list = q
      ? activePlaylistTracks.filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            t.artist.toLowerCase().includes(q) ||
            (t.album || '').toLowerCase().includes(q)
        )
      : [...activePlaylistTracks];

    if (sortBy === 'title') {
      list.sort((a, b) => a.title.localeCompare(b.title, 'ru'));
    } else if (sortBy === 'artist') {
      list.sort((a, b) => a.artist.localeCompare(b.artist, 'ru'));
    } else if (sortBy === 'duration') {
      list.sort((a, b) => (b.duration || 0) - (a.duration || 0));
    } else if (sortBy === 'popular') {
      list.sort((a, b) => (b.playbackCount || b.playCount || 0) - (a.playbackCount || a.playCount || 0));
    }
    return list;
  }, [activePlaylistTracks, filter, sortBy]);

  const totalSec = useMemo(
    () => activePlaylistTracks.reduce((acc, t) => acc + (Number(t.duration) || 0), 0),
    [activePlaylistTracks]
  );

  const offlineCount = useMemo(
    () => activePlaylistTracks.filter((t) => t.isOfflineReady || t.source === 'local').length,
    [activePlaylistTracks]
  );

  if (!playlist) {
    return (
      <div className="h-full flex items-center justify-center text-zinc-500 text-sm">
        Плейлист не найден
      </div>
    );
  }

  const isLikes = playlist.id === 'my-likes';

  const handleShufflePlay = () => {
    if (filtered.length === 0) return;
    const shuffled = [...filtered];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    playTrack(shuffled[0], shuffled);
    setToast('Включено в случайном порядке');
  };

  const handleCopyTracklist = () => {
    if (activePlaylistTracks.length === 0) return;
    const text = activePlaylistTracks.map((t, i) => `${i + 1}. ${t.artist} — ${t.title}`).join('\n');
    navigator.clipboard?.writeText(text);
    setToast(`Список из ${activePlaylistTracks.length} треков скопирован`);
  };

  const handleRemoveDuplicates = async () => {
    if (deduping || activePlaylistTracks.length < 2) return;
    setDeduping(true);
    try {
      const seen = new Set<string>();
      const dupes: string[] = [];
      for (const t of activePlaylistTracks) {
        const key = `${t.artist.trim().toLowerCase()}::${t.title.trim().toLowerCase()}`;
        if (seen.has(key)) dupes.push(t.id);
        else seen.add(key);
      }
      if (dupes.length === 0) {
        setToast('Дубликатов не найдено');
        return;
      }
      for (const id of dupes) {
        await removeTrackFromPlaylist(playlist.id, id);
      }
      setToast(`Удалено дубликатов: ${dupes.length}`);
    } finally {
      setDeduping(false);
    }
  };

  const cycleSort = () => {
    const order: PlaylistSort[] = ['default', 'popular', 'title', 'artist', 'duration'];
    const next = order[(order.indexOf(sortBy) + 1) % order.length];
    setSortBy(next);
    try {
      if (activePlaylistId) localStorage.setItem(`norzi_pl_sort_${activePlaylistId}`, next);
    } catch {}
  };

  const sortLabel: Record<PlaylistSort, string> = {
    default: isLikes ? 'Сначала новые' : 'По порядку',
    popular: 'Популярные',
    title: 'По названию',
    artist: 'По артисту',
    duration: 'По длительности'
  };

  return (
    <div className="h-full flex flex-col px-8 py-6 min-h-0">
      {/* Playlist Header */}
      <div className="flex flex-col sm:flex-row sm:items-end gap-6 mb-5">
        <div
          onClick={() => !isLikes && !isShared && setPlaylistCover(playlist.id)}
          title={!isLikes && !isShared ? 'Нажмите, чтобы сменить обложку' : undefined}
          className={`group relative w-40 h-40 rounded-2xl overflow-hidden border shadow-2xl shrink-0 flex items-center justify-center ${
            isLikes
              ? 'bg-white text-black border-white'
              : isShared
                ? 'bg-zinc-950 border-cyan-400/40'
                : 'bg-zinc-950 border-white/[0.10] cursor-pointer'
          }`}
        >
          {playlist.coverUrl ? (
            <img src={playlist.coverUrl} alt={playlist.name} className="w-full h-full object-cover" />
          ) : isLikes ? (
            <Heart className="w-16 h-16 fill-black text-black" />
          ) : isShared ? (
            <Users className="w-12 h-12 text-cyan-300" />
          ) : (
            <Music2 className="w-12 h-12 text-zinc-600" />
          )}
          {!isLikes && !isShared && (
            <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center gap-1 transition-opacity">
              <ImagePlus className="w-5 h-5 text-white" />
              <span className="text-[10px] text-zinc-200 font-medium">Обложка</span>
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          {isShared && (
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-[11px] font-semibold text-cyan-200 mb-2">
              <Users className="w-3.5 h-3.5 text-cyan-300" />
              <span>Плейлист друга @{playlist.sharedByUsername}</span>
              <span className="text-cyan-400/70">·</span>
              <Lock className="w-3 h-3" />
              <span>Только прослушивание</span>
            </div>
          )}
          <div className="text-[11px] font-mono uppercase tracking-widest text-zinc-400 mb-1">
            {isLikes
              ? 'Плейлист по умолчанию · Лайки'
              : isShared
                ? `Синхронизирован с ${playlist.sharedByName || playlist.sharedByUsername} · удаление запрещено`
                : 'Смешанный плейлист · Local / YT / SC'}
          </div>
          <h1 className="text-3xl font-druk text-white truncate">{playlist.name}</h1>
          {playlist.description && (
            <p className="text-xs text-zinc-400 mt-1 line-clamp-2">{playlist.description}</p>
          )}

          {/* Meta stats pills */}
          <div className="flex flex-wrap items-center gap-2 mt-2.5 text-[11px] text-zinc-400">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/[0.05] border border-white/[0.08] text-zinc-200">
              <Music2 className="w-3 h-3 text-zinc-400" />
              {activePlaylistTracks.length} треков
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/[0.05] border border-white/[0.08]">
              <Clock className="w-3 h-3 text-zinc-400" />
              {formatTotalDuration(totalSec)}
            </span>
            {offlineCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-400/20 text-emerald-300">
                <CheckCircle2 className="w-3 h-3" />
                {offlineCount} оффлайн
              </span>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 mt-4">
            <button
              onClick={() => filtered.length > 0 && playTrack(filtered[0], filtered)}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-black hover:bg-zinc-200 text-xs font-semibold transition-colors"
            >
              <Play className="w-4 h-4 fill-current" />
              Слушать всё
            </button>

            <button
              onClick={handleShufflePlay}
              disabled={filtered.length === 0}
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl mono-surface hover:bg-white/[0.08] text-xs font-medium text-white transition-colors disabled:opacity-40"
              title="Перемешать и сразу включить"
            >
              <Shuffle className="w-3.5 h-3.5" />
              Шаффл
            </button>

            <button
              onClick={() => addManyToQueue(filtered)}
              disabled={filtered.length === 0}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl mono-surface hover:bg-white/[0.08] text-xs font-medium text-zinc-200 hover:text-white transition-colors disabled:opacity-40"
              title="Добавить весь плейлист в очередь"
            >
              <ListPlus className="w-3.5 h-3.5" />
              В очередь
            </button>

            <button
              onClick={() => downloadPlaylistOffline(activePlaylistTracks)}
              disabled={activePlaylistTracks.length === 0}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl mono-surface hover:bg-white/[0.08] text-xs font-medium text-zinc-200 hover:text-white transition-colors disabled:opacity-40"
              title="Скачать весь плейлист для оффлайна"
            >
              <DownloadCloud className="w-3.5 h-3.5" />
              Скачать всё
            </button>

            <button
              onClick={handleCopyTracklist}
              disabled={activePlaylistTracks.length === 0}
              className="p-2.5 rounded-xl mono-surface hover:bg-white/[0.08] text-zinc-400 hover:text-white transition-colors disabled:opacity-40"
              title="Скопировать список треков"
            >
              <Copy className="w-4 h-4" />
            </button>

            {!isLikes && !isShared && (
              <>
                <button
                  onClick={handleRemoveDuplicates}
                  disabled={deduping || activePlaylistTracks.length < 2}
                  className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl mono-surface hover:bg-white/[0.08] text-xs font-medium text-zinc-400 hover:text-white transition-colors disabled:opacity-40"
                  title="Найти и удалить повторяющиеся треки"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Без дублей
                </button>

                <button
                  onClick={() => openPlaylistModal(playlist)}
                  className="p-2.5 rounded-xl mono-surface hover:bg-white/[0.08] text-zinc-400 hover:text-white transition-colors"
                  title="Редактировать плейлист"
                >
                  <Pencil className="w-4 h-4" />
                </button>

                <button
                  onClick={() => deletePlaylist(playlist.id)}
                  className="p-2.5 rounded-xl mono-surface hover:bg-rose-500/15 text-zinc-400 hover:text-rose-400 transition-colors"
                  title="Удалить плейлист"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Filter & Sort bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Поиск внутри плейлиста (перетаскивайте строки для порядка)..."
            className="w-full h-9 pl-9 pr-3 rounded-xl mono-surface focus:border-white/35 focus:outline-none text-xs text-white placeholder-zinc-500"
          />
        </div>

        <button
          onClick={cycleSort}
          className="h-9 px-3.5 rounded-xl mono-surface hover:bg-white/[0.08] text-xs text-zinc-300 hover:text-white flex items-center gap-2 transition-colors"
          title="Сменить сортировку"
        >
          <ArrowUpDown className="w-3.5 h-3.5 text-zinc-400" />
          <span>{sortLabel[sortBy]}</span>
        </button>
      </div>

      <div className="flex-1 min-h-0 flex flex-col">
        <TrackList
          tracks={filtered}
          playlistId={isShared ? undefined : playlist.id}
          allowReorder={!isShared && !filter.trim() && sortBy === 'default'}
          onReorder={isShared ? undefined : (ordered) => reorderPlaylistTracks(playlist.id, ordered)}
          emptyText={
            isLikes
              ? 'Нажимайте сердечко на любом треке, чтобы добавить его в My Likes'
              : 'Плейлист пуст. Добавьте любые локальные, YouTube или SoundCloud треки через меню трека.'
          }
        />
      </div>
    </div>
  );
};
