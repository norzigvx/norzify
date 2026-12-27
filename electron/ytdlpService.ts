import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { DbTrack, TrackSource } from './database';
import type { ProxyService } from './proxyService';

export interface DownloadProgressEvent {
  trackId: string;
  progress: number;
  status: 'downloading' | 'embedding' | 'done' | 'error';
  error?: string;
}

export interface ResolvedStream {
  url: string;
  ext: string;
  protocol: string;
  httpHeaders: Record<string, string>;
  isHls: boolean;
  sourceUrl: string;
}

export class YtDlpService {
  private ytdlpBin: string;
  private ffmpegBin: string;
  private offlineDir: string;
  private streamCache = new Map<string, { info: ResolvedStream; expiresAt: number }>();
  private inFlight = new Map<string, Promise<ResolvedStream>>();
  private proxyService?: ProxyService;

  setProxyService(proxy: ProxyService): void {
    this.proxyService = proxy;
  }

  constructor(userDataDir: string) {
    this.offlineDir = path.join(userDataDir, 'offline-vault');
    fs.mkdirSync(this.offlineDir, { recursive: true });
    this.ytdlpBin = this.resolveBinary('yt-dlp');
    this.ffmpegBin = this.resolveBinary('ffmpeg');
  }

  getFfmpegPath(): string {
    return this.ffmpegBin;
  }

  getYtDlpPath(): string {
    return this.ytdlpBin;
  }

  private resolveBinary(name: 'yt-dlp' | 'ffmpeg'): string {
    const exe = process.platform === 'win32' ? `${name}.exe` : name;
    const candidates = [
      path.join(process.resourcesPath || '', 'bin', exe),
      path.join(path.dirname(process.execPath), 'resources', 'bin', exe),
      path.join(process.cwd(), 'bin', exe),
      path.join(process.env.LOCALAPPDATA || '', 'norziMP3', 'bin', exe)
    ];
    for (const c of candidates) {
      if (c && fs.existsSync(c)) return c;
    }
    return exe;
  }

  private runCommand(args: string[], timeoutMs = 15000): Promise<string> {
    const finalArgs = [...(this.proxyService?.getYtDlpProxyArgs() || []), ...args];
    return new Promise((resolve, reject) => {
      const proc = spawn(this.ytdlpBin, finalArgs, {
        windowsHide: true,
        env: {
          ...process.env,
          PYTHONUTF8: '1',
          PYTHONIOENCODING: 'utf-8'
        }
      });
      let stdout = '';
      let stderr = '';
      const timer = setTimeout(() => {
        proc.kill();
        reject(new Error('yt-dlp timeout'));
      }, timeoutMs);

      proc.stdout.on('data', (chunk) => {
        stdout += chunk.toString('utf8');
      });
      proc.stderr.on('data', (chunk) => {
        stderr += chunk.toString('utf8');
      });
      proc.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
      proc.on('close', (code) => {
        clearTimeout(timer);
        if (code === 0) resolve(stdout);
        else reject(new Error(stderr.trim() || `yt-dlp exited with code ${code}`));
      });
    });
  }

