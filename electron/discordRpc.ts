import net from 'net';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export const DEFAULT_DISCORD_CLIENT_ID = '1581665499022884936';

const OP_HANDSHAKE = 0;
const OP_FRAME = 1;
const OP_CLOSE = 2;
const OP_PING = 3;
const OP_PONG = 4;

export interface DiscordPresencePayload {
  title: string;
  artist: string;
  album?: string;
  coverUrl?: string | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
}

interface DiscordRpcConfig {
  enabled: boolean;
  clientId: string;
}

function clampText(raw: string | undefined | null, fallback: string): string {
  const clean = (raw || '').replace(/\s+/g, ' ').trim();
  const text = clean || fallback;
  if (text.length < 2) return `${text} `;
  if (text.length > 128) return `${text.slice(0, 125)}...`;
  return text;
}

function encodeFrame(op: number, payload: unknown): Buffer {
  const data = Buffer.from(JSON.stringify(payload), 'utf8');
  const buf = Buffer.allocUnsafe(8 + data.length);
  buf.writeUInt32LE(op, 0);
  buf.writeUInt32LE(data.length, 4);
  data.copy(buf, 8);
  return buf;
}

function getIpcPath(index: number): string {
  if (process.platform === 'win32') {
    return `\\\\.\\pipe\\discord-ipc-${index}`;
  }
  const dir = process.env.XDG_RUNTIME_DIR || process.env.TMPDIR || process.env.TMP || '/tmp';
  return `${dir.replace(/\/$/, '')}/discord-ipc-${index}`;
}

export class DiscordRpcService {
  private configPath: string;
  private enabled = true;
  private clientId: string = DEFAULT_DISCORD_CLIENT_ID;
  private socket: net.Socket | null = null;
  private ready = false;
  private connecting = false;
  private destroyed = false;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private readBuf: Buffer = Buffer.alloc(0);
  private lastPayload: DiscordPresencePayload | null = null;

  constructor(userDataDir: string) {
    this.configPath = path.join(userDataDir, 'discord-rpc.json');
    this.loadConfig();
  }

  private loadConfig(): void {
    try {
      if (fs.existsSync(this.configPath)) {
        const raw = JSON.parse(fs.readFileSync(this.configPath, 'utf8'));
        if (typeof raw?.enabled === 'boolean') {
          this.enabled = raw.enabled;
        }
        const savedId = typeof raw?.clientId === 'string' ? raw.clientId.trim() : '';
        // Only keep a custom saved ID if it's a valid Discord snowflake (17-20 digits) and not an old dummy ID
        if (/^\d{17,20}$/.test(savedId) && savedId !== '1324567890123456789') {
          this.clientId = savedId;
        } else {
          this.clientId = DEFAULT_DISCORD_CLIENT_ID;
          this.saveConfig();
        }
      } else {
        this.clientId = DEFAULT_DISCORD_CLIENT_ID;
        this.saveConfig();
      }
    } catch {
      this.clientId = DEFAULT_DISCORD_CLIENT_ID;
    }
  }

  private saveConfig(): void {
    try {
      const cfg: DiscordRpcConfig = {
        enabled: this.enabled,
        clientId: this.clientId
      };
      fs.writeFileSync(this.configPath, JSON.stringify(cfg, null, 2), 'utf8');
    } catch {
      // ignore
    }
  }

  public getStatus(): { enabled: boolean; connected: boolean; clientId: string } {
    return {
      enabled: this.enabled,
      connected: this.ready && Boolean(this.socket),
      clientId: this.clientId
    };
  }

  public async setConfig(
    enabled: boolean,
    clientId?: string
  ): Promise<{ enabled: boolean; connected: boolean; clientId: string }> {
    const nextId =
      typeof clientId === 'string' && /^\d{17,20}$/.test(clientId.trim())
        ? clientId.trim()
        : DEFAULT_DISCORD_CLIENT_ID;
    const idChanged = nextId !== this.clientId;
    this.enabled = Boolean(enabled);
    this.clientId = nextId;
    this.saveConfig();

    if (!this.enabled) {
      this.clearActivity();
      this.cleanupSocket();
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
    } else if (idChanged || !this.ready) {
      this.cleanupSocket();
      await this.connect();
    } else if (this.lastPayload) {
      this.sendActivity(this.lastPayload);
    }

    return this.getStatus();
  }

  public async connect(): Promise<void> {
    if (this.destroyed || !this.enabled) return;
    if (this.socket || this.connecting) return;
    return new Promise((resolve) => {
      this.connectPipe(0, resolve);
    });
  }

  public updateActivity(payload: DiscordPresencePayload | null): void {
    this.lastPayload = payload;
    if (this.destroyed || !this.enabled) return;
    if (!this.socket && !this.connecting) {
      this.connect().catch(() => {});
      return;
    }
    if (this.ready) {
      this.sendActivity(payload);
    }
  }

  public disconnect(): void {
    this.destroyed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.clearActivity();
    this.cleanupSocket();
  }

