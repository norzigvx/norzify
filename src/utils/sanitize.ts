/**
 * Strict client-side sanitization helpers to block XSS, protocol injection (javascript:/file:),
 * CSS injection (via accent_color/badge), and oversized string DoS from untrusted cloud/room payloads.
 */

export function sanitizeText(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, maxLen);
  return cleaned || fallback;
}

export function sanitizeHexColor(value: unknown, fallback = '#FFFFFF'): string {
  if (typeof value !== 'string') return fallback;
  const clean = value.trim();
  return /^#[0-9a-fA-F]{6}$/.test(clean) ? clean : fallback;
}

export function sanitizeSafeImageUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  if (!raw || raw.length > 2048) return null;
  // Block any dangerous scheme, CSS injection characters, or control bytes
  if (/[\r\n"'()<>\\]/.test(raw)) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:') return parsed.toString();
    // Allow local Electron audio server artwork only on 127.0.0.1
    if (parsed.protocol === 'http:' && (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost')) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function sanitizeSafeTrackSourceUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  if (!raw || raw.length > 2048) return null;
  if (/[\r\n<>]/.test(raw)) return null;
  if (raw.startsWith('chart://') || raw.startsWith('ytorig://')) {
    return raw.slice(0, 512);
  }
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}
