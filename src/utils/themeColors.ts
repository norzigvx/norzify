import { CustomThemeConfig, ThemeId } from '../types';

export function isCoverDrivenTheme(theme: ThemeId | string | undefined): boolean {
  return theme === 'oled' || theme === 'glow';
}

export function isMinimalTheme(theme: ThemeId | string | undefined): boolean {
  return theme === 'minimal' || (typeof theme === 'string' && theme.startsWith('minimal-'));
}

export function isBrandTheme(theme: ThemeId | string | undefined): boolean {
  return theme === 'spotify' || theme === 'soundcloud' || theme === 'yandex';
}

export function isLightThemeId(theme: ThemeId | string | undefined): boolean {
  return (
    theme === 'pure-white' ||
    theme === 'minimal-white' ||
    (typeof theme === 'string' && theme.startsWith('white-'))
  );
}

export function isNoBloomTheme(theme: ThemeId | string | undefined): boolean {
  return isMinimalTheme(theme) || isBrandTheme(theme);
}

export interface MinimalPalette {
  bg: string;
  panel: string;
  surface: string;
  btnBg: string;
  btnHover: string;
  btnText: string;
  modalBg: string;
  modalSidebar: string;
  modalCard: string;
  border: string;
  accent?: string;
  isLight: boolean;
}

const MINIMAL_PALETTES: Record<string, MinimalPalette> = {
  minimal: {
    bg: '#050506',
    panel: '#0C0C0F',
    surface: '#0B0B0D',
    btnBg: '#C2C2C8',
    btnHover: '#DCDCE0',
    btnText: '#09090B',
    modalBg: '#08080A',
    modalSidebar: '#060608',
    modalCard: '#0B0B0D',
    border: 'rgba(255,255,255,0.08)',
    isLight: false
  },
  'minimal-white': {
    bg: '#F3F4F6',
    panel: '#E7E9EE',
    surface: '#FFFFFF',
    btnBg: '#18181D',
    btnHover: '#2B2B33',
    btnText: '#FFFFFF',
    modalBg: '#F4F5F7',
    modalSidebar: '#EBEDF2',
    modalCard: '#FFFFFF',
    border: 'rgba(0,0,0,0.10)',
    isLight: true
  },
  'minimal-discord': {
    bg: '#1E1F22',
    panel: '#2B2D31',
    surface: '#232428',
    btnBg: '#5865F2',
    btnHover: '#4752C4',
    btnText: '#FFFFFF',
    modalBg: '#232428',
    modalSidebar: '#1E1F22',
    modalCard: '#2B2D31',
    border: 'rgba(255,255,255,0.08)',
    accent: '#5865F2',
    isLight: false
  },
  'minimal-slate': {
    bg: '#0A101C',
    panel: '#121B2D',
    surface: '#101828',
    btnBg: '#8DA8D6',
    btnHover: '#A8BEE3',
    btnText: '#09101C',
    modalBg: '#0D1422',
    modalSidebar: '#090F1A',
    modalCard: '#121B2D',
    border: 'rgba(141,168,214,0.14)',
    isLight: false
  },
  'minimal-forest': {
    bg: '#0A100C',
    panel: '#121C16',
    surface: '#0F1813',
    btnBg: '#9AC2A7',
    btnHover: '#B2D4BD',
    btnText: '#09100B',
    modalBg: '#0D1410',
    modalSidebar: '#090F0B',
    modalCard: '#121C16',
    border: 'rgba(154,194,167,0.14)',
    isLight: false
  },
  'minimal-mocha': {
    bg: '#110D0B',
    panel: '#1B1512',
    surface: '#17120F',
    btnBg: '#D4B8A3',
    btnHover: '#E2CBB9',
    btnText: '#140E0B',
    modalBg: '#14100D',
    modalSidebar: '#0F0B09',
    modalCard: '#1B1512',
    border: 'rgba(212,184,163,0.14)',
    isLight: false
  },
  spotify: {
    bg: '#121212',
    panel: '#000000',
    surface: '#181818',
    btnBg: '#1DB954',
    btnHover: '#1ED760',
    btnText: '#000000',
    modalBg: '#121212',
    modalSidebar: '#000000',
    modalCard: '#181818',
    border: '#282828',
    accent: '#1DB954',
    isLight: false
  },
  soundcloud: {
    bg: '#111111',
    panel: '#161616',
    surface: '#1C1C1C',
    btnBg: '#FF5500',
    btnHover: '#FF6A1F',
    btnText: '#FFFFFF',
    modalBg: '#121212',
    modalSidebar: '#171717',
    modalCard: '#1D1D1D',
    border: '#2E2E2E',
    accent: '#FF5500',
    isLight: false
  },
  yandex: {
    bg: '#0E0E10',
    panel: '#151517',
    surface: '#1C1C1F',
    btnBg: '#FED42B',
    btnHover: '#FFE055',
    btnText: '#111111',
    modalBg: '#121214',
    modalSidebar: '#161619',
    modalCard: '#1D1D21',
    border: '#2B2B30',
    accent: '#FED42B',
    isLight: false
  }
};

