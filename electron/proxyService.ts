import fs from 'fs';
import path from 'path';
import net from 'net';
import tls from 'tls';
import http from 'http';
import https from 'https';
import { URL } from 'url';
import { session } from 'electron';

export type ProxyProtocol = 'socks5' | 'http';

export interface ProxyConfig {
  enabled: boolean;
  protocol: ProxyProtocol;
  host: string;
  port: number;
  username?: string;
  password?: string;
  detectedApp?: string;
}

export interface DetectedProxyCandidate {
  protocol: ProxyProtocol;
  host: string;
  port: number;
  appName: string;
}

export interface ProxyAutoDetectResult {
  found: boolean;
  best: DetectedProxyCandidate | null;
  all: DetectedProxyCandidate[];
}

export interface ProxyTestResult {
  soundcloud: { ok: boolean; ms: number; status?: number; error?: string };
  youtube: { ok: boolean; ms: number; status?: number; error?: string };
  viaProxy: boolean;
}

export interface ProxyIpInfo {
  ok: boolean;
  ip: string;
  country: string;
  countryCode: string;
  city: string;
  viaProxy: boolean;
  proxyLabel: string;
  error?: string;
}

const DEFAULT_CONFIG: ProxyConfig = {
  enabled: false,
  protocol: 'socks5',
  host: '127.0.0.1',
  port: 10808,
  username: '',
  password: '',
  detectedApp: ''
};

// Only route SoundCloud & YouTube traffic through Norzify's per-app proxy
const PROXIED_HOST_SUFFIXES = [
  'soundcloud.com',
  'sndcdn.com',
  'soundcloud.cloud',
  'youtube.com',
  'youtu.be',
  'googlevideo.com',
  'ytimg.com',
  'ggpht.com'
];

// Standard local proxy ports used by Happ, Hiddify, v2rayN, Nekoray, Clash, Amnezia
const KNOWN_LOCAL_PORTS: Array<{ port: number; defaultProto: ProxyProtocol; appName: string }> = [
  { port: 10808, defaultProto: 'socks5', appName: 'Happ / v2rayN' },
  { port: 10809, defaultProto: 'http', appName: 'Happ / v2rayN (HTTP)' },
  { port: 12334, defaultProto: 'http', appName: 'Hiddify' },
  { port: 2080, defaultProto: 'socks5', appName: 'Nekoray / Throne' },
  { port: 2081, defaultProto: 'http', appName: 'Nekoray (HTTP)' },
  { port: 7890, defaultProto: 'http', appName: 'Clash / Clash Verge' },
  { port: 7897, defaultProto: 'http', appName: 'Clash Verge Rev' },
  { port: 1080, defaultProto: 'socks5', appName: 'Amnezia / SOCKS5' },
  { port: 10801, defaultProto: 'socks5', appName: 'Amnezia / Local' },
  { port: 8080, defaultProto: 'http', appName: 'HTTP Proxy' }
];

export function shouldProxyHostname(hostname: string): boolean {
  const h = (hostname || '').toLowerCase().replace(/\.$/, '');
  if (!h) return false;
  return PROXIED_HOST_SUFFIXES.some((s) => h === s || h.endsWith(`.${s}`));
}

export function shouldProxyUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    return shouldProxyHostname(u.hostname);
  } catch {
    return false;
  }
}

/**
 * Establishes a raw TCP tunnel to targetHost:targetPort via SOCKS5 (RFC 1928 with remote DNS ATYP=0x03)
 * or HTTP CONNECT proxy, with optional username/password authentication.
 */
