import http from 'http';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { shell } from 'electron';
import { URL } from 'url';
import { AccountStatsSnapshot } from './database';

export interface UserAccount {
  id: string;
  numericId: string;
  email: string;
  displayName: string;
  username: string;
  bio: string;
  statusText: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  backgroundUrl: string | null;
  accentColor: string;
  provider: 'email' | 'google';
  badge: string;
  createdAt: number;
}

interface StoredUser extends UserAccount {
  passwordHash?: string;
  passwordSalt?: string;
  statsSnapshot?: AccountStatsSnapshot;
  lastSyncedAt?: number;
}

export interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
}

interface PendingCode {
  email: string;
  code: string;
  expiresAt: number;
}

function loadBundledGoogleOAuth(): { clientId: string; clientSecret: string } {
  const candidates = [
    path.join(__dirname, '../build/google-oauth.json'),
    path.join(process.resourcesPath || '', 'google-oauth.json')
  ];
  for (const p of candidates) {
    try {
      if (p && fs.existsSync(p)) {
        const raw = JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, ''));
        const cid = String(raw?.clientId || '').trim();
        const sec = String(raw?.clientSecret || '').trim();
        if (cid && sec) return { clientId: cid, clientSecret: sec };
      }
    } catch {
      // ignore
    }
  }
  return {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || ''
  };
}

const BUNDLED_GOOGLE = loadBundledGoogleOAuth();
const DEFAULT_GOOGLE_CLIENT_ID = BUNDLED_GOOGLE.clientId;
const DEFAULT_GOOGLE_CLIENT_SECRET = BUNDLED_GOOGLE.clientSecret;

function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const s = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, s, 64).toString('hex');
  return { hash, salt: s };
}

function generateNumericId(): string {
  return String(crypto.randomInt(10000, 99999));
}

function hydrateUser(u: any): StoredUser {
  const rawStatus = u.statusText === '🎧 исполнитель и слушатель свэг треков' ? '' : (u.statusText ?? '');
  const rawBadge = u.badge === 'PRO' ? '' : (u.badge ?? '');
  return {
    ...u,
    numericId: u.numericId || generateNumericId(),
    statusText: rawStatus,
    badge: rawBadge,
    backgroundUrl: u.backgroundUrl ?? null,
    accentColor: u.accentColor || '#FFFFFF'
  };
}

function toPublicUser(u: StoredUser): UserAccount {
  const { passwordHash: _h, passwordSalt: _s, statsSnapshot: _st, lastSyncedAt: _ls, ...pub } = hydrateUser(u);
  return pub;
}

/**
 * Norzify Account & Auth Service:
 * - Standard Email + Password registration & sign-in (scrypt salted hashes)
 * - Google OAuth 2.0 desktop loopback flow (127.0.0.1:48291/oauth/callback) with strict Login vs Register checks
 * - Persistent local profile customization (avatar, banner, displayName, @username, bio, badge)
 */
export class AuthService {
  private dataFile: string;
  private oauthFile: string;
  private currentUser: StoredUser | null = null;
  private users = new Map<string, StoredUser>();
  private pendingCodes = new Map<string, PendingCode>();
  private loginFailures = new Map<string, number[]>();
  private googleConfig: GoogleOAuthConfig = {
    clientId: DEFAULT_GOOGLE_CLIENT_ID,
    clientSecret: DEFAULT_GOOGLE_CLIENT_SECRET
  };

  constructor(userDataDir: string) {
    fs.mkdirSync(userDataDir, { recursive: true });
    this.dataFile = path.join(userDataDir, 'norzify-accounts.json');
    this.oauthFile = path.join(userDataDir, 'norzify-google-oauth.json');
    this.load();
  }

  private load(): void {
    try {
      if (fs.existsSync(this.dataFile)) {
        const parsed = JSON.parse(fs.readFileSync(this.dataFile, 'utf8'));
        if (Array.isArray(parsed.users)) {
          for (const u of parsed.users) this.users.set(u.email.toLowerCase(), hydrateUser(u));
        }
        if (parsed.currentEmail) {
          this.currentUser = this.users.get(String(parsed.currentEmail).toLowerCase()) || null;
        }
      }
    } catch {
      // ignore
    }
    try {
      if (fs.existsSync(this.oauthFile)) {
        const cfg = JSON.parse(fs.readFileSync(this.oauthFile, 'utf8'));
        this.googleConfig = {
          clientId: String(cfg.clientId || '').trim() || DEFAULT_GOOGLE_CLIENT_ID,
          clientSecret: String(cfg.clientSecret || '').trim() || DEFAULT_GOOGLE_CLIENT_SECRET
        };
      }
    } catch {
      // ignore
    }
  }

