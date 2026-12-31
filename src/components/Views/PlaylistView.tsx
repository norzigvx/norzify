import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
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
  Layers,
  ImagePlus,
  Users
} from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import { TrackList } from '../TrackList';
import { TiltCard3D } from '../TiltCard3D';
import { extractCoverPalette } from '../../utils/colorExtractor';
import {
  getSolidThemePalette,
  getThemeBloomRgb,
  isCoverDrivenTheme,
  isLightThemeId,
  isNoBloomTheme
} from '../../utils/themeColors';

type PlaylistSort = 'default' | 'title' | 'artist' | 'duration' | 'popular';

function formatDurationParts(totalSec: number): { value: string; unit: string } {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return { value: `${h}ч ${m}м`, unit: 'длительность' };
  if (m > 0) return { value: `${m} мин`, unit: 'длительность' };
  return { value: `${s} сек`, unit: 'длительность' };
}

function cleanUserDescription(desc: string | null | undefined): string {
  const raw = (desc || '').trim();
  if (!raw) return '';
  // Suppress legacy auto-generated import descriptions (note: JS \b is ASCII-only, so match Cyrillic explicitly)
  if (/^(импортировано|imported)(?:[\s(:]|$)/i.test(raw)) return '';
  return raw;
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
    setToast,
    settings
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
  const [coverRgb, setCoverRgb] = useState<[number, number, number]>([255, 255, 255]);

  useEffect(() => {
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

  const effectiveCoverUrl = playlist?.coverUrl || activePlaylistTracks[0]?.coverUrl || null;
  const coverDriven = isCoverDrivenTheme(settings.theme);
  const themeRgb = getThemeBloomRgb(settings.theme, settings.customTheme);
  const isLight = isLightThemeId(settings.theme);
  const noBloom = isNoBloomTheme(settings.theme);
  const solidPal = noBloom ? getSolidThemePalette(settings.theme) : null;

  useEffect(() => {
    let cancelled = false;
    if (!coverDriven) {
      setCoverRgb(themeRgb || [139, 92, 246]);
      return;
    }
    if (!effectiveCoverUrl) {
      setCoverRgb([255, 255, 255]);
      return;
    }
    extractCoverPalette(effectiveCoverUrl)
      .then((pal) => {
        if (!cancelled && pal?.primary) setCoverRgb(pal.primary);
      })
      .catch(() => {
        if (!cancelled) setCoverRgb([255, 255, 255]);
      });
    return () => {
      cancelled = true;
    };
  }, [effectiveCoverUrl, coverDriven, settings.theme, settings.customTheme?.bloomColor]);

  const plRgba = (alpha: number) => `rgba(${coverRgb[0]}, ${coverRgb[1]}, ${coverRgb[2]}, ${alpha})`;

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
  const userDesc = cleanUserDescription(playlist.description);
  const durMeta = formatDurationParts(totalSec);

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

  const secondaryBtnCls = isLight
    ? 'bg-black/[0.06] hover:bg-black/[0.11] text-zinc-900'
    : 'bg-white/[0.07] hover:bg-white/[0.14] text-white';

  return (
    <div className="relative h-full flex flex-col py-6 min-h-0 overflow-hidden sidebar-safe-pad-x">
      {/* Subtle Cover Ambient Wash (bloom themes only) */}
      {!noBloom && (
        <div
          aria-hidden="true"
          style={{
            background: `radial-gradient(ellipse 68% 48% at 18% 8%, ${plRgba(isLight ? 0.16 : 0.22)} 0%, transparent 72%)`
          }}
          className="pointer-events-none absolute inset-x-0 top-0 h-80 z-0"
        />
      )}

      {/* ==================== EDITORIAL PLAYLIST HERO CARD ==================== */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        style={
          solidPal
            ? { backgroundColor: solidPal.surface, borderColor: solidPal.border }
            : undefined
        }
        className="relative z-10 rounded-[28px] mono-surface p-5 sm:p-7 mb-5 overflow-hidden"
      >
        <div className="flex flex-col md:flex-row md:items-end gap-6 sm:gap-7">
          {/* Large Sculpted Cover Artwork */}
          <TiltCard3D
            maxTilt={11}
            lift={4}
            glowColor={plRgba(0.24)}
            borderGlowColor={plRgba(0.68)}
            onClick={() => !isLikes && !isShared && setPlaylistCover(playlist.id)}
            style={
              noBloom
                ? undefined
                : { boxShadow: `0 22px 48px rgba(0,0,0,0.48), 0 0 32px ${plRgba(0.20)}` }
            }
            className={`group relative w-44 h-44 sm:w-48 sm:h-48 rounded-[22px] overflow-hidden shrink-0 flex items-center justify-center ${
              isLikes
                ? 'bg-[#1a1117]'
                : isLight
                  ? 'bg-black/[0.06]'
                  : 'bg-zinc-900'
            } ${!isLikes && !isShared ? 'cursor-pointer' : ''}`}
          >
            {playlist.coverUrl ? (
              <img src={playlist.coverUrl} alt={playlist.name} className="w-full h-full object-cover" />
            ) : isLikes ? (
              <div
                data-keep-gradient="true"
                className="w-full h-full bg-gradient-to-br from-rose-500/35 via-rose-950/55 to-[#120d14] flex items-center justify-center"
              >
                <Heart className="w-20 h-20 fill-white text-white drop-shadow-[0_10px_24px_rgba(244,63,94,0.45)]" />
              </div>
            ) : effectiveCoverUrl ? (
              <img src={effectiveCoverUrl} alt={playlist.name} className="w-full h-full object-cover" />
            ) : (
              <Music2 className="w-14 h-14 text-zinc-500" />
            )}

            {!isLikes && !isShared && (
              <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center gap-1.5 transition-opacity">
                <ImagePlus className="w-5 h-5 text-white" />
                <span className="text-[11px] text-white font-semibold">Сменить обложку</span>
              </div>
            )}
          </TiltCard3D>

          {/* Right Column: Title, Clean Stat Panels & Prominent Controls */}
          <div className="min-w-0 flex-1 flex flex-col gap-4">
            <div className="space-y-1.5">
              {isShared && (
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.08] text-[12px] font-semibold text-zinc-200 mb-1">
                  <Users className="w-3.5 h-3.5" />
                  <span>Плейлист @{playlist.sharedByUsername}</span>
                </div>
              )}

              <h1 className="text-3xl sm:text-5xl font-druk tracking-tight text-white truncate leading-[1.06]">
                {playlist.name}
              </h1>

              {userDesc && (
                <p className="text-[14px] text-zinc-400 line-clamp-2 max-w-2xl leading-relaxed">
                  {userDesc}
                </p>
              )}
            </div>

            {/* Clean Sculpted Stat Panels (replaces tiny neural pills) */}
            <div className="flex flex-wrap items-stretch gap-3">
              <div
                className={`px-4 py-2.5 rounded-2xl min-w-[104px] ${
                  isLight ? 'bg-black/[0.045]' : 'bg-white/[0.05]'
                }`}
              >
                <div className="text-[18px] font-bold text-white leading-tight tabular-nums">
                  {activePlaylistTracks.length}
                </div>
                <div className="text-[11.5px] text-zinc-400 mt-0.5">
                  {activePlaylistTracks.length === 1
                    ? 'трек'
                    : activePlaylistTracks.length >= 2 && activePlaylistTracks.length <= 4
                      ? 'трека'
                      : 'треков'}
                </div>
              </div>

              <div
                className={`px-4 py-2.5 rounded-2xl min-w-[122px] ${
                  isLight ? 'bg-black/[0.045]' : 'bg-white/[0.05]'
                }`}
              >
                <div className="text-[18px] font-bold text-white leading-tight tabular-nums">
                  {durMeta.value}
                </div>
                <div className="text-[11.5px] text-zinc-400 mt-0.5">{durMeta.unit}</div>
              </div>

              {offlineCount > 0 && (
                <div
                  className={`px-4 py-2.5 rounded-2xl min-w-[104px] ${
                    isLight ? 'bg-black/[0.045]' : 'bg-white/[0.05]'
                  }`}
                >
                  <div className="text-[18px] font-bold text-white leading-tight tabular-nums">
                    {offlineCount}
                  </div>
                  <div className="text-[11.5px] text-zinc-400 mt-0.5">оффлайн</div>
                </div>
              )}
            </div>

            {/* Action Row with Larger Prominent "Слушать всё" CTA */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => filtered.length > 0 && playTrack(filtered[0], filtered)}
                disabled={filtered.length === 0}
                className="h-12 px-7 rounded-2xl bg-white text-black hover:bg-zinc-200 disabled:opacity-40 text-[14.5px] font-bold inline-flex items-center gap-2.5 transition-all cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Слушать всё</span>
              </button>

              <button
                type="button"
                onClick={handleShufflePlay}
                disabled={filtered.length === 0}
                className={`h-12 px-5 rounded-2xl text-[13.5px] font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-40 cursor-pointer ${secondaryBtnCls}`}
                title="Перемешать и сразу включить"
              >
                <Shuffle className="w-4 h-4" />
                <span>Шаффл</span>
              </button>

              <button
                type="button"
                onClick={() => addManyToQueue(filtered)}
                disabled={filtered.length === 0}
                className={`h-12 px-4 rounded-2xl text-[13.5px] font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-40 cursor-pointer ${secondaryBtnCls}`}
                title="Добавить весь плейлист в очередь"
              >
                <ListPlus className="w-4 h-4" />
                <span>В очередь</span>
              </button>

              <button
                type="button"
                onClick={() => downloadPlaylistOffline(activePlaylistTracks)}
                disabled={activePlaylistTracks.length === 0}
                className={`h-12 px-4 rounded-2xl text-[13.5px] font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-40 cursor-pointer ${secondaryBtnCls}`}
                title="Скачать весь плейлист для оффлайна"
              >
                <DownloadCloud className="w-4 h-4" />
                <span>Скачать</span>
              </button>

              <button
                type="button"
                onClick={handleCopyTracklist}
                disabled={activePlaylistTracks.length === 0}
                className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-colors disabled:opacity-40 cursor-pointer ${secondaryBtnCls}`}
                title="Скопировать список треков"
              >
                <Copy className="w-4 h-4" />
              </button>

              {!isLikes && !isShared && (
                <>
                  <button
                    type="button"
                    onClick={handleRemoveDuplicates}
                    disabled={deduping || activePlaylistTracks.length < 2}
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-colors disabled:opacity-40 cursor-pointer ${secondaryBtnCls}`}
                    title="Удалить дубликаты"
                  >
                    <Layers className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => openPlaylistModal(playlist)}
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-colors cursor-pointer ${secondaryBtnCls}`}
                    title="Редактировать плейлист"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => deletePlaylist(playlist.id)}
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center hover:bg-rose-500/18 hover:text-rose-400 transition-colors cursor-pointer ${secondaryBtnCls}`}
                    title="Удалить плейлист"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </motion.section>

      {/* Filter & Sort Toolbar */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Поиск в плейлисте..."
            className="w-full h-10 pl-10 pr-3.5 rounded-2xl mono-surface focus:border-white/30 focus:outline-none text-[13px] text-white placeholder-zinc-500"
          />
        </div>

        <button
          type="button"
          onClick={cycleSort}
          className="h-10 px-4 rounded-2xl mono-surface hover:bg-white/[0.08] text-[13px] font-medium text-zinc-300 hover:text-white flex items-center gap-2 transition-colors cursor-pointer"
          title="Сменить сортировку"
        >
          <ArrowUpDown className="w-3.5 h-3.5 text-zinc-400" />
          <span>{sortLabel[sortBy]}</span>
        </button>
      </div>

      {/* Tracks List */}
      <div className="relative z-10 flex-1 min-h-0 flex flex-col">
        <TrackList
          tracks={filtered}
          playlistId={isShared ? undefined : playlist.id}
          allowReorder={!isShared && !filter.trim() && sortBy === 'default'}
          onReorder={isShared ? undefined : (ordered) => reorderPlaylistTracks(playlist.id, ordered)}
          emptyText={
            isLikes
              ? 'Нажимайте сердечко на треках, чтобы они появились здесь'
              : 'В этом плейлисте пока нет треков'
          }
        />
      </div>
    </div>
  );
};
