import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ImagePlus } from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';

export const PlaylistModal: React.FC = () => {
  const { playlistModalOpen, editingPlaylist, closePlaylistModal, createPlaylist, updatePlaylist } = usePlayerStore();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [coverFilePath, setCoverFilePath] = useState<string | null>(null);

  useEffect(() => {
    if (editingPlaylist) {
      setName(editingPlaylist.name);
      setDescription(editingPlaylist.description);
    } else {
      setName('');
      setDescription('');
    }
    setCoverFilePath(null);
  }, [editingPlaylist, playlistModalOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (editingPlaylist) {
      await updatePlaylist(editingPlaylist.id, name.trim(), description.trim(), coverFilePath);
    } else {
      await createPlaylist(name.trim(), description.trim(), coverFilePath);
    }
    closePlaylistModal();
  };

  return (
    <AnimatePresence>
      {playlistModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/75 backdrop-blur-md z-50 flex items-center justify-center p-4"
          onClick={closePlaylistModal}
        >
          <motion.form
            initial={{ scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.94, opacity: 0 }}
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-[#09090B]/95 backdrop-blur-2xl border border-white/15 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold font-display text-white">
                {editingPlaylist ? 'Редактировать плейлист' : 'Новый плейлист'}
              </h2>
              <button
                type="button"
                onClick={closePlaylistModal}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-[11px] text-zinc-400 block mb-1">Название</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Например: Night Drive Mono"
                  className="w-full h-10 px-3 rounded-xl bg-white/[0.05] border border-white/[0.10] text-sm text-white focus:outline-none focus:border-white/40"
                />
              </div>

              <div>
                <label className="text-[11px] text-zinc-400 block mb-1">Описание</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Локальные FLAC + SoundCloud + YouTube..."
                  className="w-full p-3 rounded-xl bg-white/[0.05] border border-white/[0.10] text-sm text-white focus:outline-none focus:border-white/40 resize-none"
                />
              </div>

              <button
                type="button"
                onClick={async () => {
                  const picked = await window.norzi?.pickImageFile();
                  if (picked) setCoverFilePath(picked);
                }}
                className="w-full h-10 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.10] flex items-center justify-center gap-2 text-xs text-white"
              >
                <ImagePlus className="w-4 h-4 text-white" />
                {coverFilePath ? 'Обложка выбрана ✓' : 'Установить обложку плейлиста'}
              </button>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={closePlaylistModal}
                className="px-4 py-2 rounded-xl bg-white/[0.06] text-xs text-zinc-300 hover:text-white"
              >
                Отмена
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-white text-black hover:bg-zinc-200 text-xs font-semibold"
              >
                {editingPlaylist ? 'Сохранить' : 'Создать'}
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
