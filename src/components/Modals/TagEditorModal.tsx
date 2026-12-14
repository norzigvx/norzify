import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ImagePlus } from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';

export const TagEditorModal: React.FC = () => {
  const { editingTrack, setEditingTrack, updateTrackTags } = usePlayerStore();
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [album, setAlbum] = useState('');
  const [coverFilePath, setCoverFilePath] = useState<string | null>(null);

  useEffect(() => {
    if (editingTrack) {
      setTitle(editingTrack.title);
      setArtist(editingTrack.artist);
      setAlbum(editingTrack.album);
      setCoverFilePath(null);
    }
  }, [editingTrack]);

  const pickCover = async () => {
    const picked = await window.norzi?.pickImageFile();
    if (picked) setCoverFilePath(picked);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTrack) return;
    await updateTrackTags(editingTrack.id, {
      title: title.trim() || editingTrack.title,
      artist: artist.trim() || editingTrack.artist,
      album: album.trim(),
      coverFilePath
    });
  };

  return (
    <AnimatePresence>
      {editingTrack && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/75 backdrop-blur-md z-50 flex items-center justify-center p-4"
          onClick={() => setEditingTrack(null)}
        >
          <motion.form
            initial={{ scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.94, opacity: 0 }}
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-[#09090B]/95 backdrop-blur-2xl border border-white/15 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold font-display text-white">Редактор тегов</h2>
              <button
                type="button"
                onClick={() => setEditingTrack(null)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-[11px] text-zinc-400 block mb-1">Название трека</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-white/[0.05] border border-white/[0.10] text-sm text-white focus:outline-none focus:border-white/40"
                />
              </div>

              <div>
                <label className="text-[11px] text-zinc-400 block mb-1">Исполнитель</label>
                <input
                  value={artist}
                  onChange={(e) => setArtist(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-white/[0.05] border border-white/[0.10] text-sm text-white focus:outline-none focus:border-white/40"
                />
              </div>

              <div>
                <label className="text-[11px] text-zinc-400 block mb-1">Альбом</label>
                <input
                  value={album}
                  onChange={(e) => setAlbum(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-white/[0.05] border border-white/[0.10] text-sm text-white focus:outline-none focus:border-white/40"
                />
              </div>

              <button
                type="button"
                onClick={pickCover}
                className="w-full h-10 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.10] flex items-center justify-center gap-2 text-xs text-white"
              >
                <ImagePlus className="w-4 h-4 text-white" />
                {coverFilePath ? 'Обложка выбрана ✓' : 'Загрузить свою обложку'}
              </button>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingTrack(null)}
                className="px-4 py-2 rounded-xl bg-white/[0.06] text-xs text-zinc-300 hover:text-white"
              >
                Отмена
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-white text-black hover:bg-zinc-200 text-xs font-semibold"
              >
                Сохранить
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
