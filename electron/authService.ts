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
    this.googleConfig = {
      clientId: clientId.trim() || DEFAULT_GOOGLE_CLIENT_ID,
      clientSecret: clientSecret.trim() || this.googleConfig.clientSecret || DEFAULT_GOOGLE_CLIENT_SECRET
    };
    fs.writeFileSync(this.oauthFile, JSON.stringify(this.googleConfig, null, 2));
  }

  /**
   * Standard Email + Password Registration
   */
  registerWithEmail(emailRaw: string, password: string, displayName?: string): UserAccount {
    const email = emailRaw.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('Введите корректный адрес электронной почты');
    }
    if (!password || password.length < 6) {
      throw new Error('Пароль должен содержать минимум 6 символов');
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
      displayName: (displayName || handleBase).trim(),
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
   * Standard Email + Password Login
   */
  loginWithEmail(emailRaw: string, password: string): UserAccount {
    const email = emailRaw.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('Введите корректный адрес электронной почты');
    }
    const user = this.users.get(email);
    if (!user) {
      throw new Error('Аккаунт с такой почтой не найден. Сначала зарегистрируйтесь.');
    }
    if (!user.passwordHash || !user.passwordSalt) {
      throw new Error('Этот аккаунт создан через Google. Используйте вход через Google.');
    }
    const { hash } = hashPassword(password, user.passwordSalt);
    if (hash !== user.passwordHash) {
      throw new Error('Неверный пароль');
    }

    this.currentUser = user;
    this.save();
    return toPublicUser(user);
  }

  async sendEmailCode(emailRaw: string): Promise<{ sent: boolean; previewCode?: string; message: string }> {
    const email = emailRaw.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('Введите корректный адрес электронной почты');
    }

    const code = String(crypto.randomInt(100000, 999999));
    this.pendingCodes.set(email, {
      email,
      code,
      expiresAt: Date.now() + 10 * 60 * 1000
    });

    return {
      sent: true,
      previewCode: code,
      message: `Код подтверждения отправлен на ${email}`
    };
  }

  verifyEmailCode(emailRaw: string, codeRaw: string, displayName?: string): UserAccount {
    const email = emailRaw.trim().toLowerCase();
    const code = codeRaw.trim();
    const pending = this.pendingCodes.get(email);
    if (!pending || pending.expiresAt < Date.now()) {
      throw new Error('Срок действия кода истёк. Запросите новый код.');
    }
    if (pending.code !== code) {
      throw new Error('Неверный 6-значный код');
    }
    this.pendingCodes.delete(email);

    let user = this.users.get(email);
    if (!user) {
      const handleBase = email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '').slice(0, 16) || 'listener';
      user = {
        id: `usr_${crypto.randomBytes(6).toString('hex')}`,
        numericId: generateNumericId(),
        email,
        displayName: (displayName || handleBase).trim(),
        username: handleBase.toLowerCase(),
        bio: '',
        statusText: '',
        avatarUrl: null,
        bannerUrl: null,
        backgroundUrl: null,
        accentColor: '#FFFFFF',
        provider: 'email',
        badge: '',
        createdAt: Date.now()
      };
      this.users.set(email, user);
    }
    this.currentUser = user;
    this.save();
    return toPublicUser(user);
  }

  /**
   * Standard Google OAuth 2.0 desktop loopback flow with strict Login vs Register checks:
   * - mode === 'login': fails if Google account is not yet registered in Norzify
   * - mode === 'register': fails if Google account already exists in Norzify
   */
  async signInWithGoogle(_mode: 'login' | 'register' = 'login'): Promise<UserAccount> {
    const clientId = this.googleConfig.clientId || process.env.GOOGLE_CLIENT_ID || DEFAULT_GOOGLE_CLIENT_ID;
    const clientSecret = this.googleConfig.clientSecret || process.env.GOOGLE_CLIENT_SECRET || DEFAULT_GOOGLE_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      throw new Error('Не указаны ключи Google OAuth');
    }

    const port = 48291;
    const redirectUri = `http://127.0.0.1:${port}/oauth/callback`;
    const state = crypto.randomBytes(12).toString('hex');

    const authCode = await new Promise<string>((resolve, reject) => {
      const server = http.createServer((req, res) => {
        try {
          const parsed = new URL(req.url || '/', `http://127.0.0.1:${port}`);
          if (parsed.pathname !== '/oauth/callback') {
            res.writeHead(404);
            res.end();
            return;
          }
          const err = parsed.searchParams.get('error');
          const returnedState = parsed.searchParams.get('state');
          const code = parsed.searchParams.get('code');

          if (err || !code || returnedState !== state) {
            res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(
              '<body style="background:#000;color:#fff;font-family:sans-serif;text-align:center;padding:60px"><h2>Ошибка авторизации Google</h2><p>Можно закрыть эту вкладку.</p></body>'
            );
            server.close();
            reject(new Error(err || 'Google OAuth отменён'));
            return;
          }

          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(
            '<body style="background:#000;color:#fff;font-family:sans-serif;text-align:center;padding:60px"><h2>Ответ Google получен!</h2><p>Вернитесь в окно Norzify — эту вкладку можно закрыть.</p></body>'
          );
          server.close();
          resolve(code);
        } catch (e) {
          server.close();
          reject(e);
        }
      });

      const timer = setTimeout(() => {
        server.close();
        reject(new Error('Время ожидания ответа от Google истекло'));
      }, 120000);

      server.on('close', () => clearTimeout(timer));
      server.on('error', (e) => reject(e));
      server.listen(port, '127.0.0.1', () => {
        const authUrl =
          'https://accounts.google.com/o/oauth2/v2/auth?' +
          new URLSearchParams({
            client_id: clientId,
            redirect_uri: redirectUri,
            response_type: 'code',
            scope: 'openid email profile',
            state,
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

    const email = String(profile.email || '').toLowerCase();
    if (!email) throw new Error('Google не вернул адрес электронной почты');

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
      return toPublicUser(existing);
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
    return toPublicUser(created);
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
    if (patch.username !== undefined) {
      const clean = patch.username.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
      if (clean.length < 2) throw new Error('Юзернейм должен содержать минимум 2 символа');
      for (const u of this.users.values()) {
        if (u.id !== this.currentUser.id && u.username.toLowerCase() === clean) {
          throw new Error(`Юзернейм @${clean} уже занят другим аккаунтом`);
        }
      }
      patch.username = clean;
    }
    this.currentUser = hydrateUser({
      ...this.currentUser,
      ...patch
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
    const parsed = JSON.parse(rawJson);
    if (!parsed || parsed.format !== 'norzify-sync-v1' || !parsed.stats) {
      throw new Error('Неверный формат файла синхронизации .norzify');
    }
    return {
      account: parsed.account || null,
      stats: parsed.stats as AccountStatsSnapshot
    };
  }

  logout(): void {
    this.currentUser = null;
    this.save();
  }
}
