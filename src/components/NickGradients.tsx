import React from 'react';

export type PresetNickGradientId =
  | 'none'
  // 6 Static Gradients
  | 'silver-noir'
  | 'neon-rose'
  | 'cyber-cyan'
  | 'imperial-gold'
  | 'crimson-sunset'
  | 'frost-crystal'
  // 6 Animated Gradients
  | 'aurora-flow'
  | 'cosmic-drift'
  | 'lava-ember'
  | 'angel-silk'
  | 'liquid-chrome'
  | 'sakura-breeze';

export type NickGradientId = PresetNickGradientId | `custom:${string}`;

export interface NickGradientOption {
  id: NickGradientId;
  name: string;
  tag: string;
  animated?: boolean;
  gradient: string;
}

export const NICK_GRADIENTS: NickGradientOption[] = [
  {
    id: 'none',
    name: 'Без градиента',
    tag: 'Стандарт',
    gradient: 'linear-gradient(90deg, #ffffff, #e4e4e7)'
  },
  // 6 Static Gradients
  {
    id: 'silver-noir',
    name: 'Серебро Нуар',
    tag: 'Бесплатно',
    gradient: 'linear-gradient(95deg, #ffffff 0%, #a1a1aa 55%, #f4f4f5 100%)'
  },
  {
    id: 'neon-rose',
    name: 'Неоновая Роза',
    tag: 'Бесплатно',
    gradient: 'linear-gradient(95deg, #fb7185 0%, #e879f9 55%, #a855f7 100%)'
  },
  {
    id: 'cyber-cyan',
    name: 'Кибер Циан',
    tag: 'Бесплатно',
    gradient: 'linear-gradient(95deg, #22d3ee 0%, #60a5fa 55%, #818cf8 100%)'
  },
  {
    id: 'imperial-gold',
    name: 'Имперское Золото',
    tag: 'Бесплатно',
    gradient: 'linear-gradient(95deg, #fef08a 0%, #f59e0b 55%, #fde047 100%)'
  },
  {
    id: 'crimson-sunset',
    name: 'Багровый Закат',
    tag: 'Бесплатно',
    gradient: 'linear-gradient(95deg, #ff4d6d 0%, #f97316 55%, #facc15 100%)'
  },
  {
    id: 'frost-crystal',
    name: 'Ледяной Кристалл',
    tag: 'Бесплатно',
    gradient: 'linear-gradient(95deg, #e0f2fe 0%, #7dd3fc 50%, #c4b5fd 100%)'
  },
  // 6 Animated Gradients
  {
    id: 'aurora-flow',
    name: 'Аврора',
    tag: 'Бесплатно',
    animated: true,
    gradient: 'linear-gradient(90deg, #34d399, #22d3ee, #818cf8, #e879f9, #34d399)'
  },
  {
    id: 'cosmic-drift',
    name: 'Космос',
    tag: 'Бесплатно',
    animated: true,
    gradient: 'linear-gradient(90deg, #c084fc, #60a5fa, #f472b6, #818cf8, #c084fc)'
  },
  {
    id: 'lava-ember',
    name: 'Лава и Пепел',
    tag: 'Бесплатно',
    animated: true,
    gradient: 'linear-gradient(90deg, #f43f5e, #fb923c, #fde047, #fb7185, #f43f5e)'
  },
  {
    id: 'angel-silk',
    name: 'Ангельский Шёлк',
    tag: 'Бесплатно',
    animated: true,
    gradient: 'linear-gradient(90deg, #ffffff, #cbd5e1, #f5d0fe, #e0f2fe, #ffffff)'
  },
  {
    id: 'liquid-chrome',
    name: 'Жидкий Хром',
    tag: 'Бесплатно',
    animated: true,
    gradient: 'linear-gradient(90deg, #f8fafc, #71717a, #ffffff, #94a3b8, #f8fafc)'
  },
  {
    id: 'sakura-breeze',
    name: 'Сакура Бриз',
    tag: 'Бесплатно',
    animated: true,
    gradient: 'linear-gradient(90deg, #fbcfe8, #f472b6, #fda4af, #fde68a, #fbcfe8)'
  }
];

export function parseCustomNickGradient(
  id?: string | null
): { c1: string; c2: string; animated: boolean } | null {
  if (!id || !id.startsWith('custom:')) return null;
  const parts = id.slice('custom:'.length).split(',');
  if (parts.length < 2) return null;
  const c1 = /^#[0-9a-f]{6}$/i.test(parts[0]) ? parts[0] : '#ff4d6d';
  const c2 = /^#[0-9a-f]{6}$/i.test(parts[1]) ? parts[1] : '#38bdf8';
  const animated = parts[2] === '1';
  return { c1, c2, animated };
}

export function buildCustomNickGradient(c1: string, c2: string, animated: boolean): NickGradientId {
  return `custom:${c1},${c2},${animated ? '1' : '0'}` as NickGradientId;
}

export function isValidNickGradient(id?: string | null): boolean {
  if (!id) return false;
  if (id.startsWith('custom:')) return parseCustomNickGradient(id) !== null;
  return NICK_GRADIENTS.some((g) => g.id === id);
}

export function getNickGradientStyle(id?: NickGradientId | null): React.CSSProperties {
  if (!id || id === 'none') return {};
  const custom = parseCustomNickGradient(id);
  if (custom) {
    const gradient = custom.animated
      ? `linear-gradient(90deg, ${custom.c1}, ${custom.c2}, ${custom.c1})`
      : `linear-gradient(95deg, ${custom.c1} 0%, ${custom.c2} 100%)`;
    return {
      backgroundImage: gradient,
      backgroundSize: custom.animated ? '240% 100%' : '100% 100%',
      WebkitBackgroundClip: 'text',
      backgroundClip: 'text',
      color: 'transparent',
      WebkitTextFillColor: 'transparent',
      animation: custom.animated ? 'norzi-nick-flow 6s linear infinite' : undefined
    };
  }
  const opt = NICK_GRADIENTS.find((g) => g.id === id);
  if (!opt) return {};
  return {
    backgroundImage: opt.gradient,
    backgroundSize: opt.animated ? '240% 100%' : '100% 100%',
    WebkitBackgroundClip: 'text',
    backgroundClip: 'text',
    color: 'transparent',
    WebkitTextFillColor: 'transparent',
    animation: opt.animated ? 'norzi-nick-flow 6s linear infinite' : undefined
  };
}