function openProxyTunnel(
  cfg: ProxyConfig,
  targetHost: string,
  targetPort: number,
  timeoutMs = 12000
): Promise<net.Socket> {
  return new Promise((resolve, reject) => {
    const sock = net.createConnection({ host: cfg.host, port: cfg.port });
    let done = false;
    const finish = (err?: Error) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (err) {
        sock.destroy();
        reject(err);
      } else {
        resolve(sock);
      }
    };

    const timer = setTimeout(() => finish(new Error('Proxy connection timeout')), timeoutMs);
    sock.once('error', (err) => finish(err));

    if (cfg.protocol === 'http') {
      sock.once('connect', () => {
        const lines = [
          `CONNECT ${targetHost}:${targetPort} HTTP/1.1`,
          `Host: ${targetHost}:${targetPort}`,
          'Proxy-Connection: keep-alive'
        ];
        if (cfg.username) {
          const cred = Buffer.from(`${cfg.username}:${cfg.password || ''}`).toString('base64');
          lines.push(`Proxy-Authorization: Basic ${cred}`);
        }
        sock.write(`${lines.join('\r\n')}\r\n\r\n`);
      });

      let buf = '';
      const onData = (chunk: Buffer) => {
        buf += chunk.toString('latin1');
        const idx = buf.indexOf('\r\n\r\n');
        if (idx === -1) {
          if (buf.length > 8192) {
            sock.removeListener('data', onData);
            finish(new Error('HTTP proxy response too large'));
          }
          return;
        }
        sock.removeListener('data', onData);
        const statusLine = buf.slice(0, buf.indexOf('\r\n'));
        if (!/HTTP\/1\.[01]\s+200\b/i.test(statusLine)) {
          finish(new Error(`HTTP proxy rejected CONNECT: ${statusLine}`));
          return;
        }
        finish();
      };
      sock.on('data', onData);
      return;
    }

    // SOCKS5 (RFC 1928 + RFC 1929 auth + remote DNS ATYP=0x03)
    const hasAuth = Boolean(cfg.username);
    sock.once('connect', () => {
      if (hasAuth) {
        sock.write(Buffer.from([0x05, 0x02, 0x00, 0x02]));
      } else {
        sock.write(Buffer.from([0x05, 0x01, 0x00]));
      }
    });

    let stage: 'greeting' | 'auth' | 'connect' = 'greeting';
    let acc = Buffer.alloc(0);

    const sendConnect = () => {
      const hostBuf = Buffer.from(targetHost, 'utf8');
      if (hostBuf.length > 255) {
        finish(new Error('Target hostname too long'));
        return;
      }
      const req = Buffer.alloc(7 + hostBuf.length);
      req[0] = 0x05; // VER
      req[1] = 0x01; // CMD CONNECT
      req[2] = 0x00; // RSV
      req[3] = 0x03; // ATYP DOMAINNAME (remote DNS!)
      req[4] = hostBuf.length;
      hostBuf.copy(req, 5);
      req.writeUInt16BE(targetPort, 5 + hostBuf.length);
      stage = 'connect';
      sock.write(req);
    };

    const onData = (chunk: Buffer) => {
      acc = Buffer.concat([acc, chunk]);

      if (stage === 'greeting') {
        if (acc.length < 2) return;
        const ver = acc[0];
        const method = acc[1];
        acc = acc.subarray(2);
        if (ver !== 0x05) {
          sock.removeListener('data', onData);
          finish(new Error('Invalid SOCKS5 greeting response'));
          return;
        }
        if (method === 0x00) {
          sendConnect();
        } else if (method === 0x02 && hasAuth) {
          const uBuf = Buffer.from(cfg.username || '', 'utf8');
          const pBuf = Buffer.from(cfg.password || '', 'utf8');
          const authReq = Buffer.alloc(3 + uBuf.length + pBuf.length);
          authReq[0] = 0x01;
          authReq[1] = uBuf.length;
          uBuf.copy(authReq, 2);
          authReq[2 + uBuf.length] = pBuf.length;
          pBuf.copy(authReq, 3 + uBuf.length);
          stage = 'auth';
          sock.write(authReq);
        } else {
          sock.removeListener('data', onData);
          finish(new Error('SOCKS5 proxy requires unsupported authentication'));
        }
        return;
      }

      if (stage === 'auth') {
        if (acc.length < 2) return;
        const status = acc[1];
        acc = acc.subarray(2);
        if (status !== 0x00) {
          sock.removeListener('data', onData);
          finish(new Error('SOCKS5 authentication failed'));
          return;
        }
        sendConnect();
        return;
      }

      if (stage === 'connect') {
        if (acc.length < 4) return;
        const rep = acc[1];
        const atyp = acc[3];
        let needed = 4;
        if (atyp === 0x01) needed += 4 + 2;
        else if (atyp === 0x04) needed += 16 + 2;
        else if (atyp === 0x03) {
          if (acc.length < 5) return;
          needed += 1 + acc[4] + 2;
        } else {
          sock.removeListener('data', onData);
          finish(new Error('Invalid SOCKS5 address type'));
          return;
        }
        if (acc.length < needed) return;
        sock.removeListener('data', onData);
        if (rep !== 0x00) {
          finish(new Error(`SOCKS5 connect failed (code ${rep})`));
          return;
        }
        finish();
      }
    };

    sock.on('data', onData);
  });
}

