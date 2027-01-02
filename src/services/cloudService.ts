import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { Track, UserAccount } from '../types';
import { sanitizeHexColor, sanitizeSafeImageUrl, sanitizeText } from '../utils/sanitize';

export const SUPABASE_URL = 'https://npncfsowrcdmriidzmhd.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_yatXrBCKpwxHI-101VmPjw_dOmMzd7h';

export const supabase: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false
  }
});

// Authoritative server clock offset (serverTimeMs - Date.now()) calibrated via Supabase HTTP Date header.
// Prevents cross-PC clock skew (wrong Windows date/time/timezone) from teleporting Listen Together playback!
let serverClockOffsetMs = 0;
let serverClockSyncedAt = 0;
let serverClockPromise: Promise<number> | null = null;

export async function syncServerClockOffset(force = false): Promise<number> {
  const now = Date.now();
  if (!force && serverClockSyncedAt > 0 && now - serverClockSyncedAt < 10 * 60 * 1000) {
    return serverClockOffsetMs;
  }
  if (serverClockPromise) return serverClockPromise;
  serverClockPromise = (async () => {
    try {
      const t0 = Date.now();
      const res = await fetch(`${SUPABASE_URL}/rest/v1/listening_rooms?select=id&limit=1`, {
        method: 'HEAD',
        headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
        cache: 'no-store'
      });
      const t1 = Date.now();
      const dateHeader = res.headers.get('date');
      if (dateHeader) {
        const serverMs = Date.parse(dateHeader);
        if (Number.isFinite(serverMs)) {
          const midLocal = (t0 + t1) / 2;
          serverClockOffsetMs = serverMs - midLocal;
          serverClockSyncedAt = Date.now();
        }
      }
    } catch {
      // keep previous offset on transient network error
    } finally {
      serverClockPromise = null;
    }
    return serverClockOffsetMs;
  })();
  return serverClockPromise;
}

export function getSyncedServerNowMs(): number {
  return Date.now() + serverClockOffsetMs;
}

export function getSyncedServerIso(): string {
  return new Date(getSyncedServerNowMs()).toISOString();
}

if (typeof window !== 'undefined') {
  void syncServerClockOffset();
}

export interface CloudProfile {
  id: string;
  numeric_id: string;
  email: string | null;
  username: string;
  display_name: string;
  status_text: string;
  bio: string;
  badge: string;
  accent_color: string;
  avatar_url: string | null;
  banner_url: string | null;
  background_url: string | null;
  provider: 'email' | 'google';
  current_track: Track | null;
  is_playing: boolean;
  active_room_id: string | null;
  last_seen: string;
  created_at: string;
}

export interface FriendshipItem {
  id: string;
  status: 'pending' | 'accepted';
  direction: 'incoming' | 'outgoing' | 'accepted';
  friend: CloudProfile;
}

export interface ListeningRoomParticipant {
  id: string;
  display_name: string;
  username: string;
  avatar_url: string | null;
}

export interface ListeningRoom {
  id: string;
  host_id: string;
  host_name: string;
  title?: string;
  max_members?: number;
  is_public?: boolean;
  require_approval?: boolean;
  members_count?: number;
  participants?: ListeningRoomParticipant[];
  track_json: Track | null;
  is_playing: boolean;
  position_sec: number;
  updated_at: string;
}

export interface RoomRequestItem {
  id: string;
  room_id: string;
  from_user_id: string;
  to_user_id: string;
  kind: 'invite' | 'join_request';
  status: 'pending' | 'accepted' | 'declined';
  created_at: string;
  from_profile?: CloudProfile;
  room?: ListeningRoom;
}

export interface TasteShelfAlbum {
  id: string;
  title: string;
  artist: string;
  coverUrl: string | null;
}

export interface TasteShelfArtist {
  name: string;
  avatarUrl: string | null;
}

export interface TasteShelf {
  tracks: Track[];
  albums: TasteShelfAlbum[];
  artists: TasteShelfArtist[];
}

export interface ArtistExplorationState {
  tracksByArtist: Record<string, string[]>;
  completedArtists: string[];
  updatedAt: number;
}

export function normalizeExplorationArtistKey(name: string): string {
  return String(name || '')
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[^a-z0-9а-яё\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeExplorationTrackKey(title: string): string {
  return String(title || '')
    .toLowerCase()
    .replace(/\([^)]*(feat|ft\.?|prod|official|video|audio|lyric|remix)[^)]*\)/gi, ' ')
    .replace(/\[[^\]]*(feat|ft\.?|prod|official|video|audio|lyric|remix)[^\]]*\]/gi, ' ')
    .replace(/[^a-z0-9а-яё\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface FriendDetails {
  profile: CloudProfile;
  totalSeconds: number;
  totalPlays: number;
  roomSecondsTogether?: number;
  totalRoomSeconds?: number;
  favoriteTrack: Track | null;
  tasteShelf?: TasteShelf;
  topArtists: Array<{ artist: string; plays: number; coverUrl: string | null }>;
  likedTracks: Track[];
  playedTracks: Array<{ id: string; title: string; artist: string; playCount: number; coverUrl: string | null }>;
}

export function formatNorziTag(numericId: string | undefined | null): string {
  const clean = String(numericId || '00000').replace(/^NRZ-/i, '');
  return `NRZ-${clean}`;
}

export interface CloudStatsSnapshot {
  listeningSeconds: number;
  updatedAt: number;
  tracks: Array<{
    id: string;
    title: string;
    artist: string;
    album: string;
    duration: number;
    source: 'local' | 'youtube' | 'soundcloud';
    sourceUrl: string | null;
    coverUrl: string | null;
    playCount: number;
    lastPlayedAt: number;
  }>;
}

function mapProfileToUser(p: CloudProfile): UserAccount {
  return {
    id: p.id,
    numericId: sanitizeText(p.numeric_id, 16) || '00000',
    email: p.email || '',
    displayName: sanitizeText(p.display_name, 48) || 'User',
    username: sanitizeText(p.username, 32) || 'user',
    bio: sanitizeText(p.bio, 300),
    statusText: sanitizeText(p.status_text, 100),
    avatarUrl: sanitizeSafeImageUrl(p.avatar_url),
    bannerUrl: sanitizeSafeImageUrl(p.banner_url),
    backgroundUrl: sanitizeSafeImageUrl(p.background_url),
    accentColor: sanitizeHexColor(p.accent_color, '#FFFFFF'),
    provider: p.provider === 'google' ? 'google' : 'email',
    badge: sanitizeText(p.badge, 512),
    createdAt: new Date(p.created_at).getTime() || Date.now()
  };
}

function randomNumericId(): string {
  return String(Math.floor(10000 + Math.random() * 89999));
}

function translateAuthError(msg: string): string {
  const m = msg.toLowerCase();
  if (m.includes('already registered') || m.includes('already exists')) {
    return 'Аккаунт с такой почтой уже существует. Выполните вход.';
  }
  if (m.includes('invalid login credentials')) {
    return 'Неверный email или пароль';
  }
  if (m.includes('email not confirmed')) {
    return 'Подтвердите email (или отключите Confirm email в Supabase Auth → Providers → Email)';
  }
  if (m.includes('password should be at least')) {
    return 'Пароль должен содержать минимум 6 символов';
  }
  return msg;
}

async function ensureProfileRow(userId: string, email: string, displayName?: string): Promise<CloudProfile> {
  const { data: existing } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  if (existing) return existing as CloudProfile;

  const baseHandle =
    email
      .split('@')[0]
      .replace(/[^a-zA-Z0-9_]/g, '')
      .toLowerCase()
      .slice(0, 14) || 'user';
  const suffix = String(Math.floor(100 + Math.random() * 899));
  const payload = {
    id: userId,
    numeric_id: randomNumericId(),
    email,
    username: `${baseHandle}_${suffix}`,
    display_name: sanitizeText(displayName || baseHandle, 48) || baseHandle,
    status_text: '',
    bio: '',
    badge: '',
    accent_color: '#FFFFFF',
    provider: 'email'
  };

  const { data: created, error } = await supabase.from('profiles').insert(payload).select('*').single();
  if (error || !created) {
    throw new Error(error?.message || 'Не удалось создать профиль в облаке (выполните SQL в Supabase)');
  }
  return created as CloudProfile;
}

export async function hasCloudSession(): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getSession();
    return Boolean(data.session?.user?.id);
  } catch {
    return false;
  }
}

/**
 * Authenticates a Google-OAuth user into Supabase using a cryptographically verified Google OpenID id_token.
 * Zero predictable/derived passwords are ever created or used.
 */
export async function syncGoogleUserToCloud(
  emailRaw: string,
  displayName: string,
  avatarUrl: string | null,
  idToken?: string
): Promise<UserAccount> {
  const email = emailRaw.trim().toLowerCase();
  if (!idToken || !idToken.trim()) {
    throw new Error('Отсутствует Google id_token — повторите вход через Google');
  }

  const { data, error } = await supabase.auth.signInWithIdToken({
    provider: 'google',
    token: idToken.trim()
  });

  if (error || !data.session?.user) {
    const rawMsg = error?.message || '';
    if (rawMsg.toLowerCase().includes('provider is not enabled')) {
      throw new Error('Google-провайдер не включён в Supabase (Authentication → Providers → Google)');
    }
    throw new Error(translateAuthError(rawMsg || 'Не удалось выполнить вход через Google ID Token'));
  }

  const userId = data.session.user.id;
  const verifiedEmail = (data.session.user.email || email).trim().toLowerCase();
  const profile = await ensureProfileRow(userId, verifiedEmail, displayName);
  if (avatarUrl && !profile.avatar_url) {
    const { data: updated } = await supabase
      .from('profiles')
      .update({ avatar_url: avatarUrl })
      .eq('id', userId)
      .select('*')
      .single();
    if (updated) return mapProfileToUser(updated as CloudProfile);
  }
  return mapProfileToUser(profile);
}

export async function getCloudCurrentUser(): Promise<UserAccount | null> {
  try {
    const { data } = await supabase.auth.getSession();
    const sessionUser = data.session?.user;
    if (!sessionUser) return null;
    const profile = await ensureProfileRow(sessionUser.id, sessionUser.email || '');
    return mapProfileToUser(profile);
  } catch {
    return null;
  }
}

export async function registerCloudEmail(email: string, password: string, displayName?: string): Promise<UserAccount> {
  const cleanEmail = email.trim().toLowerCase();
  const { data, error } = await supabase.auth.signUp({
    email: cleanEmail,
    password,
    options: {
      data: { display_name: (displayName || '').trim() }
    }
  });
  if (error) throw new Error(translateAuthError(error.message));
  if (!data.user) throw new Error('Не удалось создать облачный аккаунт');
  if (!data.session) {
    throw new Error('OTP_REQUIRED:Мы отправили код подтверждения на вашу почту. Введите его ниже.');
  }
  const profile = await ensureProfileRow(data.user.id, data.user.email || cleanEmail, displayName);
  return mapProfileToUser(profile);
}

