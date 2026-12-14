import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Link2, ListMusic, Download, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import { SpotifyImportProgress } from '../../types';
import { upsertCloudPlaylist } from '../../services/cloudService';

export const SpotifyImportModal: React.FC = () => {
  const {
    spotifyImportModalOpen,
    setSpotifyImportModalOpen,
    user,
    refreshLibrary,
    setActiveView,
    setToast
  } = usePlayerStore();

  const [tab, setTab] = useState<'url' | 'text'>('url');
  const [url, setUrl] = useState('');
  const [playlistName, setPlaylistName] = useState('');
  const [rawList, setRawList] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<SpotifyImportProgress | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!spotifyImportModalOpen) return;
    setErrorMsg(null);
    setProgress(null);
    const unsub = window.norzi?.onSpotifyImportProgress((ev) => {
      setProgress(ev);
    });
    return () => {
      unsub?.();
    };
  }, [spotifyImportModalOpen]);

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!window.norzi || busy) return;
    setErrorMsg(null);
    setBusy(true);
    setProgress({ stage: 'fetching', done: 0, total: 0, matched: 0 });

    try {
      const accountId = user?.id || 'guest';
      const res =
        tab === 'url'
          ? await window.norzi.importSpotifyUrl(url.trim(), accountId)
          : await window.norzi.importSpotifyText(playlistName.trim(), rawList, accountId);

      await refreshLibrary();
      if (user && window.norzi) {
        const allPl = usePlayerStore.getState().playlists;
        const importedPl = allPl.find((p) => p.id === res.playlistId);
        const importedTracks = await window.norzi.getPlaylistTracks(res.playlistId);
        upsertCloudPlaylist({
          id: res.playlistId,
          name: importedPl?.name || res.playlistName,
          description: importedPl?.description || '',
          coverUrl: importedPl?.coverUrl || null,
          tracks: importedTracks
        }).catch(() => {});
      }
      setSpotifyImportModalOpen(false);
      setUrl('');
      setPlaylistName('');
      setRawList('');
      await setActiveView('playlist', res.playlistId);
      setToast(`Импортировано ${res.matched} из ${res.total} треков в «${res.playlistName}»`);
    } catch (err: any) {
      const msg = String(err?.message || err || 'Ошибка импорта').replace(
        /^Error invoking remote method '[^']+':\s*(Error:\s*)?/i,
        ''
      );
      setErrorMsg(msg);
    } finally {
      setBusy(false);
    }
  };

  const pct =
    progress && progress.total > 0 ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : 8;

  return (
    <AnimatePresence>
      {spotifyImportModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => !busy && setSpotifyImportModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xl flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-lg rounded-3xl mono-surface border border-white/15 p-7 shadow-2xl overflow-hidden"
          >
            <div
              style={{ backgroundColor: 'var(--bloom-a)' }}
              className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-72 h-40 rounded-full blur-[75px] opacity-60"
            />

            <button
              onClick={() => !busy && setSpotifyImportModalOpen(false)}
              disabled={busy}
              className="absolute top-5 right-5 w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.14] text-zinc-400 hover:text-white disabled:opacity-30 flex items-center justify-center transition-colors z-10"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="relative z-10 space-y-5">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-zinc-400 mb-1">
                  Spotify · SoundCloud · Яндекс Музыка
                </div>
                <h2 className="text-xl font-bold font-display text-white">Импорт плейлиста</h2>
                <p className="text-xs text-zinc-400 mt-1">
                  Импортируйте плейлисты и альбомы из Spotify, SoundCloud или Яндекс Музыки — треки автоматически подбираются в полных версиях.
                </p>
              </div>

              {/* Warning Disclaimer about Track Differences */}
              <div className="p-3 rounded-2xl bg-amber-500/12 border border-amber-400/30 text-[11px] text-amber-200/95 flex items-start gap-2.5 leading-relaxed">
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>
                  <strong>Предупреждение:</strong> некоторые песни могут отличаться от оригинального плейлиста Spotify
                  (например, другая версия, ремикс или длительность), так как треки автоматически подбираются с SoundCloud и YouTube.
                </span>
              </div>

              {/* Mode Switcher */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-white/[0.06] border border-white/[0.10]">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setTab('url')}
                  className={`py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    tab === 'url' ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>По ссылке</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setTab('text')}
                  className={`py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    tab === 'text' ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <ListMusic className="w-3.5 h-3.5" />
                  <span>Списком треков</span>
                </button>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-2xl bg-red-500/15 border border-red-500/35 text-xs text-red-200 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span className="break-words min-w-0">{errorMsg}</span>
                </div>
              )}

              {busy && progress ? (
                <div className="py-4 space-y-4">
                  <div className="flex items-center gap-3">
                    {progress.stage === 'done' ? (
                      <CheckCircle2 className="w-5 h-5 text-white shrink-0" />
                    ) : (
                      <Loader2 className="w-5 h-5 animate-spin text-white shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-white truncate">
                        {progress.stage === 'fetching'
                          ? progress.currentTrack || 'Загружаем список треков...'
                          : progress.stage === 'saving'
                            ? `Сохраняем плейлист «${progress.playlistName}»...`
                            : `Подбираем полные треки (${progress.done}/${progress.total})`}
                      </div>
                      {progress.currentTrack && (
                        <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                          {progress.currentTrack}
                        </div>
                      )}
                    </div>
                    <span className="text-xs font-mono font-bold text-white">{pct}%</span>
                  </div>

                  <div className="h-2 rounded-full bg-white/[0.10] overflow-hidden">
                    <motion.div
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.25 }}
                      className="h-full bg-white rounded-full shadow-[0_0_16px_rgba(255,255,255,0.8)]"
                    />
                  </div>

                  <div className="text-[11px] font-mono text-zinc-400 flex justify-between">
                    <span>Найдено фулл-треков: {progress.matched}</span>
                    {progress.playlistName && <span className="truncate max-w-[220px]">{progress.playlistName}</span>}
                  </div>
                </div>
              ) : (
                <form onSubmit={handleImport} className="space-y-3.5">
                  {tab === 'url' ? (
                    <div className="space-y-2">
                      <label className="text-[11px] text-zinc-400 block">
                        Ссылка на открытый плейлист или альбом (Spotify, SoundCloud, Яндекс Музыка)
                      </label>
                      <div className="relative">
                        <Link2 className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          value={url}
                          onChange={(e) => setUrl(e.target.value)}
                          placeholder="spotify.com / soundcloud.com / music.yandex.ru..."
                          className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-white/[0.05] border border-white/[0.12] text-xs font-mono text-white placeholder-zinc-500 focus:outline-none focus:border-white/40"
                        />
                      </div>
                      <div className="text-[10px] text-zinc-500">
                        Поддерживаются ссылки Spotify, SoundCloud (/sets/...) и Яндекс Музыки (/users/.../playlists/...). Плейлист должен быть открытым.
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <input
                        type="text"
                        value={playlistName}
                        onChange={(e) => setPlaylistName(e.target.value)}
                        placeholder="Название плейлиста (необязательно)"
                        className="w-full h-10 px-3.5 rounded-xl bg-white/[0.05] border border-white/[0.12] text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-white/40"
                      />
                      <textarea
                        required
                        rows={6}
                        value={rawList}
                        onChange={(e) => setRawList(e.target.value)}
                        placeholder={'Вставьте треки (по одному в строке):\nЛСП - Монетка\nСкриптонит - Цепи\nThe Weeknd - Blinding Lights'}
                        className="w-full p-3.5 rounded-xl bg-white/[0.05] border border-white/[0.12] text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-white/40 resize-none"
                      />
                    </div>
                  )}

                  <motion.button
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.98 }}
                    type="submit"
                    className="w-full h-11 rounded-2xl bg-white text-black hover:bg-zinc-200 font-bold text-xs flex items-center justify-center gap-2 transition-colors shadow-[0_0_24px_rgba(255,255,255,0.2)]"
                  >
                    <Download className="w-4 h-4" />
                    <span>Импортировать плейлист</span>
                  </motion.button>
                </form>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
