import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'lucide-react';
import { CloudProfile, FriendTastePreview } from '../services/cloudService';
import { AvatarFrameOverlay, decodeProfileFrames } from './ProfileFrames';
import { getNickGradientStyle } from './NickGradients';

interface FriendTasteMapCardProps {
  friend: CloudProfile;
  preview?: FriendTastePreview;
  myArtistKeys: Set<string>;
  onOpen: () => void;
}

// Module-level cache of real artist avatars so Taste Map cards always display actual artist avatars (matching 3D Taste Map)
const artistAvatarCache = new Map<string, string | null>();
const artistAvatarInFlight = new Map<string, Promise<string | null>>();

function fetchCachedArtistAvatar(name: string): Promise<string | null> {
  const key = name.trim().toLowerCase();
  if (!key) return Promise.resolve(null);
  if (artistAvatarCache.has(key)) return Promise.resolve(artistAvatarCache.get(key) ?? null);
  const existing = artistAvatarInFlight.get(key);
  if (existing) return existing;
  const fetcher = window.norzi?.getArtistAvatar
    ? window.norzi
        .getArtistAvatar(name)
        .then((url) => {
          const clean = url || null;
          artistAvatarCache.set(key, clean);
          artistAvatarInFlight.delete(key);
          return clean;
        })
        .catch(() => {
          artistAvatarCache.set(key, null);
          artistAvatarInFlight.delete(key);
          return null;
        })
    : Promise.resolve(null);
  artistAvatarInFlight.set(key, fetcher);
  return fetcher;
}

// Deterministic background star positions for the mini cosmos window
const MINI_STARS = [
  { x: 11, y: 18, s: 1.6, o: 0.55 },
  { x: 24, y: 12, s: 1.2, o: 0.35 },
  { x: 78, y: 16, s: 1.5, o: 0.5 },
  { x: 89, y: 28, s: 1.2, o: 0.4 },
  { x: 14, y: 74, s: 1.4, o: 0.45 },
  { x: 29, y: 86, s: 1.1, o: 0.3 },
  { x: 68, y: 84, s: 1.6, o: 0.5 },
  { x: 86, y: 72, s: 1.3, o: 0.4 },
  { x: 46, y: 10, s: 1.1, o: 0.32 },
  { x: 62, y: 14, s: 1.3, o: 0.4 },
  { x: 93, y: 52, s: 1.5, o: 0.45 },
  { x: 7, y: 46, s: 1.2, o: 0.38 }
];

// Balanced elliptical orbit placements around the central avatar planet (percentage coordinates)
const ORBIT_SLOTS = [
  { x: 23, y: 31, size: 38 },
  { x: 77, y: 32, size: 34 },
  { x: 74, y: 75, size: 30 },
  { x: 25, y: 73, size: 28 },
  { x: 50, y: 17, size: 26 }
];