export async function verifySignupOtp(email: string, token: string, displayName?: string): Promise<UserAccount> {
  const cleanEmail = email.trim().toLowerCase();
  const { data, error } = await supabase.auth.verifyOtp({
    email: cleanEmail,
    token: token.trim(),
    type: 'signup'
  });
  if (error) throw new Error(translateAuthError(error.message));
  if (!data.user) throw new Error('Не удалось подтвердить код');
  const profile = await ensureProfileRow(data.user.id, data.user.email || cleanEmail, displayName);
  return mapProfileToUser(profile);
}

export async function resendSignupOtp(email: string): Promise<void> {
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email: email.trim().toLowerCase()
  });
  if (error) throw new Error(translateAuthError(error.message));
}

export async function sendPasswordResetOtp(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase());
  if (error) throw new Error(translateAuthError(error.message));
}

export async function verifyResetOtpAndChangePassword(
  email: string,
  token: string,
  newPassword: string
): Promise<UserAccount> {
  const cleanEmail = email.trim().toLowerCase();
  const { data, error } = await supabase.auth.verifyOtp({
    email: cleanEmail,
    token: token.trim(),
    type: 'recovery'
  });
  if (error) throw new Error(translateAuthError(error.message));
  const { error: updErr } = await supabase.auth.updateUser({ password: newPassword });
  if (updErr) throw new Error(translateAuthError(updErr.message));
  const userId = data.user?.id;
  if (!userId) throw new Error('Не удалось обновить пароль');
  const profile = await ensureProfileRow(userId, cleanEmail);
  return mapProfileToUser(profile);
}

export async function loginCloudEmail(email: string, password: string): Promise<UserAccount> {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password
  });
  if (error) throw new Error(translateAuthError(error.message));
  if (!data.user) throw new Error('Не удалось войти в облачный аккаунт');
  const profile = await ensureProfileRow(data.user.id, data.user.email || email);
  return mapProfileToUser(profile);
}

export interface SavedAccountEntry {
  id: string;
  email: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  accentColor: string;
  provider: 'email' | 'google';
  accessToken: string;
  refreshToken: string;
  lastUsedAt: number;
  sessionExpiresAt?: number;
}

const SAVED_ACCOUNTS_KEY = 'norzify_saved_accounts_v1';
export const SAVED_SESSION_TTL_MS = 48 * 60 * 60 * 1000; // 2 full days (48 hours)

function decodeJwtExpMs(jwt: string): number {
  try {
    const parts = jwt.split('.');
    if (parts.length !== 3) return 0;
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 === 0 ? b64 : b64 + '='.repeat(4 - (b64.length % 4));
    const payload = JSON.parse(atob(pad));
    return Number(payload?.exp) ? Number(payload.exp) * 1000 : 0;
  } catch {
    return 0;
  }
}

async function protectToken(raw: string | undefined, fallback: string): Promise<string> {
  if (!raw) return fallback;
  if (raw.startsWith('dpapi:') || raw.startsWith('aesgcm:')) return raw;
  if (typeof window !== 'undefined' && window.norzi?.encryptSecret) {
    const enc = await window.norzi.encryptSecret(raw).catch(() => '');
    if (enc) return enc;
  }
  return raw;
}

async function unprotectToken(val: string | undefined): Promise<string> {
  if (!val) return '';
  if ((val.startsWith('dpapi:') || val.startsWith('aesgcm:')) && typeof window !== 'undefined' && window.norzi?.decryptSecret) {
    return (await window.norzi.decryptSecret(val).catch(() => '')) || '';
  }
  return val;
}

// Keep saved account tokens synchronized on EVERY Supabase background token rotation (prevents instant session expiry!)
if (typeof window !== 'undefined') {
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT') {
      cachedPresenceAuth = null;
      return;
    }
    if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') && session?.user?.id && session.refresh_token) {
      cachedPresenceAuth = { uid: session.user.id, token: session.access_token };
      void (async () => {
        try {
          const prev = getSavedAccounts();
          const idx = prev.findIndex(
            (a) => a.id === session.user.id || (session.user.email && a.email === session.user.email.toLowerCase())
          );
          if (idx === -1) return;
          const existing = prev[idx];
          const [encAccess, encRefresh] = await Promise.all([
            protectToken(session.access_token, existing.accessToken),
            protectToken(session.refresh_token, existing.refreshToken)
          ]);
          const updated: SavedAccountEntry = {
            ...existing,
            accessToken: encAccess,
            refreshToken: encRefresh,
            lastUsedAt: Date.now(),
            sessionExpiresAt: Date.now() + SAVED_SESSION_TTL_MS
          };
          const next = [updated, ...prev.filter((_, i) => i !== idx)].slice(0, 8);
          localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(next));
          window.dispatchEvent(new CustomEvent('norzify:saved-accounts-updated'));
        } catch {
          // ignore
        }
      })();
    }
  });
}

export function getSavedAccounts(): SavedAccountEntry[] {
  try {
    const raw = localStorage.getItem(SAVED_ACCOUNTS_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((x: any) => x && x.id && x.email)
      .sort((a: SavedAccountEntry, b: SavedAccountEntry) => (b.lastUsedAt || 0) - (a.lastUsedAt || 0));
  } catch {
    return [];
  }
}

export async function saveCurrentAccountSession(user: UserAccount): Promise<SavedAccountEntry[]> {
  try {
    let { data } = await supabase.auth.getSession();
    let sess = data.session;
    // If active access_token is within 5 min of expiry, proactively refresh so saved session is 100% fresh for 2 days
    if (sess?.refresh_token) {
      const expMs = decodeJwtExpMs(sess.access_token);
      if (expMs > 0 && expMs - Date.now() < 5 * 60 * 1000) {
        const refreshed = await supabase.auth.refreshSession({ refresh_token: sess.refresh_token }).catch(() => null);
        if (refreshed?.data?.session) {
          sess = refreshed.data.session;
        }
      }
    }
    const prev = getSavedAccounts();
    const existing = prev.find((a) => a.id === user.id || (a.email && a.email === user.email));
    const encAccess = await protectToken(sess?.access_token, existing?.accessToken || '');
    const encRefresh = await protectToken(sess?.refresh_token, existing?.refreshToken || '');
    const now = Date.now();
    const entry: SavedAccountEntry = {
      id: user.id,
      email: user.email || existing?.email || '',
      username: user.username || existing?.username || 'user',
      displayName: user.displayName || existing?.displayName || user.username || 'User',
      avatarUrl: sanitizeSafeImageUrl(user.avatarUrl ?? existing?.avatarUrl ?? null),
      accentColor: sanitizeHexColor(user.accentColor || existing?.accentColor, '#FFFFFF'),
      provider: user.provider === 'google' ? 'google' : existing?.provider || 'email',
      accessToken: encAccess,
      refreshToken: encRefresh,
      lastUsedAt: now,
      sessionExpiresAt: encRefresh ? now + SAVED_SESSION_TTL_MS : existing?.sessionExpiresAt || 0
    };
    const next = [entry, ...prev.filter((a) => a.id !== entry.id && a.email !== entry.email)].slice(0, 8);
    localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('norzify:saved-accounts-updated'));
    return next;
  } catch {
    return getSavedAccounts();
  }
}

export function removeSavedAccount(accountId: string): SavedAccountEntry[] {
  try {
    const next = getSavedAccounts().filter((a) => a.id !== accountId);
    localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('norzify:saved-accounts-updated'));
    return next;
  } catch {
    return [];
  }
}

export async function switchToSavedAccount(entry: SavedAccountEntry): Promise<UserAccount> {
  // Enforce explicit 2-day (48h) saved session lifetime
  if (entry.sessionExpiresAt && Date.now() > entry.sessionExpiresAt) {
    throw new Error('SESSION_EXPIRED');
  }

  const accessToken = await unprotectToken(entry.accessToken);
  const refreshToken = await unprotectToken(entry.refreshToken);
  if (!refreshToken && !accessToken) {
    throw new Error('SESSION_EXPIRED');
  }

  const expMs = accessToken ? decodeJwtExpMs(accessToken) : 0;
  const accessStillValid = expMs > Date.now() + 30_000;

  // 1. Only call setSession when access_token is still valid (prevents double-consuming single-use refresh tokens!)
  if (accessStillValid && accessToken && refreshToken) {
    try {
      const { data, error } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken
      });
      if (!error && data.session?.user) {
        const fresh = await getCloudCurrentUser();
        if (fresh) {
          await saveCurrentAccountSession(fresh);
          return fresh;
        }
      }
    } catch {
      // fall through to single refresh attempt
    }
  }

  // 2. Refresh cleanly via refreshToken once (rotates & saves fresh tokens for another 48 hours)
  if (refreshToken) {
    try {
      const { data, error } = await supabase.auth.refreshSession({ refresh_token: refreshToken });
      if (!error && data.session?.user) {
        const fresh = await getCloudCurrentUser();
        if (fresh) {
          await saveCurrentAccountSession(fresh);
          return fresh;
        }
      }
    } catch {
      // fall through
    }
  }

  throw new Error('SESSION_EXPIRED');
}

export async function logoutCloud(): Promise<void> {
  try {
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user?.id;
    if (uid) {
      await Promise.all([
        supabase
          .from('profiles')
          .update({ is_playing: false, active_room_id: null })
          .eq('id', uid),
        supabase
          .from('listening_rooms')
          .delete()
          .eq('host_id', uid)
      ]);
    }
  } catch {
    // ignore
  }
  cachedPresenceAuth = null;
  // Use local scope ONLY so saved refresh tokens remain valid on server for 48h 1-click re-login & account switching
  await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
}

export async function updateCloudProfile(patch: Partial<UserAccount>): Promise<UserAccount | null> {
  const { data } = await supabase.auth.getSession();
  const uid = data.session?.user?.id;
  if (!uid) return null;

  const dbPatch: Record<string, any> = {};
  if (patch.displayName !== undefined) dbPatch.display_name = sanitizeText(patch.displayName, 48) || 'User';
  if (patch.username !== undefined) {
    const cleanUsername = patch.username.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 32);
    if (cleanUsername.length < 2) {
      throw new Error('Юзернейм должен содержать минимум 2 символа (a-z, 0-9, _)');
    }
    // Explicitly check if another user already owns this username (case-insensitive)
    const { data: conflict } = await supabase
      .from('profiles_public')
      .select('id')
      .ilike('username', cleanUsername)
      .neq('id', uid)
      .maybeSingle();
    if (conflict) {
      throw new Error(`Юзернейм @${cleanUsername} уже занят другим пользователем`);
    }
    dbPatch.username = cleanUsername;
  }
  if (patch.statusText !== undefined) dbPatch.status_text = sanitizeText(patch.statusText, 100);
  if (patch.bio !== undefined) dbPatch.bio = sanitizeText(patch.bio, 300);
  if (patch.badge !== undefined) dbPatch.badge = sanitizeText(patch.badge, 512);
  if (patch.accentColor !== undefined) dbPatch.accent_color = sanitizeHexColor(patch.accentColor, '#FFFFFF');
  // Strictly allow only safe HTTPS URLs (blocks javascript:/file:/data:text/html and 127.0.0.1 local paths)
  if (patch.avatarUrl !== undefined) {
    const safe = patch.avatarUrl ? sanitizeSafeImageUrl(patch.avatarUrl) : null;
    if (!patch.avatarUrl || (safe && safe.startsWith('https://'))) {
      dbPatch.avatar_url = safe;
    }
  }
  if (patch.bannerUrl !== undefined) {
    const safe = patch.bannerUrl ? sanitizeSafeImageUrl(patch.bannerUrl) : null;
    if (!patch.bannerUrl || (safe && safe.startsWith('https://'))) {
      dbPatch.banner_url = safe;
    }
  }
  if (patch.backgroundUrl !== undefined) {
    const safe = patch.backgroundUrl ? sanitizeSafeImageUrl(patch.backgroundUrl) : null;
    if (!patch.backgroundUrl || (safe && safe.startsWith('https://'))) {
      dbPatch.background_url = safe;
    }
  }

  const { data: updated, error } = await supabase
    .from('profiles')
    .update(dbPatch)
    .eq('id', uid)
    .select('*')
    .single();
  if (error) throw new Error(error.message.includes('duplicate') ? 'Этот @username уже занят' : error.message);
  return updated ? mapProfileToUser(updated as CloudProfile) : null;
}