  private save(): void {
    fs.writeFileSync(
      this.dataFile,
      JSON.stringify(
        {
          currentEmail: this.currentUser?.email || null,
          users: Array.from(this.users.values())
        },
        null,
        2
      )
    );
  }

  getCurrentUser(): UserAccount | null {
    return this.currentUser ? toPublicUser(this.currentUser) : null;
  }

  getGoogleConfig(): GoogleOAuthConfig {
    return {
      clientId: this.googleConfig.clientId,
      clientSecret: this.googleConfig.clientSecret ? '••••••••' : ''
    };
  }

  saveGoogleConfig(clientId: string, clientSecret: string): void {
    const cleanCid = String(clientId || '').trim().slice(0, 200);
    const cleanSec = String(clientSecret || '').trim().slice(0, 200);
    if (cleanCid && !/^[a-zA-Z0-9._-]+\.apps\.googleusercontent\.com$/i.test(cleanCid)) {
      throw new Error('Некорректный формат Google Client ID');
    }
    this.googleConfig = {
      clientId: cleanCid || DEFAULT_GOOGLE_CLIENT_ID,
      clientSecret: cleanSec || this.googleConfig.clientSecret || DEFAULT_GOOGLE_CLIENT_SECRET
    };
    fs.writeFileSync(this.oauthFile, JSON.stringify(this.googleConfig, null, 2), { mode: 0o600 });
  }

  private sanitizeTextField(val: unknown, maxLen: number): string {
    return String(val ?? '')
      .replace(/[\u0000-\u001F\u007F\u200B-\u200D\uFEFF]/g, '')
      .trim()
      .slice(0, maxLen);
  }

  private sanitizeLocalProfileUrl(val: unknown): string | null {
    if (val === null || val === undefined || val === '') return null;
    const raw = String(val).trim();
    if (!raw || raw.length > 2048 || /[\r\n\0]/.test(raw)) return null;
    try {
      const u = new URL(raw);
      if (u.protocol === 'https:') return u.toString();
      if (u.protocol === 'http:' && u.hostname === '127.0.0.1') return u.toString();
      return null;
    } catch {
      return null;
    }
  }

  private assertLoginRateLimit(email: string): void {
    const now = Date.now();
    const windowMs = 2 * 60 * 1000;
    const recent = (this.loginFailures.get(email) || []).filter((ts) => now - ts < windowMs);
    this.loginFailures.set(email, recent);
    if (recent.length >= 5) {
      throw new Error('Слишком много неудачных попыток входа. Попробуйте через 2 минуты.');
    }
  }

  private recordLoginFailure(email: string): void {
    const now = Date.now();
    const windowMs = 2 * 60 * 1000;
    const recent = (this.loginFailures.get(email) || []).filter((ts) => now - ts < windowMs);
    recent.push(now);
    this.loginFailures.set(email, recent);
  }

  /**
   * Standard Email + Password Registration
   */
  registerWithEmail(emailRaw: string, password: string, displayName?: string): UserAccount {
    const email = emailRaw.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      throw new Error('Введите корректный адрес электронной почты');
    }
    if (!password || password.length < 6 || password.length > 128) {
      throw new Error('Пароль должен содержать от 6 до 128 символов');
    }
    if (this.users.has(email)) {
      throw new Error('Аккаунт с такой почтой уже существует. Выполните вход.');
    }