class TunnelHttpsAgent extends https.Agent {
  private cfg: ProxyConfig;

  constructor(cfg: ProxyConfig) {
    super({ keepAlive: false, maxSockets: 24 });
    this.cfg = cfg;
  }

  createConnection(options: any, callback?: (err: Error | null, socket?: any) => void): any {
    const targetHost = String(options.servername || options.host || options.hostname || '');
    const targetPort = Number(options.port) || 443;
    openProxyTunnel(this.cfg, targetHost, targetPort, 12000)
      .then((rawSock) => {
        const tlsSock = tls.connect({
          socket: rawSock,
          servername: targetHost,
          rejectUnauthorized: options.rejectUnauthorized !== false
        });
        callback?.(null, tlsSock);
      })
      .catch((err) => {
        callback?.(err);
      });
    return undefined;
  }
}

class TunnelHttpAgent extends http.Agent {
  private cfg: ProxyConfig;

  constructor(cfg: ProxyConfig) {
    super({ keepAlive: false, maxSockets: 24 });
    this.cfg = cfg;
  }

  createConnection(options: any, callback?: (err: Error | null, socket?: any) => void): any {
    const targetHost = String(options.host || options.hostname || '');
    const targetPort = Number(options.port) || 80;
    openProxyTunnel(this.cfg, targetHost, targetPort, 12000)
      .then((rawSock) => callback?.(null, rawSock))
      .catch((err) => callback?.(err));
    return undefined;
  }
}

function probeLocalPort(port: number, defaultProto: ProxyProtocol, appName: string): Promise<DetectedProxyCandidate | null> {
  return new Promise((resolve) => {
    const sock = net.createConnection({ host: '127.0.0.1', port });
    let settled = false;
    const finish = (res: DetectedProxyCandidate | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      sock.destroy();
      resolve(res);
    };

    const timer = setTimeout(() => finish(null), 420);
    sock.once('error', () => finish(null));

    sock.once('connect', () => {
      // Send a minimal SOCKS5 greeting to see if the port speaks SOCKS5
      sock.write(Buffer.from([0x05, 0x01, 0x00]));
      const probeTimer = setTimeout(() => {
        // Port accepted TCP but didn't reply to SOCKS5 greeting -> likely HTTP proxy
        finish({ protocol: 'http', host: '127.0.0.1', port, appName });
      }, 220);

      sock.once('data', (chunk) => {
        clearTimeout(probeTimer);
        if (chunk.length >= 2 && chunk[0] === 0x05) {
          finish({ protocol: 'socks5', host: '127.0.0.1', port, appName });
        } else {
          finish({ protocol: 'http', host: '127.0.0.1', port, appName });
        }
      });
    });
  });
}

export class ProxyService {
  private configPath: string;
  private config: ProxyConfig = { ...DEFAULT_CONFIG };
  private httpsAgent: https.Agent | null = null;
  private httpAgent: http.Agent | null = null;

  constructor(userDataDir: string) {
    this.configPath = path.join(userDataDir, 'norzify-proxy.json');
    this.load();
  }

  private load(): void {
    try {
      if (fs.existsSync(this.configPath)) {
        const parsed = JSON.parse(fs.readFileSync(this.configPath, 'utf8'));
        this.config = {
          enabled: Boolean(parsed?.enabled),
          protocol: parsed?.protocol === 'http' ? 'http' : 'socks5',
          host: String(parsed?.host || '127.0.0.1').trim() || '127.0.0.1',
          port: Math.max(1, Math.min(65535, Number(parsed?.port) || 10808)),
          username: String(parsed?.username || ''),
          password: String(parsed?.password || ''),
          detectedApp: String(parsed?.detectedApp || '')
        };
      }
    } catch {
      this.config = { ...DEFAULT_CONFIG };
    }
    this.rebuildAgents();
  }