export async function uploadCloudImage(localUrl: string, kind: 'avatar' | 'banner' | 'bg'): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user?.id;
    if (!uid) return null;

    const normalizedUrl =
      /^(https?:|data:|blob:|file:)/i.test(localUrl)
        ? localUrl
        : `file:///${localUrl.replace(/\\/g, '/')}`;

    // Strictly allow only safe image sources (blocks SSRF to internal/metadata endpoints)
    const isAllowedUploadSource = (() => {
      if (normalizedUrl.startsWith('blob:') || normalizedUrl.startsWith('data:image/') || normalizedUrl.startsWith('file:///')) {
        return true;
      }
      try {
        const u = new URL(normalizedUrl);
        if (u.protocol === 'http:' && u.hostname === '127.0.0.1' && u.pathname.startsWith('/file')) return true;
        if (u.protocol === 'https:') {
          const h = u.hostname.toLowerCase();
          if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal') || /^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h.includes(':')) {
            return false;
          }
          return true;
        }
        return false;
      } catch {
        return false;
      }
    })();
    if (!isAllowedUploadSource) {
      throw new Error('Недопустимый источник изображения');
    }

    const res = await fetch(normalizedUrl);
    if (!res.ok) return null;
    const blob = await res.blob();
    if (blob.size <= 0 || blob.size > 15 * 1024 * 1024) {
      throw new Error('Размер изображения должен быть до 15 МБ');
    }
    // Verify real image magic bytes (prevents spoofed MIME/HTML/SVG upload!)
    const header = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
    const isPngBytes =
      header.length >= 8 &&
      header[0] === 0x89 &&
      header[1] === 0x50 &&
      header[2] === 0x4e &&
      header[3] === 0x47;
    const isJpegBytes =
      header.length >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
    const isGifBytes =
      header.length >= 6 &&
      header[0] === 0x47 &&
      header[1] === 0x49 &&
      header[2] === 0x46 &&
      header[3] === 0x38;
    const isWebpBytes =
      header.length >= 12 &&
      header[0] === 0x52 &&
      header[1] === 0x49 &&
      header[2] === 0x46 &&
      header[3] === 0x46 &&
      header[8] === 0x57 &&
      header[9] === 0x45 &&
      header[10] === 0x42 &&
      header[11] === 0x50;
    if (!isPngBytes && !isJpegBytes && !isGifBytes && !isWebpBytes) {
      throw new Error('Поддерживаются только реальные изображения JPG, PNG, WebP и GIF');
    }
    const ext = isGifBytes ? 'gif' : isPngBytes ? 'png' : isWebpBytes ? 'webp' : 'jpg';
    const contentType = isGifBytes
      ? 'image/gif'
      : isPngBytes
        ? 'image/png'
        : isWebpBytes
          ? 'image/webp'
          : 'image/jpeg';
    const filePath = `${uid}/${kind}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.${ext}`;

    const { error } = await supabase.storage.from('avatars').upload(filePath, blob, {
      upsert: true,
      contentType
    });
    if (error) {
      throw new Error(error.message);
    }

    const { data: pub } = supabase.storage.from('avatars').getPublicUrl(filePath);
    return pub?.publicUrl ? `${pub.publicUrl}?t=${Date.now()}` : null;
  } catch (err: any) {
    throw new Error(err?.message || 'Ошибка загрузки изображения');
  }
}

let cachedPresenceAuth: { uid: string; token: string } | null = null;

export async function updateCloudPresence(track: Track | null, isPlaying: boolean, activeRoomId?: string | null): Promise<void> {
  try {
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user?.id;
    const token = data.session?.access_token;
    if (!uid || !token) return;
    cachedPresenceAuth = { uid, token };
    const compactTrack = track
      ? {
          id: track.id,
          title: track.title,
          artist: track.artist,
          album: track.album,
          duration: track.duration,
          source: track.source,
          sourceUrl: track.sourceUrl,
          coverUrl: track.coverUrl && !track.coverUrl.includes('127.0.0.1') ? track.coverUrl : null
        }
      : null;

    const patch: Record<string, any> = {
      current_track: compactTrack,
      is_playing: isPlaying,
      last_seen: getSyncedServerIso()
    };
    if (activeRoomId !== undefined) patch.active_room_id = activeRoomId;
    await supabase.from('profiles').update(patch).eq('id', uid);
  } catch {
    // ignore
  }
}

