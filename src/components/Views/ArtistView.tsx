import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useMotionValue, useSpring, useTransform } from 'framer-motion';
import {
  Play,
  Shuffle,
  ArrowLeft,
  Disc3,
  Users,
  Music2,
  Loader2,
  Headphones,
  FolderPlus,
  Bell,
  Check,
  ChevronLeft,
  ChevronRight,
  Search,
  X,
  Copy
} from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import { ArtistAlbum, Track } from '../../types';
import { formatPlays } from '../../utils/format';
import { TrackList } from '../TrackList';
import { upsertCloudPlaylist } from '../../services/cloudService';
import { extractCoverPalette } from '../../utils/colorExtractor';
import { getThemeBloomColor, isCoverDrivenTheme, isLightThemeId, isNoBloomTheme } from '../../utils/themeColors';

function formatFollowers(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M подписчиков`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K подписчиков`;
  if (n > 0) return `${n} подписчиков`;
  return 'Исполнитель';
}

function getAlbumSortTimestamp(item: ArtistAlbum): number {
  const candidates: string[] = [];
  if (item.releaseDate) candidates.push(String(item.releaseDate));
  if (item.tracks?.length) {
    for (const tr of item.tracks) {
      if (tr?.releaseDate) candidates.push(String(tr.releaseDate));
    }
  }
  for (const raw of candidates) {
    const iso = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) {
      const ts = Date.UTC(parseInt(iso[1], 10), parseInt(iso[2], 10) - 1, parseInt(iso[3], 10));
      if (Number.isFinite(ts)) return ts;
    }
    const compact = raw.trim().match(/^(\d{4})(\d{2})(\d{2})$/);
    if (compact) {
      const ts = Date.UTC(parseInt(compact[1], 10), parseInt(compact[2], 10) - 1, parseInt(compact[3], 10));
      if (Number.isFinite(ts)) return ts;
    }
  }
  const yrMatch = String(item.year || '').match(/(19|20)\d{2}/);
  if (yrMatch) {
    return Date.UTC(parseInt(yrMatch[0], 10), 0, 1);
  }
  return 0;
}

function sortByNewestFirst(items: ArtistAlbum[]): ArtistAlbum[] {
  return [...items].sort((a, b) => {
    const ta = getAlbumSortTimestamp(a);
    const tb = getAlbumSortTimestamp(b);
    if (tb !== ta) return tb - ta;
    return (Number(b.playbackCount) || 0) - (Number(a.playbackCount) || 0);
  });
}

function normalizeTitleKey(title: string, artist?: string): string {
  let s = (title || '').toLowerCase().replace(/ё/g, 'е');
  if (artist) {
    const ca = artist.toLowerCase().replace(/ё/g, 'е').trim();
    if (ca.length >= 2) {
      const esc = ca.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      s = s.replace(new RegExp(`^${esc}\\s*[-–—:|]\\s*`, 'i'), '');
    }
  }
  s = s.replace(/[([{【][^)\]}】]*[)\]}】]/g, ' ');
  s = s.replace(/\b(feat\.?|ft\.?|featuring|prod\.?\s*by)\b.*$/i, ' ');
  s = s.replace(/[^\p{L}\p{N}\s]/gu, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

function dedupTracksClient(list: Track[], artistName?: string): Track[] {
  const seenIds = new Set<string>();
  const seenTitles = new Set<string>();
  const out: Track[] = [];
  for (const t of list) {
    if (!t?.id || seenIds.has(t.id)) continue;
    const key = normalizeTitleKey(t.title, artistName || t.artist);
    if (key && seenTitles.has(key)) continue;
    seenIds.add(t.id);
    if (key) seenTitles.add(key);
    out.push(t);
  }
  return out;
}

function bloomRgba(color: string | null | undefined, alpha: number): string {
  const a = Math.max(0, Math.min(1, alpha));
  if (!color) return `rgba(139, 92, 246, ${a})`;
  const rgb = color.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgb) return `rgba(${rgb[1]}, ${rgb[2]}, ${rgb[3]}, ${a})`;
  const hex = color.replace('#', '').trim();
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }
  return `rgba(139, 92, 246, ${a})`;
}

const VerifiedBadge: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <span
    title="Подтверждённый исполнитель"
    className="inline-flex items-center justify-center shrink-0 align-middle"
    style={{ width: size, height: size }}
  >
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" aria-label="Подтверждённый исполнитель">
      <circle cx="12" cy="12" r="10" fill="#1D9BF0" />
      <path
        d="M8.5 12.2l2.3 2.35 4.75-5.05"
        stroke="#FFFFFF"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  </span>
);

const PAGE_SIZE = 3;

interface CosmicStar {
  id: number;
  x: number;
  y: number;
  size: number;
  opacity: number;
  layer: 0 | 1 | 2;
  delay: number;
}

const COSMIC_STARS: CosmicStar[] = Array.from({ length: 68 }, (_, i) => {
  const s1 = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  const s2 = Math.sin(i * 93.9898 + 19.137) * 24634.6345;
  const s3 = Math.sin(i * 45.164 + 63.726) * 19283.4821;
  const r1 = s1 - Math.floor(s1);
  const r2 = s2 - Math.floor(s2);
  const r3 = s3 - Math.floor(s3);
  const layer = (i % 3) as 0 | 1 | 2;
  return {
    id: i,
    x: r1 * 100,
    y: r2 * 100,
    size: layer === 2 ? 2.4 + r3 * 1.4 : layer === 1 ? 1.5 + r3 * 1.0 : 1.0 + r3 * 0.7,
    opacity: layer === 2 ? 0.65 + r3 * 0.35 : layer === 1 ? 0.38 + r3 * 0.32 : 0.2 + r3 * 0.25,
    layer,
    delay: r3 * 4
  };
});

interface ArtistCosmicCardModalProps {
  open: boolean;
  onClose: () => void;
  name: string;
  avatarUrl: string | null;
  followers: number;
  verified?: boolean;
  bloomColor: string;
  bannerBloomColor: string;
  showBloom: boolean;
  onCopyName: () => void;
}

