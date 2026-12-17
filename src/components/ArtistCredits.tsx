import React, { useEffect, useMemo, useState } from 'react';
import { splitArtists } from '../utils/artists';

const avatarMemCache = new Map<string, string | null>();

interface ArtistCreditsProps {
  artist: string;
  title?: string | null;
  showAvatars?: boolean;
  avatarSizeClass?: string;
  textClassName?: string;
  onSelectArtist: (artistName: string) => void;
  stopPropagation?: boolean;
}

export const ArtistCredits: React.FC<ArtistCreditsProps> = ({
  artist,
  title,
  showAvatars = false,
  avatarSizeClass = 'w-4 h-4',
  textClassName = 'text-xs text-zinc-300/90 hover:text-white',
  onSelectArtist,
  stopPropagation = false
}) => {
  const artists = useMemo(() => splitArtists(artist, title), [artist, title]);
  const [avatars, setAvatars] = useState<Record<string, string | null>>({});

  useEffect(() => {
    if (!showAvatars || artists.length === 0) return;
    let cancelled = false;

    const initial: Record<string, string | null> = {};
    const missing: string[] = [];
    for (const name of artists.slice(0, 6)) {
      const key = name.toLowerCase();
      if (avatarMemCache.has(key)) {
        initial[name] = avatarMemCache.get(key) ?? null;
      } else {
        missing.push(name);
      }
    }
    setAvatars(initial);

    if (missing.length === 0) return;

    Promise.all(
      missing.map(async (name) => {
        const key = name.toLowerCase();
        try {
          const url = (await window.norzi?.getArtistAvatar(name)) || null;
          avatarMemCache.set(key, url);
          return [name, url] as const;
        } catch {
          avatarMemCache.set(key, null);
          return [name, null] as const;
        }
      })
    ).then((entries) => {
      if (cancelled) return;
      setAvatars((prev) => {
        const next = { ...prev };
        for (const [n, u] of entries) next[n] = u;
        return next;
      });
    });

    return () => {
      cancelled = true;
    };
  }, [artists.join('|'), showAvatars]);

  if (artists.length === 0) return null;

  return (
    <div className="flex items-center flex-nowrap overflow-hidden whitespace-nowrap min-w-0 max-w-full gap-x-1">
      {artists.map((name, idx) => {
        const url = avatars[name];
        const isLast = idx === artists.length - 1;
        return (
          <React.Fragment key={`${name}_${idx}`}>
            <button
              type="button"
              data-no-3d="true"
              onClick={(e) => {
                if (stopPropagation) e.stopPropagation();
                onSelectArtist(name);
              }}
              title={`Открыть профиль: ${name}`}
              className={`group/ac inline-flex items-center gap-1 min-w-0 ${
                isLast ? 'shrink truncate' : 'shrink-0'
              } hover:underline transition-colors text-left cursor-pointer ${textClassName}`}
            >
              {showAvatars && (
                <span
                  className={`${avatarSizeClass} rounded-full overflow-hidden bg-zinc-900 border border-white/25 shrink-0 inline-flex items-center justify-center text-[8px] font-bold text-zinc-200 uppercase`}
                >
                  {url ? (
                    <img src={url} alt={name} className="w-full h-full object-cover" />
                  ) : (
                    name.charAt(0)
                  )}
                </span>
              )}
              <span className="truncate">{name}</span>
            </button>
            {!isLast && (
              <span className="text-zinc-500 select-none shrink-0 -ml-0.5 mr-0.5">,</span>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
};