  private assertSafeExternalUrl(rawUrl: string): string {
    const trimmed = String(rawUrl || '').trim();
    if (!trimmed || trimmed.startsWith('-')) {
      throw new Error('Некорректный URL аудиоисточника');
    }
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      throw new Error('Некорректный URL аудиоисточника');
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error('Разрешены только HTTP/HTTPS ссылки');
    }
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^\d{1,3}(\.\d{1,3}){3}$/.test(host) ||
      host.includes(':')
    ) {
      throw new Error('Запрещён доступ к локальным адресам');
    }
    return parsed.toString();
  }

  /**
   * Search YouTube strictly filtered for music/audio tracks (ignores long podcasts/streams unless direct URL)
   * or SoundCloud tracks/sets.
   */
  async search(query: string, source: 'youtube' | 'soundcloud', limit = 12): Promise<DbTrack[]> {
    const trimmed = query.trim();
    if (!trimmed) return [];

    const isDirectUrl = /^https?:\/\//i.test(trimmed);
    const searchExpr = isDirectUrl
      ? this.assertSafeExternalUrl(trimmed)
      : source === 'youtube'
        ? `ytsearch${limit}:${trimmed} audio`
        : `scsearch${limit}:${trimmed}`;

    const args = [
      '--dump-json',
      '--flat-playlist',
      '--encoding',
      'utf-8',
      '--no-warnings',
      '--ignore-errors',
      '--skip-download',
      '--',
      searchExpr
    ];

    const out = await this.runCommand(args, 24000);
    const lines = out
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const results: DbTrack[] = [];
    for (const line of lines) {
      try {
        const item = JSON.parse(line);
        const duration = Number(item.duration) || 0;

        if (source === 'youtube' && !isDirectUrl) {
          if (item.is_live || item.live_status === 'is_live') continue;
          if (duration > 900 || (duration > 0 && duration < 30)) continue;
          const titleLower = String(item.title || '').toLowerCase();
          if (
            titleLower.includes('full podcast') ||
            titleLower.includes('10 hours') ||
            titleLower.includes('livestream')
          ) {
            continue;
          }
        }

        const rawUrl: string =
          item.webpage_url ||
          item.url ||
          (source === 'youtube' && item.id ? `https://www.youtube.com/watch?v=${item.id}` : '');
        if (!rawUrl) continue;

        const id = `${source}_${crypto.createHash('sha1').update(rawUrl).digest('hex').slice(0, 14)}`;
        const thumb =
          item.thumbnail ||
          (Array.isArray(item.thumbnails) && item.thumbnails.length > 0
            ? item.thumbnails[item.thumbnails.length - 1].url
            : source === 'youtube' && item.id
              ? `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`
              : null);

        const rawDate = item.release_date || item.upload_date || (item.release_year ? String(item.release_year) : null);
        const releaseDate = rawDate ? String(rawDate).trim() : null;

        results.push({
          id,
          title: String(item.track || item.title || 'Unknown Track').trim(),
          artist: String(item.artist || item.uploader || item.channel || 'Unknown Artist')
            .replace(/\s*-\s*Topic$/i, '')
            .trim(),
          album: String(item.album || (source === 'youtube' ? 'YouTube Music' : 'SoundCloud')),
          duration,
          source: source as TrackSource,
          sourceUrl: rawUrl,
          localPath: null,
          coverUrl: thumb,
          isOfflineReady: false,
          isLiked: false,
          replayGainDb: 0,
          addedAt: Date.now(),
          lastPlayedAt: null,
          playCount: 0,
          playbackCount: Number(item.view_count) || 0,
          popularity: Number(item.view_count) || 0,
          releaseDate
        });
      } catch {
        // skip malformed json lines
      }
    }
    results.sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
    return results;
  }

  invalidateStream(sourceUrl: string): void {
    this.streamCache.delete(sourceUrl);
  }

  /**
   * Fast, deduplicated stream resolver using lightweight --print instead of massive JSON dump.
   * Deduplicates concurrent prefetch + play requests for the same URL.
   */
  async getStreamInfo(sourceUrl: string): Promise<ResolvedStream> {
    const cached = this.streamCache.get(sourceUrl);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.info;
    }

    const existingFlight = this.inFlight.get(sourceUrl);
    if (existingFlight) {
      return existingFlight;
    }

    const promise = this.resolveFresh(sourceUrl).finally(() => {
      this.inFlight.delete(sourceUrl);
    });
    this.inFlight.set(sourceUrl, promise);
    return promise;
  }

  prefetch(sourceUrl: string): void {
    if (!sourceUrl) return;
    const cached = this.streamCache.get(sourceUrl);
    if (cached && cached.expiresAt > Date.now()) return;
    if (this.inFlight.has(sourceUrl)) return;
    if (this.inFlight.size >= 3) return; // keep CPU/network light
    this.getStreamInfo(sourceUrl).catch(() => {});
  }

  private async resolveFresh(sourceUrl: string): Promise<ResolvedStream> {
    const safeUrl = this.assertSafeExternalUrl(sourceUrl);
    const args = [
      '-f',
      'bestaudio[protocol^=http][protocol!*=m3u8][ext=m4a]/bestaudio[protocol^=http][protocol!*=m3u8][ext=mp3]/bestaudio[protocol^=http][protocol!*=m3u8][ext=webm]/bestaudio[protocol^=http][protocol!*=m3u8]/bestaudio',
      '--no-playlist',
      '--no-warnings',
      '--print',
      '%(ext)s|||%(protocol)s|||%(url)s',
      '--',
      safeUrl
    ];

    const out = await this.runCommand(args, 20000);
    const line = out
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l.includes('|||http'));

    if (!line) {
      throw new Error('Не удалось получить аудиопоток');
    }

    const [extRaw, protoRaw, streamUrl] = line.split('|||');
    const ext = (extRaw || 'm4a').trim();
    const protocol = (protoRaw || 'https').trim();
    const isHls =
      protocol.toLowerCase().includes('m3u8') ||
      streamUrl.toLowerCase().includes('.m3u8') ||
      streamUrl.toLowerCase().includes('/hls');

    const info: ResolvedStream = {
      url: streamUrl.trim(),
      ext,
      protocol,
      httpHeaders: {},
      isHls,
      sourceUrl
    };

    if (this.streamCache.size > 100) {
      const oldest = this.streamCache.keys().next().value;
      if (oldest) this.streamCache.delete(oldest);
    }
    this.streamCache.set(sourceUrl, {
      info,
      expiresAt: Date.now() + 25 * 60 * 1000
    });
    return info;
  }

  /**
   * Single-shot YouTube Official Audio search + stream URL resolution in ONE yt-dlp invocation (~3-4s instead of 7s+).
   */
  async resolveYoutubeSearchDirect(query: string): Promise<ResolvedStream> {
    const cleanQ = query.replace(/\(.*?\)|\[.*?\]/g, '').trim();
    if (!cleanQ) throw new Error('Пустой запрос для YouTube');
    const cacheKey = `ytdirect:${cleanQ.toLowerCase()}`;

    const cached = this.streamCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.info;
    }

    const existingFlight = this.inFlight.get(cacheKey);
    if (existingFlight) {
      return existingFlight;
    }

    const run = async (): Promise<ResolvedStream> => {
      const args = [
        '-f',
        'bestaudio[protocol^=http][protocol!*=m3u8][ext=m4a]/bestaudio[protocol^=http][protocol!*=m3u8][ext=mp3]/bestaudio[protocol^=http][protocol!*=m3u8][ext=webm]/bestaudio[protocol^=http][protocol!*=m3u8]/bestaudio',
        '--no-playlist',
        '--no-warnings',
        '--print',
        '%(ext)s|||%(protocol)s|||%(url)s',
        '--',
        `ytsearch1:${cleanQ} official audio`
      ];

      const out = await this.runCommand(args, 20000);
      const line = out
        .split(/\r?\n/)
        .map((l) => l.trim())
        .find((l) => l.includes('|||http'));

      if (!line) {
        throw new Error('Не удалось найти оригинальную аудиодорожку на YouTube');
      }

      const [extRaw, protoRaw, streamUrl] = line.split('|||');
      const ext = (extRaw || 'm4a').trim();
      const protocol = (protoRaw || 'https').trim();
      const isHls =
        protocol.toLowerCase().includes('m3u8') ||
        streamUrl.toLowerCase().includes('.m3u8') ||
        streamUrl.toLowerCase().includes('/hls');

      const info: ResolvedStream = {
        url: streamUrl.trim(),
        ext,
        protocol,
        httpHeaders: {},
        isHls,
        sourceUrl: cacheKey
      };

      if (this.streamCache.size > 100) {
        const oldest = this.streamCache.keys().next().value;
        if (oldest) this.streamCache.delete(oldest);
      }
      this.streamCache.set(cacheKey, {
        info,
        expiresAt: Date.now() + 25 * 60 * 1000
      });
      return info;
    };

    const promise = run().finally(() => {
      this.inFlight.delete(cacheKey);
    });
    this.inFlight.set(cacheKey, promise);
    return promise;
  }

  /**
   * Download online track to local Offline Vault as .m4a with embedded metadata & thumbnail cover.
   */
  downloadTrack(
    track: DbTrack,
    onProgress: (ev: DownloadProgressEvent) => void
  ): Promise<string> {
    return new Promise((resolve, reject) => {
      if (!track.sourceUrl) {
        reject(new Error('Track has no sourceUrl'));
        return;
      }

      let safeUrl: string;
      try {
        safeUrl = this.assertSafeExternalUrl(track.sourceUrl);
      } catch (err: any) {
        reject(err);
        return;
      }

      const safeBase = String(track.id || 'track').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'track';
      const outputTemplate = path.join(this.offlineDir, `${safeBase}.%(ext)s`);
      const expectedM4a = path.join(this.offlineDir, `${safeBase}.m4a`);

      const args = [
        '-f',
        'bestaudio[ext=m4a]/bestaudio',
        '--extract-audio',
        '--audio-format',
        'm4a',
        '--audio-quality',
        '0',
        '--embed-metadata',
        '--embed-thumbnail',
        '--no-playlist',
        '--newline',
        '--ffmpeg-location',
        path.dirname(this.ffmpegBin),
        '-o',
        outputTemplate,
        '--',
        safeUrl
      ];

      onProgress({ trackId: track.id, progress: 2, status: 'downloading' });
      const finalArgs = [...(this.proxyService?.getYtDlpProxyArgs() || []), ...args];
      const proc = spawn(this.ytdlpBin, finalArgs, { windowsHide: true });

      proc.stdout.on('data', (chunk) => {
        const text = chunk.toString('utf8');
        const m = /\[download\]\s+(\d+(?:\.\d+)?)%/.exec(text);
        if (m) {
          const pct = Math.min(92, Math.max(2, parseFloat(m[1])));
          onProgress({ trackId: track.id, progress: pct, status: 'downloading' });
        } else if (
          text.includes('[ExtractAudio]') ||
          text.includes('[EmbedThumbnail]') ||
          text.includes('[Metadata]')
        ) {
          onProgress({ trackId: track.id, progress: 95, status: 'embedding' });
        }
      });

      let stderr = '';
      proc.stderr.on('data', (chunk) => {
        stderr += chunk.toString('utf8');
      });

      proc.on('error', (err) => {
        onProgress({ trackId: track.id, progress: 0, status: 'error', error: err.message });
        reject(err);
      });

      proc.on('close', (code) => {
        if (code === 0 && fs.existsSync(expectedM4a)) {
          onProgress({ trackId: track.id, progress: 100, status: 'done' });
          resolve(expectedM4a);
        } else {
          const files = fs.readdirSync(this.offlineDir).filter((f) => f.startsWith(safeBase + '.'));
          if (code === 0 && files.length > 0) {
            const fullPath = path.join(this.offlineDir, files[0]);
            onProgress({ trackId: track.id, progress: 100, status: 'done' });
            resolve(fullPath);
            return;
          }
          const msg = stderr.trim() || `Download failed (code ${code})`;
          onProgress({ trackId: track.id, progress: 0, status: 'error', error: msg });
          reject(new Error(msg));
        }
      });
    });
  }
}