  private save(): void {
    try {
      fs.writeFileSync(this.configPath, JSON.stringify(this.config, null, 2), 'utf8');
    } catch {
      // ignore
    }
  }

  private rebuildAgents(): void {
    if (this.httpsAgent) {
      this.httpsAgent.destroy();
      this.httpsAgent = null;
    }
    if (this.httpAgent) {
      this.httpAgent.destroy();
      this.httpAgent = null;
    }
    if (this.config.enabled && this.config.host && this.config.port > 0) {
      this.httpsAgent = new TunnelHttpsAgent(this.config);
      this.httpAgent = new TunnelHttpAgent(this.config);
    }
  }

  getConfig(): ProxyConfig {
    return { ...this.config };
  }

  async setConfig(patch: Partial<ProxyConfig>): Promise<ProxyConfig> {
    this.config = {
      ...this.config,
      ...patch,
      protocol: (patch.protocol ?? this.config.protocol) === 'http' ? 'http' : 'socks5',
      host: String(patch.host ?? this.config.host).trim() || '127.0.0.1',
      port: Math.max(1, Math.min(65535, Number(patch.port ?? this.config.port) || 10808))
    };
    this.save();
    this.rebuildAgents();
    await this.applyToElectronSession();
    return this.getConfig();
  }

  isEnabled(): boolean {
    return this.config.enabled && Boolean(this.config.host) && this.config.port > 0;
  }

  /**
   * Configures Electron's renderer session via PAC script so ONLY SoundCloud & YouTube
   * cover art / media requests go through the proxy, leaving Yandex/Supabase/local direct.
   */
  async applyToElectronSession(): Promise<void> {
    try {
      if (!this.isEnabled()) {
        await session.defaultSession.setProxy({ mode: 'system' });
        return;
      }
      const directive =
        this.config.protocol === 'socks5'
          ? `SOCKS5 ${this.config.host}:${this.config.port}; DIRECT`
          : `PROXY ${this.config.host}:${this.config.port}; DIRECT`;
      const conds = PROXIED_HOST_SUFFIXES.map(
        (d) => `dnsDomainIs(host, ".${d}") || host === "${d}"`
      ).join(' || ');
      const pac = `function FindProxyForURL(url, host) { if (${conds}) return "${directive}"; return "DIRECT"; }`;
      const pacUrl = `data:application/x-ns-proxy-autoconfig;charset=utf-8,${encodeURIComponent(pac)}`;
      await session.defaultSession.setProxy({ pacScript: pacUrl });
    } catch {
      // ignore if session not ready yet
    }
  }

  getAgentForUrl(rawUrl: string, forceProxy = false): https.Agent | http.Agent | null {
    if (!this.isEnabled() || (!forceProxy && !shouldProxyUrl(rawUrl))) return null;
    try {
      const u = new URL(rawUrl);
      return u.protocol === 'https:' ? this.httpsAgent : this.httpAgent;
    } catch {
      return null;
    }
  }

  getYtDlpProxyArgs(): string[] {
    if (!this.isEnabled()) return [];
    const auth = this.config.username
      ? `${encodeURIComponent(this.config.username)}:${encodeURIComponent(this.config.password || '')}@`
      : '';
    // socks5h:// resolves DNS on the proxy side (critical for DPI-blocked domains)
    const scheme = this.config.protocol === 'socks5' ? 'socks5h' : 'http';
    return ['--proxy', `${scheme}://${auth}${this.config.host}:${this.config.port}`];
  }

