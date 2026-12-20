import crypto from 'crypto';
import { BrowserWindow } from 'electron';
import { DbTrack, NorziDatabase } from './database';
import { SoundCloudService } from './soundcloudService';
import { YtDlpService } from './ytdlpService';

export interface SpotifyImportProgress {
  stage: 'fetching' | 'matching' | 'saving' | 'done' | 'error';
  playlistName?: string;
  done: number;
  total: number;
  matched: number;
  currentTrack?: string;
  error?: string;
}

export interface SpotifyImportResult {
  playlistId: string;
  playlistName: string;
  total: number;
  matched: number;
}

interface ParsedSpotifyTrack {
  title: string;
  artist: string;
  durationSec: number;
}

function extractSpotifyId(urlOrId: string): { type: 'playlist' | 'album'; id: string } | null {
  const s = urlOrId.trim();
  const plMatch = /spotify\.com\/(?:intl-[a-z-]+\/)?playlist\/([a-zA-Z0-9]+)/i.exec(s);
  if (plMatch) return { type: 'playlist', id: plMatch[1] };
  const albMatch = /spotify\.com\/(?:intl-[a-z-]+\/)?album\/([a-zA-Z0-9]+)/i.exec(s);
  if (albMatch) return { type: 'album', id: albMatch[1] };
  const uriMatch = /spotify:(playlist|album):([a-zA-Z0-9]+)/i.exec(s);
  if (uriMatch) return { type: uriMatch[1].toLowerCase() as 'playlist' | 'album', id: uriMatch[2] };
  return null;
}

