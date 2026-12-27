import http from 'http';
import https from 'https';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { URL } from 'url';
import { ResolvedStream } from './ytdlpService';
import type { ProxyService } from './proxyService';

const MIME_MAP: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.flac': 'audio/flac',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.mp4': 'audio/mp4',
  '.opus': 'audio/webm',
  '.aac': 'audio/aac',
  '.webm': 'audio/webm',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif'
};

const ALLOWED_MEDIA_HOST_SUFFIXES = [
  'sndcdn.com',
  'soundcloud.com',
  'soundcloud.cloud',
  'googlevideo.com',
  'ytimg.com',
  'ggpht.com',
  'yandex.net',
  'yandex.ru',
  'supabase.co',
  'googleusercontent.com',
  'scdn.co',
  'mzstatic.com',
  'deezer.com',
  'dzcdn.net',
  'akamaized.net',
  'cloudfront.net',
  'fastly.net'
];

function isAllowedRemoteMediaUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase().replace(/\.$/, '');
    if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return false;
    // Block raw IPv4 / IPv6 literals (loopback, RFC1918, cloud metadata 169.254.169.254, etc.)
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':')) return false;
    return ALLOWED_MEDIA_HOST_SUFFIXES.some((s) => host === s || host.endsWith(`.${s}`));
  } catch {
    return false;
  }
}

function getAllowedCorsOrigin(req: http.IncomingMessage): string | null {
  const origin = req.headers.origin;
  if (!origin) return null;
  if (origin === 'null') return 'null';
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return origin;
  return null;
}

/**
 * High-speed Local HTTP Streaming & HLS CORS Proxy (hardened):
 * - Per-session secret token (?st=...) required on every endpoint
 * - /file?path=...         -> Local audio/image files strictly checked via realpath against allowlist
 * - /stream/<token>        -> Direct progressive HTTP audio
 * - /hls/<token>.m3u8      -> Rewrites HLS .m3u8 playlist URLs through /raw with session token
 * - /raw?url=...           -> HTTPS-only media CDN allowlist proxy (blocks SSRF & private IPs)
 */
export class LocalAudioServer {
  private server: http.Server | null = null;
  private port = 0;
  private readonly sessionToken = crypto.randomBytes(24).toString('hex');
  private allowedLocalFiles = new Set<string>();
  private allowedRoots: string[] = [];
  private streamTokens = new Map<string, ResolvedStream>();
  private m3u8Cache = new Map<string, { body: string; expiresAt: number }>();
  private segmentCache = new Map<string, { buf: Buffer; contentType: string; expiresAt: number }>();
  private segmentCacheBytes = 0;
  private readonly maxSegmentCacheBytes = 10 * 1024 * 1024;
  private sweepTimer: NodeJS.Timeout | null = null;
  private httpsAgent = new https.Agent({ keepAlive: true, keepAliveMsecs: 15000, maxSockets: 24, maxFreeSockets: 6 });
  private httpAgent = new http.Agent({ keepAlive: true, keepAliveMsecs: 15000, maxSockets: 24, maxFreeSockets: 6 });
  private onStreamInvalidated?: (sourceUrl: string) => void;
  private proxyService?: ProxyService;

  setProxyService(proxy: ProxyService): void {
    this.proxyService = proxy;
  }

  trimCaches(aggressive = false): void {
    const now = Date.now();
    for (const [k, v] of this.m3u8Cache) {
      if (v.expiresAt <= now) this.m3u8Cache.delete(k);
    }
    for (const [k, v] of this.segmentCache) {
      if (v.expiresAt <= now) {
        this.segmentCacheBytes = Math.max(0, this.segmentCacheBytes - v.buf.length);
        this.segmentCache.delete(k);
      }
    }
    if (aggressive) {
      while (this.segmentCache.size > 4) {
        const oldest = this.segmentCache.keys().next().value;
        if (!oldest) break;
        const item = this.segmentCache.get(oldest);
        if (item) this.segmentCacheBytes = Math.max(0, this.segmentCacheBytes - item.buf.length);
        this.segmentCache.delete(oldest);
      }
    }
  }