  private scheduleReconnect(): void {
    if (this.destroyed || !this.enabled || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.destroyed && this.enabled && !this.socket && !this.connecting) {
        this.connectPipe(0);
      }
    }, 12_000);
  }

  private cleanupSocket(): void {
    this.ready = false;
    this.connecting = false;
    this.readBuf = Buffer.alloc(0);
    if (this.socket) {
      try {
        this.socket.removeAllListeners();
        this.socket.destroy();
      } catch {
        // ignore
      }
      this.socket = null;
    }
  }

  private connectPipe(index: number, onDone?: () => void): void {
    if (this.destroyed || !this.enabled) {
      onDone?.();
      return;
    }
    if (index > 9) {
      this.connecting = false;
      this.scheduleReconnect();
      onDone?.();
      return;
    }

    this.connecting = true;
    const pipePath = getIpcPath(index);
    const sock = net.createConnection(pipePath);

    let settled = false;

    const onConnectError = () => {
      if (settled) return;
      settled = true;
      try {
        sock.removeAllListeners();
        sock.destroy();
      } catch {
        // ignore
      }
      this.connectPipe(index + 1, onDone);
    };

    sock.once('error', onConnectError);

    sock.once('connect', () => {
      if (settled || this.destroyed || !this.enabled) {
        sock.destroy();
        onDone?.();
        return;
      }
      settled = true;
      sock.removeListener('error', onConnectError);
      this.socket = sock;
      this.connecting = false;
      this.readBuf = Buffer.alloc(0);

      sock.on('data', (chunk: Buffer) => this.handleData(chunk));
      sock.on('close', () => {
        this.cleanupSocket();
        this.scheduleReconnect();
      });
      sock.on('error', () => {
        this.cleanupSocket();
        this.scheduleReconnect();
      });

      try {
        sock.write(encodeFrame(OP_HANDSHAKE, { v: 1, client_id: this.clientId }));
      } catch {
        this.cleanupSocket();
        this.scheduleReconnect();
      }
      onDone?.();
    });
  }

  private handleData(chunk: Buffer): void {
    this.readBuf = Buffer.concat([this.readBuf, chunk]);

    while (this.readBuf.length >= 8) {
      const op = this.readBuf.readUInt32LE(0);
      const len = this.readBuf.readUInt32LE(4);
      if (this.readBuf.length < 8 + len) break;

      const bodyBuf = this.readBuf.subarray(8, 8 + len);
      this.readBuf = this.readBuf.subarray(8 + len);

      let parsed: any = null;
      try {
        parsed = JSON.parse(bodyBuf.toString('utf8'));
      } catch {
        parsed = null;
      }

      if (op === OP_PING && this.socket) {
        try {
          this.socket.write(encodeFrame(OP_PONG, parsed || {}));
        } catch {
          // ignore
        }
      } else if (op === OP_CLOSE) {
        this.cleanupSocket();
        this.scheduleReconnect();
        return;
      } else if (op === OP_FRAME && parsed) {
        if (parsed.cmd === 'DISPATCH' && parsed.evt === 'READY') {
          this.ready = true;
          if (this.lastPayload) {
            this.sendActivity(this.lastPayload);
          }
        }
      }
    }
  }

  private clearActivity(): void {
    if (!this.socket || !this.ready) return;
    const nonce = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
    try {
      this.socket.write(
        encodeFrame(OP_FRAME, {
          cmd: 'SET_ACTIVITY',
          args: { pid: process.pid, activity: null },
          nonce
        })
      );
    } catch {
      // ignore
    }
  }

  private sendActivity(payload: DiscordPresencePayload | null): void {
    if (!this.socket || !this.ready || !this.enabled) return;

    if (!payload || !payload.title) {
      this.clearActivity();
      return;
    }

    const nonce = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
    const details = clampText(payload.title, 'Norzify');
    const state = clampText(payload.artist, 'Неизвестный исполнитель');
    const nowMs = Date.now();
    const curSec = Math.max(0, Number(payload.currentTime) || 0);
    const durSec = Math.max(0, Number(payload.duration) || 0);

    const activity: Record<string, unknown> = {
      type: 2, // ActivityType.Listening -> "Слушает Norzify"
      details,
      state,
      instance: false
    };

    if (payload.isPlaying) {
      const start = Math.floor(nowMs - curSec * 1000);
      if (durSec > 1 && durSec >= curSec) {
        activity.timestamps = {
          start,
          end: Math.floor(start + durSec * 1000)
        };
      } else {
        activity.timestamps = { start };
      }
    }

    const assets: Record<string, string> = {};
    const cover = (payload.coverUrl || '').trim();
    if (/^https?:\/\//i.test(cover) && cover.length <= 256) {
      assets.large_image = cover;
    }
    const rawAlbum = (payload.album || '').trim();
    const isGenericSource = /^(soundcloud|youtube(\s*music)?|local(\s*files?)?|unknown(\s*album)?)$/i.test(rawAlbum);
    const cleanAlbum = !rawAlbum || isGenericSource ? '' : rawAlbum;
    assets.large_text = clampText(
      payload.isPlaying ? cleanAlbum || 'Norzify' : 'На паузе · Norzify',
      'Norzify'
    );
    activity.assets = assets;

    try {
      this.socket.write(
        encodeFrame(OP_FRAME, {
          cmd: 'SET_ACTIVITY',
          args: {
            pid: process.pid,
            activity
          },
          nonce
        })
      );
    } catch {
      this.cleanupSocket();
      this.scheduleReconnect();
    }
  }
}
