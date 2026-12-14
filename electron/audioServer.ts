import http from 'http';
import https from 'https';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { URL } from 'url';
import { ResolvedStream } from './ytdlpService';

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
  '.webp': 'image/webp'
};

/**
 * High-speed Local HTTP Streaming & HLS CORS Proxy:
 * - Persistent Keep-Alive HTTPS agent (reuses TCP/TLS sockets for ~50ms segment & Range seeks!)
 * - /file?path=...         -> Local Hi-Res files with full HTTP 206 byte-range seeking
 * - /stream/<token>        -> Direct progressive HTTP audio (YouTube m4a/webm, SoundCloud MP3)
 * - /hls/<token>.m3u8      -> Rewrites HLS .m3u8 playlist URLs through /raw for native hls.js MSE playback
 * - /raw?url=...           -> Ultra-fast Keep-Alive CORS passthrough for HLS media segments
 */
export class LocalAudioServer {
  private server: http.Server | null = null;
  private port = 0;
  private streamTokens = new Map<string, ResolvedStream>();
  private m3u8Cache = new Map<string, { body: string; expiresAt: number }>();
  private segmentCache = new Map<string, { buf: Buffer; contentType: string; expiresAt: number }>();
  private httpsAgent = new https.Agent({ keepAlive: true, keepAliveMsecs: 15000, maxSockets: 32, maxFreeSockets: 10 });
  private httpAgent = new http.Agent({ keepAlive: true, keepAliveMsecs: 15000, maxSockets: 32, maxFreeSockets: 10 });
  private onStreamInvalidated?: (sourceUrl: string) => void;

  setOnStreamInvalidated(cb: (sourceUrl: string) => void): void {
    this.onStreamInvalidated = cb;
  }

  async start(): Promise<number> {
    return new Promise((resolve, reject) => {
      this.server = http.createServer((req, res) => {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Range, Content-Type');
        res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Accept-Ranges, Content-Length, Content-Type');

        if (req.method === 'OPTIONS') {
          res.writeHead(204);
          res.end();
          return;
        }

        try {
          const parsed = new URL(req.url || '/', `http://127.0.0.1:${this.port}`);

          if (parsed.pathname === '/file') {
            const filePath = parsed.searchParams.get('path');
            if (!filePath || !fs.existsSync(filePath)) {
              res.writeHead(404);
              res.end('File not found');
              return;
            }
            this.serveLocalFile(filePath, req, res);
            return;
          }

          if (parsed.pathname === '/raw') {
            const targetUrl = parsed.searchParams.get('url');
            if (!targetUrl) {
              res.writeHead(400);
              res.end('Missing url');
              return;
            }
            const cachedSeg = this.segmentCache.get(targetUrl);
            if (cachedSeg && cachedSeg.expiresAt > Date.now() && !req.headers.range) {
              res.writeHead(200, {
                'Access-Control-Allow-Origin': '*',
                'Content-Type': cachedSeg.contentType,
                'Content-Length': String(cachedSeg.buf.length),
                'Cache-Control': 'public, max-age=300'
              });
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
            this.serveRewrittenM3u8(info, res);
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
          resolve(this.port);
        } else {
          reject(new Error('Failed to bind local audio server'));
        }
      });
    });
  }

  getLocalFileUrl(filePath: string): string {
    return `http://127.0.0.1:${this.port}/file?path=${encodeURIComponent(filePath)}`;
  }

  registerStream(info: ResolvedStream): string {
    if (this.streamTokens.size > 120) {
      const oldestKey = this.streamTokens.keys().next().value;
      if (oldestKey) this.streamTokens.delete(oldestKey);
    }
    const token = crypto.randomBytes(10).toString('hex');
    this.streamTokens.set(token, info);
    if (info.isHls) {
      // Pre-warm m3u8 + first audio segment immediately in background
      this.warmHlsStream(info).catch(() => {});
      return `http://127.0.0.1:${this.port}/hls/${token}.m3u8`;
    }
    return `http://127.0.0.1:${this.port}/stream/${token}`;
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

    const upRes = await fetch(info.url, {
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
          return `URI="http://127.0.0.1:${this.port}/raw?url=${encodeURIComponent(abs)}"`;
        });
      }
      const abs = new URL(trimmed, base).toString();
      if (firstSegments.length < 2) firstSegments.push(abs);
      return `http://127.0.0.1:${this.port}/raw?url=${encodeURIComponent(abs)}`;
    });

    const rewritten = lines.join('\n');
    if (this.m3u8Cache.size > 60) {
      const oldest = this.m3u8Cache.keys().next().value;
      if (oldest) this.m3u8Cache.delete(oldest);
    }
    this.m3u8Cache.set(info.url, { body: rewritten, expiresAt: Date.now() + 3 * 60 * 1000 });

    // Fire-and-forget RAM pre-warm of the first 2 segments
    for (const segUrl of firstSegments) {
      if (!this.segmentCache.has(segUrl)) {
        fetch(segUrl, {
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
        })
          .then(async (r) => {
            if (!r.ok) return;
            const arr = await r.arrayBuffer();
            if (arr.byteLength > 2 * 1024 * 1024) return;
            if (this.segmentCache.size > 30) {
              const oldest = this.segmentCache.keys().next().value;
              if (oldest) this.segmentCache.delete(oldest);
            }
            this.segmentCache.set(segUrl, {
              buf: Buffer.from(arr),
              contentType: r.headers.get('content-type') || 'audio/mpeg',
              expiresAt: Date.now() + 3 * 60 * 1000
            });
          })
          .catch(() => {});
      }
    }

    return rewritten;
  }

  private async serveRewrittenM3u8(info: ResolvedStream, res: http.ServerResponse): Promise<void> {
    try {
      const rewritten = await this.warmHlsStream(info);
      res.writeHead(200, {
        'Access-Control-Allow-Origin': '*',
        'Content-Type': 'application/vnd.apple.mpegurl',
        'Cache-Control': 'no-cache'
      });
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

    const upstream = transport.request(
      {
        hostname: parsed.hostname,
        port: parsed.port,
        path: parsed.pathname + parsed.search,
        method: req.method === 'HEAD' ? 'HEAD' : 'GET',
        agent: isHttps ? this.httpsAgent : this.httpAgent,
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
        const outHeaders: Record<string, string | string[]> = {
          'Access-Control-Allow-Origin': '*',
          'Accept-Ranges': 'bytes',
          'Content-Type': upRes.headers['content-type'] || fallbackMime
        };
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
    this.httpsAgent.destroy();
    this.httpAgent.destroy();
    this.server?.close();
    this.server = null;
  }
}