  /**
   * Drop-in fetch() replacement that routes SoundCloud/YouTube URLs (or any URL when forceProxy=true)
   * through the configured SOCKS5/HTTP tunnel when enabled, and falls back to native fetch otherwise.
   */
  async fetch(rawUrl: string, init?: RequestInit & { timeoutMs?: number; forceProxy?: boolean }): Promise<Response> {
    const forceProxy = Boolean(init?.forceProxy);
    const agent = this.getAgentForUrl(rawUrl, forceProxy);
    if (!agent) {
      return globalThis.fetch(rawUrl, init);
    }

    const timeoutMs = init?.timeoutMs ?? 14000;
    const doReq = (urlStr: string, redirects: number): Promise<Response> =>
      new Promise((resolve, reject) => {
        if (redirects > 5) {
          reject(new Error('Too many redirects'));
          return;
        }
        const parsed = new URL(urlStr);
        const isHttps = parsed.protocol === 'https:';
        const transport = isHttps ? https : http;
        const reqAgent = this.getAgentForUrl(urlStr, forceProxy) || undefined;

        const hdrs: Record<string, string> = {};
        if (init?.headers) {
          if (init.headers instanceof Headers) {
            init.headers.forEach((v, k) => {
              hdrs[k] = v;
            });
          } else if (Array.isArray(init.headers)) {
            for (const [k, v] of init.headers) hdrs[k] = v;
          } else {
            Object.assign(hdrs, init.headers);
          }
        }
        if (!hdrs['User-Agent'] && !hdrs['user-agent']) {
          hdrs['User-Agent'] =
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
        }

        const req = transport.request(
          {
            hostname: parsed.hostname,
            port: parsed.port || (isHttps ? 443 : 80),
            path: parsed.pathname + parsed.search,
            method: (init?.method || 'GET').toUpperCase(),
            headers: hdrs,
            agent: reqAgent,
            timeout: timeoutMs
          },
          (res) => {
            const status = res.statusCode || 200;
            if ([301, 302, 303, 307, 308].includes(status) && res.headers.location) {
              res.resume();
              const nextUrl = new URL(res.headers.location, urlStr).toString();
              doReq(nextUrl, redirects + 1).then(resolve, reject);
              return;
            }
            const chunks: Buffer[] = [];
            res.on('data', (c) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
            res.on('end', () => {
              const body = Buffer.concat(chunks);
              const outHeaders = new Headers();
              for (const [k, v] of Object.entries(res.headers)) {
                if (Array.isArray(v)) {
                  for (const item of v) outHeaders.append(k, item);
                } else if (v !== undefined) {
                  outHeaders.set(k, v);
                }
              }
              resolve(
                new Response(status === 204 || status === 304 ? null : body, {
                  status,
                  statusText: res.statusMessage || '',
                  headers: outHeaders
                })
              );
            });
            res.on('error', reject);
          }
        );

        req.on('timeout', () => req.destroy(new Error('Proxy fetch timeout')));
        req.on('error', reject);

        if (init?.signal) {
          if (init.signal.aborted) {
            req.destroy(new Error('Aborted'));
            return;
          }
          init.signal.addEventListener('abort', () => req.destroy(new Error('Aborted')), { once: true });
        }

        if (init?.body) {
          if (typeof init.body === 'string' || Buffer.isBuffer(init.body)) {
            req.write(init.body);
          } else if (init.body instanceof Uint8Array) {
            req.write(Buffer.from(init.body));
          }
        }
        req.end();
      });

    return doReq(rawUrl, 0);
  }

  async autoDetect(): Promise<ProxyAutoDetectResult> {
    const results = await Promise.all(
      KNOWN_LOCAL_PORTS.map((item) => probeLocalPort(item.port, item.defaultProto, item.appName))
    );
    const all = results.filter((r): r is DetectedProxyCandidate => Boolean(r));
    return {
      found: all.length > 0,
      best: all[0] || null,
      all
    };
  }

  async testConnection(override?: Partial<ProxyConfig>): Promise<ProxyTestResult> {
    const prevCfg = this.config;
    const prevHttps = this.httpsAgent;
    const prevHttp = this.httpAgent;
    let tempCreated = false;

    if (override) {
      const testCfg: ProxyConfig = {
        ...this.config,
        ...override,
        protocol: (override.protocol ?? this.config.protocol) === 'http' ? 'http' : 'socks5',
        host: String(override.host ?? this.config.host).trim() || '127.0.0.1',
        port: Math.max(1, Math.min(65535, Number(override.port ?? this.config.port) || 10808))
      };
      this.config = testCfg;
      this.httpsAgent = testCfg.enabled ? new TunnelHttpsAgent(testCfg) : null;
      this.httpAgent = testCfg.enabled ? new TunnelHttpAgent(testCfg) : null;
      tempCreated = true;
    }

    const viaProxy = this.isEnabled();
    const probeUrl = async (url: string) => {
      const t0 = Date.now();
      try {
        const res = await this.fetch(url, { method: 'HEAD', timeoutMs: 8000 });
        const ms = Date.now() - t0;
        const ok = res.status >= 200 && res.status < 400;
        return { ok, ms, status: res.status, error: ok ? undefined : `HTTP ${res.status}` };
      } catch (err: any) {
        return { ok: false, ms: Date.now() - t0, error: String(err?.message || 'Ошибка соединения') };
      }
    };

    try {
      const [soundcloud, youtube] = await Promise.all([
        probeUrl('https://soundcloud.com/'),
        probeUrl('https://www.youtube.com/generate_204')
      ]);
      return { soundcloud, youtube, viaProxy };
    } finally {
      if (tempCreated) {
        this.httpsAgent?.destroy();
        this.httpAgent?.destroy();
        this.config = prevCfg;
        this.httpsAgent = prevHttps;
        this.httpAgent = prevHttp;
      }
    }
  }

  async getIpInfo(override?: Partial<ProxyConfig>): Promise<ProxyIpInfo> {
    const prevCfg = this.config;
    const prevHttps = this.httpsAgent;
    const prevHttp = this.httpAgent;
    let tempCreated = false;

    if (override) {
      const testCfg: ProxyConfig = {
        ...this.config,
        ...override,
        protocol: (override.protocol ?? this.config.protocol) === 'http' ? 'http' : 'socks5',
        host: String(override.host ?? this.config.host).trim() || '127.0.0.1',
        port: Math.max(1, Math.min(65535, Number(override.port ?? this.config.port) || 10808))
      };
      this.config = testCfg;
      this.httpsAgent = testCfg.enabled ? new TunnelHttpsAgent(testCfg) : null;
      this.httpAgent = testCfg.enabled ? new TunnelHttpAgent(testCfg) : null;
      tempCreated = true;
    }

    const viaProxy = this.isEnabled();
    const proxyLabel = viaProxy
      ? `${this.config.protocol.toUpperCase()} ${this.config.host}:${this.config.port}`
      : 'Напрямую';

    try {
      // 1. Primary GeoIP (HTTPS, Russian country names, free, fast)
      try {
        const res = await this.fetch('https://ipwho.is/?lang=ru', {
          timeoutMs: 7000,
          forceProxy: true,
          headers: { Accept: 'application/json' }
        });
        if (res.ok) {
          const data: any = await res.json();
          if (data && data.success !== false && data.country) {
            return {
              ok: true,
              ip: String(data.ip || ''),
              country: String(data.country || ''),
              countryCode: String(data.country_code || '').toUpperCase(),
              city: String(data.city || ''),
              viaProxy,
              proxyLabel
            };
          }
        }
      } catch {
        // fall through to backup GeoIP
      }

      // 2. Fallback GeoIP
      const res2 = await this.fetch('https://ipapi.co/json/', {
        timeoutMs: 7000,
        forceProxy: true,
        headers: { Accept: 'application/json' }
      });
      if (res2.ok) {
        const d: any = await res2.json();
        if (d && (d.country_name || d.country)) {
          return {
            ok: true,
            ip: String(d.ip || ''),
            country: String(d.country_name || d.country || ''),
            countryCode: String(d.country_code || '').toUpperCase(),
            city: String(d.city || ''),
            viaProxy,
            proxyLabel
          };
        }
      }

      return {
        ok: false,
        ip: '',
        country: '',
        countryCode: '',
        city: '',
        viaProxy,
        proxyLabel,
        error: 'Не удалось определить страну'
      };
    } catch (err: any) {
      return {
        ok: false,
        ip: '',
        country: '',
        countryCode: '',
        city: '',
        viaProxy,
        proxyLabel,
        error: String(err?.message || 'Ошибка сети')
      };
    } finally {
      if (tempCreated) {
        this.httpsAgent?.destroy();
        this.httpAgent?.destroy();
        this.config = prevCfg;
        this.httpsAgent = prevHttps;
        this.httpAgent = prevHttp;
      }
    }
  }
}
