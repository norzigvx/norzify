import { CustomThemeConfig, ThemeId } from '../types';

export function isCoverDrivenTheme(theme: ThemeId | string | undefined): boolean {
  return theme === 'oled' || theme === 'glow';
}

export function isMinimalTheme(theme: ThemeId | string | undefined): boolean {
  return theme === 'minimal';
}

const THEME_BLOOM_MAP: Record<string, string> = {
  minimal: '#A1A1AA',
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