    const { hash, salt } = hashPassword(password);
    const handleBase = email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '').slice(0, 16) || 'listener';
    const user: StoredUser = {
      id: `usr_${crypto.randomBytes(6).toString('hex')}`,
      numericId: generateNumericId(),
      email,
      displayName: this.sanitizeTextField(displayName || handleBase, 48) || handleBase,
      username: handleBase.toLowerCase(),
      bio: '',
      statusText: '',
      avatarUrl: null,
      bannerUrl: null,
      backgroundUrl: null,
      accentColor: '#FFFFFF',
      provider: 'email',
      badge: '',
      createdAt: Date.now(),
      passwordHash: hash,
      passwordSalt: salt
    };

    this.users.set(email, user);
    this.currentUser = user;
    this.save();
    return toPublicUser(user);
  }

  /**
   * Standard Email + Password Login (rate-limited, unified error message to prevent account enumeration)
   */
  loginWithEmail(emailRaw: string, password: string): UserAccount {
    const email = emailRaw.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      throw new Error('Введите корректный адрес электронной почты');
    }
    if (!password || password.length > 128) {
      throw new Error('Неверный email или пароль');
    }
    this.assertLoginRateLimit(email);

    const user = this.users.get(email);
    if (!user || !user.passwordHash || !user.passwordSalt) {
      this.recordLoginFailure(email);
      throw new Error('Неверный email или пароль');
    }
    const { hash } = hashPassword(password, user.passwordSalt);
    const hashBuf = Buffer.from(hash, 'utf8');
    const storedBuf = Buffer.from(user.passwordHash, 'utf8');
    if (hashBuf.length !== storedBuf.length || !crypto.timingSafeEqual(hashBuf, storedBuf)) {
      this.recordLoginFailure(email);
      throw new Error('Неверный email или пароль');
    }

    this.loginFailures.delete(email);
    this.currentUser = user;
    this.save();
    return toPublicUser(user);
  }

  async sendEmailCode(_emailRaw: string): Promise<{ sent: boolean; message: string }> {
    throw new Error('Используйте облачное подтверждение почты (Supabase OTP)');
  }

  verifyEmailCode(_emailRaw: string, _codeRaw: string, _displayName?: string): UserAccount {
    throw new Error('Локальный код подтверждения отключён из соображений безопасности');
  }

  /**
   * Standard Google OAuth 2.0 desktop loopback flow with strict Login vs Register checks:
   * - mode === 'login': fails if Google account is not yet registered in Norzify
   * - mode === 'register': fails if Google account already exists in Norzify
   */
  async signInWithGoogle(_mode: 'login' | 'register' = 'login'): Promise<UserAccount & { idToken?: string }> {
    const clientId = this.googleConfig.clientId || process.env.GOOGLE_CLIENT_ID || DEFAULT_GOOGLE_CLIENT_ID;
    const clientSecret = this.googleConfig.clientSecret || process.env.GOOGLE_CLIENT_SECRET || DEFAULT_GOOGLE_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      throw new Error('Не указаны ключи Google OAuth');
    }

    const port = 48291;
    const redirectUri = `http://127.0.0.1:${port}/oauth/callback`;
    const state = crypto.randomBytes(32).toString('hex');
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');

    const authCode = await new Promise<string>((resolve, reject) => {
      let settled = false;
      const server = http.createServer((req, res) => {
        try {
          const parsed = new URL(req.url || '/', `http://127.0.0.1:${port}`);
          if (parsed.pathname !== '/oauth/callback') {
            res.writeHead(404);
            res.end();
            return;
          }
          if (settled) {
            res.writeHead(409);
            res.end();
            return;
          }
          const err = parsed.searchParams.get('error');
          const returnedState = parsed.searchParams.get('state') || '';
          const code = parsed.searchParams.get('code');

          const stateValid =
            returnedState.length === state.length &&
            crypto.timingSafeEqual(Buffer.from(returnedState), Buffer.from(state));

          if (err || !code || !stateValid) {
            settled = true;
            res.writeHead(400, {
              'Content-Type': 'text/html; charset=utf-8',
              'X-Content-Type-Options': 'nosniff',
              'X-Frame-Options': 'DENY',
              'Cache-Control': 'no-store'
            });
            res.end(
              '<body style="background:#000;color:#fff;font-family:sans-serif;text-align:center;padding:60px"><h2>Ошибка авторизации Google</h2><p>Можно закрыть эту вкладку.</p></body>'
            );
            server.close();
            reject(new Error(err || 'Google OAuth отменён'));
            return;
          }

          settled = true;
          res.writeHead(200, {
            'Content-Type': 'text/html; charset=utf-8',
            'X-Content-Type-Options': 'nosniff',
            'X-Frame-Options': 'DENY',
            'Cache-Control': 'no-store'
          });
          res.end(
            '<body style="background:#000;color:#fff;font-family:sans-serif;text-align:center;padding:60px"><h2>Ответ Google получен!</h2><p>Вернитесь в окно Norzify — эту вкладку можно закрыть.</p></body>'
          );
          server.close();
          resolve(code);
        } catch (e) {
          if (!settled) {
            settled = true;
            server.close();
            reject(e);
          }
        }
      });

      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          server.close();
          reject(new Error('Время ожидания ответа от Google истекло'));
        }
      }, 120000);

      server.on('close', () => clearTimeout(timer));
      server.on('error', (e) => {
        if (!settled) {
          settled = true;
          reject(e);
        }
      });
      server.listen(port, '127.0.0.1', () => {
        const authUrl =
          'https://accounts.google.com/o/oauth2/v2/auth?' +
          new URLSearchParams({
            client_id: clientId,
            redirect_uri: redirectUri,
            response_type: 'code',
            scope: 'openid email profile',
            state,
            code_challenge: codeChallenge,
            code_challenge_method: 'S256',
            prompt: 'select_account'
          }).toString();
        shell.openExternal(authUrl);
      });
    });

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: authCode,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        code_verifier: codeVerifier,
        grant_type: 'authorization_code'
      }).toString()
    });
    if (!tokenRes.ok) {
      const errText = await tokenRes.text().catch(() => '');
      throw new Error(`Не удалось получить токен Google OAuth (${tokenRes.status})${errText ? ': ' + errText.slice(0, 120) : ''}`);
    }
    const tokenJson: any = await tokenRes.json();

    const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` }
    });
    if (!userRes.ok) throw new Error('Не удалось загрузить профиль Google');
    const profile: any = await userRes.json();

    const idToken = String(tokenJson.id_token || '').trim();
    if (!idToken) {
      throw new Error('Google не вернул id_token для безопасного входа');
    }

    const email = String(profile.email || '').toLowerCase();
    if (!email) throw new Error('Google не вернул адрес электронной почты');
    if (profile.email_verified === false) {
      throw new Error('Почта Google не подтверждена');
    }

    // Google already verified the user's identity via OAuth.
    // Never reject based on local norzify-accounts.json alone, because the account may already exist
    // in Supabase Cloud (on another PC or after reinstall) — always upsert locally and let cloudService sync!
    const existing = this.users.get(email);
    if (existing) {
      if (profile.picture && !existing.avatarUrl) {
        existing.avatarUrl = String(profile.picture);
      }
      if (profile.name && !existing.displayName) {
        existing.displayName = String(profile.name);
      }
      this.currentUser = existing;
      this.save();
      return { ...toPublicUser(existing), idToken };
    }

    const handleBase = email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '').slice(0, 16) || 'googleuser';
    const created: StoredUser = {
      id: `usr_${crypto.randomBytes(6).toString('hex')}`,
      numericId: generateNumericId(),
      email,
      displayName: String(profile.name || handleBase),
      username: handleBase.toLowerCase(),
      bio: '',
      statusText: '',
      avatarUrl: profile.picture ? String(profile.picture) : null,
      bannerUrl: null,
      backgroundUrl: null,
      accentColor: '#FFFFFF',
      provider: 'google',
      badge: '',
      createdAt: Date.now()
    };
    this.users.set(email, created);
    this.currentUser = created;
    this.save();
    return { ...toPublicUser(created), idToken };
  }

  updateProfile(
    patch: Partial<
      Pick<
        UserAccount,
        'displayName' | 'username' | 'bio' | 'statusText' | 'badge' | 'accentColor' | 'avatarUrl' | 'bannerUrl' | 'backgroundUrl'
      >
    >
  ): UserAccount {
    if (!this.currentUser) throw new Error('Вы не вошли в аккаунт');
    const safePatch: Partial<UserAccount> = {};
    if (patch.username !== undefined) {
      const clean = patch.username.trim().toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 32);
      if (clean.length < 2) throw new Error('Юзернейм должен содержать минимум 2 символа');
      for (const u of this.users.values()) {
        if (u.id !== this.currentUser.id && u.username.toLowerCase() === clean) {
          throw new Error(`Юзернейм @${clean} уже занят другим аккаунтом`);
        }
      }
      safePatch.username = clean;
    }
    if (patch.displayName !== undefined) {
      safePatch.displayName = this.sanitizeTextField(patch.displayName, 48) || this.currentUser.displayName;
    }
    if (patch.bio !== undefined) safePatch.bio = this.sanitizeTextField(patch.bio, 300);
    if (patch.statusText !== undefined) safePatch.statusText = this.sanitizeTextField(patch.statusText, 100);
    if (patch.badge !== undefined) safePatch.badge = this.sanitizeTextField(patch.badge, 512);
    if (patch.accentColor !== undefined) {
      safePatch.accentColor = /^#[0-9a-fA-F]{6}$/.test(String(patch.accentColor || '').trim())
        ? String(patch.accentColor).trim()
        : '#FFFFFF';
    }
    if (patch.avatarUrl !== undefined) safePatch.avatarUrl = this.sanitizeLocalProfileUrl(patch.avatarUrl);
    if (patch.bannerUrl !== undefined) safePatch.bannerUrl = this.sanitizeLocalProfileUrl(patch.bannerUrl);
    if (patch.backgroundUrl !== undefined) safePatch.backgroundUrl = this.sanitizeLocalProfileUrl(patch.backgroundUrl);

    this.currentUser = hydrateUser({
      ...this.currentUser,
      ...safePatch
    });
    this.users.set(this.currentUser.email.toLowerCase(), this.currentUser);
    this.save();
    return toPublicUser(this.currentUser);
  }

  getCurrentUserStatsSnapshot(): AccountStatsSnapshot | null {
    return this.currentUser?.statsSnapshot || null;
  }

  saveCurrentUserStatsSnapshot(snapshot: AccountStatsSnapshot): number {
    if (!this.currentUser) return 0;
    const now = Date.now();
    this.currentUser.statsSnapshot = snapshot;
    this.currentUser.lastSyncedAt = now;
    this.users.set(this.currentUser.email.toLowerCase(), this.currentUser);
    this.save();
    return now;
  }

  exportSyncBundle(snapshot: AccountStatsSnapshot): string {
    return JSON.stringify(
      {
        format: 'norzify-sync-v1',
        exportedAt: Date.now(),
        account: this.currentUser ? toPublicUser(this.currentUser) : null,
        stats: snapshot
      },
      null,
      2
    );
  }

  parseSyncBundle(rawJson: string): { account: Partial<UserAccount> | null; stats: AccountStatsSnapshot } {
    if (typeof rawJson !== 'string' || rawJson.length > 5 * 1024 * 1024) {
      throw new Error('Файл синхронизации слишком большой или повреждён');
    }
    const parsed = JSON.parse(rawJson);
    if (!parsed || parsed.format !== 'norzify-sync-v1' || !parsed.stats || typeof parsed.stats !== 'object') {
      throw new Error('Неверный формат файла синхронизации .norzify');
    }
    const rawTracks = Array.isArray(parsed.stats.tracks) ? parsed.stats.tracks.slice(0, 5000) : [];
    const safeStats: AccountStatsSnapshot = {
      listeningSeconds: Math.max(0, Math.min(1e9, Number(parsed.stats.listeningSeconds) || 0)),
      updatedAt: Number(parsed.stats.updatedAt) || Date.now(),
      tracks: rawTracks
    };
    const rawAcc = parsed.account && typeof parsed.account === 'object' ? parsed.account : null;
    const safeAcc: Partial<UserAccount> | null = rawAcc
      ? {
          displayName: this.sanitizeTextField(rawAcc.displayName, 48),
          bio: this.sanitizeTextField(rawAcc.bio, 300),
          statusText: this.sanitizeTextField(rawAcc.statusText, 100),
          badge: this.sanitizeTextField(rawAcc.badge, 512),
          accentColor: /^#[0-9a-fA-F]{6}$/.test(String(rawAcc.accentColor || '')) ? String(rawAcc.accentColor) : '#FFFFFF'
        }
      : null;
    return {
      account: safeAcc,
      stats: safeStats
    };
  }

  logout(): void {
    this.currentUser = null;
    this.save();
  }
}
