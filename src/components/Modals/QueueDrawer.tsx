import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Trash2, Music2 } from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';

export const QueueDrawer: React.FC = () => {
  const { queueDrawerOpen, setQueueDrawerOpen, queue, queueIndex, playTrack, removeFromQueue } = usePlayerStore();

  return (
    <AnimatePresence>
      {queueDrawerOpen && (
        <motion.aside
          initial={{ x: 340, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 340, opacity: 0 }}
          transition={{ type: 'spring', damping: 28, stiffness: 280 }}
          className="fixed top-10 right-0 bottom-[88px] w-80 bg-[#08080A]/92 backdrop-blur-2xl border-l border-white/[0.10] z-40 flex flex-col"
        >
          <div className="px-5 py-4 flex items-center justify-between border-b border-white/[0.08]">
            <div>
              <h3 className="text-sm font-bold font-display text-white">Очередь воспроизведения</h3>
              <p className="text-[11px] text-zinc-400">{queue.length} треков</p>
            </div>
            <button
              onClick={() => setQueueDrawerOpen(false)}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-1">
            {queue.length === 0 ? (
              <div className="text-center text-xs text-zinc-500 py-12">Очередь пуста</div>
            ) : (
              queue.map((track, idx) => {
                const isCurrent = idx === queueIndex;
                return (
                  <div
                    key={`${track.id}_${idx}`}
                    onClick={() => playTrack(track, queue)}
                    className={`group flex items-center gap-2.5 p-2 rounded-xl cursor-pointer transition-colors ${
                      isCurrent ? 'bg-white/[0.12] border border-white/20' : 'hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="w-9 h-9 rounded-lg overflow-hidden bg-zinc-950 shrink-0 flex items-center justify-center border border-white/[0.08]">
                      {track.coverUrl ? (
                        <img src={track.coverUrl} alt={track.title} className="w-full h-full object-cover" />
                      ) : (
                        <Music2 className="w-4 h-4 text-zinc-600" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className={`text-xs truncate ${isCurrent ? 'text-white font-semibold' : 'text-zinc-200'}`}>
                        {track.title}
                      </div>
                      <div className="text-[11px] text-zinc-400 truncate">{track.artist}</div>
                    </div>
                    {!isCurrent && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          removeFromQueue(idx);
                        }}
                        className="p-1 text-zinc-500 hover:text-white opacity-0 group-hover:opacity-100"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
};
