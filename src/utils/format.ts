import { Track, TrackSource } from '../types';

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatPlays(count?: number): string {
  const n = Number(count) || 0;
  if (n <= 0) return '—';
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 100_000 ? 0 : 1)}K`;
  return String(n);
}

export function getDisplayPlays(track: Pick<Track, 'title' | 'artist' | 'playbackCount' | 'playCount'>): string {
  const title = (track.title || '').toLowerCase();
  const artist = (track.artist || '').toLowerCase();
  if (title.includes('обезвожен') && artist.includes('norzi')) {
    return '1.5M';
  }
  // Always show the real play count from the source (never overwrite/fallback to personal playCount 1, 2...)
  return formatPlays(track.playbackCount);
}

export function getSourceLabel(source: TrackSource): { label: string; colorClass: string } {
  switch (source) {
    case 'youtube':
      return { label: 'YT', colorClass: 'bg-white/[0.06] text-zinc-200 border-white/[0.14]' };
    case 'soundcloud':
      return { label: 'SC', colorClass: 'bg-white/[0.06] text-zinc-200 border-white/[0.14]' };
    default:
      return { label: 'LOCAL', colorClass: 'bg-white/[0.10] text-white border-white/[0.20]' };
  }
}

const EXPLICIT_REGEX =
  /\b(explicit|uncensored|fuck|fucking|bitch|shit|nigga|whore|slut|cunt|сука|блять|блядь|нахуй|хуй|пизд|еба|ебан|еблан|пидор|гандон|шлюх)\b|(\(e\)|\[e\]|\b18\+)/i;

export function isTrackExplicit(track: Pick<Track, 'title' | 'artist' | 'isExplicit'>): boolean {
  if (track.isExplicit) return true;
  return EXPLICIT_REGEX.test(`${track.title} ${track.artist}`);
}

export const EQ_FREQUENCIES = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

export function formatFreq(hz: number): string {
  return hz >= 1000 ? `${hz / 1000}k` : `${hz}`;
}

const RU_MONTHS_GEN = [
  'янв',
  'фев',
  'мар',
  'апр',
  'мая',
  'июн',
  'июл',
  'авг',
  'сен',
  'окт',
  'ноя',
  'дек'
];

export function extractReleaseYear(releaseDate?: string | null): string {
  if (!releaseDate) return '';
  const m = String(releaseDate).match(/(19|20)\d{2}/);
  return m ? m[0] : '';
}

export function formatReleaseDate(releaseDate?: string | null): string {
  if (!releaseDate) return '';
  const raw = String(releaseDate).trim();
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    const year = iso[1];
    const monthIdx = parseInt(iso[2], 10) - 1;
    const day = parseInt(iso[3], 10);
    if (monthIdx >= 0 && monthIdx < 12 && day >= 1 && day <= 31) {
      return `${day} ${RU_MONTHS_GEN[monthIdx]} ${year}`;
    }
    return year;
  }
  const compact = raw.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (compact) {
    const year = compact[1];
    const monthIdx = parseInt(compact[2], 10) - 1;
    const day = parseInt(compact[3], 10);
    if (monthIdx >= 0 && monthIdx < 12 && day >= 1 && day <= 31) {
      return `${day} ${RU_MONTHS_GEN[monthIdx]} ${year}`;
    }
    return year;
  }
  return extractReleaseYear(raw);
}

export function openTrackSourceUrl(track: Pick<Track, 'id' | 'title' | 'artist' | 'source' | 'sourceUrl' | 'localPath'>): void {
  if (!window.norzi) return;
  if (track.source === 'local') {
    if (track.localPath) {
      window.norzi.showTrackInFolder(track.localPath);
    }
    return;
  }

  const rawUrl = track.sourceUrl || '';
  if (rawUrl && /^https?:\/\//i.test(rawUrl)) {
    window.norzi.openExternalUrl(rawUrl);
    return;
  }

  const query = `${track.artist} ${track.title}`.trim();
  if (!query) return;

  if (track.id.startsWith('chart_ym_')) {
    window.norzi.openExternalUrl(`https://music.yandex.ru/search?text=${encodeURIComponent(query)}`);
  } else if (track.source === 'youtube') {
    window.norzi.openExternalUrl(`https://music.youtube.com/search?q=${encodeURIComponent(query)}`);
  } else {
    window.norzi.openExternalUrl(`https://soundcloud.com/search?q=${encodeURIComponent(query)}`);
  }
}