  allowRootDir(dirPath: string): void {
    try {
      if (!dirPath || !fs.existsSync(dirPath)) return;
      const real = fs.realpathSync(dirPath);
      const norm = real.endsWith(path.sep) ? real : real + path.sep;
      const key = process.platform === 'win32' ? norm.toLowerCase() : norm;
      if (!this.allowedRoots.includes(key)) {
        this.allowedRoots.push(key);
      }
    } catch {
      // ignore invalid dir
    }
  }

  private isAllowedLocalFile(filePath: string): string | null {
    try {
      const ext = path.extname(filePath).toLowerCase();
      if (!MIME_MAP[ext]) return null;
      if (!fs.existsSync(filePath)) return null;
      const real = fs.realpathSync(filePath);
      const cmp = process.platform === 'win32' ? real.toLowerCase() : real;
      if (this.allowedLocalFiles.has(cmp)) return real;
      if (this.allowedRoots.some((root) => cmp.startsWith(root))) return real;
      return null;
    } catch {
      return null;
    }
  }

  setOnStreamInvalidated(cb: (sourceUrl: string) => void): void {
    this.onStreamInvalidated = cb;
  }

  async start(): Promise<number> {
    return new Promise((resolve, reject) => {
      this.server = http.createServer((req, res) => {
        const corsOrigin = getAllowedCorsOrigin(req);
        if (corsOrigin) {
          res.setHeader('Access-Control-Allow-Origin', corsOrigin);
          res.setHeader('Vary', 'Origin');
        }
        res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Range, Content-Type, X-Norzi-Token');
        res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Accept-Ranges, Content-Length, Content-Type');

        if (req.method === 'OPTIONS') {
          res.writeHead(204);
          res.end();
          return;
        }

        if (req.method !== 'GET' && req.method !== 'HEAD') {
          res.writeHead(405);
          res.end('Method not allowed');
          return;
        }

        try {
          const parsed = new URL(req.url || '/', `http://127.0.0.1:${this.port}`);
          const providedToken = parsed.searchParams.get('st') || String(req.headers['x-norzi-token'] || '');
          const tokenValid =
            providedToken.length === this.sessionToken.length &&
            crypto.timingSafeEqual(Buffer.from(providedToken), Buffer.from(this.sessionToken));
          if (!tokenValid) {
            res.writeHead(403);
            res.end('Forbidden');
            return;
          }

          if (parsed.pathname === '/file') {
            const filePath = parsed.searchParams.get('path');
            if (!filePath) {
              res.writeHead(400);
              res.end('Missing path');
              return;
            }
            const safeRealPath = this.isAllowedLocalFile(filePath);
            if (!safeRealPath) {
              res.writeHead(403);
              res.end('Forbidden');
              return;
            }
            this.serveLocalFile(safeRealPath, req, res);
            return;
          }

          if (parsed.pathname === '/raw') {
            const targetUrl = parsed.searchParams.get('url');
            if (!targetUrl) {
              res.writeHead(400);
              res.end('Missing url');
              return;
            }
            if (!isAllowedRemoteMediaUrl(targetUrl)) {
              res.writeHead(403);
              res.end('Forbidden host');
              return;
            }
            const cachedSeg = this.segmentCache.get(targetUrl);
            if (cachedSeg && cachedSeg.expiresAt > Date.now() && !req.headers.range) {
              const hdrs: Record<string, string> = {
                'Content-Type': cachedSeg.contentType,
                'Content-Length': String(cachedSeg.buf.length),
                'Cache-Control': 'public, max-age=300'
              };
              if (corsOrigin) hdrs['Access-Control-Allow-Origin'] = corsOrigin;
              res.writeHead(200, hdrs);
              res.end(cachedSeg.buf);
              return;
            }
            this.proxyRaw(targetUrl, {}, req, res, 0);
            return;
          }

          if (parsed.pathname.startsWith('/hls/') && parsed.pathname.endsWith('.m3u8')) {
            const token = parsed.pathname.slice('/hls/'.length, -'.m3u8'.length);
            const info = this.streamTokens.get(token);
            if (!info) {
              res.writeHead(404);
              res.end('HLS token expired');
              return;
            }
            this.serveRewrittenM3u8(info, req, res);
            return;
          }

          if (parsed.pathname.startsWith('/stream/')) {
            const token = parsed.pathname.slice('/stream/'.length);
            const info = this.streamTokens.get(token);
            if (!info) {
              res.writeHead(404);
              res.end('Stream token expired');
              return;
            }
            this.proxyRaw(info.url, info.httpHeaders, req, res, 0, info.ext, 0, info.sourceUrl);
            return;
          }

          res.writeHead(404);
          res.end('Not found');
        } catch (err) {
          if (!res.headersSent) {
            res.writeHead(500);
            res.end(String(err));
          }
        }
      });

      this.server.on('error', reject);
      this.server.listen(0, '127.0.0.1', () => {
        const addr = this.server?.address();
        if (addr && typeof addr === 'object') {
          this.port = addr.port;
          if (!this.sweepTimer) {
            this.sweepTimer = setInterval(() => this.trimCaches(false), 120000);
          }
          resolve(this.port);
        } else {
          reject(new Error('Failed to bind local audio server'));
        }
      });
    });
  }