export function getMinimalPalette(theme: ThemeId | string | undefined): MinimalPalette {
  return (theme && MINIMAL_PALETTES[theme]) || MINIMAL_PALETTES.minimal;
}

export function getSolidThemePalette(theme: ThemeId | string | undefined): MinimalPalette {
  return getMinimalPalette(theme);
}

export function colorToRgba(color: string | null | undefined, alpha: number): string {
  const a = Math.max(0, Math.min(1, alpha));
  const c = (color || '').trim();
  const rgbMatch = c.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgbMatch) {
    return `rgba(${rgbMatch[1]}, ${rgbMatch[2]}, ${rgbMatch[3]}, ${a})`;
  }
  const clean = c.replace('#', '');
  if (/^[0-9a-f]{6}$/i.test(clean)) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }
  return `rgba(255, 255, 255, ${a})`;
}

const THEME_BLOOM_MAP: Record<string, string> = {
  minimal: '#A1A1AA',
  'minimal-white': '#64748B',
  'minimal-discord': '#5865F2',
  'minimal-slate': '#8DA8D6',
  'minimal-forest': '#9AC2A7',
  'minimal-mocha': '#D4B8A3',
  violet: '#8B5CF6',
  sky: '#38BDF8',
  crimson: '#F43F5E',
  emerald: '#10B981',
  amber: '#F59E0B',
  rose: '#EC4899',
  cyber: '#22D3EE',
  sakura: '#FBB6CE',
  ocean: '#2DD4BF',
  sunset: '#F97316',
  mint: '#6EE7B7',
  gold: '#FACC15',
  gta6: '#FF2E93',
  spotify: '#1DB954',
  soundcloud: '#FF5500',
  yandex: '#FFCC00',
  'pure-white': '#94A3B8',
  'white-sky': '#38BDF8',
  'white-rose': '#F43F5E',
  'white-violet': '#8B5CF6',
  'white-mint': '#10B981',
  'white-amber': '#F59E0B',
  'white-sunset': '#F97316',
  obsidian: '#BAC6D8',
  espresso: '#C28554',
  matcha: '#84B07A',
  bordeaux: '#A83854',
  slate: '#6E96C2',
  tokyo: '#727CE0',
  copper: '#C4724A',
  'white-sandstone': '#C4986A',
  'white-arctic': '#78A8DA',
  'white-paper': '#8C8880'
};

export function getThemeBloomColor(
  theme: ThemeId | string | undefined,
  customTheme?: CustomThemeConfig | null
): string | null {
  if (!theme || isCoverDrivenTheme(theme)) return null;
  if (theme === 'custom') {
    return (customTheme?.bloomColor || '#8B5CF6').trim();
  }
  return THEME_BLOOM_MAP[theme] || '#8B5CF6';
}

export function getThemeBloomRgb(
  theme: ThemeId | string | undefined,
  customTheme?: CustomThemeConfig | null
): [number, number, number] | null {
  const hex = getThemeBloomColor(theme, customTheme);
  if (!hex) return null;
  const clean = hex.replace('#', '');
  const m = /^([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(clean);
  if (!m) return [139, 92, 246];
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}