function extractYandexTarget(
  rawUrl: string
):
  | { kind: 'playlist'; owner: string; playlistKind: string }
  | { kind: 'uuid-playlist'; uuid: string }
  | { kind: 'album'; albumId: string }
  | null {
  const s = rawUrl.trim();
  if (!/music\.yandex\./i.test(s)) return null;
  const userPl = /music\.yandex\.[^/]+\/users\/([^/?#]+)\/playlists\/(\d+)/i.exec(s);
  if (userPl) return { kind: 'playlist', owner: decodeURIComponent(userPl[1]), playlistKind: userPl[2] };
  const uuidPl = /music\.yandex\.[^/]+\/playlists\/([a-zA-Z0-9._-]+)/i.exec(s);
  if (uuidPl) return { kind: 'uuid-playlist', uuid: uuidPl[1] };
  const alb = /music\.yandex\.[^/]+\/album\/(\d+)/i.exec(s);
  if (alb) return { kind: 'album', albumId: alb[1] };
  return null;
}

function isSoundCloudPlaylistUrl(rawUrl: string): boolean {
  const s = rawUrl.trim();
  return /^https?:\/\/(?:m\.|www\.|on\.)?soundcloud\.com\//i.test(s);
}

function cleanQuery(raw: string): string {
  return raw
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .replace(/\b(feat\.?|ft\.?|featuring)\b.*/gi, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export class SpotifyImportService {
  private db: NorziDatabase;
  private soundcloud: SoundCloudService;
  private ytdlp: YtDlpService;

  constructor(db: NorziDatabase, soundcloud: SoundCloudService, ytdlp: YtDlpService) {
    this.db = db;
    this.soundcloud = soundcloud;
    this.ytdlp = ytdlp;
  }

  private async fetchSpotifyEmbed(type: 'playlist' | 'album', id: string): Promise<{
    name: string;
    coverUrl: string | null;
    tracks: ParsedSpotifyTrack[];
  }> {
    const embedUrl = `https://open.spotify.com/embed/${type}/${id}`;
    const res = await fetch(embedUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36',
        'Accept-Language': 'ru-RU,ru;q=0.9,en;q=0.8'
      },
      signal: AbortSignal.timeout(12000)
    });

    if (!res.ok) {
      throw new Error(`Spotify вернул HTTP ${res.status}. Убедитесь, что плейлист открытый (Public).`);
    }

    const html = await res.text();
    const match = /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/.exec(html);
    if (!match) {
      throw new Error('Не удалось прочитать список треков со страницы Spotify. Проверьте ссылку или используйте импорт списком.');
    }

    const data: any = JSON.parse(match[1]);
    const entity = data?.props?.pageProps?.state?.data?.entity;
    if (!entity || !Array.isArray(entity.trackList) || entity.trackList.length === 0) {
      throw new Error('Плейлист Spotify пуст или закрыт настройками приватности.');
    }

    const name = String(entity.name || entity.title || 'Spotify Playlist').trim();
    const coverUrl: string | null =
      entity.coverArt?.sources?.[0]?.url ||
      entity.visualIdentity?.image?.[0]?.url ||
      null;

    const tracks: ParsedSpotifyTrack[] = entity.trackList
      .map((item: any) => ({
        title: String(item.title || '').trim(),
        artist: String(item.subtitle || '').replace(/\u00A0/g, ' ').trim(),
        durationSec: Math.round((Number(item.duration) || 0) / 1000)
      }))
      .filter((t: ParsedSpotifyTrack) => Boolean(t.title));

    return { name, coverUrl, tracks };
  }

  private async fetchFullSpotifyTracksViaBrowser(
    type: 'playlist' | 'album',
    id: string
  ): Promise<ParsedSpotifyTrack[]> {
    if ((type !== 'playlist' && type !== 'album') || !/^[a-zA-Z0-9]{10,40}$/.test(id)) {
      return [];
    }

    const win = new BrowserWindow({
      show: false,
      width: 1280,
      height: 900,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        webSecurity: true,
        sandbox: true
      }
    });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

    try {
      await win.loadURL(`https://open.spotify.com/${type}/${id}`, {
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
      });

      const collected: ParsedSpotifyTrack[] = await win.webContents.executeJavaScript(`
        (async () => {
          const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
          const parseDur = (txt) => {
            const m = /(\\d+):(\\d{2})/.exec(txt || '');
            return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : 0;
          };

          // Wait up to 12s for Spotify SPA to render tracklist rows
          for (let i = 0; i < 30; i++) {
            if (document.querySelector('[data-testid="tracklist-row"]')) break;
            await sleep(400);
          }

          const firstRow = document.querySelector('[data-testid="tracklist-row"]');
          if (!firstRow) return [];

          // Find scrollable container
          let scroller = firstRow.parentElement;
          while (scroller && scroller !== document.body) {
            const st = getComputedStyle(scroller);
            if ((st.overflowY === 'auto' || st.overflowY === 'scroll') && scroller.scrollHeight > scroller.clientHeight + 40) {
              break;
            }
            scroller = scroller.parentElement;
          }
          if (!scroller || scroller === document.body) {
            scroller = document.scrollingElement || document.documentElement;
          }

          const byKey = new Map();
          let seqOrder = 0;

          const collectVisible = () => {
            let added = 0;
            const rows = document.querySelectorAll('[data-testid="tracklist-row"]');
            rows.forEach((row) => {
              const linkEl =
                row.querySelector('a[data-testid="internal-track-link"]') ||
                row.querySelector('a[href*="/track/"]') ||
                row.querySelector('[aria-colindex="2"] a');
              const titleEl =
                linkEl ||
                row.querySelector('[aria-colindex="2"] div[dir="auto"]');
              const title = (titleEl?.textContent || '').trim();
              if (!title) return;

              const artistEls = Array.from(row.querySelectorAll('a[href*="/artist/"]'));
              const artist = artistEls.map((a) => (a.textContent || '').trim()).filter(Boolean).join(', ');

              const href = linkEl?.getAttribute('href') || '';
              const trackIdMatch = /\\/track\\/([a-zA-Z0-9]+)/.exec(href);
              const dedupeKey = trackIdMatch
                ? 'id:' + trackIdMatch[1]
                : 'ta:' + title.toLowerCase() + '||' + artist.toLowerCase();

              if (byKey.has(dedupeKey)) return;

              const idxAttr =
                row.getAttribute('aria-rowindex') ||
                row.closest('[aria-rowindex]')?.getAttribute('aria-rowindex');
              const col1Text = (row.querySelector('[aria-colindex="1"]')?.textContent || '').trim();
              const numOrder = idxAttr
                ? parseInt(idxAttr, 10)
                : /^\\d+$/.test(col1Text)
                  ? parseInt(col1Text, 10)
                  : ++seqOrder;

              const cells = row.querySelectorAll('[role="gridcell"]');
              const lastCell = cells.length > 0 ? cells[cells.length - 1] : null;
              const durationSec = parseDur(lastCell?.textContent || '');

              byKey.set(dedupeKey, { order: numOrder, title, artist, durationSec });
              added++;
            });
            return added;
          };

          for (let step = 0; step < 120; step++) {
            const added = collectVisible();
            const prevTop = scroller.scrollTop;
            scroller.scrollTop += 560;
            await sleep(300);
            const atBottom = scroller.scrollTop === prevTop || scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 20;
            if (added === 0 && atBottom) {
              idleSteps++;
              if (idleSteps >= 4) break;
            } else {
              idleSteps = 0;
            }
            if (byKey.size >= 2000) break;
          }
          collectVisible();

          return Array.from(byKey.values())
            .sort((a, b) => a.order - b.order)
            .map(({ title, artist, durationSec }) => ({ title, artist, durationSec }));
        })()
      `);

      return Array.isArray(collected) ? collected : [];
    } catch {
      return [];
    } finally {
      if (!win.isDestroyed()) win.destroy();
    }
  }

  private parseManualTrackList(rawText: string): ParsedSpotifyTrack[] {
    const tracks: ParsedSpotifyTrack[] = [];
    for (const line of rawText.split(/\r?\n/)) {
      const trimmed = line.replace(/^\d+[\.\)]\s*/, '').trim();
      if (!trimmed) continue;
      if (trimmed.includes(' - ') || trimmed.includes(' — ')) {
        const sep = trimmed.includes(' - ') ? ' - ' : ' — ';
        const parts = trimmed.split(sep);
        tracks.push({
          artist: parts[0].trim(),
          title: parts.slice(1).join(sep).trim(),
          durationSec: 0
        });
      } else {
        tracks.push({ artist: '', title: trimmed, durationSec: 0 });
      }
    }
    return tracks;
  }

  private scoreCandidate(
    cand: DbTrack,
    item: ParsedSpotifyTrack,
    cleanArtist: string,
    cleanTitle: string
  ): number {
    const origLower = item.title.toLowerCase();
    const candTitleLower = (cand.title || '').toLowerCase();
    const candArtistLower = (cand.artist || '').toLowerCase();
    const candHay = `${candTitleLower} ${candArtistLower}`;

    const modKeywords = [
      'remix',
      'slowed',
      'reverb',
      'nightcore',
      'sped up',
      'speed up',
      '8d',
      'instrumental',
      'karaoke',
      'cover',
      'mashup',
      'bootleg',
      'live',
      'acoustic',
      'vip',
      'flip',
      'edit',
      'extended'
    ];
    for (const kw of modKeywords) {
      if (!origLower.includes(kw) && candTitleLower.includes(kw)) {
        return -10000; // Strictly reject remixes/slowed/covers when original Spotify track isn't one!
      }
    }

    const coreWords = cleanTitle
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2);
    if (coreWords.length > 0) {
      const matched = coreWords.filter((w) => candHay.includes(w)).length;
      if (coreWords.length <= 2 ? matched < coreWords.length : matched / coreWords.length < 0.7) {
        return -5000;
      }
    }

    let score = 0;
    if (item.durationSec > 40 && cand.duration > 0) {
      const diff = Math.abs(cand.duration - item.durationSec);
      if (diff > Math.max(45, item.durationSec * 0.3)) return -5000;
      if (diff <= 4) score += 1600;
      else if (diff <= 10) score += 1100;
      else if (diff <= 20) score += 500;
      else score -= diff * 10;
    }

    const artistTokens = cleanArtist
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2);
    if (artistTokens.length > 0 && artistTokens.some((w) => candHay.includes(w))) {
      score += 650;
    }

    if (candTitleLower.trim() === cleanTitle.toLowerCase().trim()) {
      score += 450;
    }

    score += Math.min(350, (cand.playbackCount || cand.popularity || 0) / 25000);
    return score;
  }

  /**
   * Finds the best ORIGINAL FULL (non-30s, non-remix) track matching a Spotify track,
   * prioritizing exact original SoundCloud uploads and falling back to official YouTube Music audio.
   */
  private async matchFullTrack(item: ParsedSpotifyTrack): Promise<DbTrack | null> {
    const cleanArtist = cleanQuery(item.artist.split(',')[0] || '');
    const cleanTitle = cleanQuery(item.title);
    const query = `${cleanArtist} ${cleanTitle}`.trim();
    if (!query) return null;

    let bestSc: { track: DbTrack; score: number } | null = null;

    // 1. Primary: SoundCloud full non-snipped tracks (skipping Go+ 30s snippets & remixes!)
    try {
      const scCandidates = await this.soundcloud.search(query, 12);
      const fullSc = scCandidates.filter(
        (t) => (t.duration || 0) >= 45 && (!t.sourceUrl || !this.soundcloud.isUrlKnownSnipped(t.sourceUrl))
      );
      for (const c of fullSc) {
        const s = this.scoreCandidate(c, item, cleanArtist, cleanTitle);
        if (s > 0 && (!bestSc || s > bestSc.score)) {
          bestSc = { track: c, score: s };
        }
      }
      // If we found a strong exact original on SoundCloud, return immediately!
      if (bestSc && bestSc.score >= 1200) {
        return bestSc.track;
      }
    } catch {
      // fall through to YouTube Music
    }

    // 2. YouTube Music official original audio (often cleaner for major-label Spotify tracks!)
    try {
      const ytCandidates = await this.ytdlp.search(`${query} official audio`, 'youtube', 5);
      let bestYt: { track: DbTrack; score: number } | null = null;
      for (const c of ytCandidates) {
        if ((c.duration || 0) < 45) continue;
        const s = this.scoreCandidate(c, item, cleanArtist, cleanTitle);
        if (s > 0 && (!bestYt || s > bestYt.score)) {
          bestYt = { track: c, score: s };
        }
      }
      if (bestYt && (!bestSc || bestYt.score > bestSc.score)) {
        return bestYt.track;
      }
    } catch {
      // ignore
    }

    if (bestSc) return bestSc.track;

    // Last resort if no strict match passed
    try {
      const ytFallback = await this.ytdlp.search(query, 'youtube', 3);
      const fullYt = ytFallback.filter((t) => (t.duration || 0) >= 45);
      if (fullYt.length > 0) return fullYt[0];
    } catch {
      // ignore
    }

    return null;
  }

  private async fetchYandexPlaylist(url: string): Promise<{
    name: string;
    coverUrl: string | null;
    tracks: ParsedSpotifyTrack[];
  }> {
    const target = extractYandexTarget(url);
    if (!target) {
      throw new Error('Некорректная ссылка на плейлист или альбом Яндекс Музыки');
    }

    const headers = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
      'Accept-Language': 'ru-RU,ru;q=0.9',
      Referer: 'https://music.yandex.ru/'
    };

    const parseYmTrackList = (rawTracks: any[]): ParsedSpotifyTrack[] => {
      const out: ParsedSpotifyTrack[] = [];
      for (const entry of rawTracks || []) {
        const t = entry?.track || entry;
        if (!t?.title) continue;
        const artists = Array.isArray(t.artists)
          ? t.artists.map((a: any) => String(a?.name || '').trim()).filter(Boolean).join(', ')
          : '';
        out.push({
          title: String(t.title).trim(),
          artist: artists,
          durationSec: t.durationMs ? Math.round(Number(t.durationMs) / 1000) : 0
        });
      }
      return out;
    };

    const formatYmCover = (uri?: string | null): string | null => {
      if (!uri) return null;
      const clean = String(uri).replace(/^https?:\/\//i, '').replace('%%', '600x600');
      return `https://${clean}`;
    };

    if (target.kind === 'playlist') {
      const endpoints = [
        `https://api.music.yandex.net/users/${encodeURIComponent(target.owner)}/playlists/${target.playlistKind}`,
        `https://music.yandex.ru/handlers/playlist.jsx?owner=${encodeURIComponent(target.owner)}&kinds=${target.playlistKind}`
      ];
      for (const ep of endpoints) {
        try {
          const res = await fetch(ep, { headers, signal: AbortSignal.timeout(8000) });
          if (!res.ok) continue;
          const json: any = await res.json();
          const pl = json?.result || json?.playlist;
          const tracks = parseYmTrackList(pl?.tracks || []);
          if (tracks.length > 0) {
            return {
              name: String(pl?.title || 'Плейлист Яндекс Музыки').trim(),
              coverUrl: formatYmCover(pl?.cover?.uri || pl?.ogImage || pl?.cover?.itemsUri?.[0]),
              tracks
            };
          }
        } catch {
          // try next endpoint
        }
      }
    } else if (target.kind === 'uuid-playlist') {
      try {
        const res = await fetch(`https://api.music.yandex.net/playlist/${encodeURIComponent(target.uuid)}`, {
          headers,
          signal: AbortSignal.timeout(8000)
        });
        if (res.ok) {
          const json: any = await res.json();
          const pl = json?.result;
          const tracks = parseYmTrackList(pl?.tracks || []);
          if (tracks.length > 0) {
            return {
              name: String(pl?.title || 'Плейлист Яндекс Музыки').trim(),
              coverUrl: formatYmCover(pl?.cover?.uri || pl?.ogImage || pl?.cover?.itemsUri?.[0]),
              tracks
            };
          }
        }
      } catch {}
    } else if (target.kind === 'album') {
      try {
        const res = await fetch(`https://api.music.yandex.net/albums/${target.albumId}/with-tracks`, {
          headers,
          signal: AbortSignal.timeout(8000)
        });
        if (res.ok) {
          const json: any = await res.json();
          const alb = json?.result;
          const flatTracks = Array.isArray(alb?.volumes) ? alb.volumes.flat() : [];
          const tracks = parseYmTrackList(flatTracks);
          if (tracks.length > 0) {
            return {
              name: String(alb?.title || 'Альбом Яндекс Музыки').trim(),
              coverUrl: formatYmCover(alb?.coverUri || alb?.ogImage),
              tracks
            };
          }
        }
      } catch {}
    }

    throw new Error('Не удалось загрузить плейлист Яндекс Музыки. Убедитесь, что плейлист публичный.');
  }

  private async importFromSoundCloudUrl(
    url: string,
    onProgress: (ev: SpotifyImportProgress) => void,
    accountId = 'guest'
  ): Promise<SpotifyImportResult> {
    onProgress({ stage: 'fetching', done: 0, total: 0, matched: 0, currentTrack: 'Загрузка плейлиста SoundCloud...' });
    const resolved = await this.soundcloud.resolvePlaylistByUrl(url);
    if (!resolved || resolved.tracks.length === 0) {
      throw new Error('Не удалось загрузить плейлист SoundCloud. Убедитесь, что ссылка ведёт на открытый сет/плейлист.');
    }

    const total = resolved.tracks.length;
    const finalTracks: DbTrack[] = [];
    let done = 0;

    onProgress({ stage: 'matching', playlistName: resolved.name, done: 0, total, matched: 0 });

    for (const t of resolved.tracks) {
      if (t.sourceUrl && !this.soundcloud.isUrlKnownSnipped(t.sourceUrl) && (t.duration || 0) >= 45) {
        finalTracks.push(t);
      } else {
        const alt = await this.matchFullTrack({
          title: t.title,
          artist: t.artist,
          durationSec: t.duration || 0
        });
        finalTracks.push(alt || t);
      }
      done++;
      onProgress({
        stage: 'matching',
        playlistName: resolved.name,
        done,
        total,
        matched: finalTracks.length,
        currentTrack: t.artist ? `${t.artist} — ${t.title}` : t.title
      });
    }

    onProgress({ stage: 'saving', playlistName: resolved.name, done: total, total, matched: finalTracks.length });

    const playlistId = `pl_${crypto.randomBytes(6).toString('hex')}`;
    const finalCover =
      resolved.coverUrl ||
      [...finalTracks].reverse().find((t) => Boolean(t.coverUrl))?.coverUrl ||
      null;
    this.db.createPlaylist(
      playlistId,
      resolved.name,
      `Импортировано из SoundCloud (${finalTracks.length} треков)`,
      finalCover,
      accountId
    );

    const seen = new Set<string>();
    for (const track of finalTracks) {
      if (seen.has(track.id)) continue;
      seen.add(track.id);
      this.db.upsertTrack(track);
      this.db.addTrackToPlaylist(playlistId, track.id);
    }

    onProgress({ stage: 'done', playlistName: resolved.name, done: total, total, matched: seen.size });
    return { playlistId, playlistName: resolved.name, total, matched: seen.size };
  }

  async importFromSpotifyUrl(
    url: string,
    onProgress: (ev: SpotifyImportProgress) => void,
    accountId = 'guest'
  ): Promise<SpotifyImportResult> {
    if (isSoundCloudPlaylistUrl(url)) {
      return this.importFromSoundCloudUrl(url, onProgress, accountId);
    }

    if (extractYandexTarget(url)) {
      onProgress({ stage: 'fetching', done: 0, total: 0, matched: 0, currentTrack: 'Загрузка плейлиста Яндекс Музыки...' });
      const ym = await this.fetchYandexPlaylist(url);
      return this.matchAndCreatePlaylist(ym.name, ym.coverUrl, ym.tracks, onProgress, accountId);
    }

    const parsed = extractSpotifyId(url);
    if (!parsed) {
      throw new Error(
        'Вставьте ссылку на плейлист или альбом Spotify, SoundCloud или Яндекс Музыки'
      );
    }

    onProgress({ stage: 'fetching', done: 0, total: 0, matched: 0 });
    const embed = await this.fetchSpotifyEmbed(parsed.type, parsed.id);
    let tracks = embed.tracks;

    if (tracks.length >= 100) {
      onProgress({
        stage: 'fetching',
        playlistName: embed.name,
        done: 0,
        total: tracks.length,
        matched: 0,
        currentTrack: 'Загрузка полного списка (>100 треков)...'
      });
      const fullTracks = await this.fetchFullSpotifyTracksViaBrowser(parsed.type, parsed.id);
      if (fullTracks.length > tracks.length) {
        tracks = fullTracks;
      }
    }

    return this.matchAndCreatePlaylist(embed.name, embed.coverUrl, tracks, onProgress, accountId);
  }

  async importFromTextList(
    playlistName: string,
    rawList: string,
    onProgress: (ev: SpotifyImportProgress) => void,
    accountId = 'guest'
  ): Promise<SpotifyImportResult> {
    const tracks = this.parseManualTrackList(rawList);
    if (tracks.length === 0) {
      throw new Error('Добавьте хотя бы одну строчку в формате «Исполнитель - Название»');
    }
    return this.matchAndCreatePlaylist(playlistName.trim() || 'Импорт из Spotify', null, tracks, onProgress, accountId);
  }

  private async matchAndCreatePlaylist(
    playlistName: string,
    coverUrl: string | null,
    items: ParsedSpotifyTrack[],
    onProgress: (ev: SpotifyImportProgress) => void,
    accountId = 'guest'
  ): Promise<SpotifyImportResult> {
    const total = items.length;
    const matchedByIdx: Array<DbTrack | null> = new Array(total).fill(null);
    let done = 0;
    let matched = 0;
    let cursor = 0;

    onProgress({ stage: 'matching', playlistName, done: 0, total, matched: 0 });

    const concurrency = 4;
    const worker = async () => {
      while (true) {
        const i = cursor++;
        if (i >= total) break;
        const item = items[i];
        const found = await this.matchFullTrack(item);
        if (found) {
          matchedByIdx[i] = found;
          matched++;
        }
        done++;
        onProgress({
          stage: 'matching',
          playlistName,
          done,
          total,
          matched,
          currentTrack: item.artist ? `${item.artist} — ${item.title}` : item.title
        });
      }
    };

    await Promise.all(Array.from({ length: Math.min(concurrency, total) }, () => worker()));

    const finalTracks = matchedByIdx.filter((t): t is DbTrack => Boolean(t));
    if (finalTracks.length === 0) {
      throw new Error('Не удалось найти полные треки на SoundCloud/YouTube. Проверьте подключение или VPN.');
    }

    onProgress({ stage: 'saving', playlistName, done: total, total, matched });

    const playlistId = `pl_${crypto.randomBytes(6).toString('hex')}`;
    const finalCover =
      coverUrl ||
      [...finalTracks].reverse().find((t) => Boolean(t.coverUrl))?.coverUrl ||
      null;
    this.db.createPlaylist(
      playlistId,
      playlistName,
      `Импортировано (${finalTracks.length}/${total} треков)`,
      finalCover,
      accountId
    );

    const seen = new Set<string>();
    for (const track of finalTracks) {
      if (seen.has(track.id)) continue;
      seen.add(track.id);
      this.db.upsertTrack(track);
      this.db.addTrackToPlaylist(playlistId, track.id);
    }

    onProgress({ stage: 'done', playlistName, done: total, total, matched: seen.size });
    return { playlistId, playlistName, total, matched: seen.size };
  }
}
