import { net } from 'electron';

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

async function smartFetch(url: string, init?: RequestInit & { timeoutMs?: number }): Promise<Response> {
  const timeoutMs = init?.timeoutMs ?? 6500;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const reqInit: RequestInit = { ...init, signal: controller.signal };
    if (net && typeof net.fetch === 'function') {
      return await net.fetch(url, reqInit as any);
    }
    return await fetch(url, reqInit);
  } finally {
    clearTimeout(timer);
  }
}

function cleanText(raw: string): string {
  return (raw || '')
    .replace(/\(.*?\)|\[.*?\]|\{.*?\}/g, ' ')
    .replace(
      /\b(official\s*(video|audio|lyric|music\s*video|visualizer)|hd|hq|4k|lyrics?|audio|visualizer|slowed|reverb|sped\s*up|nightcore|bass\s*boosted|remix|edit|cover|live|prod\.?\s*by.*)$/gi,
      ' '
    )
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
  if (a.length >= 3 && b.length >= 3 && (a.includes(b) || b.includes(a))) {
    const ratio = Math.min(a.length, b.length) / Math.max(a.length, b.length);
    return Math.max(0.78, ratio);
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
  const qParts = queryArtist
    .split(/[,&×x/]+|\band\b|\bfeat\.?\b|\bft\.?\b/i)
    .map((x) => x.trim())
    .filter(Boolean);
  const cParts = candArtist
    .split(/[,&×x/]+|\band\b|\bfeat\.?\b|\bft\.?\b/i)
    .map((x) => x.trim())
    .filter(Boolean);
  let best = base;
  for (const qp of qParts) {
    for (const cp of cParts) {
      const sim = textSimilarity(qp, cp);
      if (sim > best) best = sim;
    }
  }
  return best;
}

const META_CREDIT_LINE_RE = /^(作词|作曲|编曲|制作人|混音|母带|录音|和声|吉他|贝斯|鼓|弦乐|监制)\s*[:：]/;

/**
 * Parses standard & enhanced LRC, properly honoring [offset:±ms] metadata tags
 * so synced timestamps do not drift ahead/behind the audio.
 */
function parseLrc(lrc: string): LyricLine[] {
  const lines: LyricLine[] = [];
  const timeRegex = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  const inlineWordTimeRegex = /<\d{1,2}:\d{2}(?:[.:]\d{1,3})?>/g;

  // Per LRC specification: [offset:+500] shifts lyrics 500ms EARLIER (time - offsetSec)
  let offsetSec = 0;
  const offsetMatch = lrc.match(/\[offset\s*:\s*([+-]?\d+)\s*\]/i);
  if (offsetMatch) {
    const ms = parseInt(offsetMatch[1], 10);
    if (Number.isFinite(ms) && Math.abs(ms) <= 10000) {
      offsetSec = ms / 1000;
    }
  }

  for (const rawLine of lrc.split(/\r?\n/)) {
    const matches = Array.from(rawLine.matchAll(timeRegex));
    if (matches.length === 0) continue;
    const text = rawLine.replace(timeRegex, '').replace(inlineWordTimeRegex, '').replace(/\s{2,}/g, ' ').trim();
    for (const m of matches) {
      const mins = parseInt(m[1], 10) || 0;
      const secs = parseInt(m[2], 10) || 0;
      const fracStr = m[3] || '0';
      const frac =
        fracStr.length === 3
          ? parseInt(fracStr, 10) / 1000
          : fracStr.length === 1
            ? parseInt(fracStr, 10) / 10
            : parseInt(fracStr, 10) / 100;
      const rawTime = mins * 60 + secs + frac;
      // Skip NetEase/QQ credit lines at t < 2s
      if (rawTime < 2 && META_CREDIT_LINE_RE.test(text)) continue;
      const adjustedTime = Math.max(0, rawTime - offsetSec);
      lines.push({ time: adjustedTime, text });
    }
  }

  lines.sort((a, b) => a.time - b.time);

  // Deduplicate identical consecutive lines at nearly identical timestamps
  const deduped: LyricLine[] = [];
  for (const ln of lines) {
    const prev = deduped[deduped.length - 1];
    if (prev && Math.abs(prev.time - ln.time) < 0.05 && prev.text === ln.text) continue;
    deduped.push(ln);
  }
  return deduped;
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

/**
 * Balanced <div> parser for Genius lyrics pages: properly handles nested <div> elements
 * inside <div data-lyrics-container="true"> and strips Genius contributor/header divs.
 */
function extractGeniusLyricsFromHtml(html: string): string {
  const chunks: string[] = [];
  const openRe = /<div\b[^>]*data-lyrics-container="true"[^>]*>/gi;
  let m: RegExpExecArray | null;

  while ((m = openRe.exec(html)) !== null) {
    const startIdx = m.index + m[0].length;
    let depth = 1;
    const tagRe = /<\/?div\b[^>]*>/gi;
    tagRe.lastIndex = startIdx;
    let tm: RegExpExecArray | null;
    let endIdx = -1;

    while ((tm = tagRe.exec(html)) !== null) {
      if (tm[0].startsWith('</')) depth--;
      else if (!tm[0].endsWith('/>')) depth++;
      if (depth === 0) {
        endIdx = tm.index;
        break;
      }
    }
    if (endIdx === -1) continue;

    let block = html.slice(startIdx, endIdx);

    // Strip nested data-exclude-from-selection="true" headers/ads using balanced div matching
    let guard = 0;
    while (guard++ < 30) {
      const ex = /<div\b[^>]*data-exclude-from-selection="true"[^>]*>/i.exec(block);
      if (!ex) break;
      let d = 1;
      const tr = /<\/?div\b[^>]*>/gi;
      tr.lastIndex = ex.index + ex[0].length;
      let t: RegExpExecArray | null;
      let exEnd = -1;
      while ((t = tr.exec(block)) !== null) {
        if (t[0].startsWith('</')) d--;
        else if (!t[0].endsWith('/>')) d++;
        if (d === 0) {
          exEnd = t.index + t[0].length;
          break;
        }
      }
      if (exEnd === -1) break;
      block = block.slice(0, ex.index) + block.slice(exEnd);
    }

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

const TRANSLATION_TITLE_RE = /\b(english\s+translation|translation|romanized|traduccion|traduction|перевод)\b/i;

/**
 * Multi-source, strictly verified Lyrics service:
 * 1. LRCLIB exact + duration-prioritized verified search (synced LRC + plain).
 * 2. NetEase Cloud Music verified search (synced LRC for global & RU catalog).
 * 3. Genius verified search via Electron net.fetch + balanced HTML lyrics extractor.
 * 4. Lyrics.ovh verified fallback.
 */
export class LyricsService {
  private cache = new Map<string, LyricsResult>();

  private async fetchFromNetEase(
    candidates: Array<{ artist: string; title: string }>,
    durationSec: number,
    isModifiedSpeed: boolean
  ): Promise<LyricsResult | null> {
    const neHeaders = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      Referer: 'https://music.163.com/'
    };

    for (const cand of candidates) {
      const q = cand.artist ? `${cand.artist} ${cand.title}` : cand.title;
      if (!q.trim()) continue;
      try {
        const res = await smartFetch(
          `https://music.163.com/api/search/get?type=1&limit=8&s=${encodeURIComponent(q)}`,
          { headers: neHeaders, timeoutMs: 5000 }
        );
        if (!res.ok) continue;
        const json: any = await res.json();
        const songs: any[] = json?.result?.songs || [];
        if (!Array.isArray(songs) || songs.length === 0) continue;

        let bestSong: any = null;
        let bestScore = 0;

        for (const s of songs) {
          if (!s?.id || !s?.name) continue;
          const sTitle = String(s.name || '');
          const sArtist = Array.isArray(s.artists)
            ? s.artists.map((a: any) => String(a?.name || '')).filter(Boolean).join(', ')
            : '';
          const tSim = textSimilarity(cand.title, sTitle);
          const aSim = cand.artist ? artistSimilarity(cand.artist, sArtist) : 0.5;

          // Strict artist + title verification
          if (tSim < 0.65) continue;
          if (cand.artist && aSim < 0.45) continue;

          const sDur = Number(s.duration) ? Number(s.duration) / 1000 : 0;
          let durBonus = 0;
          if (durationSec > 15 && sDur > 15 && !isModifiedSpeed) {
            const diff = Math.abs(sDur - durationSec);
            if (diff > 28) continue;
            if (diff <= 3) durBonus = 36;
            else if (diff <= 8) durBonus = 22;
            else if (diff <= 15) durBonus = 8;
            else durBonus = -12;
          }

          const score = tSim * 60 + aSim * 45 + durBonus;
          if (score > bestScore && score >= 75) {
            bestScore = score;
            bestSong = s;
          }
        }

        if (!bestSong?.id) continue;

        const lyrRes = await smartFetch(
          `https://music.163.com/api/song/lyric?id=${bestSong.id}&lv=1&kv=1&tv=-1`,
          { headers: neHeaders, timeoutMs: 5000 }
        );
        if (!lyrRes.ok) continue;
        const lyrJson: any = await lyrRes.json();
        const rawLrc = String(lyrJson?.lrc?.lyric || '').trim();
        if (!rawLrc) continue;

        const parsed = parseLrc(rawLrc);
        if (parsed.length >= 4) {
          return {
            found: true,
            synced: true,
            lines: parsed,
            plainText: parsed.map((l) => l.text).join('\n'),
            source: 'NetEase'
          };
        }
      } catch {
        // try next candidate
      }
    }
    return null;
  }

  private async fetchFromGenius(
    candidates: Array<{ artist: string; title: string }>
  ): Promise<LyricsResult | null> {
    const jsonHeaders = {
      Accept: 'application/json',
      'Accept-Language': 'ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7'
    };
    const htmlHeaders = {
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7'
    };

    for (const cand of candidates) {
      const queries = cand.artist ? [`${cand.artist} ${cand.title}`, cand.title] : [cand.title];
      for (const q of queries) {
        if (!q.trim()) continue;
        try {
          // Primary Genius song search endpoint (works reliably with Electron net.fetch!)
          let res = await smartFetch(
            `https://genius.com/api/search/song?page=1&q=${encodeURIComponent(q)}`,
            { headers: jsonHeaders, timeoutMs: 6500 }
          );
          if (!res.ok) {
            res = await smartFetch(
              `https://genius.com/api/search/multi?per_page=6&q=${encodeURIComponent(q)}`,
              { headers: jsonHeaders, timeoutMs: 6500 }
            );
          }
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

          const wantsTranslation = TRANSLATION_TITLE_RE.test(cand.title);
          let bestHit: any = null;
          let bestScore = 0;

          for (const hit of hits) {
            const hitTitle = String(hit.title || hit.title_with_featured || '');
            const hitArtist = String(hit.primary_artist?.name || hit.artist_names || '');
            // Reject Genius translation pages unless explicitly requested
            if (
              !wantsTranslation &&
              (TRANSLATION_TITLE_RE.test(hitTitle) || /genius.*translation/i.test(hitArtist))
            ) {
              continue;
            }

            const tSim = textSimilarity(cand.title, hitTitle);
            const aSim = cand.artist ? artistSimilarity(cand.artist, hitArtist) : 0.6;

            // Strict verification: never show lyrics of a completely different track!
            if (tSim < 0.62) continue;
            if (cand.artist && aSim < 0.42) continue;

            const score = tSim * 65 + aSim * 45;
            if (score > bestScore && score >= 72) {
              bestScore = score;
              bestHit = hit;
            }
          }

          if (!bestHit?.url) continue;

          const pageRes = await smartFetch(String(bestHit.url), {
            headers: htmlHeaders,
            timeoutMs: 7500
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
          // try next query
        }
      }
    }
    return null;
  }

  private async fetchFromLyricsOvh(
    candidates: Array<{ artist: string; title: string }>
  ): Promise<LyricsResult | null> {
    for (const cand of candidates) {
      if (!cand.artist || !cand.title) continue;
      const primaryArtist = cand.artist.split(/[,&×x/]+|\bfeat\.?\b|\bft\.?\b/i)[0]?.trim() || cand.artist;
      try {
        const res = await smartFetch(
          `https://api.lyrics.ovh/v1/${encodeURIComponent(primaryArtist)}/${encodeURIComponent(cand.title)}`,
          { timeoutMs: 4500 }
        );
        if (!res.ok) continue;
        const json: any = await res.json();
        const plain = String(json?.lyrics || '').replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
        if (plain.length >= 30) {
          return {
            found: true,
            synced: false,
            lines: [],
            plainText: plain,
            source: 'Lyrics.ovh'
          };
        }
      } catch {
        // ignore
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
    const primaryArtist = baseArtist.split(/[,&×x/]+|\bfeat\.?\b|\bft\.?\b/i)[0]?.trim() || baseArtist;
    if (baseTitle) {
      candidates.push({ artist: baseArtist, title: baseTitle });
      if (primaryArtist && primaryArtist !== baseArtist) {
        candidates.push({ artist: primaryArtist, title: baseTitle });
      }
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

    const cacheKey = `${normStr(rawArtist)}::${normStr(rawTitle)}::${Math.round(durationSec / 4)}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;

    const headers = {
      'User-Agent': 'Norzify/1.5.44 (https://t.me/programstool)'
    };

    let bestItem: any = null;
    let bestScore = -999;

    // 1. Exact lookup via LRCLIB /api/get (strict duration validation to prevent timing drift!)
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
        const res = await smartFetch(`https://lrclib.net/api/get?${params.toString()}`, {
          headers,
          timeoutMs: 5500
        });
        if (res.ok) {
          const json: any = await res.json();
          if (json && (json.syncedLyrics || json.plainLyrics || json.instrumental)) {
            const tSim = textSimilarity(cand.title, String(json.trackName || ''));
            const aSim = artistSimilarity(cand.artist, String(json.artistName || ''));
            const durOk =
              isModifiedSpeed ||
              durationSec <= 12 ||
              !json.duration ||
              Math.abs(Number(json.duration) - durationSec) <= 12;
            if (tSim >= 0.6 && aSim >= 0.4 && durOk && (json.syncedLyrics || json.instrumental)) {
              bestItem = json;
            }
          }
        }
      } catch {
        // fall through to verified search
      }
    }

    // 2. Strict verified search via LRCLIB /api/search (heavily prioritizes exact-duration synced matches!)
    if (!bestItem) {
      for (const cand of uniqueCandidates) {
        const queries = cand.artist ? [`${cand.artist} ${cand.title}`, cand.title] : [cand.title];

        for (const q of queries) {
          try {
            const res = await smartFetch(`https://lrclib.net/api/search?q=${encodeURIComponent(q)}`, {
              headers,
              timeoutMs: 5500
            });
            if (!res.ok) continue;
            const list: any[] = await res.json();
            if (!Array.isArray(list) || list.length === 0) continue;

            for (const item of list) {
              if (!item.syncedLyrics && !item.plainLyrics && !item.instrumental) continue;
              const tSim = textSimilarity(cand.title, String(item.trackName || ''));
              const aSim = cand.artist ? artistSimilarity(cand.artist, String(item.artistName || '')) : 0.5;

              // STRICT REJECTION of wrong songs
              if (tSim < 0.6) continue;
              if (cand.artist && aSim < 0.4) {
                const durClose =
                  durationSec > 15 &&
                  item.duration &&
                  Math.abs(Number(item.duration) - durationSec) <= 4;
                if (!(tSim >= 0.92 && durClose)) continue;
              }

              let durBonus = 0;
              if (durationSec > 15 && item.duration && !isModifiedSpeed) {
                const diff = Math.abs(Number(item.duration) - durationSec);
                if (diff > 32) continue; // completely different cut/version
                if (diff <= 2.5) durBonus = 52;
                else if (diff <= 6) durBonus = 34;
                else if (diff <= 12) durBonus = 14;
                else if (diff > 20) durBonus = -30;
              }

              const syncedBonus = item.syncedLyrics ? 42 : item.plainLyrics ? 10 : 0;
              const score = tSim * 60 + aSim * 45 + durBonus + syncedBonus;

              if (score > bestScore && score >= 72) {
                bestScore = score;
                bestItem = item;
              }
            }
          } catch {
            // continue
          }
          if (bestItem?.syncedLyrics && bestScore >= 135) break;
        }
        if (bestItem?.syncedLyrics && bestScore >= 135) break;
      }
    }

    let result: LyricsResult | null = null;
    if (bestItem) {
      if (bestItem.instrumental) {
        result = { found: true, synced: false, lines: [], plainText: '', instrumental: true, source: 'LRCLIB' };
      } else if (bestItem.syncedLyrics) {
        const parsed = parseLrc(String(bestItem.syncedLyrics));
        if (parsed.length > 0) {
          result = {
            found: true,
            synced: true,
            lines: parsed,
            plainText: String(bestItem.plainLyrics || ''),
            source: 'LRCLIB'
          };
        }
      } else {
        const plain = String(bestItem.plainLyrics || '').trim();
        if (plain) {
          result = {
            found: true,
            synced: false,
            lines: [],
            plainText: plain,
            source: 'LRCLIB'
          };
        }
      }
    }

    // 3. If not synced yet, try NetEase Cloud Music for synced LRC before settling on plain text
    if (!result || !result.synced) {
      const neRes = await this.fetchFromNetEase(uniqueCandidates, durationSec, isModifiedSpeed);
      if (neRes && neRes.synced) {
        result = neRes;
      }
    }

    // 4. Genius verified fallback (catches Russian underground, SoundCloud tracks like norzi - обезвожен, and global hits!)
    if (!result || !result.found) {
      const geniusRes = await this.fetchFromGenius(uniqueCandidates);
      if (geniusRes) result = geniusRes;
    }

    // 5. Final verified fallback: Lyrics.ovh
    if (!result || !result.found) {
      const ovhRes = await this.fetchFromLyricsOvh(uniqueCandidates);
      if (ovhRes) result = ovhRes;
    }

    const finalResult: LyricsResult = result || { found: false, synced: false, lines: [], plainText: '' };

    if (this.cache.size > 200) {
      const oldest = this.cache.keys().next().value;
      if (oldest) this.cache.delete(oldest);
    }
    this.cache.set(cacheKey, finalResult);
    return finalResult;
  }
}
