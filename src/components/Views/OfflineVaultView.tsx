import React, { useMemo, useState } from 'react';
import { HardDriveDownload, Play, CheckCircle2, Search, X } from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import { TrackList } from '../TrackList';

export const OfflineVaultView: React.FC = () => {
  const { offlineTracks, playTrack } = usePlayerStore();
  const [filter, setFilter] = useState('');

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return offlineTracks;
    return offlineTracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q)
    );
  }, [offlineTracks, filter]);

  return (
    <div className="h-full flex flex-col py-6 min-h-0 sidebar-safe-pad-x">
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-white text-black flex items-center justify-center">
            <HardDriveDownload className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-mono text-zinc-400">
              <CheckCircle2 className="w-3.5 h-3.5 text-white" />
              <span>СКАЧАННЫЕ ТРЕКИ</span>
            </div>
            <h1 className="text-2xl font-bold font-display text-white">Оффлайн Музыка</h1>
            <p className="text-xs text-zinc-400">
              Скачано для прослушивания без интернета: {offlineTracks.length} треков
            </p>
          </div>
        </div>

        {filtered.length > 0 && (
          <button
            onClick={() => playTrack(filtered[0], filtered)}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-black hover:bg-zinc-200 text-xs font-semibold transition-colors"
          >
            <Play className="w-4 h-4 fill-current" />
            Слушать оффлайн
          </button>
        )}
      </div>

      {/* Live Search inside Оффлайн Музыка */}
      <div className="relative mb-3">
        <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Поиск по оффлайн-музыке..."
          className="w-full max-w-md h-9 pl-9 pr-8 rounded-xl mono-surface focus:border-white/35 focus:outline-none text-xs text-white placeholder-zinc-500"
        />
        {filter && (
          <button
            onClick={() => setFilter('')}
            className="text-zinc-400 hover:text-white absolute right-2.5 top-1/2 -translate-y-1/2"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="flex-1 min-h-0 flex flex-col">
        <TrackList
          tracks={filtered}
          showPlays={false}
          emptyText={
            filter.trim()
              ? 'В оффлайн-музыке ничего не найдено'
              : 'Здесь хранятся скачанные треки из SoundCloud и YouTube (отдельно от локальной медиатеки)'
          }
        />
      </div>
    </div>
  );
};