  getLocalFileUrl(filePath: string): string {
    try {
      const ext = path.extname(filePath).toLowerCase();
      if (MIME_MAP[ext] && fs.existsSync(filePath)) {
        const real = fs.realpathSync(filePath);
        const key = process.platform === 'win32' ? real.toLowerCase() : real;
        this.allowedLocalFiles.add(key);
      }
    } catch {
      // ignore
    }
    return `http://127.0.0.1:${this.port}/file?path=${encodeURIComponent(filePath)}&st=${this.sessionToken}`;
  }

  registerStream(info: ResolvedStream): string {
    if (this.streamTokens.size > 45) {
      const oldestKey = this.streamTokens.keys().next().value;
      if (oldestKey) this.streamTokens.delete(oldestKey);
    }
    const token = crypto.randomBytes(10).toString('hex');
    this.streamTokens.set(token, info);
    if (info.isHls) {
      // Pre-warm m3u8 + first audio segment immediately in background
      this.warmHlsStream(info).catch(() => {});
      return `http://127.0.0.1:${this.port}/hls/${token}.m3u8?st=${this.sessionToken}`;
    }
    return `http://127.0.0.1:${this.port}/stream/${token}?st=${this.sessionToken}`;
  }

  /**
   * Pre-fetches and caches the rewritten .m3u8 manifest AND the first 2 audio segments in RAM
   * so hls.js starts audio playback in <50ms instead of waiting for 3 sequential roundtrips!
   */
  async warmHlsStream(info: ResolvedStream): Promise<string> {
    const cached = this.m3u8Cache.get(info.url);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.body;
    }

    const doFetch = (u: string, init?: RequestInit) =>
      this.proxyService ? this.proxyService.fetch(u, init) : fetch(u, init);

