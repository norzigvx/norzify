import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { FolderPlus, Folder, Trash2, Search, Play, UploadCloud } from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import { TrackList } from '../TrackList';

export const LibraryView: React.FC = () => {
  const { library, offlineTracks, watchedFolders, addFolder, removeFolder, importDroppedFiles, playTrack } = usePlayerStore();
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
    <div className="h-full flex flex-col px-8 py-6 min-h-0">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-2xl font-bold font-display text-white">Медиатека</h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Всего: {combined.length} · Локальных: {library.length} · Оффлайн: {offlineTracks.length} · Папок: {watchedFolders.length}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {filtered.length > 0 && (
            <button
              onClick={() => playTrack(filtered[0], filtered)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white text-black hover:bg-zinc-200 text-xs font-semibold transition-colors"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Слушать всё
            </button>
          )}
          <motion.button
            whileTap={{ scale: 0.96 }}
            onClick={() => addFolder()}
            className="flex items-center gap-2 px-4 py-2 rounded-xl mono-surface hover:bg-white/[0.08] text-xs font-medium text-white transition-colors"
          >
            <FolderPlus className="w-4 h-4 text-white" />
            Добавить папку
          </motion.button>
        </div>
      </div>

      {/* Filter Tabs: All / Offline / Local */}
      <div className="flex flex-wrap items-center gap-1.5 mb-3 shrink-0">
        {(
          [
            { id: 'all', label: `Все (${combined.length})` },
            { id: 'offline', label: `Оффлайн (${offlineTracks.length})` },
            { id: 'local', label: `Локальные (${library.length})` }
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            onClick={() => setLibTab(t.id)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
              libTab === t.id
                ? 'bg-white text-black border-white'
                : 'bg-white/[0.04] text-zinc-300 border-white/[0.08] hover:bg-white/[0.09]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Drag-and-Drop Audio Dropzone (moved from Home to Library!) */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
        className={`mb-4 rounded-2xl border border-dashed p-4 flex items-center justify-between gap-4 transition-all backdrop-blur-xl shrink-0 ${
          isDragOver
            ? 'border-white bg-white/[0.12]'
            : 'border-white/[0.14] bg-black/35 hover:border-white/[0.28]'
        }`}
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-white/[0.08] border border-white/[0.12] flex items-center justify-center shrink-0">
            <UploadCloud className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white truncate">Перетащите аудиофайлы или папки сюда</div>
            <div className="text-[11px] text-zinc-400 mt-0.5 truncate">
              MP3, FLAC, WAV, OGG, M4A, OPUS — автоматическое чтение тегов и обложек
            </div>
          </div>
        </div>
      </div>

      {/* Watched folders chips */}
      {watchedFolders.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-4 shrink-0">
          {watchedFolders.map((folder) => (
            <div
              key={folder}
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl mono-surface text-xs text-zinc-300"
            >
              <Folder className="w-3.5 h-3.5 text-white" />
              <span className="max-w-[260px] truncate font-mono text-[11px]">{folder}</span>
              <button
                onClick={() => removeFolder(folder)}
                className="text-zinc-500 hover:text-white transition-colors"
                title="Удалить папку и её треки"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Filter bar */}
      <div className="relative mb-3 shrink-0">
        <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Фильтр по названию, артисту или альбому..."
          className="w-full max-w-sm h-9 pl-9 pr-3 rounded-xl mono-surface focus:border-white/35 focus:outline-none text-xs text-white placeholder-zinc-500"
        />
      </div>

      <div className="flex-1 min-h-0 flex flex-col">
        <TrackList
          tracks={filtered}
          emptyText="Перетащите сюда локальные треки или нажмите «Добавить папку»"
        />
      </div>
    </div>
  );
};
