import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Play, Pause, Check, Lock, X, Music2, ArrowUpRight, ArrowLeft, GitCompare, Search } from 'lucide-react';
import { ArtistProfile, Track } from '../types';
import {
  ArtistExplorationState,
  getCloudArtistExploration,
  normalizeExplorationArtistKey,
  normalizeExplorationTrackKey,
  saveCloudArtistExploration
} from '../services/cloudService';
import { TiltCard3D } from './TiltCard3D';
import { decodeProfileFrames, getAvatarFramePng } from './ProfileFrames';
import { getNickGradientStyle } from './NickGradients';
import { usePlayerStore } from '../store/usePlayerStore';

export interface ConstellationArtist {
  artist: string;
  plays: number;
  coverUrl: string | null;
}

export interface TasteMapTargetUser {
  id: string;
  displayName: string;
  username: string;
  avatarUrl: string | null;
  badge?: string | null;
  accentColor?: string | null;
}

interface TasteConstellation3DProps {
  artists: ConstellationArtist[];
  myArtists?: ConstellationArtist[];
  accentColor: string;
  onSelectArtist: (artist: string) => void;
  onOpenSelfProfile?: () => void;
  fullScreen?: boolean;
  targetUser?: TasteMapTargetUser | null;
  targetPlayedTracks?: Array<{ id: string; title: string; artist: string; playCount: number; coverUrl: string | null }>;
  targetLikedTracks?: Track[];
  onBack?: () => void;
}

interface StarNode {
  index: number;
  isSelf?: boolean;
  artist: string;
  artistKey: string;
  plays: number;
  sharePct: number;
  coverUrl: string | null;
  x: number;
  y: number;
  z: number;
  baseRadius: number;
  tier: 'core' | 'mid' | 'outer';
  phase: number;
}

interface BgStar {
  x: number;
  y: number;
  z: number;
  size: number;
  phase: number;
  speed: number;
  color: string;
}

interface ArtistCatalogEntry {
  loading: boolean;
  hasRemoteCatalog: boolean;
  tracks: Track[];
  avatarUrl: string | null;
  followers: number;
}

// Module-level cache so hovering/clicking artists feels instant across visits
const artistCatalogCache = new Map<
  string,
  { hasRemoteCatalog: boolean; tracks: Track[]; avatarUrl: string | null; followers: number }
>();

function hexOrRgbToRgba(color: string, alpha: number): string {
  const a = Math.max(0, Math.min(1, alpha));
  const c = (color || '#ffffff').trim();
  const rgb = c.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgb) return `rgba(${rgb[1]}, ${rgb[2]}, ${rgb[3]}, ${a})`;
  const hex = c.replace('#', '');
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }
  return `rgba(255, 255, 255, ${a})`;
}