export const FriendTasteMapCard: React.FC<FriendTasteMapCardProps> = ({
  friend,
  preview,
  myArtistKeys,
  onOpen
}) => {
  const { avatarFrame, nickGradient } = decodeProfileFrames(friend.badge);
  const accent = (friend.accent_color || '#ffffff').trim();
  const topArtists = preview?.topArtists || [];
  const [avatars, setAvatars] = useState<Record<string, string | null>>({});

  const artistNamesSig = topArtists
    .slice(0, 5)
    .map((a) => a.artist)
    .join('|');

  useEffect(() => {
    let cancelled = false;
    const list = topArtists.slice(0, 5);
    if (list.length === 0) return;
    list.forEach((a) => {
      const key = a.artist.trim().toLowerCase();
      if (artistAvatarCache.has(key)) {
        const cached = artistAvatarCache.get(key) ?? null;
        setAvatars((prev) => (prev[a.artist] === cached ? prev : { ...prev, [a.artist]: cached }));
        return;
      }
      fetchCachedArtistAvatar(a.artist).then((url) => {
        if (!cancelled && url) {
          setAvatars((prev) => ({ ...prev, [a.artist]: url }));
        }
      });
    });
    return () => {
      cancelled = true;
    };
  }, [artistNamesSig]);

  const matchPct = useMemo(() => {
    if (!topArtists.length || myArtistKeys.size === 0) return null;
    let shared = 0;
    for (const a of topArtists) {
      if (myArtistKeys.has(a.artist.trim().toLowerCase())) shared++;
    }
    if (shared === 0) return null;
    return Math.min(99, Math.round((shared / Math.min(topArtists.length, 6)) * 100));
  }, [topArtists, myArtistKeys]);

  return (
    <button
      type="button"
      onClick={onOpen}
      data-no-3d="true"
      className="group w-[300px] sm:w-[324px] shrink-0 rounded-3xl mono-surface p-3.5 text-left transition-transform duration-300 hover:-translate-y-1 cursor-pointer flex flex-col gap-3.5"
    >
      {/* Real Mini Constellation Viewport */}
      <div
        data-theme="oled"
        className="keep-white relative h-[176px] w-full rounded-2xl overflow-hidden bg-[#07070b]"
      >
        {/* Subtle nebula tint from friend's profile accent */}
        <div
          aria-hidden="true"
          style={{
            background: `radial-gradient(circle at 50% 50%, ${accent}26 0%, ${accent}0a 42%, transparent 74%)`
          }}
          className="pointer-events-none absolute inset-0"
        />

        {/* Quiet stars (no AI constellation lines) */}
        {MINI_STARS.map((st, idx) => (
          <span
            key={idx}
            aria-hidden="true"
            style={{
              left: `${st.x}%`,
              top: `${st.y}%`,
              width: st.s,
              height: st.s,
              opacity: st.o
            }}
            className="pointer-events-none absolute rounded-full bg-white"
          />
        ))}

        {/* Two subtle elliptical orbital tracks */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[158px] h-[108px] rounded-full border border-white/[0.08] transition-transform duration-700 ease-out group-hover:scale-[1.04] group-hover:rotate-6"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[238px] h-[146px] rounded-full border border-white/[0.06] transition-transform duration-700 ease-out group-hover:scale-[1.03] group-hover:-rotate-6"
        />

        {/* Orbiting real Taste Map artist planets (with real artist avatars!) */}
        {topArtists.slice(0, 5).map((art, idx) => {
          const slot = ORBIT_SLOTS[idx];
          if (!slot) return null;
          const imgUrl = avatars[art.artist] || art.coverUrl;
          return (
            <div
              key={`${art.artist}-${idx}`}
              style={{
                left: `${slot.x}%`,
                top: `${slot.y}%`,
                width: slot.size,
                height: slot.size
              }}
              title={art.artist}
              className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full overflow-hidden bg-zinc-900 shadow-[0_6px_18px_rgba(0,0,0,0.65)] ring-1 ring-white/15 transition-transform duration-500 ease-out group-hover:scale-110 flex items-center justify-center z-10"
            >
              {imgUrl ? (
                <img
                  src={imgUrl}
                  alt={art.artist}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-[11px] font-bold text-white/80">
                  {art.artist.slice(0, 2).toUpperCase()}
                </span>
              )}
            </div>
          );
        })}

        {/* Central Friend Planet (Avatar + centered AvatarFrameOverlay) */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 transition-transform duration-500 group-hover:scale-105">
          <div className="relative w-14 h-14">
            <div className="w-14 h-14 rounded-full overflow-hidden bg-zinc-900 shadow-[0_10px_28px_rgba(0,0,0,0.75)] flex items-center justify-center">
              {friend.avatar_url ? (
                <img
                  src={friend.avatar_url}
                  alt={friend.display_name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-6 h-6 text-zinc-400" />
              )}
            </div>
            <AvatarFrameOverlay frameId={avatarFrame} />
          </div>
        </div>

        {/* Clean Taste Match pill (monochrome, no neon green) */}
        {matchPct !== null && (
          <div className="absolute top-3 right-3 z-20 px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-md text-[12px] font-semibold text-white">
            {matchPct}%
          </div>
        )}
      </div>

      {/* Clean Footer: User Nickname & @username ONLY (no artist names list) */}
      <div className="px-1.5 pb-1 min-w-0">
        <div
          style={getNickGradientStyle(nickGradient)}
          className="text-[16px] font-bold text-white truncate leading-snug"
        >
          {friend.display_name}
        </div>
        <div className="text-[13px] text-zinc-400 truncate mt-0.5">@{friend.username}</div>
      </div>
    </button>
  );
};