export function markCloudOfflineBeacon(activeRoomId?: string | null, isRoomHost = false): void {
  try {
    if (!cachedPresenceAuth) return;
    const { uid, token } = cachedPresenceAuth;
    const headers = {
      'Content-Type': 'application/json',
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${token}`,
      Prefer: 'return=minimal'
    };
    // 1. Immediately clear active_room_id & mark profile offline
    const profUrl = `${SUPABASE_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(uid)}`;
    fetch(profUrl, {
      method: 'PATCH',
      keepalive: true,
      headers,
      body: JSON.stringify({
        is_playing: false,
        current_track: null,
        active_room_id: null,
        last_seen: '2000-01-01T00:00:00.000Z'
      })
    }).catch(() => {});

    // 2. If we are the host of an active room, immediately delete it so all guests exit right away
    if (isRoomHost && activeRoomId) {
      const roomUrl = `${SUPABASE_URL}/rest/v1/listening_rooms?id=eq.${encodeURIComponent(activeRoomId)}`;
      fetch(roomUrl, {
        method: 'DELETE',
        keepalive: true,
        headers
      }).catch(() => {});
    }
  } catch {
    // ignore
  }
}

export async function cleanupStaleRoomSessions(): Promise<void> {
  try {
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user?.id;
    if (!uid) return;
    await Promise.all([
      supabase.from('listening_rooms').delete().eq('host_id', uid),
      supabase
        .from('profiles')
        .update({ active_room_id: null, last_seen: getSyncedServerIso() })
        .eq('id', uid)
    ]);
  } catch {
    // ignore
  }
}

// ==================== FULL CLOUD ACCOUNT SYNC (STATS, LIKES, HISTORY, DISLIKES, SEARCH) ====================
function compactTrackForCloud(t: Track) {
  return {
    id: t.id,
    title: t.title,
    artist: t.artist || 'Unknown Artist',
    album: t.album || '',
    duration: Number(t.duration) || 0,
    source: t.source || 'soundcloud',
    sourceUrl: t.sourceUrl || null,
    coverUrl: t.coverUrl && !t.coverUrl.includes('127.0.0.1') ? t.coverUrl : null,
    playbackCount: Number(t.playbackCount) || 0,
    releaseDate: t.releaseDate || null
  };
}

function hydrateTrackFromCloud(raw: any, isLiked = false): Track {
  return {
    id: String(raw.id),
    title: String(raw.title || 'Track'),
    artist: String(raw.artist || 'Unknown Artist'),
    album: String(raw.album || ''),
    duration: Number(raw.duration) || 0,
    source: raw.source === 'youtube' || raw.source === 'local' ? raw.source : 'soundcloud',
    sourceUrl: raw.sourceUrl ? String(raw.sourceUrl) : null,
    localPath: null,
    coverUrl: raw.coverUrl ? String(raw.coverUrl) : null,
    isOfflineReady: false,
    isLiked,
    replayGainDb: 0,
    addedAt: Number(raw.addedAt) || Date.now(),
    lastPlayedAt: raw.lastPlayedAt ? Number(raw.lastPlayedAt) : null,
    playCount: Number(raw.playCount) || 0,
    playbackCount: Number(raw.playbackCount) || 0,
    releaseDate: raw.releaseDate ? String(raw.releaseDate) : null
  };
}

export interface CloudFollowedArtist {
  name: string;
  avatarUrl: string | null;
  followedAt: number;
}

export interface FullCloudAccountState {
  statsRowExists: boolean;
  likes: Track[] | null;
  history: Array<{ track: Track; playedAt: number }> | null;
  dislikes: Array<{ trackId: string; artist: string; title: string; tokens: string; dislikedAt: number }> | null;
  searchHistory: string[] | null;
  playlists: CloudPlaylistRow[] | null;
  followedArtists: CloudFollowedArtist[] | null;
  playlistError?: string;
}

export async function pullFullCloudAccountState(): Promise<FullCloudAccountState | null> {
  try {
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user?.id;
    if (!uid) return null;

    const [statsRes, playlistsRes] = await Promise.all([
      supabase.from('user_stats').select('*').eq('user_id', uid).maybeSingle(),
      supabase
        .from('cloud_playlists')
        .select('*')
        .eq('owner_id', uid)
        .order('updated_at', { ascending: false })
    ]);

    const row: any = statsRes.data || null;
    const likes: Track[] | null = Array.isArray(row?.likes_json)
      ? row.likes_json
          .filter((x: any) => x && x.id && x.title)
          .map((x: any) => hydrateTrackFromCloud(x, true))
      : null;

    const history: Array<{ track: Track; playedAt: number }> | null = Array.isArray(row?.history_json)
      ? row.history_json
          .filter((x: any) => x && x.track && x.track.id && x.track.title)
          .map((x: any) => ({
            track: hydrateTrackFromCloud(x.track, false),
            playedAt: Number(x.playedAt) || Date.now()
          }))
      : null;

    const dislikes = Array.isArray(row?.dislikes_json)
      ? row.dislikes_json
          .filter((x: any) => x && x.trackId)
          .map((x: any) => ({
            trackId: String(x.trackId),
            artist: String(x.artist || ''),
            title: String(x.title || ''),
            tokens: String(x.tokens || ''),
            dislikedAt: Number(x.dislikedAt) || Date.now()
          }))
      : null;

    const searchHistory: string[] | null = Array.isArray(row?.search_history_json)
      ? row.search_history_json.map((s: any) => String(s)).filter(Boolean).slice(0, 20)
      : null;

    const rawTracksArr: any[] = Array.isArray(row?.tracks_json) ? row.tracks_json : [];
    const followedEntry = rawTracksArr.find((x: any) => x && x.__followedArtists && Array.isArray(x.artists));
    const followedArtists: CloudFollowedArtist[] | null = followedEntry
      ? followedEntry.artists
          .filter((a: any) => a && typeof a.name === 'string' && a.name.trim())
          .map((a: any) => ({
            name: String(a.name).trim(),
            avatarUrl: a.avatarUrl ? String(a.avatarUrl) : null,
            followedAt: Number(a.followedAt) || Date.now()
          }))
      : null;

    return {
      statsRowExists: Boolean(row),
      likes,
      history,
      dislikes,
      searchHistory,
      playlists: playlistsRes.error ? null : ((playlistsRes.data || []) as CloudPlaylistRow[]),
      followedArtists,
      playlistError: playlistsRes.error?.message
    };
  } catch {
    return null;
  }
}

export async function pushCloudLikes(likedTracks: Track[]): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user?.id;
    if (!uid) return false;
    const compactLikes = likedTracks.slice(0, 500).map(compactTrackForCloud);
    const { error } = await supabase.from('user_stats').upsert({
      user_id: uid,
      likes_json: compactLikes,
      updated_at: new Date().toISOString()
    });
    return !error;
  } catch {
    return false;
  }
}

export async function pushCloudHistory(entries: Array<{ track: Track; playedAt: number }>): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user?.id;
    if (!uid) return false;
    const compact = entries.slice(0, 150).map((e) => ({
      playedAt: Number(e.playedAt) || Date.now(),
      track: compactTrackForCloud(e.track)
    }));
    const { error } = await supabase.from('user_stats').upsert({
      user_id: uid,
      history_json: compact,
      updated_at: new Date().toISOString()
    });
    return !error;
  } catch {
    return false;
  }
}

export async function pushCloudDislikes(
  items: Array<{ trackId: string; artist: string; title: string; tokens: string; dislikedAt: number }>
): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user?.id;
    if (!uid) return false;
    const { error } = await supabase.from('user_stats').upsert({
      user_id: uid,
      dislikes_json: items.slice(0, 300),
      updated_at: new Date().toISOString()
    });
    return !error;
  } catch {
    return false;
  }
}

export async function pushCloudSearchHistory(queries: string[]): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user?.id;
    if (!uid) return false;
    const { error } = await supabase.from('user_stats').upsert({
      user_id: uid,
      search_history_json: queries.slice(0, 20),
      updated_at: new Date().toISOString()
    });
    return !error;
  } catch {
    return false;
  }
}

export async function setCloudFavoriteTrack(track: Track | null): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user?.id;
    if (!uid) return false;

    const { data: existing } = await supabase
      .from('user_stats')
      .select('listening_seconds, tracks_json')
      .eq('user_id', uid)
      .maybeSingle();

    const prevTracks: any[] = Array.isArray(existing?.tracks_json)
      ? existing.tracks_json.filter((x: any) => x && !x.__pinnedFavorite)
      : [];

    const nextTracks = track
      ? [{ __pinnedFavorite: true, track }, ...prevTracks.slice(0, 299)]
      : prevTracks.slice(0, 300);

    const { error } = await supabase.from('user_stats').upsert({
      user_id: uid,
      listening_seconds: Number(existing?.listening_seconds) || 0,
      tracks_json: nextTracks,
      updated_at: new Date().toISOString()
    });
    return !error;
  } catch {
    return false;
  }
}

export async function getCloudFavoriteTrack(targetUserId?: string): Promise<Track | null> {
  try {
    let uid = targetUserId;
    if (!uid) {
      const { data } = await supabase.auth.getSession();
      uid = data.session?.user?.id;
    }
    if (!uid) return null;
    const { data: row } = await supabase
      .from('user_stats')
      .select('tracks_json')
      .eq('user_id', uid)
      .maybeSingle();
    const arr: any[] = Array.isArray(row?.tracks_json) ? row.tracks_json : [];
    const pinned = arr.find((x: any) => x && x.__pinnedFavorite && x.track);
    return pinned?.track ? (pinned.track as Track) : null;
  } catch {
    return null;
  }
}

export async function setCloudTasteShelf(shelf: TasteShelf): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user?.id;
    if (!uid) return false;

    const cleanShelf: TasteShelf = {
      tracks: (shelf.tracks || []).slice(0, 3),
      albums: (shelf.albums || []).slice(0, 3),
      artists: (shelf.artists || []).slice(0, 3)
    };

    const { data: existing } = await supabase
      .from('user_stats')
      .select('listening_seconds, tracks_json')
      .eq('user_id', uid)
      .maybeSingle();

    const prevTracks: any[] = Array.isArray(existing?.tracks_json)
      ? existing.tracks_json.filter((x: any) => x && !x.__tasteShelf)
      : [];

    const nextTracks = [{ __tasteShelf: true, shelf: cleanShelf }, ...prevTracks.slice(0, 299)];

    const { error } = await supabase.from('user_stats').upsert({
      user_id: uid,
      listening_seconds: Number(existing?.listening_seconds) || 0,
      tracks_json: nextTracks,
      updated_at: new Date().toISOString()
    });
    return !error;
  } catch {
    return false;
  }
}

export async function getCloudTasteShelf(targetUserId?: string): Promise<TasteShelf> {
  const empty: TasteShelf = { tracks: [], albums: [], artists: [] };
  try {
    let uid = targetUserId;
    if (!uid) {
      const { data } = await supabase.auth.getSession();
      uid = data.session?.user?.id;
    }
    if (!uid) return empty;
    const { data: row } = await supabase
      .from('user_stats')
      .select('tracks_json')
      .eq('user_id', uid)
      .maybeSingle();
    const arr: any[] = Array.isArray(row?.tracks_json) ? row.tracks_json : [];
    const entry = arr.find((x: any) => x && x.__tasteShelf && x.shelf);
    if (!entry?.shelf) return empty;
    return {
      tracks: Array.isArray(entry.shelf.tracks) ? entry.shelf.tracks.slice(0, 3) : [],
      albums: Array.isArray(entry.shelf.albums) ? entry.shelf.albums.slice(0, 3) : [],
      artists: Array.isArray(entry.shelf.artists) ? entry.shelf.artists.slice(0, 3) : []
    };
  } catch {
    return empty;
  }
}

export async function addCloudRoomTimeTogether(friendIds: string[], deltaSec: number): Promise<void> {
  if (!friendIds.length || deltaSec <= 0) return;
  try {
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user?.id;
    if (!uid) return;
    const others = friendIds.filter((id) => id && id !== uid);
    if (others.length === 0) return;

    const { data: existing } = await supabase
      .from('user_stats')
      .select('listening_seconds, tracks_json')
      .eq('user_id', uid)
      .maybeSingle();

    const arr: any[] = Array.isArray(existing?.tracks_json) ? existing.tracks_json : [];
    const oldEntry = arr.find((x: any) => x && x.__roomTimeTogether && x.byFriend);
    const byFriend: Record<string, number> = { ...(oldEntry?.byFriend || {}) };
    for (const fid of others) {
      byFriend[fid] = (Number(byFriend[fid]) || 0) + deltaSec;
    }

    const rest = arr.filter((x: any) => x && !x.__roomTimeTogether);
    await supabase.from('user_stats').upsert({
      user_id: uid,
      listening_seconds: Number(existing?.listening_seconds) || 0,
      tracks_json: [{ __roomTimeTogether: true, byFriend }, ...rest.slice(0, 299)],
      updated_at: new Date().toISOString()
    });
  } catch {
    // ignore
  }
}

export async function getCloudArtistExploration(targetUserId?: string): Promise<ArtistExplorationState> {
  const empty: ArtistExplorationState = { tracksByArtist: {}, completedArtists: [], updatedAt: 0 };
  try {
    let uid = targetUserId;
    if (!uid) {
      const { data } = await supabase.auth.getSession();
      uid = data.session?.user?.id;
    }
    if (!uid) return empty;
    const { data: row } = await supabase
      .from('user_stats')
      .select('tracks_json')
      .eq('user_id', uid)
      .maybeSingle();
    const arr: any[] = Array.isArray(row?.tracks_json) ? row.tracks_json : [];
    const entry = arr.find((x: any) => x && x.__artistExploration && x.exploration);
    if (!entry?.exploration) return empty;
    const exp = entry.exploration;
    const tracksByArtist: Record<string, string[]> = {};
    if (exp.tracksByArtist && typeof exp.tracksByArtist === 'object') {
      for (const [k, v] of Object.entries(exp.tracksByArtist)) {
        if (Array.isArray(v)) {
          tracksByArtist[k] = Array.from(new Set(v.map((s) => String(s)).filter(Boolean))).slice(0, 200);
        }
      }
    }
    return {
      tracksByArtist,
      completedArtists: Array.isArray(exp.completedArtists)
        ? Array.from(new Set(exp.completedArtists.map((s: any) => String(s)).filter(Boolean)))
        : [],
      updatedAt: Number(exp.updatedAt) || Date.now()
    };
  } catch {
    return empty;
  }
}

export async function saveCloudArtistExploration(state: ArtistExplorationState): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user?.id;
    if (!uid) return false;

    const { data: existing } = await supabase
      .from('user_stats')
      .select('listening_seconds, tracks_json')
      .eq('user_id', uid)
      .maybeSingle();

    const arr: any[] = Array.isArray(existing?.tracks_json) ? existing.tracks_json : [];
    const oldEntry = arr.find((x: any) => x && x.__artistExploration && x.exploration);

    // Union merge with existing cloud exploration so nothing is ever lost across devices
    const mergedTracks: Record<string, string[]> = {};
    const oldTracks = oldEntry?.exploration?.tracksByArtist || {};
    for (const [k, v] of Object.entries(oldTracks)) {
      if (Array.isArray(v)) mergedTracks[k] = Array.from(new Set(v.map((s) => String(s)).filter(Boolean)));
    }
    for (const [k, v] of Object.entries(state.tracksByArtist || {})) {
      const prev = mergedTracks[k] || [];
      mergedTracks[k] = Array.from(new Set([...prev, ...(v || []).map((s) => String(s)).filter(Boolean)])).slice(
        0,
        200
      );
    }
    const mergedCompleted = Array.from(
      new Set([
        ...(Array.isArray(oldEntry?.exploration?.completedArtists) ? oldEntry.exploration.completedArtists : []),
        ...(state.completedArtists || [])
      ])
    ).filter(Boolean);

    const cleanPayload: ArtistExplorationState = {
      tracksByArtist: mergedTracks,
      completedArtists: mergedCompleted,
      updatedAt: Date.now()
    };

    const rest = arr.filter((x: any) => x && !x.__artistExploration);
    const { error } = await supabase.from('user_stats').upsert({
      user_id: uid,
      listening_seconds: Number(existing?.listening_seconds) || 0,
      tracks_json: [{ __artistExploration: true, exploration: cleanPayload }, ...rest.slice(0, 298)],
      updated_at: new Date().toISOString()
    });
    return !error;
  } catch {
    return false;
  }
}

export async function pushCloudFollowedArtists(artists: CloudFollowedArtist[]): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user?.id;
    if (!uid) return false;

    const clean = (artists || [])
      .filter((a) => a && typeof a.name === 'string' && a.name.trim())
      .map((a) => ({
        name: a.name.trim(),
        avatarUrl: a.avatarUrl || null,
        followedAt: Number(a.followedAt) || Date.now()
      }))
      .slice(0, 200);

    const { data: existing } = await supabase
      .from('user_stats')
      .select('listening_seconds, tracks_json')
      .eq('user_id', uid)
      .maybeSingle();

    const arr: any[] = Array.isArray(existing?.tracks_json) ? existing.tracks_json : [];
    const rest = arr.filter((x: any) => x && !x.__followedArtists);
    const { error } = await supabase.from('user_stats').upsert({
      user_id: uid,
      listening_seconds: Number(existing?.listening_seconds) || 0,
      tracks_json: [{ __followedArtists: true, artists: clean }, ...rest.slice(0, 298)],
      updated_at: new Date().toISOString()
    });
    return !error;
  } catch {
    return false;
  }
}

export async function syncCloudStatsWithLocal(): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user?.id;
    if (!uid || !window.norzi) return false;

    const { data: remoteRow } = await supabase.from('user_stats').select('*').eq('user_id', uid).maybeSingle();
    let pinnedEntry: any = null;
    let shelfEntry: any = null;
    let roomTimeEntry: any = null;
    let explorationEntry: any = null;
    let followedEntry: any = null;
    if (remoteRow) {
      const rawRemoteTracks: any[] = Array.isArray(remoteRow.tracks_json) ? remoteRow.tracks_json : [];
      pinnedEntry = rawRemoteTracks.find((x: any) => x && x.__pinnedFavorite && x.track) || null;
      shelfEntry = rawRemoteTracks.find((x: any) => x && x.__tasteShelf && x.shelf) || null;
      roomTimeEntry = rawRemoteTracks.find((x: any) => x && x.__roomTimeTogether && x.byFriend) || null;
      explorationEntry = rawRemoteTracks.find((x: any) => x && x.__artistExploration && x.exploration) || null;
      followedEntry = rawRemoteTracks.find((x: any) => x && x.__followedArtists && Array.isArray(x.artists)) || null;
      const cleanRemoteTracks = rawRemoteTracks.filter(
        (x: any) =>
          x &&
          !x.__pinnedFavorite &&
          !x.__tasteShelf &&
          !x.__roomTimeTogether &&
          !x.__artistExploration &&
          !x.__followedArtists
      );
      const remoteSnap: CloudStatsSnapshot = {
        listeningSeconds: Number(remoteRow.listening_seconds) || 0,
        updatedAt: new Date(remoteRow.updated_at).getTime() || Date.now(),
        tracks: cleanRemoteTracks
      };
      await window.norzi.mergeStatsSnapshot(uid, remoteSnap);
    }

    // Also respect locally pinned favorite track if not yet in remoteRow
    if (!pinnedEntry) {
      try {
        const localRaw = localStorage.getItem(`norzify_custom_fav_${uid}`);
        if (localRaw) {
          const parsed = JSON.parse(localRaw);
          if (parsed?.id && parsed?.title) {
            pinnedEntry = { __pinnedFavorite: true, track: parsed };
          }
        }
      } catch {
        // ignore
      }
    }

    const mergedLocal = await window.norzi.getStatsSnapshot(uid);
    if (mergedLocal) {
      const mergedTracks = mergedLocal.tracks.slice(0, 296);
      const metaEntries: any[] = [];
      if (pinnedEntry) metaEntries.push(pinnedEntry);
      if (shelfEntry) metaEntries.push(shelfEntry);
      if (roomTimeEntry) metaEntries.push(roomTimeEntry);
      if (explorationEntry) metaEntries.push(explorationEntry);
      if (followedEntry) metaEntries.push(followedEntry);
      const finalTracks = [...metaEntries, ...mergedTracks];
      const payload: Record<string, any> = {
        user_id: uid,
        listening_seconds: mergedLocal.listeningSeconds,
        tracks_json: finalTracks,
        updated_at: new Date().toISOString()
      };
      await supabase.from('user_stats').upsert(payload);
    }
    return true;
  } catch {
    return false;
  }
}

export async function fetchFriendDetails(userId: string): Promise<FriendDetails | null> {
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const myUid = sessionData.session?.user?.id || null;
    const [{ data: profile }, { data: statsRow }, myStatsRes] = await Promise.all([
      supabase.from('profiles_public').select('*').eq('id', userId).maybeSingle(),
      supabase.from('user_stats').select('*').eq('user_id', userId).maybeSingle(),
      myUid && myUid !== userId
        ? supabase.from('user_stats').select('tracks_json').eq('user_id', myUid).maybeSingle()
        : Promise.resolve({ data: null })
    ]);
    if (!profile) return null;

    const totalSeconds = Number(statsRow?.listening_seconds) || 0;
    const rawTracksAll: any[] = Array.isArray(statsRow?.tracks_json) ? statsRow.tracks_json : [];
    const pinnedFavEntry = rawTracksAll.find((x: any) => x && x.__pinnedFavorite && x.track);
    const tasteShelfEntry = rawTracksAll.find((x: any) => x && x.__tasteShelf && x.shelf);
    const friendRoomTimeEntry = rawTracksAll.find((x: any) => x && x.__roomTimeTogether && x.byFriend);
    const myTracksAll: any[] = Array.isArray(myStatsRes?.data?.tracks_json) ? myStatsRes.data.tracks_json : [];
    const myRoomTimeEntry = myTracksAll.find((x: any) => x && x.__roomTimeTogether && x.byFriend);
    const secFromFriend = myUid ? Number(friendRoomTimeEntry?.byFriend?.[myUid]) || 0 : 0;
    const secFromMe = Number(myRoomTimeEntry?.byFriend?.[userId]) || 0;
    const roomSecondsTogether = Math.max(secFromFriend, secFromMe);
    let totalRoomSeconds = 0;
    if (friendRoomTimeEntry?.byFriend && typeof friendRoomTimeEntry.byFriend === 'object') {
      for (const val of Object.values(friendRoomTimeEntry.byFriend)) {
        const n = Number(val);
        if (Number.isFinite(n) && n > 0) totalRoomSeconds += n;
      }
    }
    if (roomSecondsTogether > totalRoomSeconds) totalRoomSeconds = roomSecondsTogether;
    const rawTracks: any[] = rawTracksAll.filter(
      (x: any) => x && !x.__pinnedFavorite && !x.__tasteShelf && !x.__roomTimeTogether && !x.__artistExploration
    );
    const totalPlays = rawTracks.reduce((acc, t) => acc + (Number(t.playCount) || 0), 0);

    const sortedTracks = [...rawTracks].sort((a, b) => (Number(b.playCount) || 0) - (Number(a.playCount) || 0));
    const fav = sortedTracks[0];
    const autoFavoriteTrack: Track | null = fav
      ? {
          id: String(fav.id),
          title: String(fav.title),
          artist: String(fav.artist || 'Artist'),
          album: String(fav.album || ''),
          duration: Number(fav.duration) || 0,
          source: fav.source || 'soundcloud',
          sourceUrl: fav.sourceUrl || null,
          localPath: null,
          coverUrl: fav.coverUrl || null,
          isOfflineReady: false,
          isLiked: false,
          replayGainDb: 0,
          addedAt: Number(fav.lastPlayedAt) || Date.now(),
          lastPlayedAt: Number(fav.lastPlayedAt) || null,
          playCount: Number(fav.playCount) || 0
        }
      : null;
    const favoriteTrack: Track | null = pinnedFavEntry?.track
      ? (pinnedFavEntry.track as Track)
      : autoFavoriteTrack;

    const artistMap = new Map<string, { plays: number; coverUrl: string | null }>();
    for (const t of rawTracks) {
      const a = String(t.artist || '').trim();
      if (!a || a.toLowerCase() === 'unknown artist') continue;
      const prev = artistMap.get(a) || { plays: 0, coverUrl: null };
      prev.plays += Number(t.playCount) || 0;
      if (!prev.coverUrl && t.coverUrl) prev.coverUrl = String(t.coverUrl);
      artistMap.set(a, prev);
    }
    const topArtists = Array.from(artistMap.entries())
      .map(([artist, v]) => ({ artist, plays: v.plays, coverUrl: v.coverUrl }))
      .sort((a, b) => b.plays - a.plays)
      .slice(0, 6);

    const rawLikes: any[] = Array.isArray(statsRow?.likes_json) ? statsRow.likes_json : [];
    const likedTracks: Track[] = rawLikes.map((t) => ({
      id: String(t.id),
      title: String(t.title),
      artist: String(t.artist || 'Artist'),
      album: String(t.album || ''),
      duration: Number(t.duration) || 0,
      source: t.source || 'soundcloud',
      sourceUrl: t.sourceUrl || null,
      localPath: null,
      coverUrl: t.coverUrl || null,
      isOfflineReady: false,
      isLiked: true,
      replayGainDb: 0,
      addedAt: Date.now(),
      lastPlayedAt: null,
      playCount: 0
    }));

    const playedTracks = rawTracks.map((t) => ({
      id: String(t.id || ''),
      title: String(t.title || ''),
      artist: String(t.artist || ''),
      playCount: Number(t.playCount) || 0,
      coverUrl: t.coverUrl ? String(t.coverUrl) : null
    }));

    const tasteShelf: TasteShelf = tasteShelfEntry?.shelf
      ? {
          tracks: Array.isArray(tasteShelfEntry.shelf.tracks) ? tasteShelfEntry.shelf.tracks.slice(0, 3) : [],
          albums: Array.isArray(tasteShelfEntry.shelf.albums) ? tasteShelfEntry.shelf.albums.slice(0, 3) : [],
          artists: Array.isArray(tasteShelfEntry.shelf.artists) ? tasteShelfEntry.shelf.artists.slice(0, 3) : []
        }
      : { tracks: [], albums: [], artists: [] };

    return {
      profile: profile as CloudProfile,
      totalSeconds,
      totalPlays,
      roomSecondsTogether,
      totalRoomSeconds,
      favoriteTrack,
      tasteShelf,
      topArtists,
      likedTracks,
      playedTracks
    };
  } catch {
    return null;
  }
}

export interface FriendTastePreview {
  userId: string;
  listeningSeconds: number;
  topArtists: Array<{ artist: string; plays: number; coverUrl: string | null }>;
  recentTrack: Track | null;
}

export async function getFriendsTastePreviews(
  friendIds: string[]
): Promise<Record<string, FriendTastePreview>> {
  const uniqueIds = Array.from(new Set(friendIds.filter(Boolean))).slice(0, 40);
  if (uniqueIds.length === 0) return {};
  try {
    const { data: rows } = await supabase
      .from('user_stats')
      .select('user_id, listening_seconds, tracks_json, likes_json')
      .in('user_id', uniqueIds);
    const out: Record<string, FriendTastePreview> = {};
    for (const row of (rows || []) as any[]) {
      const uid = String(row.user_id || '');
      if (!uid) continue;
      const rawAll: any[] = Array.isArray(row.tracks_json) ? row.tracks_json : [];
      const rawTracks = rawAll.filter(
        (x: any) =>
          x &&
          !x.__pinnedFavorite &&
          !x.__tasteShelf &&
          !x.__roomTimeTogether &&
          !x.__artistExploration &&
          !x.__followedArtists &&
          x.title
      );
      const rawLikes: any[] = Array.isArray(row.likes_json) ? row.likes_json : [];

      // Compute EXACT same artist list as TasteConstellation3D:
      // exclude comma/feat artists, normalize artist key, deduplicate tracks, strictly plays > 5!
      const artistByKey = new Map<
        string,
        { artist: string; plays: number; coverUrl: string | null; seenTrackKeys: Set<string> }
      >();
      let newestTrackRaw: any = null;
      let newestAt = -1;

      const ingestForTasteMap = (t: any, defaultPlays: number) => {
        if (!t || !t.title) return;
        const a = String(t.artist || '').trim();
        if (!a || a.toLowerCase() === 'unknown artist' || a.includes(',')) return;
        const aKey = normalizeExplorationArtistKey(a);
        if (!aKey) return;
        const tKey = normalizeExplorationTrackKey(String(t.title || ''));
        let entry = artistByKey.get(aKey);
        if (!entry) {
          entry = { artist: a, plays: 0, coverUrl: null, seenTrackKeys: new Set() };
          artistByKey.set(aKey, entry);
        }
        if (tKey && entry.seenTrackKeys.has(tKey)) return;
        if (tKey) entry.seenTrackKeys.add(tKey);
        entry.plays += Math.max(defaultPlays, Number(t.playCount) || 0);
        if (!entry.coverUrl && t.coverUrl) entry.coverUrl = String(t.coverUrl);
      };

      for (const t of rawTracks) {
        ingestForTasteMap(t, 0);
        const lp = Number(t.lastPlayedAt) || Number(t.addedAt) || 0;
        if (lp > newestAt) {
          newestAt = lp;
          newestTrackRaw = t;
        }
      }
      for (const lk of rawLikes) {
        ingestForTasteMap(lk, 1);
      }

      // Strictly ONLY artists that actually appear on the user's 3D Taste Map (plays > 5)
      const topArtists = Array.from(artistByKey.values())
        .filter((v) => v.plays > 5)
        .sort((a, b) => b.plays - a.plays)
        .slice(0, 6)
        .map((v) => ({ artist: v.artist, plays: v.plays, coverUrl: v.coverUrl }));

      const recentTrack: Track | null = newestTrackRaw
        ? {
            id: String(newestTrackRaw.id),
            title: String(newestTrackRaw.title),
            artist: String(newestTrackRaw.artist || 'Artist'),
            album: String(newestTrackRaw.album || ''),
            duration: Number(newestTrackRaw.duration) || 0,
            source:
              newestTrackRaw.source === 'youtube' || newestTrackRaw.source === 'local'
                ? newestTrackRaw.source
                : 'soundcloud',
            sourceUrl: newestTrackRaw.sourceUrl ? String(newestTrackRaw.sourceUrl) : null,
            localPath: null,
            coverUrl: newestTrackRaw.coverUrl ? String(newestTrackRaw.coverUrl) : null,
            isOfflineReady: false,
            isLiked: false,
            replayGainDb: 0,
            addedAt: Number(newestTrackRaw.lastPlayedAt) || Date.now(),
            lastPlayedAt: Number(newestTrackRaw.lastPlayedAt) || null,
            playCount: Number(newestTrackRaw.playCount) || 0
          }
        : null;
      out[uid] = {
        userId: uid,
        listeningSeconds: Number(row.listening_seconds) || 0,
        topArtists,
        recentTrack
      };
    }
    return out;
  } catch {
    return {};
  }
}

// ==================== FRIENDS SYSTEM ====================
export async function searchCloudUsers(queryRaw: string): Promise<CloudProfile[]> {
  const trimmed = queryRaw.trim();
  const q = trimmed.replace(/^[@#]/, '').replace(/^NRZ-/i, '');
  if (!q) return [];
  const { data } = await supabase.auth.getSession();
  const myId = data.session?.user?.id;

  if (trimmed === '*') {
    const { data: rows } = await supabase
      .from('profiles_public')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    return ((rows || []) as CloudProfile[]).filter((p) => p.id !== myId);
  }

  // Strip PostgREST filter control characters to prevent filter injection in .or()
  const safeQ = q.replace(/[,()."'\\%_*]/g, '').trim();
  if (!safeQ) return [];
  const orFilter = /^\d+$/.test(safeQ)
    ? `username.ilike.%${safeQ}%,display_name.ilike.%${safeQ}%,numeric_id.eq.${safeQ}`
    : `username.ilike.%${safeQ}%,display_name.ilike.%${safeQ}%`;

  const { data: rows } = await supabase
    .from('profiles_public')
    .select('*')
    .or(orFilter)
    .limit(12);

  return ((rows || []) as CloudProfile[]).filter((p) => p.id !== myId);
}

export async function getCloudFriendships(): Promise<FriendshipItem[]> {
  const { data } = await supabase.auth.getSession();
  const myId = data.session?.user?.id;
  if (!myId) return [];

  const { data: rows } = await supabase
    .from('friendships')
    .select('*')
    .or(`requester_id.eq.${myId},addressee_id.eq.${myId}`)
    .order('created_at', { ascending: false });

  if (!rows || rows.length === 0) return [];

  const otherIds = Array.from(
    new Set(rows.map((r: any) => (r.requester_id === myId ? r.addressee_id : r.requester_id)))
  );
  const { data: profiles } = await supabase.from('profiles_public').select('*').in('id', otherIds);
  const byId = new Map<string, CloudProfile>();
  for (const p of (profiles || []) as CloudProfile[]) byId.set(p.id, p);

  const items: FriendshipItem[] = [];
  for (const r of rows as any[]) {
    const otherId = r.requester_id === myId ? r.addressee_id : r.requester_id;
    const friend = byId.get(otherId);
    if (!friend) continue;
    const direction =
      r.status === 'accepted' ? 'accepted' : r.addressee_id === myId ? 'incoming' : 'outgoing';
    items.push({ id: r.id, status: r.status, direction, friend });
  }
  return items;
}

export async function getCloudUserFriends(targetUserId: string): Promise<CloudProfile[]> {
  try {
    if (!targetUserId) return [];
    const { data: rows } = await supabase
      .from('friendships')
      .select('requester_id, addressee_id')
      .eq('status', 'accepted')
      .or(`requester_id.eq.${targetUserId},addressee_id.eq.${targetUserId}`);

    const friendIds: string[] = [];
    for (const r of (rows || []) as any[]) {
      const other = r.requester_id === targetUserId ? r.addressee_id : r.requester_id;
      if (other && other !== targetUserId) friendIds.push(other);
    }

    const uniq = Array.from(new Set(friendIds));
    if (uniq.length === 0) return [];

    const { data: profiles } = await supabase.from('profiles_public').select('*').in('id', uniq);
    return (profiles || []) as CloudProfile[];
  } catch {
    return [];
  }
}

export async function getCloudMutualFriends(targetUserId: string): Promise<CloudProfile[]> {
  try {
    const { data } = await supabase.auth.getSession();
    const myId = data.session?.user?.id;
    if (!myId || !targetUserId || myId === targetUserId) return [];

    const [myRes, theirRes] = await Promise.all([
      supabase
        .from('friendships')
        .select('requester_id, addressee_id')
        .eq('status', 'accepted')
        .or(`requester_id.eq.${myId},addressee_id.eq.${myId}`),
      supabase
        .from('friendships')
        .select('requester_id, addressee_id')
        .eq('status', 'accepted')
        .or(`requester_id.eq.${targetUserId},addressee_id.eq.${targetUserId}`)
    ]);

    const myFriends = new Set<string>();
    for (const r of (myRes.data || []) as any[]) {
      const other = r.requester_id === myId ? r.addressee_id : r.requester_id;
      if (other && other !== targetUserId) myFriends.add(other);
    }

    const mutualIds: string[] = [];
    for (const r of (theirRes.data || []) as any[]) {
      const other = r.requester_id === targetUserId ? r.addressee_id : r.requester_id;
      if (other && other !== myId && myFriends.has(other)) {
        mutualIds.push(other);
      }
    }

    const uniq = Array.from(new Set(mutualIds));
    if (uniq.length === 0) return [];

    const { data: profiles } = await supabase.from('profiles_public').select('*').in('id', uniq);
    return (profiles || []) as CloudProfile[];
  } catch {
    return [];
  }
}

export async function sendFriendRequest(targetUserId: string): Promise<void> {
  const { data } = await supabase.auth.getSession();
  const myId = data.session?.user?.id;
  if (!myId) throw new Error('Войдите в облачный аккаунт');
  const { error } = await supabase.from('friendships').insert({
    requester_id: myId,
    addressee_id: targetUserId,
    status: 'pending'
  });
  if (error) {
    if (error.message.includes('duplicate')) throw new Error('Заявка уже отправлена');
    throw new Error(error.message);
  }
}

export async function acceptFriendRequest(friendshipId: string): Promise<void> {
  const { error } = await supabase.from('friendships').update({ status: 'accepted' }).eq('id', friendshipId);
  if (error) throw new Error(error.message);
}

export async function removeFriendship(friendshipId: string): Promise<void> {
  const { error } = await supabase.from('friendships').delete().eq('id', friendshipId);
  if (error) throw new Error(error.message);
}

// ==================== LISTEN TOGETHER (REALTIME ROOMS, PUBLIC ROOMS & INVITES) ====================
export interface RoomMeta {
  allowGuestControl?: boolean;
  lastControlId?: string;
  lastActorId?: string;
  lastActorName?: string;
}

export interface RoomControlEvent {
  controlId: string;
  roomId: string;
  senderId: string;
  senderName: string;
  action: 'play' | 'toggle' | 'seek' | 'fx' | 'mode' | 'leave' | 'close';
  track: Track | null;
  isPlaying: boolean;
  posSec: number;
  sentAt: number;
  allowGuestControl?: boolean;
}

export interface RoomChannelHandle {
  unsubscribe: () => void;
  sendControl: (ev: RoomControlEvent) => Promise<boolean>;
}

const ROOM_STALE_MS = 70_000;
const PARTICIPANT_STALE_MS = 95_000;

function isProfileRecentlyActive(lastSeen: string | null | undefined, nowMs: number): boolean {
  if (!lastSeen) return false;
  const ts = Date.parse(lastSeen);
  if (!Number.isFinite(ts)) return false;
  const age = nowMs - ts;
  return age >= -120_000 && age < PARTICIPANT_STALE_MS;
}

export function getRoomMeta(room: ListeningRoom | null | undefined): RoomMeta {
  const raw = (room?.track_json as any)?._roomMeta;
  if (raw && typeof raw === 'object') {
    return {
      allowGuestControl: Boolean(raw.allowGuestControl),
      lastControlId: typeof raw.lastControlId === 'string' ? raw.lastControlId : undefined,
      lastActorId: typeof raw.lastActorId === 'string' ? raw.lastActorId : undefined,
      lastActorName: typeof raw.lastActorName === 'string' ? raw.lastActorName : undefined
    };
  }
  return { allowGuestControl: false };
}

export function isRoomCollaborative(room: ListeningRoom | null | undefined): boolean {
  return Boolean(getRoomMeta(room).allowGuestControl);
}

export function isRoomPlayableTrack(track: Track | null | undefined): track is Track {
  return Boolean(track && !(track as any)._metaOnly && track.id && track.title);
}

export interface CreateRoomParams {
  hostName: string;
  title: string;
  maxMembers: number;
  isPublic: boolean;
  requireApproval: boolean;
  allowGuestControl?: boolean;
  track: Track | null;
  isPlaying: boolean;
  posSec: number;
}

export async function createListeningRoom(params: CreateRoomParams): Promise<ListeningRoom> {
  const { data } = await supabase.auth.getSession();
  const uid = data.session?.user?.id;
  if (!uid) throw new Error('Войдите в облачный аккаунт, чтобы создать комнату');

  await syncServerClockOffset();
  // Ensure no leftover zombie room owned by this host remains
  await supabase.from('listening_rooms').delete().eq('host_id', uid);
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const randBytes = new Uint8Array(6);
  crypto.getRandomValues(randBytes);
  const randPart = Array.from(randBytes, (b) => alphabet[b % alphabet.length]).join('');
  const code = `NRZ-${randPart}`;
  const nowIso = getSyncedServerIso();
  const safeHostName = sanitizeText(params.hostName, 48, 'Участник');
  const safeTitle = sanitizeText(params.title, 72) || `Комната ${safeHostName}`;
  const safeMaxMembers = Math.max(2, Math.min(50, Math.round(Number(params.maxMembers) || 10)));
  const { data: room, error } = await supabase
    .from('listening_rooms')
    .insert({
      id: code,
      host_id: uid,
      host_name: safeHostName,
      title: safeTitle,
      max_members: safeMaxMembers,
      is_public: Boolean(params.isPublic),
      require_approval: Boolean(params.requireApproval),
      members_count: 1,
      track_json: params.track,
      is_playing: Boolean(params.isPlaying),
      position_sec: Math.max(0, Number(params.posSec) || 0),
      updated_at: nowIso
    })
    .select('*')
    .single();
  if (error || !room) throw new Error(error?.message || 'Не удалось создать комнату');

  await supabase.from('profiles').update({ active_room_id: code, last_seen: nowIso }).eq('id', uid);
  return room as ListeningRoom;
}

export async function getPublicListeningRooms(): Promise<ListeningRoom[]> {
  try {
    await syncServerClockOffset();
    const nowMs = getSyncedServerNowMs();
    // Only consider rooms with a fresh host heartbeat (<= 70s) so crashed/exited rooms disappear automatically!
    const cutoff = new Date(nowMs - ROOM_STALE_MS).toISOString();
    const { data } = await supabase
      .from('listening_rooms')
      .select('*')
      .eq('is_public', true)
      .gte('updated_at', cutoff)
      .order('updated_at', { ascending: false })
      .limit(20);
    const rooms = (data || []) as ListeningRoom[];
    if (rooms.length === 0) return [];

    // Compute exact LIVE member counts & participant avatars (only currently online users in each room!)
    const ids = rooms.map((r) => r.id);
    const { data: activeProfs } = await supabase
      .from('profiles_public')
      .select('id, display_name, username, avatar_url, active_room_id, last_seen')
      .in('active_room_id', ids);

    const byRoom = new Map<string, ListeningRoomParticipant[]>();
    for (const p of (activeProfs || []) as any[]) {
      if (!p.active_room_id) continue;
      if (!isProfileRecentlyActive(p.last_seen, nowMs)) continue;
      const arr = byRoom.get(p.active_room_id) || [];
      if (!arr.some((x) => x.id === p.id)) {
        arr.push({
          id: p.id,
          display_name: p.display_name || p.username || 'Слушатель',
          username: p.username || 'user',
          avatar_url: p.avatar_url || null
        });
      }
      byRoom.set(p.active_room_id, arr);
    }

    const liveRooms: ListeningRoom[] = [];
    for (const r of rooms) {
      const list = [...(byRoom.get(r.id) || [])];
      // A room is ONLY alive if the host is actively in it (and therefore >= 1 real person is inside!)
      const hostPresent = list.some((x) => x.id === r.host_id);
      if (!hostPresent || list.length === 0) continue;
      list.sort((a, b) => (a.id === r.host_id ? -1 : b.id === r.host_id ? 1 : 0));
      liveRooms.push({
        ...r,
        participants: list,
        members_count: list.length
      });
    }
    return liveRooms;
  } catch {
    return [];
  }
}

export async function setMyActiveRoom(roomId: string | null): Promise<void> {
  try {
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user?.id;
    if (!uid) return;
    await supabase
      .from('profiles')
      .update({ active_room_id: roomId, last_seen: getSyncedServerIso() })
      .eq('id', uid);
  } catch {
    // ignore
  }
}

export async function getRoomParticipants(roomId: string): Promise<CloudProfile[]> {
  try {
    const nowMs = getSyncedServerNowMs();
    const { data } = await supabase
      .from('profiles_public')
      .select('*')
      .eq('active_room_id', roomId)
      .order('last_seen', { ascending: false });
    return ((data || []) as CloudProfile[]).filter((p) => isProfileRecentlyActive(p.last_seen, nowMs));
  } catch {
    return [];
  }
}

export async function sendRoomInvite(roomId: string, toUserId: string): Promise<void> {
  const { data } = await supabase.auth.getSession();
  const myId = data.session?.user?.id;
  if (!myId) throw new Error('Войдите в облачный аккаунт');
  const { error } = await supabase.from('room_requests').insert({
    room_id: roomId,
    from_user_id: myId,
    to_user_id: toUserId,
    kind: 'invite',
    status: 'pending'
  });
  if (error) throw new Error(error.message);
}

export async function sendRoomJoinRequest(roomId: string, hostUserId: string): Promise<void> {
  const { data } = await supabase.auth.getSession();
  const myId = data.session?.user?.id;
  if (!myId) throw new Error('Войдите в облачный аккаунт');
  const { error } = await supabase.from('room_requests').insert({
    room_id: roomId,
    from_user_id: myId,
    to_user_id: hostUserId,
    kind: 'join_request',
    status: 'pending'
  });
  if (error) throw new Error(error.message);
}

export async function getMyRoomRequests(): Promise<RoomRequestItem[]> {
  try {
    const { data } = await supabase.auth.getSession();
    const myId = data.session?.user?.id;
    if (!myId) return [];

    const { data: rows } = await supabase
      .from('room_requests')
      .select('*')
      .or(`to_user_id.eq.${myId},from_user_id.eq.${myId}`)
      .eq('status', 'pending')
      .order('created_at', { ascending: false })
      .limit(25);

    if (!rows || rows.length === 0) return [];

    const userIds = Array.from(new Set(rows.map((r: any) => r.from_user_id)));
    const roomIds = Array.from(new Set(rows.map((r: any) => r.room_id)));

    const [{ data: profs }, { data: rooms }] = await Promise.all([
      supabase.from('profiles_public').select('*').in('id', userIds),
      supabase.from('listening_rooms').select('*').in('id', roomIds)
    ]);

    const profMap = new Map<string, CloudProfile>();
    for (const p of (profs || []) as CloudProfile[]) profMap.set(p.id, p);
    const roomMap = new Map<string, ListeningRoom>();
    for (const rm of (rooms || []) as ListeningRoom[]) roomMap.set(rm.id, rm);

    return (rows as any[])
      .filter((r) => roomMap.has(r.room_id))
      .map((r) => ({
        ...r,
        from_profile: profMap.get(r.from_user_id),
        room: roomMap.get(r.room_id)
      }));
  } catch {
    return [];
  }
}

export async function respondToRoomRequest(reqId: string, status: 'accepted' | 'declined'): Promise<void> {
  await supabase.from('room_requests').update({ status }).eq('id', reqId);
}

export async function adjustRoomMembers(roomId: string, delta: 1 | -1): Promise<void> {
  try {
    const rm = await fetchListeningRoom(roomId);
    if (!rm) return;
    const next = Math.max(1, (Number(rm.members_count) || 1) + delta);
    await supabase.from('listening_rooms').update({ members_count: next }).eq('id', roomId);
  } catch {
    // ignore
  }
}

export async function updateListeningRoom(
  roomId: string,
  track: Track | null,
  isPlaying: boolean,
  posSec: number
): Promise<boolean> {
  const safePos = Number.isFinite(posSec) && posSec >= 0 ? Math.round(posSec * 10) / 10 : 0;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const { error } = await supabase
        .from('listening_rooms')
        .update({
          track_json: track,
          is_playing: isPlaying,
          position_sec: safePos,
          updated_at: getSyncedServerIso()
        })
        .eq('id', roomId);
      if (!error) return true;
    } catch {
      // retry on transient network glitch
    }
    if (attempt < 2) {
      await new Promise((r) => setTimeout(r, attempt === 0 ? 350 : 950));
    }
  }
  return false;
}

export async function closeListeningRoom(roomId: string): Promise<void> {
  const { data } = await supabase.auth.getSession();
  const uid = data.session?.user?.id;
  await supabase.from('listening_rooms').delete().eq('id', roomId);
  if (uid) {
    await supabase.from('profiles').update({ active_room_id: null }).eq('id', uid);
  }
}

export async function fetchListeningRoom(roomId: string): Promise<ListeningRoom | null> {
  await syncServerClockOffset();
  const clean = roomId.trim().toUpperCase();
  const { data } = await supabase.from('listening_rooms').select('*').eq('id', clean).maybeSingle();
  if (!data) return null;
  const room = data as ListeningRoom;
  const nowMs = getSyncedServerNowMs();
  const updatedMs = Date.parse(room.updated_at || '');
  if (Number.isFinite(updatedMs) && nowMs - updatedMs > ROOM_STALE_MS) {
    return null;
  }
  // Verify the host is still actively in this room
  const { data: hostProf } = await supabase
    .from('profiles_public')
    .select('id, active_room_id, last_seen')
    .eq('id', room.host_id)
    .maybeSingle();
  if (!hostProf || hostProf.active_room_id !== room.id || !isProfileRecentlyActive(hostProf.last_seen, nowMs)) {
    return null;
  }
  return room;
}

export async function getMyHostedRoom(): Promise<ListeningRoom | null> {
  try {
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user?.id;
    if (!uid) return null;
    const { data: room } = await supabase
      .from('listening_rooms')
      .select('*')
      .eq('host_id', uid)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    return (room as ListeningRoom) || null;
  } catch {
    return null;
  }
}

export function subscribeToListeningRoom(
  roomId: string,
  onChange: (room: ListeningRoom | null) => void,
  onControl?: (ev: RoomControlEvent) => void,
  presenceOpts?: {
    userId: string;
    isHost: boolean;
    onPresenceChange?: (onlineUserIds: string[]) => void;
  }
): RoomChannelHandle {
  let disposed = false;
  let channel: ReturnType<typeof supabase.channel> | null = null;
  let channelSubscribed = false;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let pollInFlight = false;
  let lastSig = '';
  let consecutiveNullPolls = 0;

  const makeSig = (r: ListeningRoom | null): string => {
    if (!r) return 'NULL';
    const fx = (r.track_json as any)?._roomFx;
    const meta = (r.track_json as any)?._roomMeta;
    return [
      r.id,
      r.updated_at || '',
      r.track_json?.id || '',
      r.track_json?.sourceUrl || '',
      r.is_playing ? '1' : '0',
      Math.round((Number(r.position_sec) || 0) * 2),
      r.members_count || 1,
      meta ? JSON.stringify(meta) : '',
      fx ? JSON.stringify(fx) : ''
    ].join('|');
  };

  const emitIfChanged = (room: ListeningRoom | null, force = false) => {
    if (disposed) return;
    const sig = makeSig(room);
    if (!force && sig === lastSig) return;
    lastSig = sig;
    onChange(room);
  };

  const pollNow = async () => {
    if (disposed || pollInFlight) return;
    pollInFlight = true;
    try {
      const { data, error } = await supabase
        .from('listening_rooms')
        .select('*')
        .eq('id', roomId)
        .maybeSingle();
      if (disposed) return;
      // Ignore transient network/auth errors so we never falsely kick guest out of an active room
      if (error) return;
      if (!data) {
        consecutiveNullPolls++;
        if (consecutiveNullPolls >= 2) {
          emitIfChanged(null, true);
        }
        return;
      }
      consecutiveNullPolls = 0;
      emitIfChanged(data as ListeningRoom);
    } catch {
      // ignore transient network error
    } finally {
      pollInFlight = false;
    }
  };

  const connectChannel = () => {
    if (disposed) return;
    channelSubscribed = false;
    if (channel) {
      try {
        supabase.removeChannel(channel);
      } catch {}
      channel = null;
    }
    // Shared channel name `room-sync:${roomId}` so Host & all Guests share instant Broadcast + Presence + Postgres Changes
    const ch = supabase
      .channel(`room-sync:${roomId}`, {
        config: {
          broadcast: { self: false, ack: true },
          ...(presenceOpts?.userId ? { presence: { key: presenceOpts.userId, enabled: true } } : {})
        }
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'listening_rooms', filter: `id=eq.${roomId}` },
        (payload) => {
          if (disposed) return;
          if (payload.eventType === 'DELETE') {
            emitIfChanged(null, true);
          } else if (payload.new) {
            consecutiveNullPolls = 0;
            emitIfChanged(payload.new as ListeningRoom);
          }
        }
      )
      .on('broadcast', { event: 'room_control' }, (msg) => {
        if (disposed || !onControl) return;
        const ev = (msg?.payload || msg) as RoomControlEvent | undefined;
        if (ev && ev.roomId === roomId && ev.controlId) {
          onControl(ev);
        }
      });

    if (presenceOpts?.userId) {
      const notifyPresence = () => {
        if (disposed || !presenceOpts.onPresenceChange) return;
        try {
          const state = ch.presenceState();
          const ids = Object.keys(state || {}).filter((k) => Array.isArray(state[k]) && state[k].length > 0);
          presenceOpts.onPresenceChange(ids);
        } catch {
          // ignore
        }
      };
      ch.on('presence', { event: 'sync' }, notifyPresence)
        .on('presence', { event: 'join' }, notifyPresence)
        .on('presence', { event: 'leave' }, notifyPresence);
    }

    ch.subscribe((status) => {
      if (disposed) return;
      if (status === 'SUBSCRIBED') {
        channelSubscribed = true;
        if (presenceOpts?.userId) {
          ch.track({ userId: presenceOpts.userId, isHost: presenceOpts.isHost, joinedAt: Date.now() }).catch(() => {});
        }
        // Immediately reconcile any events missed during connect/reconnect
        void pollNow();
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        channelSubscribed = false;
        if (!reconnectTimer) {
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            connectChannel();
          }, 2500);
        }
      }
    });
    channel = ch;
  };

  connectChannel();

  // Safety-net poll every 3.5s so even if Realtime WebSocket silently stalls after 30+ min,
  // participants STILL pick up every track change, pause, seek & FX update automatically!
  const pollTimer = setInterval(() => {
    void pollNow();
  }, 3500);

  const onOnline = () => {
    void pollNow();
    connectChannel();
  };
  const onVis = () => {
    if (typeof document !== 'undefined' && !document.hidden) {
      void pollNow();
    }
  };
  if (typeof window !== 'undefined') window.addEventListener('online', onOnline);
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVis);

  const sendControl = async (ev: RoomControlEvent): Promise<boolean> => {
    if (disposed || !channel) return false;
    try {
      // Wait up to 2s if the Realtime WebSocket is still handshaking
      let waited = 0;
      while (!channelSubscribed && !disposed && waited < 2000) {
        await new Promise((r) => setTimeout(r, 80));
        waited += 80;
      }
      if (disposed || !channel) return false;
      let res = await channel.send({
        type: 'broadcast',
        event: 'room_control',
        payload: ev
      });
      if (res !== 'ok' && !disposed && channel) {
        await new Promise((r) => setTimeout(r, 350));
        if (!disposed && channel) {
          res = await channel.send({
            type: 'broadcast',
            event: 'room_control',
            payload: ev
          });
        }
      }
      return res === 'ok';
    } catch {
      return false;
    }
  };

  return {
    sendControl,
    unsubscribe: () => {
      disposed = true;
      channelSubscribed = false;
      clearInterval(pollTimer);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (typeof window !== 'undefined') window.removeEventListener('online', onOnline);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVis);
      if (channel) {
        try {
          void channel.untrack();
        } catch {}
        try {
          supabase.removeChannel(channel);
        } catch {}
        channel = null;
      }
    }
  };
}

// ==================== CLOUD PLAYLISTS & LIVE FRIEND SHARING ====================

export interface CloudPlaylistRow {
  id: string;
  owner_id: string;
  name: string;
  description: string | null;
  cover_url: string | null;
  tracks_json: Track[] | null;
  updated_at: string;
}

export interface PlaylistShareItem {
  id: string;
  playlist_id: string;
  owner_id: string;
  friend_id: string;
  status: 'pending' | 'accepted' | 'declined';
  created_at: string;
  owner_profile?: CloudProfile;
  playlist?: CloudPlaylistRow;
}

export async function upsertCloudPlaylist(pl: {
  id: string;
  name: string;
  description?: string;
  coverUrl?: string | null;
  tracks: Track[];
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user?.id;
    if (!uid || !pl.id) return { ok: false, error: 'Нет облачной сессии' };
    const { error } = await supabase.from('cloud_playlists').upsert({
      id: pl.id,
      owner_id: uid,
      name: pl.name,
      description: pl.description || '',
      cover_url: pl.coverUrl && !pl.coverUrl.includes('127.0.0.1') ? pl.coverUrl : null,
      tracks_json: pl.tracks.map((t) => ({
        ...compactTrackForCloud(t),
        localPath: null,
        isOfflineReady: false
      })),
      updated_at: new Date().toISOString()
    });
    if (error) {
      console.error('[Norzify Cloud] upsertCloudPlaylist failed:', error.message);
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Ошибка облака' };
  }
}

export async function deleteCloudPlaylist(playlistId: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user?.id;
    if (!uid) return { ok: false, error: 'Нет облачной сессии' };
    const { error } = await supabase.from('cloud_playlists').delete().eq('id', playlistId).eq('owner_id', uid);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Ошибка облака' };
  }
}

export async function getMyCloudPlaylists(): Promise<CloudPlaylistRow[] | null> {
  try {
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user?.id;
    if (!uid) return null;
    const { data: rows, error } = await supabase
      .from('cloud_playlists')
      .select('*')
      .eq('owner_id', uid)
      .order('updated_at', { ascending: false });
    if (error) return null;
    return (rows || []) as CloudPlaylistRow[];
  } catch {
    return null;
  }
}

export async function sharePlaylistWithFriend(playlistId: string, friendId: string): Promise<void> {
  const { data } = await supabase.auth.getSession();
  const uid = data.session?.user?.id;
  if (!uid) throw new Error('Войдите в облачный аккаунт');
  const { error } = await supabase.from('playlist_shares').upsert(
    {
      playlist_id: playlistId,
      owner_id: uid,
      friend_id: friendId,
      status: 'pending'
    },
    { onConflict: 'playlist_id,friend_id' }
  );
  if (error) throw new Error(error.message);
}

export async function getIncomingPlaylistShares(): Promise<PlaylistShareItem[]> {
  try {
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user?.id;
    if (!uid) return [];
    const { data: shares } = await supabase
      .from('playlist_shares')
      .select('*')
      .eq('friend_id', uid)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });

    if (!shares || shares.length === 0) return [];
    const ownerIds = Array.from(new Set(shares.map((s: any) => s.owner_id)));
    const plIds = Array.from(new Set(shares.map((s: any) => s.playlist_id)));

    const [{ data: profs }, { data: pls }] = await Promise.all([
      supabase.from('profiles_public').select('*').in('id', ownerIds),
      supabase.from('cloud_playlists').select('*').in('id', plIds)
    ]);

    const profMap = new Map<string, CloudProfile>();
    for (const p of (profs || []) as CloudProfile[]) profMap.set(p.id, p);
    const plMap = new Map<string, CloudPlaylistRow>();
    for (const p of (pls || []) as CloudPlaylistRow[]) plMap.set(p.id, p);

    return (shares as any[]).map((s) => ({
      ...s,
      owner_profile: profMap.get(s.owner_id),
      playlist: plMap.get(s.playlist_id)
    }));
  } catch {
    return [];
  }
}

export async function respondPlaylistShare(shareId: string, accept: boolean): Promise<void> {
  const { error } = await supabase
    .from('playlist_shares')
    .update({ status: accept ? 'accepted' : 'declined' })
    .eq('id', shareId);
  if (error) throw new Error(error.message);
}

export async function getAcceptedSharedPlaylists(): Promise<PlaylistShareItem[]> {
  try {
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user?.id;
    if (!uid) return [];
    const { data: shares } = await supabase
      .from('playlist_shares')
      .select('*')
      .eq('friend_id', uid)
      .eq('status', 'accepted')
      .order('created_at', { ascending: false });

    if (!shares || shares.length === 0) return [];
    const ownerIds = Array.from(new Set(shares.map((s: any) => s.owner_id)));
    const plIds = Array.from(new Set(shares.map((s: any) => s.playlist_id)));

    const [{ data: profs }, { data: pls }] = await Promise.all([
      supabase.from('profiles_public').select('*').in('id', ownerIds),
      supabase.from('cloud_playlists').select('*').in('id', plIds)
    ]);

    const profMap = new Map<string, CloudProfile>();
    for (const p of (profs || []) as CloudProfile[]) profMap.set(p.id, p);
    const plMap = new Map<string, CloudPlaylistRow>();
    for (const p of (pls || []) as CloudPlaylistRow[]) plMap.set(p.id, p);

    return (shares as any[])
      .filter((s) => plMap.has(s.playlist_id))
      .map((s) => ({
        ...s,
        owner_profile: profMap.get(s.owner_id),
        playlist: plMap.get(s.playlist_id)
      }));
  } catch {
    return [];
  }
}

export function subscribeToSharedPlaylists(onChange: () => void): () => void {
  const channel = supabase
    .channel('norzify-shared-playlists')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'cloud_playlists' }, () => onChange())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'playlist_shares' }, () => onChange())
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}