const ArtistCosmicCardModal: React.FC<ArtistCosmicCardModalProps> = ({
  open,
  onClose,
  name,
  avatarUrl,
  followers,
  verified,
  bloomColor,
  bannerBloomColor,
  showBloom,
  onCopyName
}) => {
  const [copied, setCopied] = useState(false);
  const [glowPos, setGlowPos] = useState({ x: 50, y: 35 });

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  const springCfg = { stiffness: 150, damping: 20, mass: 0.6 };
  const smoothX = useSpring(mouseX, springCfg);
  const smoothY = useSpring(mouseY, springCfg);

  const rotateY = useTransform(smoothX, [-0.5, 0.5], [-16, 16]);
  const rotateX = useTransform(smoothY, [-0.5, 0.5], [14, -14]);
  const cardShiftX = useTransform(smoothX, [-0.5, 0.5], [14, -14]);
  const cardShiftY = useTransform(smoothY, [-0.5, 0.5], [10, -10]);
  const coverShiftX = useTransform(smoothX, [-0.5, 0.5], [-10, 10]);
  const coverShiftY = useTransform(smoothY, [-0.5, 0.5], [-8, 8]);

  const star0X = useTransform(smoothX, [-0.5, 0.5], [10, -10]);
  const star0Y = useTransform(smoothY, [-0.5, 0.5], [8, -8]);
  const star1X = useTransform(smoothX, [-0.5, 0.5], [24, -24]);
  const star1Y = useTransform(smoothY, [-0.5, 0.5], [18, -18]);
  const star2X = useTransform(smoothX, [-0.5, 0.5], [42, -42]);
  const star2Y = useTransform(smoothY, [-0.5, 0.5], [32, -32]);

  useEffect(() => {
    if (!open) {
      setCopied(false);
      mouseX.set(0);
      mouseY.set(0);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, mouseX, mouseY]);

  const handleBackdropMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const nx = e.clientX / window.innerWidth - 0.5;
    const ny = e.clientY / window.innerHeight - 0.5;
    mouseX.set(nx);
    mouseY.set(ny);
    setGlowPos({
      x: Math.round((nx + 0.5) * 100),
      y: Math.round((ny + 0.5) * 100)
    });
  };

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    onCopyName();
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
          onMouseMove={handleBackdropMove}
          onClick={onClose}
          className="fixed inset-0 z-[130] flex flex-col items-center justify-center p-6 overflow-hidden select-none"
          style={{
            backgroundColor: 'rgba(0, 0, 0, 0.70)',
            backdropFilter: 'blur(8px)',
            perspective: '1300px'
          }}
        >
          {/* Deep Space Parallax Starfield (3 Z-layers) */}
          <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden">
            {[
              { layer: 0 as const, x: star0X, y: star0Y },
              { layer: 1 as const, x: star1X, y: star1Y },
              { layer: 2 as const, x: star2X, y: star2Y }
            ].map(({ layer, x, y }) => (
              <motion.div key={layer} style={{ x, y }} className="absolute -inset-12">
                {COSMIC_STARS.filter((s) => s.layer === layer).map((star) => (
                  <span
                    key={star.id}
                    className="absolute rounded-full bg-white animate-pulse"
                    style={{
                      left: `${star.x}%`,
                      top: `${star.y}%`,
                      width: star.size,
                      height: star.size,
                      opacity: star.opacity,
                      animationDuration: `${3.2 + star.delay}s`,
                      animationDelay: `${star.delay * 0.4}s`,
                      boxShadow:
                        layer === 2 && showBloom
                          ? `0 0 8px ${bloomRgba(bloomColor, 0.7)}`
                          : '0 0 4px rgba(255,255,255,0.55)'
                    }}
                  />
                ))}
              </motion.div>
            ))}

            {/* Cosmic Nebula Glow behind the floating card */}
            {showBloom && (
              <motion.div
                style={{ x: star1X, y: star1Y }}
                className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[560px] h-[560px] rounded-full blur-[95px] opacity-65"
              >
                <div
                  className="w-full h-full rounded-full"
                  style={{
                    background: `radial-gradient(circle at 38% 42%, ${bloomRgba(bloomColor, 0.58)} 0%, ${bloomRgba(bannerBloomColor, 0.34)} 45%, transparent 74%)`
                  }}
                />
              </motion.div>
            )}
          </div>

          {/* Floating 3D Artist Profile Card in Space */}
          <motion.div
            initial={{ opacity: 0, scale: 0.84, y: 26 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.88, y: 18 }}
            transition={{ type: 'spring', stiffness: 260, damping: 24 }}
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 flex flex-col items-center gap-6"
          >
            <motion.div
              style={{
                rotateX,
                rotateY,
                x: cardShiftX,
                y: cardShiftY,
                transformStyle: 'preserve-3d',
                boxShadow: showBloom
                  ? `0 38px 90px rgba(0,0,0,0.82), 0 0 65px ${bloomRgba(bloomColor, 0.42)}, 0 0 2px ${bloomRgba(bloomColor, 0.85)}`
                  : '0 38px 90px rgba(0,0,0,0.82)'
              }}
              className="relative w-[300px] sm:w-[355px] h-[410px] sm:h-[480px] rounded-[32px] overflow-hidden border border-white/[0.18] bg-zinc-950"
            >
              {/* Parallax Cover Artwork */}
              {avatarUrl ? (
                <motion.img
                  src={avatarUrl}
                  alt={name}
                  style={{ x: coverShiftX, y: coverShiftY, scale: 1.09 }}
                  className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
                />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center bg-zinc-900">
                  <Music2 className="w-20 h-20 text-zinc-600" />
                </div>
              )}

              {/* Holographic Space Specular Sheen */}
              <div
                aria-hidden="true"
                className="absolute inset-0 pointer-events-none transition-opacity duration-200"
                style={{
                  background: showBloom
                    ? `radial-gradient(360px circle at ${glowPos.x}% ${glowPos.y}%, ${bloomRgba(bloomColor, 0.30)} 0%, rgba(255,255,255,0.08) 28%, transparent 66%)`
                    : `radial-gradient(320px circle at ${glowPos.x}% ${glowPos.y}%, rgba(255,255,255,0.12) 0%, transparent 60%)`
                }}
              />

              {/* Dynamic Luminous Edge Bloom Ring */}
              {showBloom && (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 rounded-[32px] pointer-events-none"
                  style={{
                    padding: '1.5px',
                    background: `radial-gradient(300px circle at ${glowPos.x}% ${glowPos.y}%, ${bloomRgba(bloomColor, 0.95)}, ${bloomRgba(bannerBloomColor, 0.35)} 50%, rgba(255,255,255,0.12) 100%)`,
                    WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
                    WebkitMaskComposite: 'xor',
                    maskComposite: 'exclude'
                  }}
                />
              )}

              {/* Bottom Black-to-Transparent Gradient for Crisp Identity */}
              <div
                aria-hidden="true"
                data-keep-gradient="true"
                className="absolute inset-x-0 bottom-0 h-[54%] pointer-events-none"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.48) 48%, rgba(0,0,0,0.94) 100%)'
                }}
              />

              {/* Elevated 3D Identity Layer */}
              <div
                className="keep-white absolute inset-x-0 bottom-0 z-10 p-6 sm:p-7 space-y-2"
                style={{ transform: 'translateZ(36px)' }}
              >
                <div className="flex items-end gap-2 min-w-0">
                  <h2
                    style={{ fontFamily: "'Druk Wide Bold', sans-serif" }}
                    className="text-2xl sm:text-[28px] font-bold tracking-tight leading-[1.12] text-white line-clamp-2 break-words min-w-0"
                  >
                    {name}
                  </h2>
                  {verified && (
                    <span className="shrink-0 pb-[4px]">
                      <VerifiedBadge size={22} />
                    </span>
                  )}
                </div>
                <div className="text-xs font-medium text-white/75 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-white/70 shrink-0" />
                  <span className="truncate">{formatFollowers(followers)}</span>
                </div>
              </div>
            </motion.div>

            {/* Copy Artist Name Button Below Card */}
            <motion.button
              type="button"
              whileHover={{ scale: 1.04, y: -1 }}
              whileTap={{ scale: 0.96 }}
              onClick={handleCopy}
              style={
                showBloom
                  ? { boxShadow: `0 12px 34px rgba(0,0,0,0.55), 0 0 26px ${bloomRgba(bloomColor, 0.28)}` }
                  : { boxShadow: '0 12px 34px rgba(0,0,0,0.55)' }
              }
              className="h-11 px-5 rounded-2xl bg-white/[0.11] hover:bg-white/[0.18] backdrop-blur-xl border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-2.5 transition-colors cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>Имя скопировано</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-white/85" />
                  <span>Скопировать имя исполнителя</span>
                </>
              )}
            </motion.button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export const ArtistView: React.FC = () => {
  const {
    activeArtistProfile,
    isArtistLoading,
    user,
    settings,
    coverBloomColor,
    updateSettings,
    playTrack,
    setActiveView,
    openAuthModal,
    refreshLibrary,
    setToast
  } = usePlayerStore();

  const [selectedAlbum, setSelectedAlbum] = useState<ArtistAlbum | null>(null);
  const [resolvedAlbums, setResolvedAlbums] = useState<Record<string, Track[]>>({});
  const [loadingAlbumId, setLoadingAlbumId] = useState<string | null>(null);
  const [savingAlbumPl, setSavingAlbumPl] = useState(false);

  const [albumsPage, setAlbumsPage] = useState(0);
  const [releasesPage, setReleasesPage] = useState(0);
  const [catalogModal, setCatalogModal] = useState<'albums' | 'releases' | null>(null);
  const [catalogQuery, setCatalogQuery] = useState('');
  const [bannerLoadFailed, setBannerLoadFailed] = useState(false);
  const [cosmicCardOpen, setCosmicCardOpen] = useState(false);
  const [cardTilt, setCardTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });

  const [artistAccent, setArtistAccent] = useState<string | null>(null);
  const [bannerAccent, setBannerAccent] = useState<string | null>(null);
  const tracksSectionRef = useRef<HTMLElement | null>(null);
  const resolvedAlbumsRef = useRef<Record<string, Track[]>>({});
  const hydratingIdsRef = useRef<Set<string>>(new Set());
  resolvedAlbumsRef.current = resolvedAlbums;

  const isLightTheme = isLightThemeId(settings.theme);
  const isMinimalTheme = isNoBloomTheme(settings.theme);
  const coverDriven = isCoverDrivenTheme(settings.theme);
  const showArtistBloom =
    !isMinimalTheme &&
    (settings.artistBannerBloom ?? true) &&
    (settings.bloomIntensity ?? 2.0) > 0 &&
    !settings.gameMode;
  const allowCardTilt = !isMinimalTheme && (settings.enable3dTilt ?? true) && !settings.gameMode;

  // Reset pagination/selection when switching artist
  useEffect(() => {
    setSelectedAlbum(null);
    setResolvedAlbums({});
    hydratingIdsRef.current.clear();
    setAlbumsPage(0);
    setReleasesPage(0);
    setCatalogModal(null);
    setCatalogQuery('');
    setBannerLoadFailed(false);
    setCosmicCardOpen(false);
  }, [activeArtistProfile?.name, activeArtistProfile?.bannerUrl]);

  // Background-hydrate visible unresolved albums & singles so their cards show exact summed track plays
  useEffect(() => {
    if (!activeArtistProfile || isArtistLoading || !window.norzi?.getAlbumTracks) return;
    const allItems = activeArtistProfile.albums || [];
    if (allItems.length === 0) return;

    const albsRaw: ArtistAlbum[] = [];
    const relsRaw: ArtistAlbum[] = [];
    for (const item of allItems) {
      const isRel =
        item.kind === 'release' ||
        (item.kind !== 'album' && (item.trackCount <= 1 || (item.tracks?.length === 1 && item.trackCount <= 1)));
      if (isRel) relsRaw.push(item);
      else albsRaw.push(item);
    }
    const albs = sortByNewestFirst(albsRaw);
    const rels = sortByNewestFirst(relsRaw);

    const targets: ArtistAlbum[] = [];
    const aPages = Math.max(1, Math.ceil(albs.length / PAGE_SIZE));
    const rPages = Math.max(1, Math.ceil(rels.length / PAGE_SIZE));
    const sAlbPage = Math.min(albumsPage, aPages - 1);
    const sRelPage = Math.min(releasesPage, rPages - 1);

    targets.push(...albs.slice(sAlbPage * PAGE_SIZE, (sAlbPage + 1) * PAGE_SIZE));
    targets.push(...rels.slice(sRelPage * PAGE_SIZE, (sRelPage + 1) * PAGE_SIZE));

    if (catalogModal === 'albums') {
      targets.push(...albs.slice(0, 12));
    } else if (catalogModal === 'releases') {
      targets.push(...rels.slice(0, 12));
    }

    const seen = new Set<string>();
    const queue = targets.filter((it) => {
      if (!it?.id || seen.has(it.id)) return false;
      seen.add(it.id);
      if (it.tracks && it.tracks.length > 0) return false;
      if (it.id in resolvedAlbumsRef.current) return false;
      if (hydratingIdsRef.current.has(it.id)) return false;
      return true;
    });

    if (queue.length === 0) return;

    let cancelled = false;
    const artistName = activeArtistProfile.name;
    let cursor = 0;

    const worker = async () => {
      while (!cancelled && cursor < queue.length) {
        const item = queue[cursor++];
        if (!item?.id || hydratingIdsRef.current.has(item.id)) continue;
        hydratingIdsRef.current.add(item.id);
        try {
          const fetched = await window.norzi!.getAlbumTracks(item.id, artistName);
          if (cancelled) return;
          const clean = dedupTracksClient(fetched || [], artistName);
          setResolvedAlbums((prev) => (prev[item.id] ? prev : { ...prev, [item.id]: clean }));
        } catch {
          if (!cancelled) {
            setResolvedAlbums((prev) => (prev[item.id] ? prev : { ...prev, [item.id]: [] }));
          }
        } finally {
          hydratingIdsRef.current.delete(item.id);
        }
      }
    };

    Promise.all([worker(), worker()]).catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [activeArtistProfile, isArtistLoading, albumsPage, releasesPage, catalogModal]);

  // Extract artist cover + banner palettes ONLY for OLED / GLOW; other themes strictly use theme bloom color
  useEffect(() => {
    let cancelled = false;
    if (!coverDriven) {
      const themeColor = getThemeBloomColor(settings.theme, settings.customTheme);
      setArtistAccent(themeColor);
      setBannerAccent(themeColor);
      return;
    }
    const coverSrc = activeArtistProfile?.avatarUrl || null;
    const bannerSrc = activeArtistProfile?.bannerUrl || coverSrc;

    if (!coverSrc) {
      setArtistAccent(coverBloomColor || '#8B5CF6');
    } else {
      extractCoverPalette(coverSrc)
        .then((pal) => {
          if (!cancelled) setArtistAccent(pal?.cssPrimary || coverBloomColor || '#8B5CF6');
        })
        .catch(() => {
          if (!cancelled) setArtistAccent(coverBloomColor || '#8B5CF6');
        });
    }

    if (!bannerSrc) {
      setBannerAccent(coverBloomColor || '#8B5CF6');
    } else {
      extractCoverPalette(bannerSrc)
        .then((pal) => {
          if (!cancelled) setBannerAccent(pal?.cssPrimary || pal?.cssSecondary || coverBloomColor || '#8B5CF6');
        })
        .catch(() => {
          if (!cancelled) setBannerAccent(coverBloomColor || '#8B5CF6');
        });
    }

    return () => {
      cancelled = true;
    };
  }, [activeArtistProfile?.avatarUrl, activeArtistProfile?.bannerUrl, coverDriven, settings.theme, settings.customTheme?.bloomColor, coverBloomColor]);

  const bloomColor = coverDriven
    ? artistAccent || coverBloomColor || '#8B5CF6'
    : getThemeBloomColor(settings.theme, settings.customTheme) || '#8B5CF6';

  const bannerBloomColor = coverDriven
    ? bannerAccent || bloomColor
    : bloomColor;

  const scrollToTracks = () => {
    window.requestAnimationFrame(() => {
      tracksSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  if (isArtistLoading) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-3 text-zinc-400">
        <Loader2 className="w-7 h-7 animate-spin text-white" />
        <span className="text-xs font-mono">Загружаем профиль исполнителя...</span>
      </div>
    );
  }

  if (!activeArtistProfile) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-3 text-zinc-400">
        <p className="text-sm">Профиль исполнителя не найден</p>
        <button
          onClick={() => setActiveView('search')}
          className="px-4 py-2 rounded-xl bg-white text-black text-xs font-semibold cursor-pointer"
        >
          Вернуться в поиск
        </button>
      </div>
    );
  }

  const profile = activeArtistProfile;
  const sortedArtistTracks = useMemo(() => {
    const sorted = [...profile.tracks].sort(
      (a, b) =>
        (Number(b.playbackCount || b.playCount || 0) || 0) -
        (Number(a.playbackCount || a.playCount || 0) || 0)
    );
    return dedupTracksClient(sorted, profile.name);
  }, [profile.tracks, profile.name]);

  // Split into Albums (multi-track) and Releases (singles, or fallback to artist's individual tracks) — strictly newest first!
  const { albumsOnly, releasesOnly } = useMemo(() => {
    const albs: ArtistAlbum[] = [];
    const rels: ArtistAlbum[] = [];
    for (const item of profile.albums || []) {
      const isRel =
        item.kind === 'release' ||
        (item.kind !== 'album' && (item.trackCount <= 1 || (item.tracks?.length === 1 && item.trackCount <= 1)));
      if (isRel) rels.push({ ...item, kind: 'release' });
      else albs.push({ ...item, kind: 'album' });
    }
    if (rels.length === 0 && sortedArtistTracks.length > 0) {
      for (const tr of sortedArtistTracks.slice(0, 18)) {
        rels.push({
          id: `rel_tr_${tr.id}`,
          title: tr.title,
          artist: tr.artist,
          kind: 'release',
          coverUrl: tr.coverUrl,
          year: tr.releaseDate ? String(tr.releaseDate).slice(0, 4) : '',
          releaseDate: tr.releaseDate ? String(tr.releaseDate).slice(0, 10) : '',
          trackCount: 1,
          playbackCount: Number(tr.playbackCount) || 0,
          tracks: [tr]
        });
      }
    }
    return {
      albumsOnly: sortByNewestFirst(albs),
      releasesOnly: sortByNewestFirst(rels)
    };
  }, [profile.albums, sortedArtistTracks]);

  const albumsTotalPages = Math.max(1, Math.ceil(albumsOnly.length / PAGE_SIZE));
  const releasesTotalPages = Math.max(1, Math.ceil(releasesOnly.length / PAGE_SIZE));
  const safeAlbumsPage = Math.min(albumsPage, albumsTotalPages - 1);
  const safeReleasesPage = Math.min(releasesPage, releasesTotalPages - 1);

  const albumPages = useMemo(() => {
    const pages: ArtistAlbum[][] = [];
    for (let i = 0; i < albumsOnly.length; i += PAGE_SIZE) {
      pages.push(albumsOnly.slice(i, i + PAGE_SIZE));
    }
    return pages;
  }, [albumsOnly]);

  const releasePages = useMemo(() => {
    const pages: ArtistAlbum[][] = [];
    for (let i = 0; i < releasesOnly.length; i += PAGE_SIZE) {
      pages.push(releasesOnly.slice(i, i + PAGE_SIZE));
    }
    return pages;
  }, [releasesOnly]);

  const selectedAlbumTracks = useMemo(() => {
    if (!selectedAlbum) return [];
    const raw = selectedAlbum.tracks?.length ? selectedAlbum.tracks : resolvedAlbums[selectedAlbum.id] || [];
    return dedupTracksClient(raw, profile.name);
  }, [selectedAlbum, resolvedAlbums, profile.name]);

  const shownTracks = selectedAlbum ? selectedAlbumTracks : sortedArtistTracks;

  const handleSelectItem = async (item: ArtistAlbum, isRelease: boolean) => {
    setCatalogModal(null);
    const alreadySelected = selectedAlbum?.id === item.id;
    if (alreadySelected && !isRelease) {
      setSelectedAlbum(null);
      return;
    }

    setSelectedAlbum(item);
    scrollToTracks();

    const localTracks = item.tracks?.length ? item.tracks : resolvedAlbums[item.id] || [];
    if (localTracks.length > 0) {
      if (isRelease) {
        playTrack(localTracks[0], localTracks);
      }
      return;
    }

    if (window.norzi?.getAlbumTracks) {
      setLoadingAlbumId(item.id);
      try {
        const fetched = await window.norzi.getAlbumTracks(item.id, profile.name);
        const clean = dedupTracksClient(fetched || [], profile.name);
        setResolvedAlbums((prev) => ({ ...prev, [item.id]: clean }));
        if (clean.length > 0) {
          if (isRelease) {
            playTrack(clean[0], clean);
          }
        } else {
          setToast(isRelease ? 'Не удалось найти релиз в SoundCloud' : 'Не удалось найти треки альбома в SoundCloud');
        }
      } catch {
        setResolvedAlbums((prev) => ({ ...prev, [item.id]: [] }));
      } finally {
        setLoadingAlbumId((cur) => (cur === item.id ? null : cur));
      }
    }
  };

  const handleShuffleAll = () => {
    if (sortedArtistTracks.length === 0) return;
    const shuffled = [...sortedArtistTracks];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    playTrack(shuffled[0], shuffled);
  };

  const countTextCls = isLightTheme ? 'text-zinc-950' : 'text-white';
  const headingTextCls = isLightTheme ? 'text-zinc-950' : 'text-white';
  const subTextCls = isLightTheme ? 'text-zinc-600' : 'text-zinc-400';

  const renderCard = (item: ArtistAlbum, isRelease: boolean) => {
    const active = selectedAlbum?.id === item.id;
    const itemTracks = item.tracks?.length
      ? dedupTracksClient(item.tracks, profile.name)
      : resolvedAlbums[item.id] || [];
    const displayPlays =
      itemTracks.length > 0
        ? itemTracks.reduce((acc, t) => acc + (Number(t.playbackCount) || 0), 0)
        : Number(item.playbackCount) || 0;
    return (
      <motion.button
        key={item.id}
        whileHover={{ y: -4 }}
        whileTap={{ scale: 0.97 }}
        onClick={() => handleSelectItem(item, isRelease)}
        style={
          active
            ? {
                boxShadow: `0 12px 32px ${bloomRgba(bloomColor, 0.28)}`
              }
            : undefined
        }
        className={`group p-3 rounded-2xl mono-surface text-left transition-all cursor-pointer border ${
          active
            ? isLightTheme
              ? 'border-zinc-950 ring-1 ring-zinc-950/30'
              : 'border-white/70 bg-white/[0.12]'
            : isLightTheme
              ? 'border-black/[0.08] hover:border-black/20'
              : 'border-white/[0.07] hover:border-white/20 hover:bg-white/[0.07]'
        }`}
      >
        <div className="relative aspect-square rounded-xl overflow-hidden bg-zinc-950/80 border border-white/[0.08] mb-2.5 flex items-center justify-center">
          {item.coverUrl ? (
            <img
              src={item.coverUrl}
              alt={item.title}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <Disc3 className="w-8 h-8 text-zinc-600" />
          )}
          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
            <span className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center shadow-xl">
              <Play className="w-4 h-4 fill-current ml-0.5" />
            </span>
          </div>
        </div>
        <div className={`text-xs font-semibold truncate ${headingTextCls}`}>{item.title}</div>
        <div className={`text-[10px] font-mono mt-1 flex items-center justify-between gap-2 ${subTextCls}`}>
          <span className="truncate">
            {item.year ? `${item.year}` : ''}
            {!isRelease
              ? `${item.year ? ' · ' : ''}${item.trackCount} тр.`
              : item.year
                ? ' · Сингл'
                : 'Сингл'}
          </span>
          {displayPlays > 0 ? (
            <span className="inline-flex items-center gap-1 shrink-0 opacity-85">
              <Headphones className="w-3 h-3" />
              {formatPlays(displayPlays)}
            </span>
          ) : null}
        </div>
      </motion.button>
    );
  };

  const hasAlbums = albumsOnly.length > 0;
  const hasReleases = releasesOnly.length > 0;

  const modalItems = catalogModal === 'albums' ? albumsOnly : catalogModal === 'releases' ? releasesOnly : [];
  const filteredModalItems = useMemo(() => {
    const q = catalogQuery.trim().toLowerCase();
    if (!q) return modalItems;
    return modalItems.filter(
      (it) =>
        it.title.toLowerCase().includes(q) ||
        (it.year && it.year.toLowerCase().includes(q)) ||
        (it.artist && it.artist.toLowerCase().includes(q))
    );
  }, [modalItems, catalogQuery]);

  const followed = settings.followedArtists || [];
  const isFollowed = followed.some((a) => a.name.toLowerCase() === profile.name.toLowerCase());

  const hasRealBanner = Boolean(
    profile.bannerUrl && profile.bannerUrl !== profile.avatarUrl && !bannerLoadFailed
  );

  return (
    <div className="h-full overflow-y-auto pb-10">
      {/* ==================== FULL-BLEED TOP ARTIST HERO (FADING SEAMLESSLY INTO ANY THEME + 3D AVATAR ON RIGHT) ==================== */}
      <motion.section
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full min-h-[340px] sm:min-h-[395px] lg:min-h-[435px] flex flex-col justify-between overflow-visible shrink-0"
      >
        {/* Optional Ambient Theme/Cover Bloom behind the full-bleed banner (off on Minimal / Spotify / SC / YM) */}
        {showArtistBloom && (
          <div
            aria-hidden="true"
            className="absolute inset-x-0 -top-6 h-[112%] pointer-events-none blur-3xl opacity-55"
            style={{
              background: `radial-gradient(ellipse 52% 72% at 24% 48%, ${bloomRgba(bloomColor, isLightTheme ? 0.22 : 0.42)} 0%, transparent 72%), radial-gradient(ellipse 56% 78% at 78% 42%, ${bloomRgba(bannerBloomColor, isLightTheme ? 0.18 : 0.38)} 0%, transparent 74%)`
            }}
          />
        )}

        {/* Full-Bleed Edge-to-Edge Banner Layer with Smooth Bottom Alpha Dissolve into Page Background */}
        <div
          aria-hidden="true"
          className="absolute inset-0 overflow-hidden pointer-events-none select-none"
          style={{
            WebkitMaskImage:
              'linear-gradient(180deg, rgba(0,0,0,1) 0%, rgba(0,0,0,1) 52%, rgba(0,0,0,0.68) 74%, rgba(0,0,0,0.22) 90%, rgba(0,0,0,0) 100%)',
            maskImage:
              'linear-gradient(180deg, rgba(0,0,0,1) 0%, rgba(0,0,0,1) 52%, rgba(0,0,0,0.68) 74%, rgba(0,0,0,0.22) 90%, rgba(0,0,0,0) 100%)'
          }}
        >
          {hasRealBanner ? (
            <img
              src={profile.bannerUrl!}
              alt={profile.name}
              onError={() => setBannerLoadFailed(true)}
              className="w-full h-full object-cover object-center scale-[1.01]"
            />
          ) : profile.avatarUrl ? (
            <img
              src={profile.avatarUrl}
              alt=""
              className="w-full h-full object-cover object-center scale-[1.06] opacity-85"
            />
          ) : (
            <div
              className={`w-full h-full ${isLightTheme ? 'bg-zinc-200/70' : 'bg-zinc-900/75'}`}
            />
          )}

          {/* Theme-aware directional readability scrim so title & controls always stay razor sharp */}
          <div
            data-keep-gradient="true"
            className="absolute inset-0"
            style={{
              background: isLightTheme
                ? 'linear-gradient(180deg, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0.24) 44%, rgba(255,255,255,0.88) 84%, rgba(255,255,255,0.96) 100%), linear-gradient(90deg, rgba(255,255,255,0.58) 0%, rgba(255,255,255,0.16) 52%, rgba(255,255,255,0.06) 100%)'
                : 'linear-gradient(180deg, rgba(0,0,0,0.34) 0%, rgba(0,0,0,0.18) 38%, rgba(0,0,0,0.72) 78%, rgba(0,0,0,0.92) 100%), linear-gradient(90deg, rgba(0,0,0,0.72) 0%, rgba(0,0,0,0.28) 52%, rgba(0,0,0,0.12) 100%)'
            }}
          />
        </div>

        {/* Hero Top Row: Back Button & Compact Stats */}
        <div className="relative z-10 flex items-center justify-between gap-3 pt-5 sidebar-safe-pad-x">
          <button
            type="button"
            onClick={() => setActiveView('search')}
            className={`h-9 inline-flex items-center gap-2 px-3.5 rounded-full backdrop-blur-xl border text-xs font-semibold transition-colors cursor-pointer ${
              isLightTheme
                ? 'bg-white/75 hover:bg-white/95 border-black/[0.12] text-zinc-900 shadow-sm'
                : 'bg-black/45 hover:bg-black/65 border-white/[0.15] text-zinc-100 hover:text-white'
            }`}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Назад</span>
          </button>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full backdrop-blur-md border text-xs font-medium ${
                isLightTheme
                  ? 'bg-white/75 border-black/[0.10] text-zinc-900'
                  : 'bg-black/45 border-white/[0.15] text-white/95'
              }`}
            >
              <Music2 className={`w-3.5 h-3.5 ${isLightTheme ? 'text-zinc-700' : 'text-white/80'}`} />
              <span>{sortedArtistTracks.length} треков</span>
            </span>
            {hasAlbums && (
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full backdrop-blur-md border text-xs font-medium ${
                  isLightTheme
                    ? 'bg-white/75 border-black/[0.10] text-zinc-900'
                    : 'bg-black/45 border-white/[0.15] text-white/95'
                }`}
              >
                <Disc3 className={`w-3.5 h-3.5 ${isLightTheme ? 'text-zinc-700' : 'text-white/80'}`} />
                <span>{albumsOnly.length} альб.</span>
              </span>
            )}
          </div>
        </div>

        {/* Hero Bottom Row: Big Bold Name + Followers + Norzify Controls (LEFT) & Interactive 3D Avatar (RIGHT) */}
        <div className="relative z-10 mt-auto pt-14 sm:pt-20 pb-7 sidebar-safe-pad-x flex flex-col md:flex-row md:items-end justify-between gap-6">
          {/* LEFT: Artist Name, Listeners, Bio & Action Controls */}
          <div className={`min-w-0 flex-1 space-y-3 ${isLightTheme ? '' : 'keep-white'}`}>
            <div className="flex items-end gap-2.5 min-w-0">
              <h1
                style={{ fontFamily: "'Druk Wide Bold', sans-serif" }}
                className={`text-3xl sm:text-5xl lg:text-[54px] font-bold tracking-tight leading-[1.04] line-clamp-2 break-words min-w-0 ${
                  isLightTheme ? 'text-zinc-950' : 'text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.48)]'
                }`}
              >
                {profile.name}
              </h1>
              {profile.verified && (
                <span className="shrink-0 pb-1.5">
                  <VerifiedBadge size={25} />
                </span>
              )}
            </div>

            <div className="space-y-1.5">
              <div
                className={`text-xs sm:text-sm font-semibold flex items-center gap-1.5 ${
                  isLightTheme ? 'text-zinc-800' : 'text-white/85'
                }`}
              >
                <Users className={`w-3.5 h-3.5 shrink-0 ${isLightTheme ? 'text-zinc-700' : 'text-white/75'}`} />
                <span className="truncate">{formatFollowers(profile.followers)}</span>
              </div>
              {profile.bio && (
                <p
                  className={`text-xs leading-relaxed line-clamp-2 max-w-xl ${
                    isLightTheme ? 'text-zinc-700' : 'text-white/75'
                  }`}
                >
                  {profile.bio}
                </p>
              )}
            </div>

            {/* Action Buttons Row (Norzify style adapted cleanly for ALL themes) */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1.5">
              {sortedArtistTracks.length > 0 && (
                <>
                  <motion.button
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.96 }}
                    onClick={() => playTrack(sortedArtistTracks[0], sortedArtistTracks)}
                    style={
                      isLightTheme
                        ? {
                            backgroundColor: '#111113',
                            color: '#ffffff',
                            ...(showArtistBloom
                              ? { boxShadow: `0 10px 28px ${bloomRgba(bloomColor, 0.24)}` }
                              : {})
                          }
                        : showArtistBloom
                          ? { boxShadow: `0 10px 30px ${bloomRgba(bloomColor, 0.36)}` }
                          : undefined
                    }
                    className={`h-11 px-6 rounded-full font-bold text-xs flex items-center gap-2 cursor-pointer transition-colors shadow-lg ${
                      isLightTheme
                        ? 'hover:opacity-90'
                        : 'bg-white text-black hover:bg-zinc-200'
                    }`}
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Слушать</span>
                  </motion.button>

                  <motion.button
                    whileHover={{ scale: 1.04 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={handleShuffleAll}
                    className={`h-11 px-4 rounded-full font-semibold text-xs flex items-center gap-2 border backdrop-blur-md cursor-pointer transition-colors ${
                      isLightTheme
                        ? 'bg-white/80 hover:bg-white border-black/[0.14] text-zinc-900 shadow-sm'
                        : 'bg-white/[0.09] hover:bg-white/[0.16] border-white/[0.18] text-white'
                    }`}
                    title="Перемешать треки исполнителя"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>Вперемешку</span>
                  </motion.button>
                </>
              )}

              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => {
                  if (!user) {
                    openAuthModal('login');
                    setToast('Войдите в аккаунт, чтобы подписываться на исполнителей');
                    return;
                  }
                  const next = isFollowed
                    ? followed.filter((a) => a.name.toLowerCase() !== profile.name.toLowerCase())
                    : [
                        {
                          name: profile.name,
                          avatarUrl: profile.avatarUrl || null,
                          followedAt: Date.now()
                        },
                        ...followed
                      ];
                  updateSettings({ followedArtists: next });
                  setToast(
                    isFollowed ? `Вы отписались от ${profile.name}` : `Вы подписались на ${profile.name}`
                  );
                }}
                className={`h-11 px-5 rounded-full font-semibold text-xs flex items-center gap-2 transition-colors border backdrop-blur-md cursor-pointer ${
                  isLightTheme
                    ? isFollowed
                      ? 'bg-zinc-900/12 border-zinc-900/30 text-zinc-950 hover:bg-zinc-900/18'
                      : 'bg-white/80 hover:bg-white border-black/[0.14] text-zinc-900 shadow-sm'
                    : isFollowed
                      ? 'bg-white/20 border-white/35 text-white hover:bg-white/28'
                      : 'bg-white/[0.09] hover:bg-white/[0.16] border-white/[0.18] text-white'
                }`}
              >
                {isFollowed ? <Check className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
                <span>{isFollowed ? 'Вы подписаны' : 'Подписаться'}</span>
              </motion.button>

              <motion.button
                type="button"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.94 }}
                onClick={() => {
                  navigator.clipboard?.writeText(profile.name).catch(() => {});
                  setToast(`Скопировано: ${profile.name}`);
                }}
                title="Скопировать имя исполнителя"
                className={`w-11 h-11 rounded-full border backdrop-blur-md flex items-center justify-center transition-colors cursor-pointer ${
                  isLightTheme
                    ? 'bg-white/80 hover:bg-white border-black/[0.14] text-zinc-800 shadow-sm'
                    : 'bg-white/[0.09] hover:bg-white/[0.16] border-white/[0.18] text-white/90 hover:text-white'
                }`}
              >
                <Copy className="w-4 h-4" />
              </motion.button>
            </div>
          </div>

          {/* RIGHT: Interactive 3D Artist Avatar Card (click to open Cosmic 3D Card Modal) */}
          <div className="shrink-0 flex items-end justify-start md:justify-end">
            <button
              type="button"
              onClick={() => setCosmicCardOpen(true)}
              onMouseMove={(e) => {
                if (!allowCardTilt) return;
                const r = e.currentTarget.getBoundingClientRect();
                const px = (e.clientX - r.left) / r.width;
                const py = (e.clientY - r.top) / r.height;
                setCardTilt({
                  rx: (0.5 - py) * 14,
                  ry: (px - 0.5) * 16,
                  gx: Math.round(px * 100),
                  gy: Math.round(py * 100),
                  active: true
                });
              }}
              onMouseLeave={() => setCardTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false })}
              style={{
                transform: allowCardTilt
                  ? `perspective(900px) rotateX(${cardTilt.rx}deg) rotateY(${cardTilt.ry}deg) scale(${cardTilt.active ? 1.03 : 1})`
                  : undefined,
                transition: cardTilt.active
                  ? 'transform 0.12s ease-out, box-shadow 0.2s ease-out'
                  : 'transform 0.45s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.35s ease-out',
                boxShadow: showArtistBloom
                  ? cardTilt.active
                    ? `0 22px 48px rgba(0,0,0,0.58), 0 0 36px ${bloomRgba(bloomColor, 0.44)}`
                    : `0 16px 38px rgba(0,0,0,0.48), 0 0 24px ${bloomRgba(bloomColor, 0.24)}`
                  : isLightTheme
                    ? '0 16px 38px rgba(0,0,0,0.16)'
                    : '0 18px 42px rgba(0,0,0,0.55)'
              }}
              title="Нажмите, чтобы открыть карточку исполнителя"
              className={`group relative w-[136px] h-[136px] sm:w-[164px] sm:h-[164px] lg:w-[184px] lg:h-[184px] rounded-[26px] overflow-hidden border bg-zinc-950 cursor-pointer will-change-transform ${
                isLightTheme ? 'border-black/[0.14]' : 'border-white/[0.18]'
              }`}
            >
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.name}
                  className="w-full h-full object-cover object-center select-none transition-transform duration-500 group-hover:scale-[1.06]"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-zinc-900">
                  <Music2 className="w-12 h-12 text-zinc-600" />
                </div>
              )}

              {showArtistBloom && (
                <>
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 pointer-events-none transition-opacity duration-200"
                    style={{
                      opacity: cardTilt.active ? 1 : 0,
                      background: `radial-gradient(200px circle at ${cardTilt.gx}% ${cardTilt.gy}%, ${bloomRgba(bloomColor, 0.30)} 0%, transparent 65%)`
                    }}
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 rounded-[26px] pointer-events-none transition-opacity duration-200"
                    style={{
                      opacity: cardTilt.active ? 1 : 0.45,
                      padding: '1.5px',
                      background: `radial-gradient(190px circle at ${cardTilt.gx}% ${cardTilt.gy}%, ${bloomRgba(bloomColor, 0.95)}, ${bloomRgba(bloomColor, 0.25)} 55%, rgba(255,255,255,0.10) 100%)`,
                      WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
                      WebkitMaskComposite: 'xor',
                      maskComposite: 'exclude'
                    }}
                  />
                </>
              )}
            </button>
          </div>
        </div>
      </motion.section>

      <div className="space-y-8 sidebar-safe-pad-x pt-4">

      {/* ==================== ALBUMS (LEFT, HIDDEN IF EMPTY) & RELEASES (RIGHT) — 3 PER PAGE ==================== */}
      {(hasAlbums || hasReleases) && (
        <section className={`grid grid-cols-1 ${hasAlbums && hasReleases ? 'xl:grid-cols-2' : ''} gap-6 items-start`}>
          {/* Albums Section — completely hidden if artist has 0 albums */}
          {hasAlbums && (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-baseline gap-3 min-w-0">
                  {albumsOnly.length > PAGE_SIZE ? (
                    <button
                      type="button"
                      onClick={() => {
                        setCatalogQuery('');
                        setCatalogModal('albums');
                      }}
                      className={`group inline-flex items-baseline gap-2.5 text-left cursor-pointer ${headingTextCls}`}
                      title="Открыть все альбомы"
                    >
                      <h2 className="text-2xl sm:text-3xl font-druk tracking-tight group-hover:opacity-80 transition-opacity">
                        Альбомы
                      </h2>
                      <span
                        style={{ fontFamily: "'Druk Wide Bold', sans-serif" }}
                        className={`text-lg sm:text-xl font-bold leading-none ${countTextCls}`}
                      >
                        {albumsOnly.length}
                      </span>
                    </button>
                  ) : (
                    <div className={`inline-flex items-baseline gap-2.5 ${headingTextCls}`}>
                      <h2 className="text-2xl sm:text-3xl font-druk tracking-tight">Альбомы</h2>
                      <span
                        style={{ fontFamily: "'Druk Wide Bold', sans-serif" }}
                        className={`text-lg sm:text-xl font-bold leading-none ${countTextCls}`}
                      >
                        {albumsOnly.length}
                      </span>
                    </div>
                  )}
                </div>

                {albumsOnly.length > PAGE_SIZE && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={safeAlbumsPage === 0}
                      onClick={() => setAlbumsPage((p) => Math.max(0, p - 1))}
                      className={`w-8 h-8 rounded-xl border flex items-center justify-center transition-all cursor-pointer disabled:opacity-30 disabled:cursor-default ${
                        isLightTheme
                          ? 'bg-black/[0.05] hover:bg-black/[0.12] border-black/[0.10] text-zinc-900'
                          : 'bg-white/[0.06] hover:bg-white/[0.14] border-white/[0.10] text-white'
                      }`}
                      title="Назад"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={safeAlbumsPage >= albumsTotalPages - 1}
                      onClick={() => setAlbumsPage((p) => Math.min(albumsTotalPages - 1, p + 1))}
                      className={`w-8 h-8 rounded-xl border flex items-center justify-center transition-all cursor-pointer disabled:opacity-30 disabled:cursor-default ${
                        isLightTheme
                          ? 'bg-black/[0.05] hover:bg-black/[0.12] border-black/[0.10] text-zinc-900'
                          : 'bg-white/[0.06] hover:bg-white/[0.14] border-white/[0.10] text-white'
                      }`}
                      title="Дальше"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              <div className="overflow-hidden -mx-1 px-1 py-1">
                <motion.div
                  className="flex"
                  animate={{ x: `-${safeAlbumsPage * 100}%` }}
                  transition={{ type: 'spring', stiffness: 250, damping: 28, mass: 0.9 }}
                >
                  {albumPages.map((pageItems, pIdx) => (
                    <div key={`alb-page-${pIdx}`} className="w-full shrink-0 grid grid-cols-3 gap-3.5 px-0.5">
                      {pageItems.map((alb) => renderCard(alb, false))}
                    </div>
                  ))}
                </motion.div>
              </div>
            </div>
          )}

          {/* Releases Section */}
          {hasReleases && (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-baseline gap-3 min-w-0">
                  {releasesOnly.length > PAGE_SIZE ? (
                    <button
                      type="button"
                      onClick={() => {
                        setCatalogQuery('');
                        setCatalogModal('releases');
                      }}
                      className={`group inline-flex items-baseline gap-2.5 text-left cursor-pointer ${headingTextCls}`}
                      title="Открыть все релизы"
                    >
                      <h2 className="text-2xl sm:text-3xl font-druk tracking-tight group-hover:opacity-80 transition-opacity">
                        Релизы
                      </h2>
                      <span
                        style={{ fontFamily: "'Druk Wide Bold', sans-serif" }}
                        className={`text-lg sm:text-xl font-bold leading-none ${countTextCls}`}
                      >
                        {releasesOnly.length}
                      </span>
                    </button>
                  ) : (
                    <div className={`inline-flex items-baseline gap-2.5 ${headingTextCls}`}>
                      <h2 className="text-2xl sm:text-3xl font-druk tracking-tight">Релизы</h2>
                      <span
                        style={{ fontFamily: "'Druk Wide Bold', sans-serif" }}
                        className={`text-lg sm:text-xl font-bold leading-none ${countTextCls}`}
                      >
                        {releasesOnly.length}
                      </span>
                    </div>
                  )}
                </div>

                {releasesOnly.length > PAGE_SIZE && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={safeReleasesPage === 0}
                      onClick={() => setReleasesPage((p) => Math.max(0, p - 1))}
                      className={`w-8 h-8 rounded-xl border flex items-center justify-center transition-all cursor-pointer disabled:opacity-30 disabled:cursor-default ${
                        isLightTheme
                          ? 'bg-black/[0.05] hover:bg-black/[0.12] border-black/[0.10] text-zinc-900'
                          : 'bg-white/[0.06] hover:bg-white/[0.14] border-white/[0.10] text-white'
                      }`}
                      title="Назад"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={safeReleasesPage >= releasesTotalPages - 1}
                      onClick={() => setReleasesPage((p) => Math.min(releasesTotalPages - 1, p + 1))}
                      className={`w-8 h-8 rounded-xl border flex items-center justify-center transition-all cursor-pointer disabled:opacity-30 disabled:cursor-default ${
                        isLightTheme
                          ? 'bg-black/[0.05] hover:bg-black/[0.12] border-black/[0.10] text-zinc-900'
                          : 'bg-white/[0.06] hover:bg-white/[0.14] border-white/[0.10] text-white'
                      }`}
                      title="Дальше"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              <div className="overflow-hidden -mx-1 px-1 py-1">
                <motion.div
                  className="flex"
                  animate={{ x: `-${safeReleasesPage * 100}%` }}
                  transition={{ type: 'spring', stiffness: 250, damping: 28, mass: 0.9 }}
                >
                  {releasePages.map((pageItems, pIdx) => (
                    <div key={`rel-page-${pIdx}`} className="w-full shrink-0 grid grid-cols-3 gap-3.5 px-0.5">
                      {pageItems.map((rel) => renderCard(rel, true))}
                    </div>
                  ))}
                </motion.div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ==================== POPULAR TRACKS / SELECTED ALBUM OR RELEASE ==================== */}
      <section ref={tracksSectionRef} className="flex flex-col pb-10 scroll-mt-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3.5">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className={`text-2xl sm:text-3xl font-druk tracking-tight ${headingTextCls}`}>
              {selectedAlbum
                ? `${selectedAlbum.kind === 'release' ? 'Релиз' : 'Альбом'}: ${selectedAlbum.title}`
                : 'Популярные треки'}
            </h2>
            {selectedAlbum && (
              <button
                onClick={() => setSelectedAlbum(null)}
                className={`text-xs underline cursor-pointer ${subTextCls} hover:opacity-100`}
              >
                Показать все треки
              </button>
            )}
          </div>
          {selectedAlbum && selectedAlbumTracks.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => playTrack(selectedAlbumTracks[0], selectedAlbumTracks)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  isLightTheme ? 'bg-zinc-950 text-white' : 'bg-white text-black'
                }`}
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                {selectedAlbum.kind === 'release' ? 'Слушать релиз' : 'Слушать альбом'}
              </button>
              <button
                disabled={savingAlbumPl}
                onClick={async () => {
                  if (!window.norzi || !selectedAlbumTracks.length) return;
                  setSavingAlbumPl(true);
                  try {
                    const lastTrackCover =
                      [...selectedAlbumTracks].reverse().find((t) => Boolean(t.coverUrl))?.coverUrl ||
                      selectedAlbum.coverUrl ||
                      null;
                    const created = await window.norzi.createPlaylist(
                      selectedAlbum.title,
                      `Альбом · ${profile.name}`,
                      lastTrackCover,
                      user?.id || 'guest'
                    );
                    if (created) {
                      for (const t of selectedAlbumTracks) {
                        await window.norzi.addTrackToPlaylist(created.id, t);
                      }
                      await refreshLibrary();
                      if (user) {
                        upsertCloudPlaylist({
                          id: created.id,
                          name: created.name,
                          description: created.description,
                          coverUrl: lastTrackCover || created.coverUrl,
                          tracks: selectedAlbumTracks
                        }).catch(() => {});
                      }
                      setToast(`Создан плейлист «${selectedAlbum.title}» (${selectedAlbumTracks.length} треков)`);
                    }
                  } finally {
                    setSavingAlbumPl(false);
                  }
                }}
                className={`px-3.5 py-1.5 rounded-full border disabled:opacity-40 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isLightTheme
                    ? 'bg-black/[0.06] hover:bg-black/[0.12] border-black/[0.12] text-zinc-900'
                    : 'bg-white/[0.08] hover:bg-white/[0.15] border-white/[0.12] text-white'
                }`}
              >
                <FolderPlus className="w-3.5 h-3.5" />
                Создать как плейлист
              </button>
            </div>
          )}
        </div>

        {selectedAlbum && loadingAlbumId === selectedAlbum.id ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3 text-zinc-400">
            <Loader2 className="w-6 h-6 animate-spin text-white" />
            <span className="text-xs font-mono">Ищем треки в SoundCloud...</span>
          </div>
        ) : (
          <TrackList
            tracks={shownTracks}
            allowDelete={false}
            disableInternalScroll
            emptyText="У этого исполнителя не найдено доступных треков"
          />
        )}
      </section>

      {/* ==================== ALL ALBUMS / ALL RELEASES MODAL WITH SEARCH & BLOOM ==================== */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {catalogModal && (
              <motion.div
                key="artist-catalog-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, transition: { duration: 0.2 } }}
                exit={{ opacity: 0, transition: { duration: 0.16 } }}
                onClick={() => setCatalogModal(null)}
                className="fixed inset-0 z-[135] bg-black/68 backdrop-blur-md flex items-center justify-center p-4 sm:p-6"
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.94, y: 16 }}
                  animate={{
                    opacity: 1,
                    scale: 1,
                    y: 0,
                    transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] }
                  }}
                  exit={{
                    opacity: 0,
                    scale: 0.95,
                    y: 12,
                    transition: { duration: 0.16, ease: [0.4, 0, 1, 1] }
                  }}
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    willChange: 'transform, opacity',
                    boxShadow: isLightTheme
                      ? `0 28px 80px rgba(0,0,0,0.18), 0 0 54px ${bloomRgba(bloomColor, 0.24)}`
                      : `0 32px 90px rgba(0,0,0,0.88), 0 0 56px ${bloomRgba(bloomColor, 0.28)}`
                  }}
                  className={`relative w-full max-w-4xl max-h-[82vh] rounded-[30px] backdrop-blur-2xl overflow-hidden flex flex-col ${
                    isLightTheme ? 'bg-white/94 text-zinc-950' : 'bg-[#0a0a0f]/94 text-white'
                  }`}
                >
                  {/* Ambient Bloom inside modal */}
                  <div
                    aria-hidden="true"
                    style={{
                      background: `radial-gradient(circle at 86% 6%, ${bloomRgba(bloomColor, isLightTheme ? 0.22 : 0.32)} 0%, transparent 58%), radial-gradient(circle at 12% 94%, ${bloomRgba(bloomColor, isLightTheme ? 0.14 : 0.20)} 0%, transparent 55%)`
                    }}
                    className="pointer-events-none absolute inset-0"
                  />

                  {/* Modal Header */}
                  <div
                    className={`relative z-10 px-6 py-5 flex flex-wrap items-center justify-between gap-4 border-b ${
                      isLightTheme ? 'border-black/[0.08]' : 'border-white/[0.08]'
                    }`}
                  >
                    <div className="flex items-baseline gap-3 min-w-0">
                      <h3 className={`text-2xl font-druk tracking-tight ${headingTextCls}`}>
                        {catalogModal === 'albums' ? 'Альбомы' : 'Релизы'}
                      </h3>
                      <span
                        style={{ fontFamily: "'Druk Wide Bold', sans-serif" }}
                        className={`text-lg font-bold leading-none ${countTextCls}`}
                      >
                        {modalItems.length}
                      </span>
                      <span className={`text-xs truncate hidden sm:inline ${subTextCls}`}>
                        · {profile.name}
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5 flex-1 sm:flex-initial justify-end">
                      <div className="relative flex-1 sm:w-64">
                        <Search className={`w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 ${subTextCls}`} />
                        <input
                          autoFocus
                          value={catalogQuery}
                          onChange={(e) => setCatalogQuery(e.target.value)}
                          placeholder={
                            catalogModal === 'albums' ? 'Поиск альбомов...' : 'Поиск релизов...'
                          }
                          className={`w-full h-9 pl-9 pr-8 rounded-xl text-xs focus:outline-none transition-colors border ${
                            isLightTheme
                              ? 'bg-black/[0.05] border-black/[0.10] focus:border-black/30 text-zinc-950 placeholder:text-zinc-500'
                              : 'bg-white/[0.06] border-white/[0.10] focus:border-white/30 text-white placeholder:text-zinc-500'
                          }`}
                        />
                        {catalogQuery && (
                          <button
                            type="button"
                            onClick={() => setCatalogQuery('')}
                            className={`absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-md cursor-pointer ${subTextCls} hover:opacity-100`}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setCatalogModal(null)}
                        className={`p-2 rounded-xl transition-colors cursor-pointer ${
                          isLightTheme
                            ? 'bg-black/[0.05] hover:bg-black/[0.12] text-zinc-700'
                            : 'bg-white/[0.06] hover:bg-white/[0.14] text-zinc-300 hover:text-white'
                        }`}
                        aria-label="Закрыть"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Modal Grid Body */}
                  <div className="relative z-10 flex-1 overflow-y-auto p-6">
                    {filteredModalItems.length === 0 ? (
                      <div className={`py-16 text-center text-xs ${subTextCls}`}>
                        Ничего не найдено по запросу «{catalogQuery}»
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                        {filteredModalItems.map((it) => renderCard(it, catalogModal === 'releases'))}
                      </div>
                    )}
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      </div>

      {/* ==================== COSMIC 3D ARTIST CARD SHOWCASE MODAL ==================== */}
      <ArtistCosmicCardModal
        open={cosmicCardOpen}
        onClose={() => setCosmicCardOpen(false)}
        name={profile.name}
        avatarUrl={profile.avatarUrl || null}
        followers={profile.followers}
        verified={profile.verified}
        bloomColor={bloomColor}
        bannerBloomColor={bannerBloomColor}
        showBloom={showArtistBloom}
        onCopyName={() => {
          navigator.clipboard?.writeText(profile.name).catch(() => {});
          setToast(`Скопировано: ${profile.name}`);
        }}
      />
    </div>
  );
};
