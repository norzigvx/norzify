export interface LyricLine {
  time: number; // seconds
  text: string;
}

export interface LyricsResult {
  found: boolean;
  synced: boolean;
  lines: LyricLine[];
  plainText: string;
  instrumental?: boolean;
  source?: string;
}

function cleanText(raw: string): string {
  return (raw || '')
    .replace(/\(.*?\)|\[.*?\]|\{.*?\}/g, ' ')
    .replace(/\b(official\s*(video|audio|lyric|music\s*video|visualizer)|hd|hq|4k|lyrics?|audio|visualizer|slowed|reverb|sped\s*up|nightcore|bass\s*boosted|remix|edit|cover|live|prod\.?\s*by.*)$/gi, ' ')
    .replace(/\b(feat\.?|ft\.?|featuring)\b.*/gi, ' ')
    .replace(/\.(mp3|flac|wav|ogg|m4a|opus)$/i, '')
    .replace(/[_|]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function normStr(s: string): string {
  return (s || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/['’`".,!?;:()\[\]{}\-–—/\\+&]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(s: string): string[] {
  return normStr(s)
    .split(' ')
    .filter((w) => w.length >= 2 || /^\d+$/.test(w));
}

/** Returns 0..1 similarity between two normalized titles or artist strings */
function textSimilarity(aRaw: string, bRaw: string): number {
  const a = normStr(cleanText(aRaw));
  const b = normStr(cleanText(bRaw));
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length >= 4 && b.length >= 4 && (a.includes(b) || b.includes(a))) {
    const ratio = Math.min(a.length, b.length) / Math.max(a.length, b.length);
    return Math.max(0.75, ratio);
  }
  const ta = tokenize(a);
  const tb = tokenize(b);
  if (ta.length === 0 || tb.length === 0) return 0;
  const setB = new Set(tb);
  let hits = 0;
  for (const w of ta) {
    if (setB.has(w)) {
      hits++;
    } else if (w.length >= 4) {
      for (const wb of tb) {
        if (wb.length >= 4 && (wb.startsWith(w) || w.startsWith(wb))) {
          hits += 0.8;
          break;
        }
      }
    }
  }
  const precision = hits / ta.length;
  const recall = hits / tb.length;
  if (precision + recall === 0) return 0;
  return (2 * precision * recall) / (precision + recall);
}

/** Checks if candidate artist matches any artist in a multi-artist string */
function artistSimilarity(queryArtist: string, candArtist: string): number {
  const base = textSimilarity(queryArtist, candArtist);
  if (base >= 0.75) return base;
  const qParts = queryArtist.split(/[,&×x/]+|\band\b|\bfeat\.?\b|\bft\.?\b/i).map((x) => x.trim()).filter(Boolean);
  const cParts = candArtist.split(/[,&×x/]+|\band\b|\bfeat\.?\b|\bft\.?\b/i).map((x) => x.trim()).filter(Boolean);
  let best = base;
  for (const qp of qParts) {
    for (const cp of cParts) {
      const sim = textSimilarity(qp, cp);
      if (sim > best) best = sim;
    }
  }
  return best;
}

function parseLrc(lrc: string): LyricLine[] {
  const lines: LyricLine[] = [];
  const regex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

  for (const rawLine of lrc.split(/\r?\n/)) {
    const matches = Array.from(rawLine.matchAll(regex));
    if (matches.length === 0) continue;
    const text = rawLine.replace(regex, '').trim();
    for (const m of matches) {
      const mins = parseInt(m[1], 10) || 0;
      const secs = parseInt(m[2], 10) || 0;
      const fracStr = m[3] || '0';
      const frac = fracStr.length === 3 ? parseInt(fracStr, 10) / 1000 : parseInt(fracStr, 10) / 100;
      const time = mins * 60 + secs + frac;
      lines.push({ time, text });
    }
  }

  return lines.sort((a, b) => a.time - b.time);
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(parseInt(code, 10)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function extractGeniusLyricsFromHtml(html: string): string {
  // Genius renders lyrics inside one or more <div data-lyrics-container="true" ...>...</div>
  const containerRegex = /<div[^>]*data-lyrics-container="true"[^>]*>([\s\S]*?)<\/div>/gi;
  const chunks: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = containerRegex.exec(html)) !== null) {
    let block = match[1];
    // Remove embedded Genius contributor/header/ad divs if nested
    block = block.replace(/<div[^>]*data-exclude-from-selection="true"[^>]*>[\s\S]*?<\/div>/gi, '');
    block = block.replace(/<br\s*\/?>/gi, '\n');
    block = block.replace(/<\/p>/gi, '\n\n');
    block = block.replace(/<[^>]+>/g, '');
    block = decodeHtmlEntities(block);
    const cleaned = block
      .split('\n')
      .map((l) => l.trim())
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (cleaned) chunks.push(cleaned);
  }
  return chunks.join('\n\n').trim();
}

/**
 * Strict, verified Lyrics service:
 * 1. LRCLIB exact + strict verified search (rejects wrong songs instead of showing unrelated lyrics).
 * 2. Genius fallback (verified song match + HTML lyrics extraction).
 */
export class LyricsService {
  private cache = new Map<string, LyricsResult>();

  private async fetchFromGenius(
    candidates: Array<{ artist: string; title: string }>
  ): Promise<LyricsResult | null> {
    const browserHeaders = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      Accept: 'application/json, text/html;q=0.9,*/*;q=0.8',
      'Accept-Language': 'ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7'
    };

    for (const cand of candidates) {
      const q = cand.artist ? `${cand.artist} ${cand.title}` : cand.title;
      if (!q.trim()) continue;
      try {
        const res = await fetch(
          `https://genius.com/api/search/multi?per_page=6&q=${encodeURIComponent(q)}`,
          { headers: browserHeaders, signal: AbortSignal.timeout(6500) }
        );
        if (!res.ok) continue;
        const json: any = await res.json();
        const sections: any[] = json?.response?.sections || [];
        const hits: any[] = [];
        for (const sec of sections) {
          if (sec?.type === 'song' || sec?.type === 'top_hit') {
            for (const h of sec.hits || []) {
              if (h?.type === 'song' && h?.result?.url) {
                hits.push(h.result);
              }
            }
          }
        }
        if (hits.length === 0) continue;

        let bestHit: any = null;
        let bestScore = 0;

        for (const hit of hits) {
          const hitTitle = String(hit.title || hit.title_with_featured || '');
          const hitArtist = String(hit.primary_artist?.name || hit.artist_names || '');
          const tSim = textSimilarity(cand.title, hitTitle);
          const aSim = cand.artist ? artistSimilarity(cand.artist, hitArtist) : 0.6;

          // Strict verification: reject unrelated songs
          if (tSim < 0.58) continue;
          if (cand.artist && aSim < 0.35 && tSim < 0.92) continue;

          const score = tSim * 65 + aSim * 35;
          if (score > bestScore) {
            bestScore = score;
            bestHit = hit;
          }
        }

        if (!bestHit?.url) continue;

        const pageRes = await fetch(String(bestHit.url), {
          headers: {
            ...browserHeaders,
            Accept: 'text/html,application/xhtml+xml'
          },
          signal: AbortSignal.timeout(7000)
        });
        if (!pageRes.ok) continue;
        const html = await pageRes.text();
        const plain = extractGeniusLyricsFromHtml(html);
        if (plain && plain.length >= 25) {
          return {
            found: true,
            synced: false,
            lines: [],
            plainText: plain,
            source: 'Genius'
          };
        }
      } catch {
        // try next candidate
      }
    }
    return null;
  }

  async getLyrics(titleRaw: string, artistRaw: string, durationSec = 0): Promise<LyricsResult> {
    const rawTitle = (titleRaw || '').trim();
    const rawArtist = (artistRaw || '').trim();
    const isModifiedSpeed = /\b(slowed|sped\s*up|nightcore|reverb)\b/i.test(rawTitle);

    // Build ordered (artist, title) candidates to handle SoundCloud "Artist - Title" uploads cleanly
    const candidates: Array<{ artist: string; title: string }> = [];
    const sepMatch = rawTitle.match(/\s+[-—–]\s+/);
    if (sepMatch && sepMatch.index !== undefined) {
      const left = cleanText(rawTitle.slice(0, sepMatch.index));
      const right = cleanText(rawTitle.slice(sepMatch.index + sepMatch[0].length));
      if (left && right) {
        candidates.push({ artist: left, title: right });
      }
    }

    const baseTitle = cleanText(rawTitle);
    const baseArtist = cleanText(rawArtist);
    if (baseTitle) {
      candidates.push({ artist: baseArtist, title: baseTitle });
    }

    // Deduplicate candidates
    const uniqueCandidates: Array<{ artist: string; title: string }> = [];
    const seenCand = new Set<string>();
    for (const c of candidates) {
      const k = `${normStr(c.artist)}::${normStr(c.title)}`;
      if (c.title && !seenCand.has(k)) {
        seenCand.add(k);
        uniqueCandidates.push(c);
      }
    }

    if (uniqueCandidates.length === 0) {
      return { found: false, synced: false, lines: [], plainText: '' };
    }

    const cacheKey = `${normStr(rawArtist)}::${normStr(rawTitle)}::${Math.round(durationSec / 5)}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;

    const headers = {
      'User-Agent': 'Norzify/1.4.0 (https://t.me/programstool)'
    };

    let bestItem: any = null;
    let bestScore = -999;

    // 1. Exact lookup via LRCLIB /api/get
    for (const cand of uniqueCandidates) {
      if (bestItem) break;
      if (!cand.artist) continue;
      try {
        const params = new URLSearchParams({
          track_name: cand.title,
          artist_name: cand.artist
        });
        if (durationSec > 10 && !isModifiedSpeed) {
          params.set('duration', String(Math.round(durationSec)));
        }
        const res = await fetch(`https://lrclib.net/api/get?${params.toString()}`, {
          headers,
          signal: AbortSignal.timeout(5500)
        });
        if (res.ok) {
          const json: any = await res.json();
          if (json && (json.syncedLyrics || json.plainLyrics || json.instrumental)) {
            const tSim = textSimilarity(cand.title, String(json.trackName || ''));
            const aSim = artistSimilarity(cand.artist, String(json.artistName || ''));
            if (tSim >= 0.55 && aSim >= 0.35) {
              bestItem = json;
            }
          }
        }
      } catch {
        // fall through to verified search
      }
    }

    // 2. Strict verified search via LRCLIB /api/search
    if (!bestItem) {
      for (const cand of uniqueCandidates) {
        if (bestItem) break;
        const queries = cand.artist
          ? [`${cand.artist} ${cand.title}`, cand.title]
          : [cand.title];

        for (const q of queries) {
          try {
            const res = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(q)}`, {
              headers,
              signal: AbortSignal.timeout(5500)
            });
            if (!res.ok) continue;
            const list: any[] = await res.json();
            if (!Array.isArray(list) || list.length === 0) continue;

            for (const item of list) {
              if (!item.syncedLyrics && !item.plainLyrics && !item.instrumental) continue;
              const tSim = textSimilarity(cand.title, String(item.trackName || ''));
              const aSim = cand.artist ? artistSimilarity(cand.artist, String(item.artistName || '')) : 0.5;

              // STRICT REJECTION of wrong songs
              if (tSim < 0.58) continue;
              if (cand.artist && aSim < 0.35) {
                // Allow only if title is almost identical AND duration matches tightly
                const durClose =
                  durationSec > 15 &&
                  item.duration &&
                  Math.abs(Number(item.duration) - durationSec) <= 5;
                if (!(tSim >= 0.9 && durClose)) continue;
              }

              let durBonus = 0;
              if (durationSec > 15 && item.duration && !isModifiedSpeed) {
                const diff = Math.abs(Number(item.duration) - durationSec);
                if (diff > 42) continue; // completely different track length
                if (diff <= 4) durBonus = 32;
                else if (diff <= 12) durBonus = 18;
                else if (diff > 25) durBonus = -18;
              }

              const syncedBonus = item.syncedLyrics ? 38 : item.plainLyrics ? 12 : 0;
              const score = tSim * 60 + aSim * 45 + durBonus + syncedBonus;

              if (score > bestScore && score >= 68) {
                bestScore = score;
                bestItem = item;
              }
            }
          } catch {
            // continue
          }
          if (bestItem) break;
        }
      }
    }

    let result: LyricsResult;
    if (bestItem) {
      if (bestItem.instrumental) {
        result = { found: true, synced: false, lines: [], plainText: '', instrumental: true, source: 'LRCLIB' };
      } else if (bestItem.syncedLyrics) {
        const parsed = parseLrc(String(bestItem.syncedLyrics));
        result = {
          found: parsed.length > 0,
          synced: parsed.length > 0,
          lines: parsed,
          plainText: String(bestItem.plainLyrics || ''),
          source: 'LRCLIB'
        };
      } else {
        const plain = String(bestItem.plainLyrics || '').trim();
        result = {
          found: Boolean(plain),
          synced: false,
          lines: [],
          plainText: plain,
          source: 'LRCLIB'
        };
      }
    } else {
      // 3. Genius verified fallback when LRCLIB has no accurate match
      const geniusRes = await this.fetchFromGenius(uniqueCandidates);
      result = geniusRes || { found: false, synced: false, lines: [], plainText: '' };
    }

    if (this.cache.size > 150) {
      const oldest = this.cache.keys().next().value;
      if (oldest) this.cache.delete(oldest);
    }
    this.cache.set(cacheKey, result);
    return result;
  }
}