function formatDuration(sec: number): string {
  if (!sec || !isFinite(sec)) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function loadLocalExploration(uid: string): ArtistExplorationState {
  try {
    const raw = localStorage.getItem(`norzify_artist_exploration_${uid}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        tracksByArtist: parsed?.tracksByArtist && typeof parsed.tracksByArtist === 'object' ? parsed.tracksByArtist : {},
        completedArtists: Array.isArray(parsed?.completedArtists) ? parsed.completedArtists : [],
        updatedAt: Number(parsed?.updatedAt) || 0
      };
    }
  } catch {
    // ignore
  }
  return { tracksByArtist: {}, completedArtists: [], updatedAt: 0 };
}

function saveLocalExploration(uid: string, state: ArtistExplorationState): void {
  try {
    localStorage.setItem(`norzify_artist_exploration_${uid}`, JSON.stringify(state));
  } catch {
    // ignore
  }
}

function mergeExplorationStates(a: ArtistExplorationState, b: ArtistExplorationState): ArtistExplorationState {
  const tracksByArtist: Record<string, string[]> = {};
  for (const src of [a.tracksByArtist || {}, b.tracksByArtist || {}]) {
    for (const [k, v] of Object.entries(src)) {
      if (!Array.isArray(v)) continue;
      const prev = tracksByArtist[k] || [];
      tracksByArtist[k] = Array.from(new Set([...prev, ...v])).slice(0, 200);
    }
  }
  const completedArtists = Array.from(new Set([...(a.completedArtists || []), ...(b.completedArtists || [])])).filter(
    Boolean
  );
  return {
    tracksByArtist,
    completedArtists,
    updatedAt: Math.max(a.updatedAt || 0, b.updatedAt || 0, Date.now())
  };
}

export const TasteConstellation3D: React.FC<TasteConstellation3DProps> = ({
  artists,
  myArtists = [],
  accentColor,
  onSelectArtist,
  onOpenSelfProfile,
  fullScreen = false,
  targetUser = null,
  targetPlayedTracks,
  targetLikedTracks,
  onBack
}) => {
  const { user, stats, recentTracks, currentTrack, isPlaying, playTrack, togglePlay, setActiveView, setToast } =
    usePlayerStore();
  const isViewingOther = Boolean(targetUser && targetUser.id !== user?.id);
  const effectiveUserId = targetUser?.id || user?.id || 'guest';
  const effectiveDisplayName = targetUser?.displayName || user?.displayName || user?.username || 'Мой профиль';
  const effectiveAvatarUrl = targetUser ? targetUser.avatarUrl : user?.avatarUrl || null;
  const effectiveBadge = targetUser ? targetUser.badge : user?.badge;
  const uidKey = effectiveUserId;

  const { avatarFrame: selfAvatarFrame, nickGradient: targetNickGradient } = useMemo(
    () => decodeProfileFrames(effectiveBadge),
    [effectiveBadge]
  );
  const selfFramePng = useMemo(() => getAvatarFramePng(selfAvatarFrame), [selfAvatarFrame]);
  const selfFrameImgRef = useRef<HTMLImageElement | null>(null);
  const onOpenSelfRef = useRef(onOpenSelfProfile);
  onOpenSelfRef.current = onOpenSelfProfile;

  // Preload center user's equipped avatar frame PNG for 60fps Canvas drawing on the center node
  useEffect(() => {
    selfFrameImgRef.current = null;
    if (!selfFramePng) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      selfFrameImgRef.current = img;
    };
    img.src = selfFramePng;
  }, [selfFramePng]);

  const sectionRef = useRef<HTMLElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [selectedIdx, setSelectedIdx] = useState<number>(-1);
  const [cursorOnStar, setCursorOnStar] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const notifiedAlmostRef = useRef<Set<string>>(new Set());

  const myArtistKeysSet = useMemo(() => {
    const s = new Set<string>();
    const list = myArtists.length > 0 ? myArtists : stats.topArtists || [];
    for (const a of list) {
      const k = normalizeExplorationArtistKey(a.artist);
      if (k) s.add(k);
    }
    return s;
  }, [myArtists, stats.topArtists]);

  const compareModeRef = useRef(compareMode);
  compareModeRef.current = compareMode;
  const myArtistKeysRef = useRef(myArtistKeysSet);
  myArtistKeysRef.current = myArtistKeysSet;

  const sharedArtistsCount = useMemo(() => {
    if (!isViewingOther) return 0;
    let c = 0;
    for (const a of artists) {
      const k = normalizeExplorationArtistKey(a.artist);
      if (k && myArtistKeysSet.has(k)) c++;
    }
    return c;
  }, [isViewingOther, artists, myArtistKeysSet]);

  const [resolvedAvatars, setResolvedAvatars] = useState<Record<string, string | null>>({});
  const [catalogMap, setCatalogMap] = useState<Record<string, ArtistCatalogEntry>>({});
  const [exploration, setExploration] = useState<ArtistExplorationState>(() => loadLocalExploration(uidKey));
  const [knownListenedKeys, setKnownListenedKeys] = useState<Set<string>>(() => new Set());
  const [knownTracksByArtist, setKnownTracksByArtist] = useState<Record<string, Track[]>>({});
  const coverBloomColor = usePlayerStore((s) => s.coverBloomColor);
  const [mapQuery, setMapQuery] = useState('');
  const [mapSearchOpen, setMapSearchOpen] = useState(false);
  const [searchParallax, setSearchParallax] = useState({ x: 0, y: 0 });
  const trackBloom = coverBloomColor || accentColor;

  const imgCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const accentRef = useRef(accentColor);
  accentRef.current = accentColor;

  // Panel & left-shift ONLY activate when an artist is selected (via 3s hover hold or click)
  const activeIdx = selectedIdx;
  const activeIdxRef = useRef(activeIdx);
  const selectedIdxRef = useRef(selectedIdx);
  activeIdxRef.current = activeIdx;
  selectedIdxRef.current = selectedIdx;

  // Camera state (kept in refs for 60fps zero-rerender loop)
  const rotRef = useRef({ rx: 0.22, ry: 0.4, vx: 0, vy: 0 });
  const userZoomRef = useRef(1);
  const smoothZoomRef = useRef(1);
  const centerShiftXRef = useRef(0);
  const dragRef = useRef({ active: false, moved: false, startX: 0, startY: 0, lastX: 0, lastY: 0 });
  const pointerRef = useRef<{ x: number; y: number; inside: boolean }>({ x: -999, y: -999, inside: false });
  const hoveredIdxRef = useRef<number>(-1);
  const hoverHoldRef = useRef<{ idx: number; startedAt: number }>({ idx: -1, startedAt: 0 });
  const panelHoveredRef = useRef(false);

  // Load cloud + local artist exploration state and full listening history for accurate unlocked status
  useEffect(() => {
    let cancelled = false;
    const localState = loadLocalExploration(uidKey);
    setExploration(localState);

    const hydrate = async () => {
      if (isViewingOther && targetUser?.id) {
        try {
          const cloudState = await getCloudArtistExploration(targetUser.id);
          if (!cancelled) setExploration(cloudState);
        } catch {
          if (!cancelled) setExploration({ tracksByArtist: {}, completedArtists: [], updatedAt: 0 });
        }

        const keys = new Set<string>();
        const byArtist: Record<string, Track[]> = {};
        const ingestOther = (tr: { id: string; title: string; artist: string; playCount?: number; coverUrl?: string | null }) => {
          if (!tr || !tr.title) return;
          const tKey = normalizeExplorationTrackKey(tr.title);
          if (tr.id) keys.add(String(tr.id));
          if (tKey) keys.add(tKey);
          const aKey = normalizeExplorationArtistKey(tr.artist || '');
          if (aKey) {
            if (!byArtist[aKey]) byArtist[aKey] = [];
            if (!byArtist[aKey].some((x) => normalizeExplorationTrackKey(x.title) === tKey)) {
              byArtist[aKey].push({
                id: String(tr.id),
                title: String(tr.title),
                artist: String(tr.artist || ''),
                album: '',
                duration: 0,
                source: 'soundcloud',
                sourceUrl: null,
                localPath: null,
                coverUrl: tr.coverUrl || null,
                isOfflineReady: false,
                isLiked: false,
                replayGainDb: 0,
                addedAt: Date.now(),
                lastPlayedAt: null,
                playCount: Number(tr.playCount) || 1
              });
            }
          }
        };
        (targetPlayedTracks || []).forEach(ingestOther);
        (targetLikedTracks || []).forEach(ingestOther);
        if (!cancelled) {
          setKnownListenedKeys(keys);
          setKnownTracksByArtist(byArtist);
        }
        return;
      }

      // 1. Pull cloud exploration if logged in
      if (user?.id) {
        try {
          const cloudState = await getCloudArtistExploration(user.id);
          if (!cancelled) {
            const merged = mergeExplorationStates(localState, cloudState);
            setExploration(merged);
            saveLocalExploration(uidKey, merged);
          }
        } catch {
          // ignore
        }
      }

      // 2. Collect all listened tracks from history + stats snapshot + recentTracks + topTracks
      const keys = new Set<string>();
      const byArtist: Record<string, Track[]> = {};
      const ingestTrack = (tr: Track | null | undefined) => {
        if (!tr || !tr.title) return;
        const tKey = normalizeExplorationTrackKey(tr.title);
        if (tr.id) keys.add(String(tr.id));
        if (tKey) keys.add(tKey);
        const aKey = normalizeExplorationArtistKey(tr.artist || '');
        if (aKey) {
          if (!byArtist[aKey]) byArtist[aKey] = [];
          if (!byArtist[aKey].some((x) => normalizeExplorationTrackKey(x.title) === tKey)) {
            byArtist[aKey].push(tr);
          }
        }
      };

      (stats.topTracks || []).forEach(ingestTrack);
      (recentTracks || []).forEach(ingestTrack);
      if (stats.favoriteTrack) ingestTrack(stats.favoriteTrack);

      try {
        if (window.norzi?.getHistoryWithTimestamps) {
          const hist = await window.norzi.getHistoryWithTimestamps(300);
          if (Array.isArray(hist)) {
            hist.forEach((h) => ingestTrack(h?.track));
          }
        }
      } catch {
        // ignore
      }

      try {
        if (window.norzi?.getStatsSnapshot) {
          const snap = await window.norzi.getStatsSnapshot(user?.id);
          if (Array.isArray(snap?.tracks)) {
            snap.tracks.forEach((t: any) => {
              if (!t || !t.title) return;
              if (t.id) keys.add(String(t.id));
              const tKey = normalizeExplorationTrackKey(t.title);
              if (tKey) keys.add(tKey);
              const aKey = normalizeExplorationArtistKey(t.artist || '');
              if (aKey) {
                if (!byArtist[aKey]) byArtist[aKey] = [];
                if (!byArtist[aKey].some((x) => normalizeExplorationTrackKey(x.title) === tKey)) {
                  byArtist[aKey].push({
                    id: String(t.id),
                    title: String(t.title),
                    artist: String(t.artist || ''),
                    album: String(t.album || ''),
                    duration: Number(t.duration) || 0,
                    source: t.source || 'soundcloud',
                    sourceUrl: t.sourceUrl || null,
                    localPath: null,
                    coverUrl: t.coverUrl || null,
                    isOfflineReady: false,
                    isLiked: false,
                    replayGainDb: 0,
                    addedAt: Number(t.lastPlayedAt) || Date.now(),
                    lastPlayedAt: Number(t.lastPlayedAt) || null,
                    playCount: Number(t.playCount) || 1
                  });
                }
              }
            });
          }
        }
      } catch {
        // ignore
      }

      if (!cancelled) {
        setKnownListenedKeys(keys);
        setKnownTracksByArtist(byArtist);
      }
    };

    hydrate();
    return () => {
      cancelled = true;
    };
  }, [uidKey, user?.id, isViewingOther, targetUser?.id, stats.totalPlays, recentTracks.length, targetPlayedTracks?.length, targetLikedTracks?.length]);

  // Unlock track in Taste Map ONLY after 30 seconds of real listening (dispatched by usePlayerStore)
  useEffect(() => {
    if (isViewingOther) return;
    const onUnlocked = (e: Event) => {
      const tr = (e as CustomEvent<{ track?: Track }>).detail?.track;
      if (!tr || !tr.title) return;
      const tKey = normalizeExplorationTrackKey(tr.title);
      const aKey = normalizeExplorationArtistKey(tr.artist || '');

      setKnownListenedKeys((prev) => {
        if (prev.has(tr.id) && (!tKey || prev.has(tKey))) return prev;
        const next = new Set(prev);
        if (tr.id) next.add(tr.id);
        if (tKey) next.add(tKey);
        return next;
      });

      if (aKey) {
        setExploration((prev) => {
          const prevKeys = prev.tracksByArtist[aKey] || [];
          const nextArtistKeys = Array.from(new Set([...prevKeys, tr.id, tKey].filter(Boolean)));
          return {
            ...prev,
            tracksByArtist: {
              ...prev.tracksByArtist,
              [aKey]: nextArtistKeys
            },
            updatedAt: Date.now()
          };
        });
      }
    };
    window.addEventListener('norzify:taste-map-track-unlocked', onUnlocked);
    return () => window.removeEventListener('norzify:taste-map-track-unlocked', onUnlocked);
  }, [isViewingOther]);

  // Build infinite multi-shell 3D Fibonacci constellation with User Profile at center (>5 plays only, excluding comma/feat artists)
  const { nodes, edges, bgStars } = useMemo(() => {
    const mergedMap = new Map<string, ConstellationArtist>();

    const addArtistCandidate = (nameRaw: string, plays: number, coverUrl: string | null) => {
      const name = String(nameRaw || '').trim();
      if (!name || name.toLowerCase() === 'unknown artist') return;
      // Exclude collaborations / feats with commas in artist name
      if (name.includes(',')) return;
      const key = normalizeExplorationArtistKey(name);
      if (!key) return;
      const prev = mergedMap.get(key);
      if (!prev) {
        mergedMap.set(key, { artist: name, plays: Math.max(0, plays), coverUrl });
      } else {
        prev.plays = Math.max(prev.plays, plays);
        if (!prev.coverUrl && coverUrl) prev.coverUrl = coverUrl;
      }
    };

    (artists || []).forEach((a) => addArtistCandidate(a.artist, a.plays || 0, a.coverUrl || null));
    for (const list of Object.values(knownTracksByArtist)) {
      if (!list?.length) continue;
      const first = list[0];
      const totalP = list.reduce((acc, tr) => acc + (Number(tr.playCount) || 1), 0);
      addArtistCandidate(first.artist, totalP, first.coverUrl || null);
    }

    // Strict filter: ONLY artists listened to MORE than 5 times (plays > 5)
    const sortedArtists = Array.from(mergedMap.values())
      .filter((a) => (a.plays || 0) > 5)
      .sort((a, b) => (b.plays || 0) - (a.plays || 0));
    const totalPlays = Math.max(1, sortedArtists.reduce((acc, a) => acc + (a.plays || 0), 0));
    const maxPlays = Math.max(1, sortedArtists[0]?.plays || 1);

    // Node 0: Target/Own Account at the center of the Taste Galaxy!
    const selfNode: StarNode = {
      index: 0,
      isSelf: true,
      artist: effectiveDisplayName,
      artistKey: `__self_${uidKey}__`,
      plays: stats.totalPlays || 0,
      sharePct: 100,
      coverUrl: effectiveAvatarUrl,
      x: 0,
      y: 0,
      z: 0,
      baseRadius: 31,
      tier: 'core',
      phase: 0
    };

    // Infinite expanding 3D Fibonacci shells so any number of artists space out evenly
    const artistNodes: StarNode[] = sortedArtists.map((item, i) => {
      const idx = i + 1;
      const ratio = (item.plays || 0) / maxPlays;
      const sharePct = Math.round(((item.plays || 0) / totalPlays) * 100);

      // Shell capacity grows gently outward: 8 -> 14 -> 22 -> 30 -> ...
      let shellIdx = 0;
      let rem = i;
      let cap = 8;
      while (rem >= cap) {
        rem -= cap;
        shellIdx += 1;
        cap = 8 + shellIdx * 6;
      }

      const phi = Math.acos(1 - (2 * (rem + 0.5)) / cap);
      const theta = Math.PI * (1 + Math.sqrt(5)) * (rem + 1) + shellIdx * 1.1;
      const shellR = 118 + shellIdx * 54 + ((i * 11) % 16);
      const x = shellR * Math.sin(phi) * Math.cos(theta);
      const y = shellR * Math.cos(phi) * 0.84;
      const z = shellR * Math.sin(phi) * Math.sin(theta);

      return {
        index: idx,
        isSelf: false,
        artist: item.artist,
        artistKey: normalizeExplorationArtistKey(item.artist),
        plays: item.plays,
        sharePct,
        coverUrl: item.coverUrl,
        x,
        y,
        z,
        baseRadius: Math.max(12, Math.round(13 + ratio * 11)),
        tier: shellIdx === 0 ? 'mid' : 'outer',
        phase: idx * 1.37
      };
    });

    const builtNodes: StarNode[] = [selfNode, ...artistNodes];

    const edgeSet = new Set<string>();
    const builtEdges: Array<[number, number, number]> = [];
    const addEdge = (a: number, b: number) => {
      if (a === b) return;
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      if (edgeSet.has(key)) return;
      edgeSet.add(key);
      builtEdges.push([a, b, (a * 0.37 + b * 0.71) % 1]);
    };

    // Connect user center to top inner-shell artists
    for (let i = 1; i < Math.min(builtNodes.length, 9); i++) {
      addEdge(0, i);
    }

    for (let i = 1; i < builtNodes.length; i++) {
      const a = builtNodes[i];
      const dists: Array<{ j: number; d: number }> = [];
      for (let j = 1; j < builtNodes.length; j++) {
        if (i === j) continue;
        const b = builtNodes[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dz = a.z - b.z;
        dists.push({ j, d: dx * dx + dy * dy + dz * dz });
      }
      dists.sort((u, v) => u.d - v.d);
      if (dists[0]) addEdge(i, dists[0].j);
      if (dists[1]) addEdge(i, dists[1].j);
    }

    const starPalette = ['#ffffff', '#dbeafe', '#fef3c7', '#e0e7ff', '#fce7f3', '#ffffff'];
    const stars: BgStar[] = Array.from({ length: 190 }, (_, i) => {
      const s1 = Math.sin(i * 12.9898 + 1.1) * 43758.5453;
      const s2 = Math.sin(i * 78.233 + 3.7) * 24634.6345;
      const s3 = Math.sin(i * 39.425 + 6.3) * 18345.1234;
      const r1 = s1 - Math.floor(s1);
      const r2 = s2 - Math.floor(s2);
      const r3 = s3 - Math.floor(s3);
      const theta = r1 * Math.PI * 2;
      const phi = Math.acos(2 * r2 - 1);
      const rad = 280 + r3 * 240;
      return {
        x: rad * Math.sin(phi) * Math.cos(theta),
        y: rad * Math.cos(phi),
        z: rad * Math.sin(phi) * Math.sin(theta),
        size: r3 > 0.88 ? 2.3 : r3 > 0.5 ? 1.45 : 0.9,
        phase: r1 * 6.28,
        speed: 0.55 + r2 * 1.45,
        color: starPalette[i % starPalette.length]
      };
    });

    return { nodes: builtNodes, edges: builtEdges, bgStars: stars };
  }, [artists, knownTracksByArtist, effectiveAvatarUrl, effectiveDisplayName, uidKey, stats.totalPlays]);

  // Keep exploration status accessible inside 60fps canvas loop
  const completedArtistsSet = useMemo(() => new Set(exploration.completedArtists || []), [exploration.completedArtists]);
  const completedRef = useRef(completedArtistsSet);
  completedRef.current = completedArtistsSet;

  // Resolve artist avatars and preload HTMLImageElements
  useEffect(() => {
    let cancelled = false;
    const loadImg = (key: string, url: string) => {
      if (imgCacheRef.current.has(key)) return;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (!cancelled) imgCacheRef.current.set(key, img);
      };
      img.src = url;
    };

    for (const n of nodes) {
      if (n.coverUrl) loadImg(n.artistKey, n.coverUrl);
    }

    if (window.norzi?.getArtistAvatar) {
      nodes.forEach((n) => {
        if (n.isSelf) return;
        window.norzi
          ?.getArtistAvatar(n.artist)
          .then((av) => {
            if (cancelled || !av) return;
            setResolvedAvatars((prev) => ({ ...prev, [n.artist]: av }));
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
              if (!cancelled) imgCacheRef.current.set(n.artistKey, img);
            };
            img.src = av;
          })
          .catch(() => {});
      });
    }

    return () => {
      cancelled = true;
    };
  }, [nodes]);

  // Fetch artist catalog when an artist becomes active (skip center self node!)
  const activeNode = activeIdx > 0 ? nodes[activeIdx] || null : null;

  useEffect(() => {
    if (!activeNode) return;
    const artistName = activeNode.artist;
    const artistKey = activeNode.artistKey;

    if (artistCatalogCache.has(artistKey)) {
      const cached = artistCatalogCache.get(artistKey)!;
      setCatalogMap((prev) => ({
        ...prev,
        [artistKey]: { loading: false, ...cached }
      }));
      return;
    }

    if (catalogMap[artistKey]?.loading) return;

    let cancelled = false;
    setCatalogMap((prev) => ({
      ...prev,
      [artistKey]: {
        loading: true,
        hasRemoteCatalog: false,
        tracks: [],
        avatarUrl: resolvedAvatars[artistName] || activeNode.coverUrl,
        followers: 0
      }
    }));

    const fetchCatalog = async () => {
      try {
        let profile: ArtistProfile | null = null;
        if (window.norzi?.getArtistProfile) {
          profile = await window.norzi.getArtistProfile(artistName);
        }
        let remoteTracks: Track[] = Array.isArray(profile?.tracks) ? profile!.tracks : [];

        // If artist profile returned few/no tracks, supplement with real SoundCloud/YT search for this artist
        if (remoteTracks.length < 8 && window.norzi?.searchTracks) {
          try {
            const searched = await window.norzi.searchTracks(artistName, 'soundcloud');
            const normTarget = normalizeExplorationArtistKey(artistName);
            const matched = (searched || []).filter((t) => {
              const a = normalizeExplorationArtistKey(t.artist || '');
              const ti = normalizeExplorationTrackKey(t.title || '');
              return (
                (a && normTarget && (a.includes(normTarget) || normTarget.includes(a))) ||
                (ti && normTarget && ti.includes(normTarget))
              );
            });
            remoteTracks = [...remoteTracks, ...(matched.length > 0 ? matched : (searched || []).slice(0, 12))];
          } catch {
            // ignore search fallback error
          }
        }

        const localArtistTracks: Track[] = knownTracksByArtist[artistKey] || [];
        const hasRemoteCatalog = remoteTracks.length >= 3;

        // Deduplicate by normalized title, prioritizing remote catalog tracks, capped at 18 tracks
        const seen = new Set<string>();
        const merged: Track[] = [];
        const pushUnique = (tr: Track) => {
          if (!tr || !tr.title) return;
          const tk = normalizeExplorationTrackKey(tr.title);
          if (!tk || seen.has(tk)) return;
          seen.add(tk);
          merged.push(tr);
        };
        remoteTracks.slice(0, 16).forEach(pushUnique);
        localArtistTracks.forEach(pushUnique);

        const finalTracks = merged.slice(0, 18);
        const entry = {
          hasRemoteCatalog,
          tracks: finalTracks,
          avatarUrl: profile?.avatarUrl || resolvedAvatars[artistName] || activeNode.coverUrl,
          followers: Number(profile?.followers) || 0
        };
        artistCatalogCache.set(artistKey, entry);
        if (!cancelled) {
          setCatalogMap((prev) => ({
            ...prev,
            [artistKey]: { loading: false, ...entry }
          }));
        }
      } catch {
        const fallbackTracks = knownTracksByArtist[artistKey] || [];
        if (!cancelled) {
          setCatalogMap((prev) => ({
            ...prev,
            [artistKey]: {
              loading: false,
              hasRemoteCatalog: false,
              tracks: fallbackTracks,
              avatarUrl: resolvedAvatars[artistName] || activeNode.coverUrl,
              followers: 0
            }
          }));
        }
      }
    };

    fetchCatalog();
    return () => {
      cancelled = true;
    };
  }, [activeNode?.artistKey]);

  // Helper: check if a track is listened/unlocked for a given artist
  const isTrackUnlocked = useCallback(
    (artistKey: string, track: Track): boolean => {
      const tKey = normalizeExplorationTrackKey(track.title);
      if (track.id && knownListenedKeys.has(track.id)) return true;
      if (tKey && knownListenedKeys.has(tKey)) return true;
      const saved = exploration.tracksByArtist[artistKey] || [];
      if (track.id && saved.includes(track.id)) return true;
      if (tKey && saved.includes(tKey)) return true;
      return false;
    },
    [knownListenedKeys, exploration.tracksByArtist]
  );

  // Compute active artist exploration stats (strictly real unlocked/total, never false 100%)
  const activeArtistData = useMemo(() => {
    if (!activeNode) return null;
    const artistKey = activeNode.artistKey;
    const cat = catalogMap[artistKey];
    const loading = !cat || Boolean(cat.loading);
    const hasRemoteCatalog = Boolean(cat?.hasRemoteCatalog);
    const tracks = cat?.tracks || [];
    const total = tracks.length;
    let unlocked = 0;
    const items = tracks.map((track) => {
      const listened = isTrackUnlocked(artistKey, track);
      if (listened) unlocked += 1;
      return { track, listened };
    });
    const pct = total > 0 ? Math.round((unlocked / total) * 100) : 0;
    const isCompleted = !loading && hasRemoteCatalog && total >= 3 && unlocked >= total;
    return {
      node: activeNode,
      avatar: cat?.avatarUrl || resolvedAvatars[activeNode.artist] || activeNode.coverUrl,
      loading,
      hasRemoteCatalog,
      items,
      unlocked,
      total,
      pct,
      isCompleted
    };
  }, [activeNode, catalogMap, isTrackUnlocked, resolvedAvatars]);

  // Persist real 100% completion (or clean up false completion) to cloud (only for own map!)
  useEffect(() => {
    if (
      isViewingOther ||
      !activeArtistData ||
      activeArtistData.loading ||
      !activeArtistData.hasRemoteCatalog ||
      activeArtistData.total < 3
    ) {
      return;
    }
    const artistKey = activeArtistData.node.artistKey;
    if (
      activeArtistData.total - activeArtistData.unlocked === 1 &&
      !notifiedAlmostRef.current.has(artistKey)
    ) {
      notifiedAlmostRef.current.add(artistKey);
      window.dispatchEvent(
        new CustomEvent('norzify:rich-notification', {
          detail: {
            id: `almost:${artistKey}`,
            kind: 'milestone',
            title: 'До 100% остался 1 трек!',
            subtitle: `${activeArtistData.node.artist} — послушайте ещё один трек`,
            coverUrl: activeArtistData.avatar || activeArtistData.node.coverUrl,
            accentColor
          }
        })
      );
    }
    const alreadyCompleted = exploration.completedArtists.includes(artistKey);
    if (activeArtistData.isCompleted && !alreadyCompleted) {
      const allKeys = activeArtistData.items
        .map((it) => normalizeExplorationTrackKey(it.track.title) || it.track.id)
        .filter(Boolean);
      const next: ArtistExplorationState = {
        tracksByArtist: {
          ...exploration.tracksByArtist,
          [artistKey]: Array.from(new Set([...(exploration.tracksByArtist[artistKey] || []), ...allKeys]))
        },
        completedArtists: Array.from(new Set([...exploration.completedArtists, artistKey])),
        updatedAt: Date.now()
      };
      setExploration(next);
      saveLocalExploration(uidKey, next);
      if (user?.id) {
        saveCloudArtistExploration(next).catch(() => {});
      }
    } else if (!activeArtistData.isCompleted && alreadyCompleted) {
      const next: ArtistExplorationState = {
        ...exploration,
        completedArtists: exploration.completedArtists.filter((k) => k !== artistKey),
        updatedAt: Date.now()
      };
      setExploration(next);
      saveLocalExploration(uidKey, next);
    }
  }, [
    activeArtistData?.isCompleted,
    activeArtistData?.hasRemoteCatalog,
    activeArtistData?.total,
    activeArtistData?.node.artistKey,
    activeArtistData?.loading
  ]);

  // Play track from the Artist Exploration panel (unlocks only after 30s of listening)
  const handlePlayAndUnlock = useCallback(
    (track: Track, allTracks: Track[], _artistName: string, _artistKey: string) => {
      // Lock the artist panel open when interacting with tracks
      if (selectedIdx < 0 && activeIdx >= 0) {
        setSelectedIdx(activeIdx);
      }

      if (currentTrack?.id === track.id) {
        togglePlay();
      } else {
        playTrack(track, allTracks);
      }
    },
    [selectedIdx, activeIdx, currentTrack?.id, togglePlay, playTrack]
  );

  // Mouse wheel zoom (non-passive listener so scrolling over the map zooms instead of scrolling page)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if ((e.target as HTMLElement)?.closest('[data-artist-panel="true"]')) return;
      e.preventDefault();
      const delta = -e.deltaY * 0.0011;
      userZoomRef.current = Math.max(0.65, Math.min(1.85, userZoomRef.current + delta));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  const bgStarsRef = useRef(bgStars);
  nodesRef.current = nodes;
  edgesRef.current = edges;
  bgStarsRef.current = bgStars;

  // Main 60fps High-DPI 3D Canvas Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let rafId = 0;
    let width = container.clientWidth || 720;
    let height = container.clientHeight || 460;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = container.clientWidth || 720;
      height = container.clientHeight || 460;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const project = (
      x: number,
      y: number,
      z: number,
      rx: number,
      ry: number,
      zm: number,
      shiftX: number
    ) => {
      const cosY = Math.cos(ry);
      const sinY = Math.sin(ry);
      const x1 = x * cosY - z * sinY;
      const z1 = x * sinY + z * cosY;

      const cosX = Math.cos(rx);
      const sinX = Math.sin(rx);
      const y2 = y * cosX - z1 * sinX;
      const z2 = y * sinX + z1 * cosX;

      const fov = 520 * zm;
      const camDist = 470;
      const scale = fov / Math.max(120, camDist + z2);
      return {
        sx: width / 2 + shiftX + x1 * scale,
        sy: height / 2 + y2 * scale,
        z: z2,
        scale
      };
    };

    let t = 0;
    const introStart = performance.now();
    const render = () => {
      t += 0.016;
      const rawIntro = Math.min(1, (performance.now() - introStart) / 1150);
      const introEase = 1 - Math.pow(1 - rawIntro, 3);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, width, height);
        ctx.globalAlpha = Math.max(0.01, introEase);

        const curNodes = nodesRef.current;
        const curEdges = edgesRef.current;
        const curBg = bgStarsRef.current;
        const rot = rotRef.current;
        const focusedIdx = activeIdxRef.current;
        const isWide = width >= 640;

        // Smooth camera zoom + left-shift transition when an artist is hovered or clicked
        const targetShiftX = focusedIdx >= 0 && isWide ? -width * 0.23 : 0;
        centerShiftXRef.current += (targetShiftX - centerShiftXRef.current) * 0.09;

        const targetZoom =
          focusedIdx >= 0 ? Math.max(userZoomRef.current, 1.24) : userZoomRef.current;
        smoothZoomRef.current += (targetZoom - smoothZoomRef.current) * 0.09;

        if (!dragRef.current.active) {
          if (focusedIdx >= 0 && curNodes[focusedIdx]) {
            const targetNode = curNodes[focusedIdx];
            // Rotate camera smoothly so the focused artist comes front-and-center in the left stage
            if (targetNode.index > 0) {
              const targetRy = Math.atan2(-targetNode.x, -targetNode.z);
              const horiz = Math.hypot(targetNode.x, targetNode.z) || 1;
              const targetRx = Math.max(-0.95, Math.min(0.95, Math.atan2(-targetNode.y, horiz)));
              let diffY = ((targetRy - rot.ry + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
              rot.ry += diffY * 0.08;
              rot.rx += (targetRx - rot.rx) * 0.08;
            }
            rot.vx *= 0.82;
            rot.vy *= 0.82;
          } else {
            rot.ry += rot.vy;
            rot.rx += rot.vx;
            rot.vx *= 0.92;
            rot.vy *= 0.92;
            // Pause auto-rotation while hovering a star so it stays completely steady during the 3s hold
            if (hoveredIdxRef.current < 0) {
              rot.ry += 0.002;
            }
            rot.rx = Math.max(-1.15, Math.min(1.15, rot.rx));
          }
        }

        const rx = rot.rx;
        const ry = rot.ry + (1 - introEase) * 0.55;
        const zm = smoothZoomRef.current * (0.38 + 0.62 * introEase);
        const shiftX = centerShiftXRef.current;
        const accent = accentRef.current;

        // 1. Multi-Tinted 3D Deep Space Parallax Stars
        for (const s of curBg) {
          const p = project(s.x, s.y, s.z, rx * 0.45, ry * 0.45, zm, shiftX * 0.3);
          if (p.sx < -10 || p.sx > width + 10 || p.sy < -10 || p.sy > height + 10) continue;
          const twinkle = 0.28 + 0.62 * (0.5 + 0.5 * Math.sin(t * s.speed + s.phase));
          const depthA = Math.max(0.12, Math.min(0.9, (p.scale - 0.45) * 1.1));
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, s.size * Math.max(0.55, p.scale * 0.78), 0, Math.PI * 2);
          ctx.fillStyle = hexOrRgbToRgba(s.color, twinkle * depthA * 0.72);
          ctx.fill();
        }

        // 2. Delicate 3D Equatorial Orbital Guide Rings
        for (let ringIdx = 0; ringIdx < 2; ringIdx++) {
          const ringR = ringIdx === 0 ? 128 : 185;
          ctx.beginPath();
          const steps = 72;
          for (let i = 0; i <= steps; i++) {
            const ang = (i / steps) * Math.PI * 2;
            const px = Math.cos(ang) * ringR;
            const pz = Math.sin(ang) * ringR;
            const py = ringIdx === 0 ? 0 : Math.sin(ang * 2) * 24;
            const p = project(px, py, pz, rx, ry, zm, shiftX);
            if (i === 0) ctx.moveTo(p.sx, p.sy);
            else ctx.lineTo(p.sx, p.sy);
          }
          ctx.strokeStyle =
            ringIdx === 0 ? hexOrRgbToRgba(accent, focusedIdx >= 0 ? 0.08 : 0.14) : 'rgba(255, 255, 255, 0.045)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        // 3. Project all artist nodes
        const projected = curNodes.map((node) => {
          const floatY = Math.sin(t * 0.85 + node.phase) * 3.0;
          const p = project(node.x, node.y + floatY, node.z, rx, ry, zm, shiftX);
          return {
            node,
            sx: p.sx,
            sy: p.sy,
            z: p.z,
            scale: p.scale,
            radius: Math.max(8, node.baseRadius * p.scale)
          };
        });

        // Hit-test pointer (front-most star wins)
        let hitIdx = -1;
        if (pointerRef.current.inside && !dragRef.current.active && !panelHoveredRef.current) {
          const mx = pointerRef.current.x;
          const my = pointerRef.current.y;
          const frontSorted = [...projected].sort((a, b) => a.z - b.z);
          for (const item of frontSorted) {
            const dx = mx - item.sx;
            const dy = my - item.sy;
            const hitR = item.radius + 10;
            if (dx * dx + dy * dy <= hitR * hitR) {
              hitIdx = item.node.index;
              break;
            }
          }
        }

        if (hitIdx !== hoveredIdxRef.current) {
          const prevHit = hoveredIdxRef.current;
          hoveredIdxRef.current = hitIdx;
          if ((prevHit >= 0) !== (hitIdx >= 0)) {
            setCursorOnStar(hitIdx >= 0);
          }
        }

        // 1.5-second hold timer on an artist star before opening (skip center self node index 0!)
        const HOLD_DURATION_MS = 1500;
        let holdProgress = 0;
        let holdTargetIdx = -1;
        if (selectedIdxRef.current < 0 && hitIdx > 0 && !dragRef.current.active) {
          const now = performance.now();
          if (hoverHoldRef.current.idx !== hitIdx) {
            hoverHoldRef.current = { idx: hitIdx, startedAt: now };
          }
          holdTargetIdx = hitIdx;
          holdProgress = Math.min(1, (now - hoverHoldRef.current.startedAt) / HOLD_DURATION_MS);
          if (holdProgress >= 1) {
            hoverHoldRef.current = { idx: -1, startedAt: 0 };
            setSelectedIdx(hitIdx);
          }
        } else {
          hoverHoldRef.current = { idx: -1, startedAt: 0 };
        }

        const highlightIdx = focusedIdx;
        const connectedToActive = new Set<number>();
        if (highlightIdx >= 0) {
          connectedToActive.add(highlightIdx);
          for (const [a, b] of curEdges) {
            if (a === highlightIdx) connectedToActive.add(b);
            if (b === highlightIdx) connectedToActive.add(a);
          }
        }

        // 4. Draw Constellation Filaments
        for (const [aIdx, bIdx, seedOffset] of curEdges) {
          const pa = projected[aIdx];
          const pb = projected[bIdx];
          if (!pa || !pb) continue;

          const isHighlighted = highlightIdx >= 0 && (aIdx === highlightIdx || bIdx === highlightIdx);
          const isDimmed = highlightIdx >= 0 && !isHighlighted;
          const avgScale = (pa.scale + pb.scale) * 0.5;
          const baseAlpha = isHighlighted
            ? 0.62
            : isDimmed
              ? 0.04
              : Math.max(0.08, Math.min(0.25, avgScale * 0.2));

          ctx.beginPath();
          ctx.moveTo(pa.sx, pa.sy);
          ctx.lineTo(pb.sx, pb.sy);
          ctx.strokeStyle = isHighlighted
            ? hexOrRgbToRgba(accent, baseAlpha)
            : `rgba(255, 255, 255, ${baseAlpha.toFixed(3)})`;
          ctx.lineWidth = isHighlighted ? 1.5 : 0.85;
          ctx.stroke();

          if (isHighlighted || (highlightIdx === -1 && (aIdx === 0 || bIdx === 0))) {
            const prog = (t * (isHighlighted ? 0.5 : 0.22) + seedOffset) % 1;
            const spX = pa.sx + (pb.sx - pa.sx) * prog;
            const spY = pa.sy + (pb.sy - pa.sy) * prog;
            ctx.beginPath();
            ctx.arc(spX, spY, isHighlighted ? 2.1 : 1.4, 0, Math.PI * 2);
            ctx.fillStyle = isHighlighted ? '#ffffff' : hexOrRgbToRgba(accent, 0.7);
            ctx.fill();
          }
        }

        // 5. Draw Artist Stars Back-to-Front
        const backToFront = [...projected].sort((a, b) => b.z - a.z);
        const isCompare = compareModeRef.current;
        const myKeys = myArtistKeysRef.current;
        for (const item of backToFront) {
          const { node, sx, sy, scale } = item;
          const isFocused = node.index === highlightIdx;
          const isConn = connectedToActive.has(node.index);
          const isCompleted = completedRef.current.has(node.artistKey);
          const isShared = isCompare && node.index > 0 && myKeys.has(node.artistKey);
          const compareDim = isCompare && node.index > 0 && !isShared ? 0.36 : 1;
          const dimFactor = (highlightIdx >= 0 ? (isFocused ? 1 : isConn ? 0.45 : 0.16) : 1) * compareDim;
          const r = isFocused ? item.radius * 1.32 : isShared ? item.radius * 1.14 : item.radius;

          ctx.save();
          ctx.globalAlpha = Math.max(0.14, Math.min(1, (0.45 + scale * 0.55) * dimFactor));

          // Subtle Outer Aura Bloom (emerald glow for shared artists in compare mode!)
          const auraColor = isShared ? '#34d399' : accent;
          const auraR = r * (isFocused ? 2.8 : isShared ? 2.5 : node.index === 0 ? 2.5 : 1.85);
          const grad = ctx.createRadialGradient(sx, sy, r * 0.2, sx, sy, auraR);
          grad.addColorStop(0, hexOrRgbToRgba(auraColor, isFocused || isShared ? 0.58 : isCompleted ? 0.42 : 0.24));
          grad.addColorStop(0.55, hexOrRgbToRgba(auraColor, isFocused || isShared ? 0.2 : 0.06));
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(sx, sy, auraR, 0, Math.PI * 2);
          ctx.fill();

          // Completed 100% or Shared Compare Outer Halo Ring
          if (isShared) {
            ctx.beginPath();
            ctx.arc(sx, sy, r + 5, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(52, 211, 153, 0.92)';
            ctx.lineWidth = 2;
            ctx.stroke();
          } else if (isCompleted) {
            ctx.beginPath();
            ctx.arc(sx, sy, r + 5, 0, Math.PI * 2);
            ctx.strokeStyle = hexOrRgbToRgba(accent, isFocused ? 0.95 : 0.72);
            ctx.lineWidth = 1.6;
            ctx.stroke();
          }

          // Circular Clipped Avatar (Self or Artist)
          const img = imgCacheRef.current.get(node.artistKey);
          ctx.save();
          ctx.beginPath();
          ctx.arc(sx, sy, r, 0, Math.PI * 2);
          ctx.clip();

          if (img && img.complete && img.naturalWidth > 0) {
            ctx.drawImage(img, sx - r, sy - r, r * 2, r * 2);
          } else {
            const bgGrad = ctx.createRadialGradient(sx - r * 0.3, sy - r * 0.3, 1, sx, sy, r);
            bgGrad.addColorStop(0, '#ffffff');
            bgGrad.addColorStop(0.5, accent);
            bgGrad.addColorStop(1, '#12121a');
            ctx.fillStyle = bgGrad;
            ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
          }
          ctx.restore();

          // Crisp Ring Border
          ctx.beginPath();
          ctx.arc(sx, sy, r, 0, Math.PI * 2);
          ctx.strokeStyle = isFocused
            ? '#ffffff'
            : isCompleted
              ? '#ffffff'
              : node.index === holdTargetIdx
                ? 'rgba(255, 255, 255, 0.85)'
                : node.isSelf
                  ? hexOrRgbToRgba(accent, 0.95)
                  : 'rgba(255, 255, 255, 0.42)';
          ctx.lineWidth = isFocused ? 2.5 : node.index === holdTargetIdx ? 2 : node.isSelf ? 2.2 : 1.15;
          ctx.stroke();

          // Draw User's Equipped Avatar Frame PNG directly over the Center Profile Node!
          if (node.isSelf && selfFrameImgRef.current && selfFrameImgRef.current.complete) {
            const frameSize = r * 2.8;
            ctx.drawImage(
              selfFrameImgRef.current,
              sx - frameSize / 2,
              sy - frameSize / 2,
              frameSize,
              frameSize
            );
          }

          // Smooth 3-second hold progress ring around hovered star
          if (node.index === holdTargetIdx && holdProgress > 0.01) {
            ctx.beginPath();
            ctx.arc(sx, sy, r + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * holdProgress);
            ctx.strokeStyle = accent;
            ctx.lineWidth = 2.6;
            ctx.lineCap = 'round';
            ctx.stroke();
          }

          // Artist Name Label
          if (scale > 0.84 || isFocused || node.index <= 4) {
            const labelAlpha = isFocused ? 1 : Math.max(0.35, Math.min(0.9, (scale - 0.6) * 1.35));
            ctx.font = `${isFocused || node.index === 0 ? '700' : '600'} ${isFocused ? 13 : 10.5}px Montserrat, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            ctx.fillStyle = `rgba(255, 255, 255, ${(labelAlpha * dimFactor).toFixed(3)})`;
            ctx.shadowColor = 'rgba(0,0,0,0.92)';
            ctx.shadowBlur = 8;
            const shortName = node.artist.length > 18 ? `${node.artist.slice(0, 17)}…` : node.artist;
            ctx.fillText(shortName, sx, sy + r + 8);
            ctx.shadowBlur = 0;
          }

          ctx.restore();
        }

        ctx.restore();
      }
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  if (!fullScreen && (!artists || artists.length === 0)) {
    return null;
  }

  return (
    <section
      ref={sectionRef}
      style={
        fullScreen
          ? undefined
          : {
              borderColor: hexOrRgbToRgba(accentColor, 0.24),
              boxShadow: `0 22px 60px rgba(0,0,0,0.45), 0 0 36px ${hexOrRgbToRgba(accentColor, 0.14)}`
            }
      }
      className={
        fullScreen
          ? 'relative w-full h-full flex flex-col bg-[#040408]/90 overflow-hidden'
          : 'relative rounded-[28px] bg-[#050508]/95 border overflow-hidden'
      }
    >
      {/* Subtle Track-Colored Bloom Backdrop */}
      <div
        style={{
          background: `radial-gradient(circle at 24% 22%, ${hexOrRgbToRgba(accentColor, 0.22)} 0%, transparent 52%), radial-gradient(circle at 78% 78%, ${hexOrRgbToRgba(accentColor, 0.14)} 0%, transparent 55%)`
        }}
        className="pointer-events-none absolute inset-0"
      />

      {/* Centered Clean Header (with target user's gradient name when viewing someone else's map) */}
      <div className="relative z-20 flex items-center justify-center px-6 pt-5 pb-1">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="absolute left-6 top-5 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.12] text-xs font-medium text-zinc-200 hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Назад к профилю</span>
          </button>
        )}
        <h2 className="text-xl font-druk tracking-wide text-white text-center pointer-events-none">
          {isViewingOther && targetUser ? (
            <>
              <span>Карта вкуса (</span>
              <span style={getNickGradientStyle(targetNickGradient)}>{targetUser.displayName}</span>
              <span>)</span>
            </>
          ) : (
            'Карта вкуса'
          )}
        </h2>
        {isViewingOther && (
          <button
            type="button"
            onClick={() => setCompareMode((v) => !v)}
            className={`absolute right-6 top-5 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
              compareMode
                ? 'bg-emerald-400/20 border-emerald-400/50 text-emerald-200 shadow-[0_0_20px_rgba(52,211,153,0.3)]'
                : 'bg-white/[0.06] hover:bg-white/[0.14] border-white/[0.12] text-zinc-200 hover:text-white'
            }`}
          >
            <GitCompare className="w-3.5 h-3.5" />
            <span>
              {compareMode
                ? `Общих артистов: ${sharedArtistsCount}`
                : 'Сравнить с моим'}
            </span>
          </button>
        )}
      </div>

      {/* Interactive 3D Canvas Stage + Right-Side Artist Exploration Panel */}
      <div
        ref={containerRef}
        onPointerDown={(e) => {
          // Ignore pointer events originating inside the right-side panel
          if ((e.target as HTMLElement).closest('[data-artist-panel="true"]')) return;
          dragRef.current = {
            active: true,
            moved: false,
            startX: e.clientX,
            startY: e.clientY,
            lastX: e.clientX,
            lastY: e.clientY
          };
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          pointerRef.current = {
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
            inside: true
          };
          if (rect.width > 0 && rect.height > 0) {
            const nx = (e.clientX - rect.left) / rect.width - 0.5;
            const ny = (e.clientY - rect.top) / rect.height - 0.5;
            setSearchParallax({ x: -nx * 14, y: -ny * 10 });
          }
          if (dragRef.current.active) {
            const dx = e.clientX - dragRef.current.lastX;
            const dy = e.clientY - dragRef.current.lastY;
            if (
              Math.abs(e.clientX - dragRef.current.startX) > 4 ||
              Math.abs(e.clientY - dragRef.current.startY) > 4
            ) {
              dragRef.current.moved = true;
            }
            rotRef.current.ry += dx * 0.0075;
            rotRef.current.rx = Math.max(-1.15, Math.min(1.15, rotRef.current.rx + dy * 0.0075));
            rotRef.current.vy = dx * 0.0025;
            rotRef.current.vx = dy * 0.0025;
            dragRef.current.lastX = e.clientX;
            dragRef.current.lastY = e.clientY;
          }
        }}
        onPointerUp={(e) => {
          if ((e.target as HTMLElement).closest('[data-artist-panel="true"]')) return;
          const wasClick = dragRef.current.active && !dragRef.current.moved;
          dragRef.current.active = false;
          try {
            (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
          } catch {}
          if (wasClick) {
            if (hoveredIdxRef.current === 0) {
              // Clicking the center account node opens user's own profile!
              hoverHoldRef.current = { idx: -1, startedAt: 0 };
              if (onOpenSelfRef.current) onOpenSelfRef.current();
              else setActiveView('profile');
            } else if (hoveredIdxRef.current > 0) {
              hoverHoldRef.current = { idx: -1, startedAt: 0 };
              setSelectedIdx((prev) => (prev === hoveredIdxRef.current ? -1 : hoveredIdxRef.current));
            } else if (selectedIdxRef.current >= 0) {
              setSelectedIdx(-1);
            }
          }
        }}
        onPointerLeave={() => {
          pointerRef.current.inside = false;
          hoveredIdxRef.current = -1;
          hoverHoldRef.current = { idx: -1, startedAt: 0 };
          setCursorOnStar(false);
        }}
        className={`relative z-10 w-full select-none ${
          fullScreen ? 'flex-1 min-h-0' : 'h-[430px] sm:h-[470px]'
        } ${cursorOnStar ? 'cursor-pointer' : dragRef.current.active ? 'cursor-grabbing' : 'cursor-grab'}`}
      >
        <canvas ref={canvasRef} className="w-full h-full block" />

        {/* 3D Floating Parallax Artist Search inside Taste Map */}
        {nodes.length > 1 && (() => {
          const artistNodes = nodes.slice(1);
          const q = mapQuery.trim().toLowerCase();
          const mapMatches = q
            ? artistNodes
                .filter((n) => n.artist.toLowerCase().includes(q))
                .sort((a, b) => {
                  const aStarts = a.artist.toLowerCase().startsWith(q) ? 0 : 1;
                  const bStarts = b.artist.toLowerCase().startsWith(q) ? 0 : 1;
                  if (aStarts !== bStarts) return aStarts - bStarts;
                  return b.plays - a.plays;
                })
                .slice(0, 7)
            : artistNodes.slice(0, 6);
          const firstStartsMatch = q
            ? mapMatches.find((n) => n.artist.toLowerCase().startsWith(q))
            : null;
          const mapGhostSuffix =
            firstStartsMatch && mapQuery.length > 0 && firstStartsMatch.artist.length > mapQuery.length
              ? firstStartsMatch.artist.slice(mapQuery.length)
              : '';

          const teleportToNode = (nodeIdx: number) => {
            hoverHoldRef.current = { idx: -1, startedAt: 0 };
            setSelectedIdx(nodeIdx);
            setMapSearchOpen(false);
            setMapQuery('');
          };

          return (
            <div
              data-artist-panel="true"
              style={{
                transform: `translate3d(calc(-50% + ${searchParallax.x.toFixed(1)}px), ${searchParallax.y.toFixed(1)}px, 0)`,
                transition: 'transform 0.25s cubic-bezier(0.22, 1, 0.36, 1)'
              }}
              className="absolute top-3 left-1/2 z-30 w-[min(360px,calc(100%-32px))] cursor-default"
            >
              <TiltCard3D
                maxTilt={8}
                lift={2}
                glowColor={hexOrRgbToRgba(trackBloom, 0.22)}
                borderGlowColor={hexOrRgbToRgba(trackBloom, 0.72)}
                style={{
                  borderColor: hexOrRgbToRgba(trackBloom, 0.34),
                  boxShadow: `0 16px 40px rgba(0,0,0,0.55), 0 0 28px ${hexOrRgbToRgba(trackBloom, 0.22)}`
                }}
                className="relative rounded-full overflow-hidden bg-[#0a0a10]/82 backdrop-blur-2xl border"
              >
                {/* Inner track-color bloom */}
                <div
                  style={{
                    background: `radial-gradient(ellipse 80% 130% at 50% 0%, ${hexOrRgbToRgba(trackBloom, 0.32)} 0%, transparent 72%)`
                  }}
                  className="pointer-events-none absolute inset-0"
                />
                <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 z-10 pointer-events-none" />

                {/* 30% opacity inline ghost autocomplete */}
                {mapGhostSuffix && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-[5] pl-10 pr-9 flex items-center text-xs whitespace-pre overflow-hidden"
                  >
                    <span className="invisible">{mapQuery}</span>
                    <span className="text-white/30 truncate">{mapGhostSuffix}</span>
                  </div>
                )}

                <input
                  type="text"
                  value={mapQuery}
                  onFocus={() => setMapSearchOpen(true)}
                  onBlur={() => setTimeout(() => setMapSearchOpen(false), 160)}
                  onChange={(e) => {
                    setMapQuery(e.target.value);
                    setMapSearchOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (
                      firstStartsMatch &&
                      (e.key === 'Tab' ||
                        (e.key === 'ArrowRight' &&
                          e.currentTarget.selectionStart === mapQuery.length &&
                          e.currentTarget.selectionEnd === mapQuery.length))
                    ) {
                      e.preventDefault();
                      setMapQuery(firstStartsMatch.artist);
                      return;
                    }
                    if (e.key === 'Enter' && mapMatches.length > 0) {
                      e.preventDefault();
                      teleportToNode(mapMatches[0].index);
                    } else if (e.key === 'Escape') {
                      setMapSearchOpen(false);
                      setMapQuery('');
                    }
                  }}
                  placeholder="Найти артиста на карте..."
                  className="relative z-10 w-full h-10 pl-10 pr-9 bg-transparent text-xs text-white placeholder-zinc-400 focus:outline-none"
                />

                {mapQuery && (
                  <div className="absolute inset-y-0 right-2 flex items-center z-10">
                    <button
                      type="button"
                      data-no-3d="true"
                      onClick={() => setMapQuery('')}
                      className="w-6 h-6 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </TiltCard3D>

              {/* Dropdown: strictly artists from this Taste Map */}
              <AnimatePresence>
                {mapSearchOpen && mapMatches.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.97 }}
                    transition={{ duration: 0.16 }}
                    style={{
                      borderColor: hexOrRgbToRgba(trackBloom, 0.28),
                      boxShadow: `0 20px 50px rgba(0,0,0,0.72), 0 0 26px ${hexOrRgbToRgba(trackBloom, 0.16)}`
                    }}
                    className="mt-2 rounded-2xl bg-[#0a0a10]/92 backdrop-blur-2xl border p-1.5 space-y-0.5 overflow-hidden"
                  >
                    {mapMatches.map((node) => {
                      const av = node.coverUrl;
                      return (
                        <button
                          key={node.artistKey}
                          type="button"
                          data-no-3d="true"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            teleportToNode(node.index);
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/[0.09] transition-colors text-left cursor-pointer"
                        >
                          <div className="w-7 h-7 rounded-full overflow-hidden bg-zinc-900 border border-white/15 shrink-0 flex items-center justify-center">
                            {av ? (
                              <img src={av} alt={node.artist} className="w-full h-full object-cover" />
                            ) : (
                              <Music2 className="w-3.5 h-3.5 text-zinc-500" />
                            )}
                          </div>
                          <span className="text-xs font-semibold text-white truncate flex-1">{node.artist}</span>
                          <span className="text-[10px] font-mono text-zinc-400 shrink-0">{node.plays} просл.</span>
                        </button>
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })()}

        {/* Right-Side Animated Artist Statistics & Track Exploration Drawer */}
        <AnimatePresence mode="wait">
          {activeArtistData && (
            <motion.div
              key={activeArtistData.node.artistKey}
              data-artist-panel="true"
              onMouseEnter={() => {
                panelHoveredRef.current = true;
              }}
              onMouseLeave={() => {
                panelHoveredRef.current = false;
              }}
              initial={{ opacity: 0, x: 34, scale: 0.97 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 26, scale: 0.98 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="absolute top-3 right-3 bottom-3 z-30 w-[calc(100%-24px)] sm:w-[48%] max-w-[450px] cursor-default"
            >
              <TiltCard3D
                maxTilt={4.5}
                lift={0}
                glowColor={hexOrRgbToRgba(accentColor, 0.18)}
                borderGlowColor={hexOrRgbToRgba(accentColor, 0.78)}
                style={{
                  borderColor: hexOrRgbToRgba(accentColor, activeArtistData.isCompleted ? 0.45 : 0.24),
                  boxShadow: `0 24px 60px rgba(0,0,0,0.65), 0 0 36px ${hexOrRgbToRgba(accentColor, 0.16)}`
                }}
                className="w-full h-full rounded-[22px] bg-[#0a0a0f]/88 backdrop-blur-2xl border overflow-hidden flex flex-col"
              >
              {/* Soft inner bloom inside the artist panel */}
              <div
                style={{
                  background: `radial-gradient(circle at 88% 8%, ${hexOrRgbToRgba(accentColor, 0.24)} 0%, transparent 58%)`
                }}
                className="pointer-events-none absolute inset-0"
              />

              {/* Artist Header & Progress */}
              <div className="relative z-10 px-5 pt-4 pb-3.5 border-b border-white/[0.08]">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      style={{
                        width: 48,
                        height: 48,
                        minWidth: 48,
                        minHeight: 48,
                        borderColor: activeArtistData.isCompleted
                          ? accentColor
                          : 'rgba(255,255,255,0.18)',
                        boxShadow: activeArtistData.isCompleted
                          ? `0 0 20px ${hexOrRgbToRgba(accentColor, 0.45)}`
                          : undefined
                      }}
                      className="w-12 h-12 rounded-full overflow-hidden bg-zinc-900 border-2 shrink-0"
                    >
                      {activeArtistData.avatar ? (
                        <img
                          src={activeArtistData.avatar}
                          alt={activeArtistData.node.artist}
                          className="w-full h-full object-cover block"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-zinc-500">
                          <Music2 className="w-5 h-5" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base font-druk text-white truncate leading-tight">
                        {activeArtistData.node.artist}
                      </h3>
                      <div className="flex items-center gap-2 text-[11px] text-zinc-400 mt-1">
                        <span>{activeArtistData.node.plays} просл.</span>
                        <span className="text-zinc-600">·</span>
                        <span>{activeArtistData.node.sharePct}% вкуса</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSelectArtist(activeArtistData.node.artist)}
                      title="Открыть страницу артиста"
                      className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.10] text-zinc-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedIdx(-1);
                        panelHoveredRef.current = false;
                      }}
                      title="Закрыть"
                      className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.10] text-zinc-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Exploration Progress Bar */}
                <div className="mt-3.5 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span
                      style={activeArtistData.isCompleted ? { color: accentColor } : undefined}
                      className={activeArtistData.isCompleted ? 'font-semibold' : 'text-zinc-300 font-medium'}
                    >
                      {activeArtistData.loading
                        ? 'Загружаем треки...'
                        : activeArtistData.isCompleted
                          ? 'Изучен на 100%'
                          : `Изучено ${activeArtistData.pct}%`}
                    </span>
                    <span className="font-mono text-zinc-400">
                      {activeArtistData.loading ? '—' : `${activeArtistData.unlocked} / ${activeArtistData.total} треков`}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${activeArtistData.pct}%` }}
                      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                      style={{
                        background: activeArtistData.isCompleted
                          ? `linear-gradient(90deg, ${accentColor}, #ffffff)`
                          : accentColor,
                        boxShadow: `0 0 12px ${hexOrRgbToRgba(accentColor, 0.55)}`
                      }}
                      className="h-full rounded-full"
                    />
                  </div>
                </div>
              </div>

              {/* Artist Tracks List (Unlocked / Locked) */}
              <div className="relative z-10 flex-1 overflow-y-auto px-3 py-2.5 space-y-1">
                {activeArtistData.loading && activeArtistData.items.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-zinc-400">
                    Загружаем треки исполнителя...
                  </div>
                ) : activeArtistData.items.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-zinc-500 text-center px-4">
                    Не удалось загрузить треки этого исполнителя
                  </div>
                ) : (
                  activeArtistData.items.map(({ track, listened }, idx) => {
                    const isCurrent = currentTrack?.id === track.id;
                    const allTracks = activeArtistData.items.map((x) => x.track);
                    return (
                      <button
                        key={`${track.id}_${idx}`}
                        type="button"
                        onClick={() =>
                          handlePlayAndUnlock(
                            track,
                            allTracks,
                            activeArtistData.node.artist,
                            activeArtistData.node.artistKey
                          )
                        }
                        style={
                          isCurrent
                            ? {
                                backgroundColor: hexOrRgbToRgba(accentColor, 0.16),
                                borderColor: hexOrRgbToRgba(accentColor, 0.35)
                              }
                            : undefined
                        }
                        className={`w-full group flex items-center gap-3 p-2 rounded-xl border transition-all text-left cursor-pointer ${
                          isCurrent
                            ? ''
                            : listened
                              ? 'bg-white/[0.03] hover:bg-white/[0.08] border-white/[0.05] hover:border-white/[0.14]'
                              : 'bg-white/[0.015] hover:bg-white/[0.07] border-transparent hover:border-white/[0.12] opacity-75 hover:opacity-100'
                        }`}
                      >
                        <div className="relative w-10 h-10 rounded-lg overflow-hidden bg-zinc-900 border border-white/10 shrink-0 flex items-center justify-center">
                          {track.coverUrl ? (
                            <img
                              src={track.coverUrl}
                              alt={track.title}
                              className={`w-full h-full object-cover transition-all duration-300 ${
                                listened ? '' : 'grayscale-[55%] group-hover:grayscale-0'
                              }`}
                            />
                          ) : (
                            <Music2 className="w-4 h-4 text-zinc-600" />
                          )}
                          <div
                            className={`absolute inset-0 bg-black/55 flex items-center justify-center transition-opacity ${
                              isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                            }`}
                          >
                            {isCurrent && isPlaying ? (
                              <Pause className="w-3.5 h-3.5 fill-white text-white" />
                            ) : (
                              <Play className="w-3.5 h-3.5 fill-white text-white ml-0.5" />
                            )}
                          </div>
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-white truncate">{track.title}</div>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            {listened ? (
                              <span
                                style={{ color: accentColor }}
                                className="inline-flex items-center gap-1 text-[10px] font-medium"
                              >
                                <Check className="w-3 h-3" />
                                <span>Прослушан</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] text-zinc-500 group-hover:text-zinc-300 transition-colors">
                                <Lock className="w-2.5 h-2.5" />
                                <span>Не прослушан</span>
                              </span>
                            )}
                          </div>
                        </div>

                        <span className="text-[10.5px] font-mono text-zinc-500 shrink-0 pr-1">
                          {formatDuration(track.duration)}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
              </TiltCard3D>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
};
