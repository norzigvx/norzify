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
    for (const name of artists.slice(0, 3)) {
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
    <div className="inline-flex items-center gap-1.5 min-w-0 max-w-full">
      {showAvatars && (
        <div className="flex items-center -space-x-1.5 shrink-0">
          {artists.slice(0, 3).map((name) => {
            const url = avatars[name];
            return (
              <button
                key={name}
                type="button"
                onClick={(e) => {
                  if (stopPropagation) e.stopPropagation();
                  onSelectArtist(name);
                }}
                title={`Открыть профиль: ${name}`}
                className={`${avatarSizeClass} rounded-full overflow-hidden bg-zinc-900 border border-white/25 shrink-0 flex items-center justify-center text-[8px] font-bold text-zinc-200 uppercase hover:scale-110 hover:z-10 transition-transform relative`}
              >
                {url ? (
                  <img src={url} alt={name} className="w-full h-full object-cover" />
                ) : (
                  name.charAt(0)
                )}
              </button>
            );
          })}
        </div>
      )}

      <div className="truncate min-w-0 flex items-center flex-wrap gap-x-0.5">
        {artists.map((name, idx) => (
          <React.Fragment key={name}>
            <button
              type="button"
              onClick={(e) => {
                if (stopPropagation) e.stopPropagation();
                onSelectArtist(name);
              }}
              title={`Открыть профиль: ${name}`}
              className={`hover:underline transition-colors truncate max-w-full text-left ${textClassName}`}
            >
              {name}
            </button>
            {idx < artists.length - 1 && (
              <span className="text-zinc-500 select-none mr-1">,</span>
            )}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};