    const upRes = await doFetch(info.url, {
      headers: {
        'User-Agent':
          info.httpHeaders['User-Agent'] ||
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });
    if (!upRes.ok) throw new Error(`HTTP ${upRes.status}`);

    const rawText = await upRes.text();
    const base = info.url;
    const firstSegments: string[] = [];

    const lines = rawText.split(/\r?\n/).map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        return line.replace(/URI="([^"]+)"/g, (_, uri) => {
          const abs = new URL(uri, base).toString();
          if (firstSegments.length < 2) firstSegments.push(abs);
          return `URI="http://127.0.0.1:${this.port}/raw?url=${encodeURIComponent(abs)}&st=${this.sessionToken}"`;
        });
      }
      const abs = new URL(trimmed, base).toString();
      if (firstSegments.length < 2) firstSegments.push(abs);
      return `http://127.0.0.1:${this.port}/raw?url=${encodeURIComponent(abs)}&st=${this.sessionToken}`;
    });

    const rewritten = lines.join('\n');
    if (this.m3u8Cache.size > 25) {
      const oldest = this.m3u8Cache.keys().next().value;
      if (oldest) this.m3u8Cache.delete(oldest);
    }
    this.m3u8Cache.set(info.url, { body: rewritten, expiresAt: Date.now() + 3 * 60 * 1000 });

    // Fire-and-forget RAM pre-warm of the first 2 segments (strictly capped at 10 MB total)
    for (const segUrl of firstSegments) {
      if (!this.segmentCache.has(segUrl)) {
        doFetch(segUrl, {
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
        })
          .then(async (r) => {
            if (!r.ok) return;
            const arr = await r.arrayBuffer();
            if (arr.byteLength > 2 * 1024 * 1024) return;
            const buf = Buffer.from(arr);
            while (
              this.segmentCache.size >= 12 ||
              (this.segmentCacheBytes + buf.length > this.maxSegmentCacheBytes && this.segmentCache.size > 0)
            ) {
              const oldest = this.segmentCache.keys().next().value;
              if (!oldest) break;
              const prev = this.segmentCache.get(oldest);
              if (prev) this.segmentCacheBytes = Math.max(0, this.segmentCacheBytes - prev.buf.length);
              this.segmentCache.delete(oldest);
            }
            this.segmentCache.set(segUrl, {
              buf,
              contentType: r.headers.get('content-type') || 'audio/mpeg',
              expiresAt: Date.now() + 2 * 60 * 1000
            });
            this.segmentCacheBytes += buf.length;
          })
          .catch(() => {});
      }
    }

    return rewritten;
  }

  private async serveRewrittenM3u8(
    info: ResolvedStream,
    req: http.IncomingMessage,
    res: http.ServerResponse
  ): Promise<void> {
    try {
      const rewritten = await this.warmHlsStream(info);
      const corsOrigin = getAllowedCorsOrigin(req);
      const hdrs: Record<string, string> = {
        'Content-Type': 'application/vnd.apple.mpegurl',
        'Cache-Control': 'no-cache'
      };
      if (corsOrigin) hdrs['Access-Control-Allow-Origin'] = corsOrigin;
      res.writeHead(200, hdrs);
      res.end(rewritten);
    } catch (err: any) {
      this.m3u8Cache.delete(info.url);
      if (info.sourceUrl) this.onStreamInvalidated?.(info.sourceUrl);
      if (!res.headersSent) {
        res.writeHead(502);
        res.end(err?.message || 'm3u8 proxy error');
      }
    }
  }

  private serveLocalFile(filePath: string, req: http.IncomingMessage, res: http.ServerResponse): void {
    const stat = fs.statSync(filePath);
    const total = stat.size;
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_MAP[ext] || 'audio/mpeg';
    const range = req.headers.range;

    if (range) {
      const match = /bytes=(\d+)-(\d*)/.exec(range);
      const start = match ? parseInt(match[1], 10) : 0;
      const end = match && match[2] ? Math.min(parseInt(match[2], 10), total - 1) : total - 1;
      const chunkSize = end - start + 1;

      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${total}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': contentType
      });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      fs.createReadStream(filePath, { start, end }).pipe(res);
    } else {
      res.writeHead(200, {
        'Content-Length': total,
        'Accept-Ranges': 'bytes',
        'Content-Type': contentType
      });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      fs.createReadStream(filePath).pipe(res);
    }
  }

  private proxyRaw(
    targetUrl: string,
    extraHeaders: Record<string, string>,
    req: http.IncomingMessage,
    res: http.ServerResponse,
    redirects: number,
    extHint?: string,
    socketRetry = 0,
    sourceUrl?: string
  ): void {
    if (redirects > 5) {
      res.writeHead(502);
      res.end('Too many redirects');
      return;
    }

    if (!isAllowedRemoteMediaUrl(targetUrl)) {
      res.writeHead(403);
      res.end('Forbidden host');
      return;
    }

    const parsed = new URL(targetUrl);
    const isHttps = parsed.protocol === 'https:';
    const transport = isHttps ? https : http;
    const headers: Record<string, string> = {
      'User-Agent':
        extraHeaders['User-Agent'] ||
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Accept: '*/*'
    };
    if (extraHeaders['Referer']) headers['Referer'] = extraHeaders['Referer'];
    if (extraHeaders['Origin']) headers['Origin'] = extraHeaders['Origin'];
    if (extraHeaders['Cookie']) headers['Cookie'] = extraHeaders['Cookie'];
    if (req.headers.range) headers['Range'] = req.headers.range;

    let reqClosed = false;
    const onReqClose = () => {
      reqClosed = true;
      upstream.destroy();
    };
    req.once('close', onReqClose);

    const proxyAgent = this.proxyService?.getAgentForUrl(targetUrl);
    const upstream = transport.request(
      {
        hostname: parsed.hostname,
        port: parsed.port,
        path: parsed.pathname + parsed.search,
        method: req.method === 'HEAD' ? 'HEAD' : 'GET',
        agent: proxyAgent || (isHttps ? this.httpsAgent : this.httpAgent),
        timeout: 15000,
        headers
      },
      (upRes) => {
        const status = upRes.statusCode || 200;

        if ([301, 302, 303, 307, 308].includes(status) && upRes.headers.location) {
          req.removeListener('close', onReqClose);
          upRes.resume();
          const nextUrl = new URL(upRes.headers.location, targetUrl).toString();
          this.proxyRaw(nextUrl, extraHeaders, req, res, redirects + 1, extHint, socketRetry, sourceUrl);
          return;
        }

        if ((status === 401 || status === 403 || status === 404 || status === 410) && sourceUrl) {
          this.onStreamInvalidated?.(sourceUrl);
        }

        const fallbackMime = extHint ? MIME_MAP['.' + extHint.toLowerCase()] || 'audio/mp4' : 'application/octet-stream';
        const corsOrigin = getAllowedCorsOrigin(req);
        const outHeaders: Record<string, string | string[]> = {
          'Accept-Ranges': 'bytes',
          'Content-Type': upRes.headers['content-type'] || fallbackMime
        };
        if (corsOrigin) outHeaders['Access-Control-Allow-Origin'] = corsOrigin;
        if (upRes.headers['content-length']) outHeaders['Content-Length'] = upRes.headers['content-length'];
        if (upRes.headers['content-range']) outHeaders['Content-Range'] = upRes.headers['content-range'];

        res.writeHead(status, outHeaders);
        if (req.method === 'HEAD') {
          upRes.resume();
          res.end();
          return;
        }
        upRes.pipe(res);
      }
    );

    upstream.on('timeout', () => {
      upstream.destroy(new Error('Upstream socket timeout'));
    });

    upstream.on('error', (err: any) => {
      req.removeListener('close', onReqClose);
      if (reqClosed || res.headersSent) return;

      const code = String(err?.code || '');
      const msg = String(err?.message || '');
      const isTransientSocket =
        code === 'ECONNRESET' ||
        code === 'EPIPE' ||
        code === 'ETIMEDOUT' ||
        msg.includes('socket hang up') ||
        msg.includes('Upstream socket timeout');

      if (isTransientSocket && socketRetry < 1) {
        if (isHttps) {
          this.httpsAgent.destroy();
          this.httpsAgent = new https.Agent({ keepAlive: true, keepAliveMsecs: 15000, maxSockets: 32, maxFreeSockets: 10 });
        } else {
          this.httpAgent.destroy();
          this.httpAgent = new http.Agent({ keepAlive: true, keepAliveMsecs: 15000, maxSockets: 32, maxFreeSockets: 10 });
        }
        this.proxyRaw(targetUrl, extraHeaders, req, res, redirects, extHint, socketRetry + 1, sourceUrl);
        return;
      }

      if (sourceUrl) this.onStreamInvalidated?.(sourceUrl);
      res.writeHead(502);
      res.end(err.message);
    });

    upstream.end();
  }

  stop(): void {
    if (this.sweepTimer) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
    this.segmentCache.clear();
    this.segmentCacheBytes = 0;
    this.m3u8Cache.clear();
    this.streamTokens.clear();
    this.httpsAgent.destroy();
    this.httpAgent.destroy();
    this.server?.close();
    this.server = null;
  }
}
