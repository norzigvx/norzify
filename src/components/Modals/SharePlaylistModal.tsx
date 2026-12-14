import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Share2, User, Loader2, Check } from 'lucide-react';
import {
  FriendshipItem,
  getCloudFriendships,
  sharePlaylistWithFriend,
  upsertCloudPlaylist
} from '../../services/cloudService';
import { Playlist } from '../../types';
import { usePlayerStore } from '../../store/usePlayerStore';

interface SharePlaylistModalProps {
  playlist: Playlist | null;
  onClose: () => void;
}

export const SharePlaylistModal: React.FC<SharePlaylistModalProps> = ({ playlist, onClose }) => {
  const { setToast } = usePlayerStore();
  const [friends, setFriends] = useState<FriendshipItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [sentIds, setSentIds] = useState<Record<string, boolean>>({});
  const [sendingId, setSendingId] = useState<string | null>(null);

  useEffect(() => {
    if (!playlist) return;
    setLoading(true);
    setSentIds({});
    getCloudFriendships()
      .then((list) => setFriends(list.filter((f) => f.status === 'accepted')))
      .catch(() => setFriends([]))
      .finally(() => setLoading(false));
  }, [playlist?.id]);

  const handleShare = async (friendId: string, friendName: string) => {
    if (!playlist || sendingId) return;
    setSendingId(friendId);
    try {
      const tracks = window.norzi ? await window.norzi.getPlaylistTracks(playlist.id) : [];
      await upsertCloudPlaylist({
        id: playlist.id,
        name: playlist.name,
        description: playlist.description,
        coverUrl: playlist.coverUrl,
        tracks
      });
      await sharePlaylistWithFriend(playlist.id, friendId);
      setSentIds((prev) => ({ ...prev, [friendId]: true }));
      setToast(`Плейлист «${playlist.name}» отправлен другу ${friendName}`);
    } catch (err: any) {
      setToast(err?.message || 'Ошибка отправки плейлиста');
    } finally {
      setSendingId(null);
    }
  };

  return createPortal(
    <AnimatePresence>
      {playlist && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[10000] bg-black/75 backdrop-blur-xl flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm rounded-3xl mono-surface border border-white/15 p-6 shadow-2xl space-y-4"
          >
            <button
              onClick={onClose}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.14] text-zinc-400 hover:text-white flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2.5 pr-8">
              <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center text-white shrink-0">
                <Share2 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-white truncate">Поделиться плейлистом</div>
                <div className="text-[11px] text-zinc-400 truncate">{playlist.name}</div>
              </div>
            </div>

            {loading ? (
              <div className="py-8 flex items-center justify-center text-zinc-400">
                <Loader2 className="w-5 h-5 animate-spin" />
              </div>
            ) : friends.length === 0 ? (
              <div className="py-6 text-center text-xs text-zinc-400">
                У вас пока нет добавленных друзей. Делиться плейлистами можно только с друзьями.
              </div>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
                {friends.map((f) => {
                  const prof = f.friend;
                  const fId = prof?.id || '';
                  const fName = prof?.display_name || prof?.username || 'Друг';
                  const sent = Boolean(sentIds[fId]);
                  const sending = sendingId === fId;
                  return (
                    <div
                      key={f.id}
                      className="flex items-center justify-between gap-3 p-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.08]"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {prof?.avatar_url ? (
                          <img src={prof.avatar_url} alt="" className="w-8 h-8 rounded-full object-cover shrink-0" />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center shrink-0">
                            <User className="w-4 h-4 text-zinc-400" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">{fName}</div>
                          <div className="text-[10px] text-zinc-400 truncate">@{prof?.username || 'user'}</div>
                        </div>
                      </div>
                      <button
                        disabled={sent || Boolean(sendingId)}
                        onClick={() => handleShare(fId, fName)}
                        className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-1 shrink-0 transition-colors ${
                          sent
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            : 'bg-white text-black hover:bg-zinc-200 disabled:opacity-50'
                        }`}
                      >
                        {sending ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : sent ? (
                          <>
                            <Check className="w-3 h-3" /> Отправлено
                          </>
                        ) : (
                          'Отправить'
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
