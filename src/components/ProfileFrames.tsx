import React from 'react';
import { CardFrameCanvas, CANVAS_CARD_FRAME_IDS } from './CardFrameCanvas';
import { isValidNickGradient, NickGradientId } from './NickGradients';

// ==================== EXISTING 10 GENERATED AVATAR PNG FRAMES ====================
import avButterfliesNoir from '../assets/frames/av_butterflies-noir.png';
import avButterfliesViolet from '../assets/frames/av_butterflies-violet.png';
import avCatNoir from '../assets/frames/av_cat-noir.png';
import avCatSakura from '../assets/frames/av_cat-sakura.png';
import avCrimsonHorns from '../assets/frames/av_crimson-horns.png';
import avCrystalCrown from '../assets/frames/av_crystal-crown.png';
import avCyberNeon from '../assets/frames/av_cyber-neon.png';
import avDarkThorns from '../assets/frames/av_dark-thorns.png';
import avFrostShards from '../assets/frames/av_frost-shards.png';
import avRoyalGold from '../assets/frames/av_royal-gold.png';

// ==================== 20 NEW ARCHIVE / MONOCHROME / ANGELIC AVATAR FRAMES ====================
import avSeraphWings from '../assets/frames/av_seraph-wings.png';
import avHaloRadiance from '../assets/frames/av_halo-radiance.png';
import avNoirFeathers from '../assets/frames/av_noir-feathers.png';
import avLunarEclipse from '../assets/frames/av_lunar-eclipse.png';
import avInkSymbiote from '../assets/frames/av_ink-symbiote.png';
import avAstralOrbit from '../assets/frames/av_astral-orbit.png';
import avPorcelainRoses from '../assets/frames/av_porcelain-roses.png';
import avVoidGaze from '../assets/frames/av_void-gaze.png';
import avChromeSigil from '../assets/frames/av_chrome-sigil.png';
import avAshEmber from '../assets/frames/av_ash-ember.png';
import avIvoryCherub from '../assets/frames/av_ivory-cherub.png';
import avBarbedChrome from '../assets/frames/av_barbed-chrome.png';
import avSilverChains from '../assets/frames/av_silver-chains.png';
import avCathedralArch from '../assets/frames/av_cathedral-arch.png';
import avVintageLace from '../assets/frames/av_vintage-lace.png';
import avIvoryLace from '../assets/frames/av_ivory-lace.png';
import avOxbloodThorns from '../assets/frames/av_oxblood-thorns.png';
import avBoneWreath from '../assets/frames/av_bone-wreath.png';
import avSepiaLaurel from '../assets/frames/av_sepia-laurel.png';
import avMercuryDrip from '../assets/frames/av_mercury-drip.png';

// ==================== 20 ULTRA-DETAILED REALISTIC JEWELRY / COQUETTE / GOTHIC / FLAME FRAMES ====================
import avPastelBows from '../assets/frames/av_pastel-bows.png';
import avBunnyPastel from '../assets/frames/av_bunny-pastel.png';
import avAngelPink from '../assets/frames/av_angel-pink.png';
import avKittenLace from '../assets/frames/av_kitten-lace.png';
import avNoirButterfliesChain from '../assets/frames/av_noir-butterflies-chain.png';
import avArchiveSilverWing from '../assets/frames/av_archive-silver-wing.png';
import avNoirRibbonChrome from '../assets/frames/av_noir-ribbon-chrome.png';
import avMangaChainSpiral from '../assets/frames/av_manga-chain-spiral.png';
import avObsidianThornRose from '../assets/frames/av_obsidian-thorn-rose.png';
import avSmokeSilverFiligree from '../assets/frames/av_smoke-silver-filigree.png';
import avGraphiteChromeShards from '../assets/frames/av_graphite-chrome-shards.png';
import avCrimsonVelvetBows from '../assets/frames/av_crimson-velvet-bows.png';
import avScarletThornCrown from '../assets/frames/av_scarlet-thorn-crown.png';
import avRubyGothicWings from '../assets/frames/av_ruby-gothic-wings.png';
import avEmeraldVineCrystal from '../assets/frames/av_emerald-vine-crystal.png';
import avJadeCyberSigil from '../assets/frames/av_jade-cyber-sigil.png';
import avSapphireCelestial from '../assets/frames/av_sapphire-celestial.png';
import avCyberAmethystShard from '../assets/frames/av_cyber-amethyst-shard.png';
import avInfernoFlameRing from '../assets/frames/av_inferno-flame-ring.png';
import avBlueHellfireRing from '../assets/frames/av_blue-hellfire-ring.png';

export type CustomFrameId = `custom:${string}`;

export function isCustomGradientFrame(id?: string | null): id is CustomFrameId {
  if (!id || !id.startsWith('custom:')) return false;
  const parts = id.slice('custom:'.length).split(',');
  return parts.length >= 2 && /^#[0-9a-f]{6}$/i.test(parts[0]) && /^#[0-9a-f]{6}$/i.test(parts[1]);
}

export function parseCustomGradientFrame(id: string): {
  c1: string;
  c2: string;
  animated: boolean;
  bloom: number;
} {
  const parts = id.slice('custom:'.length).split(',');
  const c1 = /^#[0-9a-f]{6}$/i.test(parts[0] || '') ? parts[0] : '#f472b6';
  const c2 = /^#[0-9a-f]{6}$/i.test(parts[1] || '') ? parts[1] : '#818cf8';
  const animated = parts[2] === '1';
  const bloom = parts[3] === '0' ? 0 : parts[3] === '2' ? 2 : 1;
  return { c1, c2, animated, bloom };
}

export function buildCustomGradientFrame(
  c1: string,
  c2: string,
  animated: boolean,
  bloom: number
): CustomFrameId {
  const clean1 = /^#[0-9a-f]{6}$/i.test(c1) ? c1 : '#f472b6';
  const clean2 = /^#[0-9a-f]{6}$/i.test(c2) ? c2 : '#818cf8';
  const b = bloom === 0 ? 0 : bloom === 2 ? 2 : 1;
  return `custom:${clean1},${clean2},${animated ? 1 : 0},${b}`;
}

export type AvatarFrameId =
  | 'none'
  // Original 11
  | 'cat-noir'
  | 'cat-sakura'
  | 'crystal-crown'
  | 'butterflies-noir'
  | 'butterflies-violet'
  | 'polar-fox'
  | 'crimson-horns'
  | 'cyber-neon'
  | 'royal-gold'
  | 'frost-shards'
  | 'dark-thorns'
  // 10 New Animated Avatar Frames
  | 'seraph-wings'
  | 'halo-radiance'
  | 'noir-feathers'
  | 'lunar-eclipse'
  | 'ink-symbiote'
  | 'astral-orbit'
  | 'porcelain-roses'
  | 'void-gaze'
  | 'chrome-sigil'
  | 'ash-ember'
  // 10 New Static Avatar Frames
  | 'ivory-cherub'
  | 'barbed-chrome'
  | 'silver-chains'
  | 'cathedral-arch'
  | 'vintage-lace'
  | 'ivory-lace'
  | 'oxblood-thorns'
  | 'bone-wreath'
  | 'sepia-laurel'
  | 'mercury-drip'
  // 20 Ultra-Detailed Realistic Collection
  | 'pastel-bows'
  | 'bunny-pastel'
  | 'angel-pink'
  | 'kitten-lace'
  | 'noir-butterflies-chain'
  | 'archive-silver-wing'
  | 'noir-ribbon-chrome'
  | 'manga-chain-spiral'
  | 'obsidian-thorn-rose'
  | 'smoke-silver-filigree'
  | 'graphite-chrome-shards'
  | 'crimson-velvet-bows'
  | 'scarlet-thorn-crown'
  | 'ruby-gothic-wings'
  | 'emerald-vine-crystal'
  | 'jade-cyber-sigil'
  | 'sapphire-celestial'
  | 'cyber-amethyst-shard'
  | 'inferno-flame-ring'
  | 'blue-hellfire-ring'
  | CustomFrameId;

export type CardFrameId =
  | 'none'
  // Original 8
  | 'noir-gothic'
  | 'crystal-violet'
  | 'cyber-cyan'
  | 'royal-gold'
  | 'crimson-blade'
  | 'sakura-bloom'
  | 'frost-ice'
  | 'emerald-tech'
  // 10 New Animated Card Frames
  | 'angel-wings-white'
  | 'angel-wings-noir'
  | 'eclipse-horizon'
  | 'liquid-symbiote'
  | 'astral-celestial'
  | 'white-roses-drift'
  | 'archive-eyes'
  | 'silver-serpent'
  | 'chrome-tribal'
  | 'ember-veil'
  // 10 New Static Card Frames
  | 'angel-silk'
  | 'noir-lace-doll'
  | 'barbed-archive'
  | 'cathedral-noir'
  | 'ivory-roses-frame'
  | 'oxblood-velvet'
  | 'silver-chains-card'
  | 'frost-halo-white'
  | 'ink-calligraphy'
  | 'obsidian-crown'
  // 20 Ultra-Detailed Realistic 9-Slice Card Frames
  | 'pastel-bows-card'
  | 'bunny-pastel-card'
  | 'angel-pink-card'
  | 'kitten-lace-card'
  | 'noir-butterflies-card'
  | 'archive-silver-wing-card'
  | 'noir-ribbon-chrome-card'
  | 'manga-chain-spiral-card'
  | 'obsidian-thorn-rose-card'
  | 'smoke-silver-filigree-card'
  | 'graphite-chrome-shards-card'
  | 'crimson-velvet-bows-card'
  | 'scarlet-thorn-crown-card'
  | 'ruby-gothic-wings-card'
  | 'emerald-vine-crystal-card'
  | 'jade-cyber-sigil-card'
  | 'sapphire-celestial-card'
  | 'cyber-amethyst-shard-card'
  | 'inferno-flame-card'
  | 'blue-hellfire-card'
  | CustomFrameId;

export interface FrameCatalogItem<T extends string> {
  id: T;
  name: string;
  tag: string;
  previewAccent: string;
  animated?: boolean;
}

export const AVATAR_FRAMES: FrameCatalogItem<AvatarFrameId>[] = [
  { id: 'none', name: 'Без рамки', tag: 'Классика', previewAccent: '#71717a' },

  // --- 20 NEW ULTRA-DETAILED REALISTIC COLLECTION ---
  { id: 'pastel-bows', name: 'Розовые Бантики и Жемчуг', tag: 'NEW · Бесплатно', previewAccent: '#f9a8d4' },
  { id: 'bunny-pastel', name: 'Розовые Ушки и Кружево', tag: 'NEW · Бесплатно', previewAccent: '#fbcfe8' },
  { id: 'angel-pink', name: 'Розовые Крылья Ангела', tag: 'NEW · Бесплатно', previewAccent: '#f472b6', animated: true },
  { id: 'kitten-lace', name: 'Кошачьи Ушки и Бант', tag: 'NEW · Бесплатно', previewAccent: '#fda4af' },
  { id: 'noir-butterflies-chain', name: 'Чёрные Бабочки и Цепи', tag: 'NEW · Бесплатно', previewAccent: '#d4d4d8', animated: true },
  { id: 'archive-silver-wing', name: 'Архивные Перья (Ч/Б)', tag: 'NEW · Бесплатно', previewAccent: '#f4f4f5', animated: true },
  { id: 'noir-ribbon-chrome', name: 'Чёрно-Белые Ленты', tag: 'NEW · Бесплатно', previewAccent: '#e4e4e7' },
  { id: 'manga-chain-spiral', name: 'Манга Цепи (Архив)', tag: 'NEW · Бесплатно', previewAccent: '#d4d4d8' },
  { id: 'obsidian-thorn-rose', name: 'Чёрная Готика и Розы', tag: 'NEW · Бесплатно', previewAccent: '#a1a1aa' },
  { id: 'smoke-silver-filigree', name: 'Дымчатое Серебро', tag: 'NEW · Бесплатно', previewAccent: '#cbd5e1' },
  { id: 'graphite-chrome-shards', name: 'Графитовый Хром', tag: 'NEW · Бесплатно', previewAccent: '#94a3b8' },
  { id: 'crimson-velvet-bows', name: 'Алые Банты и Рубины', tag: 'NEW · Бесплатно', previewAccent: '#f43f5e' },
  { id: 'scarlet-thorn-crown', name: 'Кровавые Тернии', tag: 'NEW · Бесплатно', previewAccent: '#e11d48', animated: true },
  { id: 'ruby-gothic-wings', name: 'Рубиновые Крылья', tag: 'NEW · Бесплатно', previewAccent: '#fb7185', animated: true },
  { id: 'emerald-vine-crystal', name: 'Изумрудные Кристаллы', tag: 'NEW · Бесплатно', previewAccent: '#34d399' },
  { id: 'jade-cyber-sigil', name: 'Нефритовый Неон', tag: 'NEW · Бесплатно', previewAccent: '#10b981', animated: true },
  { id: 'sapphire-celestial', name: 'Сапфировый Космос', tag: 'NEW · Бесплатно', previewAccent: '#60a5fa', animated: true },
  { id: 'cyber-amethyst-shard', name: 'Кибер-Аметист', tag: 'NEW · Бесплатно', previewAccent: '#a855f7', animated: true },
  { id: 'inferno-flame-ring', name: 'Пламенное Кольцо', tag: 'NEW · Бесплатно', previewAccent: '#fb923c', animated: true },
  { id: 'blue-hellfire-ring', name: 'Синее Пламя', tag: 'NEW · Бесплатно', previewAccent: '#38bdf8', animated: true },

  // --- 10 Animated Archive / Angelic / Monochrome ---
  { id: 'seraph-wings', name: 'Крылья Серафима', tag: 'Бесплатно', previewAccent: '#ffffff', animated: true },
  { id: 'halo-radiance', name: 'Нимб Света', tag: 'Бесплатно', previewAccent: '#f8fafc', animated: true },
  { id: 'noir-feathers', name: 'Падший Ангел', tag: 'Бесплатно', previewAccent: '#e4e4e7', animated: true },
  { id: 'lunar-eclipse', name: 'Чёрное Затмение', tag: 'Бесплатно', previewAccent: '#f59e0b', animated: true },
  { id: 'ink-symbiote', name: 'Жидкие Чернила', tag: 'Бесплатно', previewAccent: '#d4d4d8', animated: true },
  { id: 'astral-orbit', name: 'Астральные Сферы', tag: 'Бесплатно', previewAccent: '#e2e8f0', animated: true },
  { id: 'porcelain-roses', name: 'Белые Розы', tag: 'Бесплатно', previewAccent: '#f1f5f9', animated: true },
  { id: 'void-gaze', name: 'Архивный Взор', tag: 'Бесплатно', previewAccent: '#a1a1aa', animated: true },
  { id: 'chrome-sigil', name: 'Хром-Сигил', tag: 'Бесплатно', previewAccent: '#f4f4f5', animated: true },
  { id: 'ash-ember', name: 'Пепел и Уголь', tag: 'Бесплатно', previewAccent: '#fb7185', animated: true },

  // --- 10 New Static Archive / Monochrome / Angelic ---
  { id: 'ivory-cherub', name: 'Ангельская Вуаль', tag: 'Бесплатно', previewAccent: '#ffffff' },
  { id: 'ivory-lace', name: 'Белое Кружево', tag: 'Бесплатно', previewAccent: '#f8fafc' },
  { id: 'barbed-chrome', name: 'Колючая Проволока', tag: 'Бесплатно', previewAccent: '#d4d4d8' },
  { id: 'silver-chains', name: 'Цепи Архива', tag: 'Бесплатно', previewAccent: '#cbd5e1' },
  { id: 'cathedral-arch', name: 'Готический Свод', tag: 'Бесплатно', previewAccent: '#a1a1aa' },
  { id: 'vintage-lace', name: 'Чёрное Кружево', tag: 'Бесплатно', previewAccent: '#e4e4e7' },
  { id: 'oxblood-thorns', name: 'Бордовые Тернии', tag: 'Бесплатно', previewAccent: '#be123c' },
  { id: 'bone-wreath', name: 'Костяной Венец', tag: 'Бесплатно', previewAccent: '#d6ccb8' },
  { id: 'sepia-laurel', name: 'Архивный Лавр', tag: 'Бесплатно', previewAccent: '#c2a988' },
  { id: 'mercury-drip', name: 'Ртутные Капли', tag: 'Бесплатно', previewAccent: '#e4e4e7' },

  // --- Original 11 ---
  { id: 'cat-noir', name: 'Кошачьи ушки (нуар)', tag: 'Бесплатно', previewAccent: '#e4e4e7' },
  { id: 'cat-sakura', name: 'Кошачьи ушки (сакура)', tag: 'Бесплатно', previewAccent: '#f472b6' },
  { id: 'crystal-crown', name: 'Корона с кристаллами', tag: 'Бесплатно', previewAccent: '#c084fc' },
  { id: 'butterflies-noir', name: 'Танец бабочек (нуар)', tag: 'Бесплатно', previewAccent: '#d4d4d8' },
  { id: 'butterflies-violet', name: 'Бабочки (неон)', tag: 'Бесплатно', previewAccent: '#a855f7' },
  { id: 'polar-fox', name: 'Полярная лисица', tag: 'Бесплатно', previewAccent: '#e2e8f0' },
  { id: 'crimson-horns', name: 'Багровые рога', tag: 'Бесплатно', previewAccent: '#f43f5e' },
  { id: 'cyber-neon', name: 'Кибер-контур', tag: 'Бесплатно', previewAccent: '#22d3ee' },
  { id: 'royal-gold', name: 'Золотой венец', tag: 'Бесплатно', previewAccent: '#fbbf24' },
  { id: 'frost-shards', name: 'Ледяные кристаллы', tag: 'Бесплатно', previewAccent: '#38bdf8' },
  { id: 'dark-thorns', name: 'Тёмные шипы', tag: 'Бесплатно', previewAccent: '#a1a1aa' }
];

export const CARD_FRAMES: FrameCatalogItem<CardFrameId>[] = [
  { id: 'none', name: 'Без рамки', tag: 'Классика', previewAccent: '#71717a' },

  // --- 20 NEW VOLUMETRIC DISCORD-STYLE ANIMATED CARD FRAMES ---
  { id: 'pastel-bows-card', name: 'Розовые Бантики и Жемчуг', tag: 'NEW · Бесплатно', previewAccent: '#f9a8d4', animated: true },
  { id: 'bunny-pastel-card', name: 'Розовые Ушки и Лапки', tag: 'NEW · Бесплатно', previewAccent: '#fbcfe8', animated: true },
  { id: 'angel-pink-card', name: 'Розовые Крылья Ангела', tag: 'NEW · Бесплатно', previewAccent: '#f472b6', animated: true },
  { id: 'kitten-lace-card', name: 'Пушистый Котик и Бант', tag: 'NEW · Бесплатно', previewAccent: '#fda4af', animated: true },
  { id: 'noir-butterflies-card', name: 'Чёрные Бабочки и Цепи', tag: 'NEW · Бесплатно', previewAccent: '#d4d4d8', animated: true },
  { id: 'archive-silver-wing-card', name: 'Архивные Крылья (Ч/Б)', tag: 'NEW · Бесплатно', previewAccent: '#f4f4f5', animated: true },
  { id: 'noir-ribbon-chrome-card', name: 'Чёрный Бант и Ленты', tag: 'NEW · Бесплатно', previewAccent: '#e4e4e7', animated: true },
  { id: 'manga-chain-spiral-card', name: 'Манга Цепи и Спирали', tag: 'NEW · Бесплатно', previewAccent: '#d4d4d8', animated: true },
  { id: 'obsidian-thorn-rose-card', name: 'Чёрные Розы и Тернии', tag: 'NEW · Бесплатно', previewAccent: '#a1a1aa', animated: true },
  { id: 'smoke-silver-filigree-card', name: 'Планеты и Облака', tag: 'NEW · Бесплатно', previewAccent: '#cbd5e1', animated: true },
  { id: 'graphite-chrome-shards-card', name: 'Графитовые Кристаллы', tag: 'NEW · Бесплатно', previewAccent: '#94a3b8', animated: true },
  { id: 'crimson-velvet-bows-card', name: 'Алые Банты и Рубины', tag: 'NEW · Бесплатно', previewAccent: '#f43f5e', animated: true },
  { id: 'scarlet-thorn-crown-card', name: 'Кровавые Розы и Шипы', tag: 'NEW · Бесплатно', previewAccent: '#e11d48', animated: true },
  { id: 'ruby-gothic-wings-card', name: 'Рубиновые Крылья', tag: 'NEW · Бесплатно', previewAccent: '#fb7185', animated: true },
  { id: 'emerald-vine-crystal-card', name: 'Изумрудные Кристаллы', tag: 'NEW · Бесплатно', previewAccent: '#34d399', animated: true },
  { id: 'jade-cyber-sigil-card', name: 'Нефритовый Неон', tag: 'NEW · Бесплатно', previewAccent: '#10b981', animated: true },
  { id: 'sapphire-celestial-card', name: 'Сапфировые Планеты', tag: 'NEW · Бесплатно', previewAccent: '#60a5fa', animated: true },
  { id: 'cyber-amethyst-shard-card', name: 'Аметистовые Крылья', tag: 'NEW · Бесплатно', previewAccent: '#a855f7', animated: true },
  { id: 'inferno-flame-card', name: 'Живое Пламя', tag: 'NEW · Бесплатно', previewAccent: '#fb923c', animated: true },
  { id: 'blue-hellfire-card', name: 'Синее Пламя', tag: 'NEW · Бесплатно', previewAccent: '#38bdf8', animated: true },

  // --- 10 Animated Archive / Angelic / Monochrome ---
  { id: 'angel-wings-white', name: 'Ангельские Крылья', tag: 'Бесплатно', previewAccent: '#ffffff', animated: true },
  { id: 'angel-wings-noir', name: 'Крылья Нуар', tag: 'Бесплатно', previewAccent: '#e4e4e7', animated: true },
  { id: 'eclipse-horizon', name: 'Полное Затмение', tag: 'Бесплатно', previewAccent: '#f59e0b', animated: true },
  { id: 'liquid-symbiote', name: 'Чёрный Симбиот', tag: 'Бесплатно', previewAccent: '#d4d4d8', animated: true },
  { id: 'astral-celestial', name: 'Небесные Символы', tag: 'Бесплатно', previewAccent: '#f4f4f5', animated: true },
  { id: 'white-roses-drift', name: 'Белые Розы', tag: 'Бесплатно', previewAccent: '#f1f5f9', animated: true },
  { id: 'archive-eyes', name: 'Взор Теней', tag: 'Бесплатно', previewAccent: '#a1a1aa', animated: true },
  { id: 'silver-serpent', name: 'Серебряный Дракон', tag: 'Бесплатно', previewAccent: '#d4d4d8', animated: true },
  { id: 'chrome-tribal', name: 'Жидкий Хром Y2K', tag: 'Бесплатно', previewAccent: '#f4f4f5', animated: true },
  { id: 'ember-veil', name: 'Пепельный Дым', tag: 'Бесплатно', previewAccent: '#fb7185', animated: true },

  // --- 10 New Static Archive / Monochrome / Angelic ---
  { id: 'angel-silk', name: 'Белый Шёлк и Жемчуг', tag: 'Бесплатно', previewAccent: '#ffffff' },
  { id: 'frost-halo-white', name: 'Хрустальный Иней', tag: 'Бесплатно', previewAccent: '#e0f2fe' },
  { id: 'noir-lace-doll', name: 'Кружевная Рама', tag: 'Бесплатно', previewAccent: '#e4e4e7' },
  { id: 'barbed-archive', name: 'Архивная Проволока', tag: 'Бесплатно', previewAccent: '#d4d4d8' },
  { id: 'cathedral-noir', name: 'Соборная Готика', tag: 'Бесплатно', previewAccent: '#a1a1aa' },
  { id: 'ivory-roses-frame', name: 'Античные Розы', tag: 'Бесплатно', previewAccent: '#d6ccb8' },
  { id: 'oxblood-velvet', name: 'Бордовый Бархат', tag: 'Бесплатно', previewAccent: '#be123c' },
  { id: 'silver-chains-card', name: 'Тяжёлые Цепи', tag: 'Бесплатно', previewAccent: '#cbd5e1' },
  { id: 'ink-calligraphy', name: 'Японская Тушь', tag: 'Бесплатно', previewAccent: '#f4f4f5' },
  { id: 'obsidian-crown', name: 'Обсидиановый Трон', tag: 'Бесплатно', previewAccent: '#a1a1aa' },

  // --- Original 8 ---
  { id: 'noir-gothic', name: 'Нуар-готика', tag: 'Бесплатно', previewAccent: '#e4e4e7' },
  { id: 'crystal-violet', name: 'Кристальный аметист', tag: 'Бесплатно', previewAccent: '#c084fc' },
  { id: 'cyber-cyan', name: 'Кибер-визор', tag: 'Бесплатно', previewAccent: '#22d3ee' },
  { id: 'royal-gold', name: 'Королевское золото', tag: 'Бесплатно', previewAccent: '#fbbf24' },
  { id: 'crimson-blade', name: 'Багровый клинок', tag: 'Бесплатно', previewAccent: '#f43f5e' },
  { id: 'sakura-bloom', name: 'Сакура', tag: 'Бесплатно', previewAccent: '#f472b6' },
  { id: 'frost-ice', name: 'Ледяная грань', tag: 'Бесплатно', previewAccent: '#38bdf8' },
  { id: 'emerald-tech', name: 'Изумрудный контур', tag: 'Бесплатно', previewAccent: '#34d399' }
];

type ParticleKind = 'angel' | 'ember' | 'petal' | 'stars' | null;

const AVATAR_PNG_MAP: Partial<
  Record<AvatarFrameId, { src: string; scaleClass?: string; animClass?: string; particles?: ParticleKind }>
> = {
  // Original 10
  'cat-noir': { src: avCatNoir, scaleClass: '-inset-[19%] w-[138%] h-[138%]' },
  'cat-sakura': { src: avCatSakura, scaleClass: '-inset-[19%] w-[138%] h-[138%]' },
  'crystal-crown': { src: avCrystalCrown, scaleClass: '-inset-[22%] w-[144%] h-[144%] -top-[28%]' },
  'butterflies-noir': { src: avButterfliesNoir, scaleClass: '-inset-[20%] w-[140%] h-[140%]' },
  'butterflies-violet': { src: avButterfliesViolet, scaleClass: '-inset-[20%] w-[140%] h-[140%]' },
  'crimson-horns': { src: avCrimsonHorns, scaleClass: '-inset-[21%] w-[142%] h-[142%]' },
  'cyber-neon': { src: avCyberNeon, scaleClass: '-inset-[19%] w-[138%] h-[138%]' },
  'royal-gold': { src: avRoyalGold, scaleClass: '-inset-[20%] w-[140%] h-[140%]' },
  'frost-shards': { src: avFrostShards, scaleClass: '-inset-[21%] w-[142%] h-[142%]' },
  'dark-thorns': { src: avDarkThorns, scaleClass: '-inset-[21%] w-[142%] h-[142%]' },

  // 10 New Animated
  'seraph-wings': { src: avSeraphWings, scaleClass: '-inset-[22%] w-[144%] h-[144%]', animClass: 'nf-anim-breathe', particles: 'angel' },
  'halo-radiance': { src: avHaloRadiance, scaleClass: '-inset-[22%] w-[144%] h-[144%]', animClass: 'nf-anim-halo', particles: 'angel' },
  'noir-feathers': { src: avNoirFeathers, scaleClass: '-inset-[22%] w-[144%] h-[144%]', animClass: 'nf-anim-breathe', particles: 'stars' },
  'lunar-eclipse': { src: avLunarEclipse, scaleClass: '-inset-[22%] w-[144%] h-[144%]', animClass: 'nf-anim-eclipse', particles: 'ember' },
  'ink-symbiote': { src: avInkSymbiote, scaleClass: '-inset-[22%] w-[144%] h-[144%]', animClass: 'nf-anim-sway' },
  'astral-orbit': { src: avAstralOrbit, scaleClass: '-inset-[22%] w-[144%] h-[144%]', animClass: 'nf-anim-orbit', particles: 'stars' },
  'porcelain-roses': { src: avPorcelainRoses, scaleClass: '-inset-[21%] w-[142%] h-[142%]', animClass: 'nf-anim-shimmer', particles: 'petal' },
  'void-gaze': { src: avVoidGaze, scaleClass: '-inset-[22%] w-[144%] h-[144%]', animClass: 'nf-anim-sway' },
  'chrome-sigil': { src: avChromeSigil, scaleClass: '-inset-[22%] w-[144%] h-[144%]', animClass: 'nf-anim-shimmer', particles: 'stars' },
  'ash-ember': { src: avAshEmber, scaleClass: '-inset-[21%] w-[142%] h-[142%]', animClass: 'nf-anim-eclipse', particles: 'ember' },

  // 10 New Static
  'ivory-cherub': { src: avIvoryCherub, scaleClass: '-inset-[21%] w-[142%] h-[142%]' },
  'barbed-chrome': { src: avBarbedChrome, scaleClass: '-inset-[20%] w-[140%] h-[140%]' },
  'silver-chains': { src: avSilverChains, scaleClass: '-inset-[21%] w-[142%] h-[142%]' },
  'cathedral-arch': { src: avCathedralArch, scaleClass: '-inset-[22%] w-[144%] h-[144%]' },
  'vintage-lace': { src: avVintageLace, scaleClass: '-inset-[21%] w-[142%] h-[142%]' },
  'ivory-lace': { src: avIvoryLace, scaleClass: '-inset-[21%] w-[142%] h-[142%]' },
  'oxblood-thorns': { src: avOxbloodThorns, scaleClass: '-inset-[21%] w-[142%] h-[142%]' },
  'bone-wreath': { src: avBoneWreath, scaleClass: '-inset-[21%] w-[142%] h-[142%]' },
  'sepia-laurel': { src: avSepiaLaurel, scaleClass: '-inset-[21%] w-[142%] h-[142%]' },
  'mercury-drip': { src: avMercuryDrip, scaleClass: '-inset-[21%] w-[142%] h-[142%]' },

  // 20 Ultra-Detailed Realistic Collection (normalized 512x512 RGBA with generous margins)
  'pastel-bows': { src: avPastelBows, scaleClass: '-inset-[22%] w-[144%] h-[144%]' },
  'bunny-pastel': { src: avBunnyPastel, scaleClass: '-inset-[24%] w-[148%] h-[148%] -top-[30%]' },
  'angel-pink': { src: avAngelPink, scaleClass: '-inset-[23%] w-[146%] h-[146%]', animClass: 'nf-anim-breathe', particles: 'petal' },
  'kitten-lace': { src: avKittenLace, scaleClass: '-inset-[23%] w-[146%] h-[146%] -top-[27%]' },
  'noir-butterflies-chain': { src: avNoirButterfliesChain, scaleClass: '-inset-[22%] w-[144%] h-[144%]', animClass: 'nf-anim-shimmer', particles: 'stars' },
  'archive-silver-wing': { src: avArchiveSilverWing, scaleClass: '-inset-[23%] w-[146%] h-[146%]', animClass: 'nf-anim-breathe', particles: 'angel' },
  'noir-ribbon-chrome': { src: avNoirRibbonChrome, scaleClass: '-inset-[22%] w-[144%] h-[144%]' },
  'manga-chain-spiral': { src: avMangaChainSpiral, scaleClass: '-inset-[21%] w-[142%] h-[142%]' },
  'obsidian-thorn-rose': { src: avObsidianThornRose, scaleClass: '-inset-[22%] w-[144%] h-[144%]' },
  'smoke-silver-filigree': { src: avSmokeSilverFiligree, scaleClass: '-inset-[21%] w-[142%] h-[142%]' },
  'graphite-chrome-shards': { src: avGraphiteChromeShards, scaleClass: '-inset-[21%] w-[142%] h-[142%]' },
  'crimson-velvet-bows': { src: avCrimsonVelvetBows, scaleClass: '-inset-[22%] w-[144%] h-[144%]' },
  'scarlet-thorn-crown': { src: avScarletThornCrown, scaleClass: '-inset-[21%] w-[142%] h-[142%]', animClass: 'nf-anim-shimmer', particles: 'ember' },
  'ruby-gothic-wings': { src: avRubyGothicWings, scaleClass: '-inset-[23%] w-[146%] h-[146%]', animClass: 'nf-anim-breathe', particles: 'ember' },
  'emerald-vine-crystal': { src: avEmeraldVineCrystal, scaleClass: '-inset-[22%] w-[144%] h-[144%]' },
  'jade-cyber-sigil': { src: avJadeCyberSigil, scaleClass: '-inset-[21%] w-[142%] h-[142%]', animClass: 'nf-anim-shimmer', particles: 'stars' },
  'sapphire-celestial': { src: avSapphireCelestial, scaleClass: '-inset-[21%] w-[142%] h-[142%]', animClass: 'nf-anim-halo', particles: 'stars' },
  'cyber-amethyst-shard': { src: avCyberAmethystShard, scaleClass: '-inset-[21%] w-[142%] h-[142%]', animClass: 'nf-anim-shimmer', particles: 'stars' },
  'inferno-flame-ring': { src: avInfernoFlameRing, scaleClass: '-inset-[24%] w-[148%] h-[148%]', animClass: 'nf-anim-eclipse', particles: 'ember' },
  'blue-hellfire-ring': { src: avBlueHellfireRing, scaleClass: '-inset-[24%] w-[148%] h-[148%]', animClass: 'nf-anim-eclipse', particles: 'stars' }
};

export interface ProfilePanelTheme {
  mode: 'default' | 'solid' | 'gradient' | 'glass';
  c1: string;
  c2: string;
  bloom: boolean;
  dim?: number;
}

export const DEFAULT_PROFILE_PANEL_THEME: ProfilePanelTheme = {
  mode: 'default',
  c1: '#121218',
  c2: '#1f1633',
  bloom: true,
  dim: 78
};

function hexToRgbaStr(hex: string, alpha: number): string {
  const clean = (hex || '').replace('#', '').trim();
  const a = Math.max(0, Math.min(1, alpha)).toFixed(2);
  if (!/^[0-9a-f]{6}$/i.test(clean)) return `rgba(16, 16, 20, ${a})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

export function getProfilePanelSurfaceBg(theme?: ProfilePanelTheme | null): string {
  const pt = theme || DEFAULT_PROFILE_PANEL_THEME;
  const fallbackDim = pt.mode === 'glass' ? 28 : 78;
  const alpha = Math.max(0, Math.min(95, Number(pt.dim ?? fallbackDim))) / 100;
  if (pt.mode === 'glass') {
    return hexToRgbaStr(pt.c1 || '#0c0c14', alpha);
  }
  if (pt.mode === 'solid') {
    return hexToRgbaStr(pt.c1, alpha);
  }
  if (pt.mode === 'gradient') {
    return `linear-gradient(135deg, ${hexToRgbaStr(pt.c1, alpha)} 0%, ${hexToRgbaStr(pt.c2, alpha)} 100%)`;
  }
  return `rgba(16, 16, 20, ${alpha.toFixed(2)})`;
}

export function getProfilePanelStyle(theme?: ProfilePanelTheme | null): React.CSSProperties {
  if (!theme) return {};
  const bg = getProfilePanelSurfaceBg(theme);
  if (theme.mode === 'glass') {
    return {
      background: bg,
      backdropFilter: 'blur(20px) saturate(140%)',
      WebkitBackdropFilter: 'blur(20px) saturate(140%)'
    };
  }
  return { background: bg };
}

function hexLuminance(hex: string): number {
  const clean = (hex || '').replace('#', '').trim();
  if (!/^[0-9a-f]{6}$/i.test(clean)) return 0;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

export function isProfilePanelLight(theme?: ProfilePanelTheme | null): boolean {
  if (!theme || theme.mode === 'default') return false;
  const dim = Number(theme.dim ?? (theme.mode === 'glass' ? 28 : 78));
  if (theme.mode === 'glass') return dim >= 58 && hexLuminance(theme.c1) > 0.58;
  if (dim < 45) return false;
  if (theme.mode === 'solid') return hexLuminance(theme.c1) > 0.55;
  return (hexLuminance(theme.c1) + hexLuminance(theme.c2)) * 0.5 > 0.55;
}

export interface ProfileCloudAppearance {
  bgDim?: number;
  bgBlur?: number;
  statsBloomMode?: 'profile' | 'track' | 'custom' | 'transparent';
  statsBloomColor?: string;
  glassOpacity?: number;
  topArtistName?: string | null;
  topArtistAvatarUrl?: string | null;
}

export function encodeProfileFrames(
  avatarFrame: AvatarFrameId,
  cardFrame: CardFrameId,
  nickGradient: NickGradientId = 'none',
  panelTheme?: ProfilePanelTheme,
  appearance?: ProfileCloudAppearance
): string {
  const pt = panelTheme || DEFAULT_PROFILE_PANEL_THEME;
  const dimVal = Math.max(0, Math.min(95, Math.round(Number(pt.dim ?? (pt.mode === 'glass' ? 28 : 78)))));
  const hasCustomPanel = pt.mode !== 'default' || pt.bloom === false || dimVal !== 78;
  const hasAppearance = Boolean(
    appearance &&
      (appearance.bgDim !== undefined ||
        appearance.bgBlur !== undefined ||
        appearance.statsBloomMode !== undefined ||
        appearance.statsBloomColor !== undefined ||
        appearance.glassOpacity !== undefined)
  );
  const hasTopArtist = Boolean(appearance?.topArtistName && appearance.topArtistName.trim());

  if (
    avatarFrame === 'none' &&
    cardFrame === 'none' &&
    nickGradient === 'none' &&
    !hasCustomPanel &&
    !hasAppearance &&
    !hasTopArtist
  ) {
    return '';
  }

  const segments: string[] = [avatarFrame, cardFrame, nickGradient];
  if (hasCustomPanel) {
    const c1 = /^#[0-9a-f]{6}$/i.test(pt.c1) ? pt.c1 : DEFAULT_PROFILE_PANEL_THEME.c1;
    const c2 = /^#[0-9a-f]{6}$/i.test(pt.c2) ? pt.c2 : DEFAULT_PROFILE_PANEL_THEME.c2;
    segments.push(`p:${pt.mode},${c1},${c2},${pt.bloom ? 1 : 0},${dimVal}`);
  }
  if (hasAppearance && appearance) {
    const bgDimPct = Math.max(0, Math.min(95, Math.round((appearance.bgDim ?? 0.45) * 100)));
    const bgBlurPx = Math.max(0, Math.min(32, Math.round(appearance.bgBlur ?? 6)));
    const mode =
      appearance.statsBloomMode === 'track' ||
      appearance.statsBloomMode === 'custom' ||
      appearance.statsBloomMode === 'transparent'
        ? appearance.statsBloomMode
        : 'profile';
    const col = /^#[0-9a-f]{6}$/i.test(appearance.statsBloomColor || '')
      ? (appearance.statsBloomColor as string)
      : '#8B5CF6';
    const glassPct = Math.max(4, Math.min(85, Math.round((appearance.glassOpacity ?? 0.16) * 100)));
    segments.push(`a:${bgDimPct},${bgBlurPx},${mode},${col},${glassPct}`);
  }
  if (hasTopArtist && appearance?.topArtistName) {
    const cleanName = encodeURIComponent(appearance.topArtistName.trim());
    const cleanAvatar = appearance.topArtistAvatarUrl
      ? encodeURIComponent(appearance.topArtistAvatarUrl.trim())
      : '';
    segments.push(`t:${cleanName}~${cleanAvatar}`);
  }
  return `frames:${segments.join('|')}`;
}

export function decodeProfileFrames(badge?: string | null): {
  avatarFrame: AvatarFrameId;
  cardFrame: CardFrameId;
  nickGradient: NickGradientId;
  panelTheme: ProfilePanelTheme;
  appearance: ProfileCloudAppearance;
  hasCloudAppearance: boolean;
} {
  if (!badge || !badge.startsWith('frames:')) {
    return {
      avatarFrame: 'none',
      cardFrame: 'none',
      nickGradient: 'none',
      panelTheme: { ...DEFAULT_PROFILE_PANEL_THEME },
      appearance: {},
      hasCloudAppearance: false
    };
  }
  const raw = badge.slice('frames:'.length);
  const segs = raw.split('|');
  const [af, cf, ng] = segs;
  const validAf =
    isCustomGradientFrame(af) || AVATAR_FRAMES.some((f) => f.id === af)
      ? (af as AvatarFrameId)
      : 'none';
  const validCf =
    isCustomGradientFrame(cf) || CARD_FRAMES.some((f) => f.id === cf)
      ? (cf as CardFrameId)
      : 'none';
  const validNg = isValidNickGradient(ng) ? (ng as NickGradientId) : 'none';

  let panelTheme: ProfilePanelTheme = { ...DEFAULT_PROFILE_PANEL_THEME };
  const appearance: ProfileCloudAppearance = {};
  let hasCloudAppearance = false;

  for (let i = 3; i < segs.length; i++) {
    const seg = segs[i];
    if (!seg) continue;
    if (seg.startsWith('p:')) {
      const parts = seg.slice(2).split(',');
      const mode =
        parts[0] === 'solid' || parts[0] === 'gradient' || parts[0] === 'glass' ? parts[0] : 'default';
      const c1 = /^#[0-9a-f]{6}$/i.test(parts[1] || '') ? parts[1] : DEFAULT_PROFILE_PANEL_THEME.c1;
      const c2 = /^#[0-9a-f]{6}$/i.test(parts[2] || '') ? parts[2] : DEFAULT_PROFILE_PANEL_THEME.c2;
      const bloom = parts[3] === '0' ? false : true;
      const parsedDim = parts[4] !== undefined ? Number(parts[4]) : NaN;
      const dim = Number.isFinite(parsedDim)
        ? Math.max(0, Math.min(95, Math.round(parsedDim)))
        : mode === 'glass'
          ? 28
          : 78;
      panelTheme = { mode, c1, c2, bloom, dim };
    } else if (seg.startsWith('a:')) {
      const parts = seg.slice(2).split(',');
      const dimPct = Number(parts[0]);
      const blurPx = Number(parts[1]);
      const sMode = parts[2];
      const sColor = parts[3];
      const glassPct = Number(parts[4]);
      if (Number.isFinite(dimPct)) appearance.bgDim = Math.max(0, Math.min(0.95, dimPct / 100));
      if (Number.isFinite(blurPx)) appearance.bgBlur = Math.max(0, Math.min(32, Math.round(blurPx)));
      if (sMode === 'profile' || sMode === 'track' || sMode === 'custom' || sMode === 'transparent') {
        appearance.statsBloomMode = sMode;
      }
      if (/^#[0-9a-f]{6}$/i.test(sColor || '')) appearance.statsBloomColor = sColor;
      if (Number.isFinite(glassPct)) appearance.glassOpacity = Math.max(0.04, Math.min(0.85, glassPct / 100));
      hasCloudAppearance = true;
    } else if (seg.startsWith('t:')) {
      const body = seg.slice(2);
      const tildeIdx = body.indexOf('~');
      const rawName = tildeIdx >= 0 ? body.slice(0, tildeIdx) : body;
      const rawAv = tildeIdx >= 0 ? body.slice(tildeIdx + 1) : '';
      try {
        const decodedName = decodeURIComponent(rawName).trim();
        if (decodedName) {
          appearance.topArtistName = decodedName;
          appearance.topArtistAvatarUrl = rawAv ? decodeURIComponent(rawAv).trim() || null : null;
        }
      } catch {
        // ignore malformed encoding
      }
    }
  }

  return {
    avatarFrame: validAf,
    cardFrame: validCf,
    nickGradient: validNg,
    panelTheme,
    appearance,
    hasCloudAppearance
  };
}

/**
 * Subtle, slow, GPU-friendly ambient particle accents for animated frames (6–12s seamless loops).
 */
const AmbientParticles: React.FC<{ kind?: ParticleKind; variant: 'avatar' | 'card' }> = ({ kind, variant }) => {
  if (!kind) return null;
  const spots =
    variant === 'avatar'
      ? [
          { left: '8%', top: '16%', delay: '0s', dur: '7.5s', size: 4 },
          { left: '86%', top: '20%', delay: '2.1s', dur: '8.5s', size: 3.5 },
          { left: '16%', top: '80%', delay: '3.6s', dur: '8s', size: 3 },
          { left: '82%', top: '76%', delay: '1.2s', dur: '9s', size: 4 },
          { left: '50%', top: '2%', delay: '4.4s', dur: '7s', size: 3.5 }
        ]
      : [
          { left: '12%', top: '-4%', delay: '0s', dur: '8.5s', size: 5 },
          { left: '34%', top: '-6%', delay: '2.4s', dur: '9.5s', size: 4 },
          { left: '52%', top: '-8%', delay: '1.1s', dur: '7.8s', size: 5.5 },
          { left: '72%', top: '-5%', delay: '3.8s', dur: '9s', size: 4 },
          { left: '88%', top: '4%', delay: '1.8s', dur: '8.2s', size: 4.5 },
          { left: '22%', top: '94%', delay: '4.2s', dur: '9.2s', size: 4 },
          { left: '78%', top: '96%', delay: '2.9s', dur: '8.8s', size: 4.5 }
        ];

  return (
    <div className="pointer-events-none select-none absolute -inset-2 z-30 overflow-visible" aria-hidden="true">
      {spots.map((s, idx) => {
        if (kind === 'petal') {
          return (
            <span
              key={idx}
              style={{
                left: s.left,
                top: s.top,
                width: s.size * 1.8,
                height: s.size * 1.1,
                animation: `norzi-petal-drift ${s.dur} ease-in-out ${s.delay} infinite`
              }}
              className="absolute rounded-full bg-gradient-to-br from-white via-slate-200 to-slate-400/70 shadow-[0_0_8px_rgba(255,255,255,0.65)]"
            />
          );
        }
        if (kind === 'ember') {
          return (
            <span
              key={idx}
              style={{
                left: s.left,
                top: s.top,
                width: s.size,
                height: s.size,
                animation: `norzi-mote-rise ${s.dur} ease-in-out ${s.delay} infinite`
              }}
              className="absolute rounded-full bg-amber-300 shadow-[0_0_10px_rgba(251,191,36,0.9)]"
            />
          );
        }
        if (kind === 'stars') {
          return (
            <span
              key={idx}
              style={{
                left: s.left,
                top: s.top,
                width: s.size + 1,
                height: s.size + 1,
                animation: `norzi-twinkle-slow ${s.dur} ease-in-out ${s.delay} infinite`
              }}
              className="absolute rounded-full bg-white shadow-[0_0_10px_rgba(255,255,255,0.9)]"
            />
          );
        }
        // 'angel' radiant rising white motes
        return (
          <span
            key={idx}
            style={{
              left: s.left,
              top: s.top,
              width: s.size + 1,
              height: s.size + 1,
              animation: `norzi-mote-rise ${s.dur} ease-in-out ${s.delay} infinite`
            }}
            className="absolute rounded-full bg-white shadow-[0_0_12px_rgba(255,255,255,0.95)]"
          />
        );
      })}
    </div>
  );
};

export function getAvatarFramePng(frameId?: AvatarFrameId | null): string | null {
  if (!frameId || frameId === 'none') return null;
  return AVATAR_PNG_MAP[frameId]?.src || null;
}

/**
 * High-detail static & slow-animated Avatar Frame overlay.
 */
export const AvatarFrameOverlay: React.FC<{ frameId?: AvatarFrameId | null }> = ({ frameId }) => {
  if (!frameId || frameId === 'none') return null;

  if (isCustomGradientFrame(frameId)) {
    const { c1, c2, animated, bloom } = parseCustomGradientFrame(frameId);
    const bloomPx = bloom === 2 ? 22 : bloom === 1 ? 12 : 0;
    const bloomOpacity = bloom === 2 ? 0.72 : bloom === 1 ? 0.45 : 0;
    return (
      <div
        className="pointer-events-none select-none absolute -inset-[4px] rounded-full z-20"
        aria-hidden="true"
      >
        {/* Outer Gradient Bloom */}
        {bloom > 0 && (
          <div
            style={{
              background: `conic-gradient(from 0deg, ${c1}, ${c2}, ${c1})`,
              filter: `blur(${bloomPx}px)`,
              opacity: bloomOpacity,
              animation: animated ? 'norzi-grad-spin 4.5s linear infinite' : undefined
            }}
            className="absolute inset-0 rounded-full"
          />
        )}
        {/* Crisp Hollow Gradient Ring */}
        <div
          style={{
            padding: '3.5px',
            background: `conic-gradient(from 0deg, ${c1}, ${c2}, ${c1})`,
            WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
            WebkitMaskComposite: 'xor',
            maskComposite: 'exclude',
            animation: animated ? 'norzi-grad-spin 4.5s linear infinite' : undefined
          }}
          className="absolute inset-0 rounded-full"
        />
      </div>
    );
  }

  const png = AVATAR_PNG_MAP[frameId];
  if (png) {
    return (
      <>
        <img
          src={png.src}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          style={!png.animClass ? { filter: 'drop-shadow(0 4px 10px rgba(0,0,0,0.55))' } : undefined}
          className={`pointer-events-none select-none absolute ${png.scaleClass || '-inset-[20%] w-[140%] h-[140%]'} object-contain z-20 max-w-none ${png.animClass || ''}`}
          aria-hidden="true"
        />
        <AmbientParticles kind={png.particles} variant="avatar" />
      </>
    );
  }

  // Richly shaded painterly Polar Fox fur frame
  if (frameId === 'polar-fox') {
    return (
      <svg
        viewBox="0 0 160 160"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="pointer-events-none select-none absolute -inset-[20%] w-[140%] h-[140%] z-20"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="pfFurRing" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="45%" stopColor="#d4d8e0" />
            <stop offset="80%" stopColor="#7a808d" />
            <stop offset="100%" stopColor="#32363f" />
          </linearGradient>
          <linearGradient id="pfEarOuter" x1="0" y1="0" x2="0.4" y2="1">
            <stop offset="0%" stopColor="#f8fafc" />
            <stop offset="50%" stopColor="#cbd5e1" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>
          <radialGradient id="pfEarInner" cx="50%" cy="60%" r="55%">
            <stop offset="0%" stopColor="#18181b" />
            <stop offset="65%" stopColor="#3f3f46" />
            <stop offset="100%" stopColor="#a1a1aa" />
          </radialGradient>
          <linearGradient id="pfTail" x1="0.1" y1="0" x2="0.95" y2="1">
            <stop offset="0%" stopColor="#f1f5f9" />
            <stop offset="38%" stopColor="#94a3b8" />
            <stop offset="72%" stopColor="#475569" />
            <stop offset="100%" stopColor="#111318" />
          </linearGradient>
          <filter id="pfShadow" x="-15%" y="-15%" width="130%" height="130%">
            <feDropShadow dx="0" dy="3" stdDeviation="3.5" floodColor="#000000" floodOpacity="0.65" />
          </filter>
        </defs>

        <g filter="url(#pfShadow)">
          <path
            d="M27 58 C18 42 18 18 22 10 C34 14 50 22 61 32 C46 37 35 46 27 58 Z"
            fill="url(#pfEarOuter)"
            stroke="#1e293b"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M31 49 C26 38 26 24 28 19 C36 22 46 28 53 34 C43 37 36 42 31 49 Z" fill="url(#pfEarInner)" />
          <path d="M29 44 C33 41 37 39 40 41 C36 45 33 48 30 51 Z" fill="#f8fafc" fillOpacity="0.88" />
          <path
            d="M133 58 C142 42 142 18 138 10 C126 14 110 22 99 32 C114 37 125 46 133 58 Z"
            fill="url(#pfEarOuter)"
            stroke="#1e293b"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M129 49 C134 38 134 24 132 19 C124 22 114 28 107 34 C117 37 124 42 129 49 Z" fill="url(#pfEarInner)" />
          <path d="M131 44 C127 41 123 39 120 41 C124 45 127 48 130 51 Z" fill="#f8fafc" fillOpacity="0.88" />
          <path d="M70 22 C74 14 82 14 88 21 C83 20 79 21 76 24 Z" fill="#f8fafc" />
          <path d="M64 25 C69 17 76 16 82 22 C76 22 71 24 68 27 Z" fill="#e2e8f0" />
          <path
            d="M27 56 C18 68 15 76 11 82 C17 85 20 92 22 100 C26 110 31 118 37 123 C28 108 26 88 29 70 Z"
            fill="url(#pfEarOuter)"
            stroke="#1e293b"
            strokeWidth="1.2"
          />
          <path
            d="M133 56 C142 68 145 76 149 82 C143 85 140 92 138 100 C134 110 129 118 123 123 C132 108 134 88 131 70 Z"
            fill="url(#pfEarOuter)"
            stroke="#1e293b"
            strokeWidth="1.2"
          />
          <circle cx="80" cy="80" r="56" stroke="url(#pfFurRing)" strokeWidth="7.5" />
          <circle cx="80" cy="80" r="52.5" stroke="#0f172a" strokeWidth="1.4" strokeOpacity="0.65" />
          <path
            d="M28 116 C22 128 34 145 64 147 C96 149 124 142 137 132 C122 128 104 118 82 120 C62 122 44 126 33 114 Z"
            fill="url(#pfTail)"
            stroke="#1e293b"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M36 122 C52 128 74 124 94 122 C108 121 119 125 127 129 C112 127 94 126 76 129 C58 131 44 129 36 122 Z"
            fill="#ffffff"
            fillOpacity="0.45"
          />
        </g>
      </svg>
    );
  }

  return null;
};

/**
 * Rich sculpted & textured Profile Card Frame overlay (20 new textured RGBA PNGs + 8 original 3D sculpted frames).
 */
export const ProfileCardFrameOverlay: React.FC<{ frameId?: CardFrameId | null; compact?: boolean }> = ({
  frameId
}) => {
  if (!frameId || frameId === 'none') return null;

  // 20 Native-Resolution Zero-Stretch Profile Card Frames (10 with true live loop animations + 10 static)
  if (isCustomGradientFrame(frameId)) {
    const { c1, c2, animated, bloom } = parseCustomGradientFrame(frameId);
    const bloomShadow =
      bloom === 2
        ? `0 0 38px ${c1}55, 0 0 54px ${c2}44, inset 0 0 30px ${c1}26`
        : bloom === 1
          ? `0 0 22px ${c1}38, 0 0 32px ${c2}2a, inset 0 0 18px ${c1}18`
          : 'none';
    return (
      <div
        className="pointer-events-none select-none absolute inset-0 rounded-[inherit] z-20"
        style={{ boxShadow: bloomShadow }}
        aria-hidden="true"
      >
        <div
          style={{
            padding: '2.5px',
            background: `linear-gradient(125deg, ${c1}, ${c2}, ${c1})`,
            backgroundSize: animated ? '260% 260%' : '100% 100%',
            WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
            WebkitMaskComposite: 'xor',
            maskComposite: 'exclude',
            animation: animated ? 'norzi-grad-flow 4.8s ease infinite' : undefined
          }}
          className="absolute inset-0 rounded-[inherit]"
        />
      </div>
    );
  }

  if (CANVAS_CARD_FRAME_IDS.has(frameId)) {
    return <CardFrameCanvas frameId={frameId} />;
  }

  // Original 8 sculpted 3D SVG card frames
  const palettes: Record<
    'noir-gothic' | 'crystal-violet' | 'cyber-cyan' | 'royal-gold' | 'crimson-blade' | 'sakura-bloom' | 'frost-ice' | 'emerald-tech',
    {
      hi: string;
      mid: string;
      dark: string;
      ink: string;
      accent: string;
      glow: string;
      style: 'gothic' | 'crystal' | 'cyber' | 'royal' | 'blade' | 'sakura' | 'frost' | 'emerald';
    }
  > = {
    'noir-gothic': { hi: '#f4f4f5', mid: '#a1a1aa', dark: '#27272a', ink: '#09090b', accent: '#ffffff', glow: 'rgba(255,255,255,0.22)', style: 'gothic' },
    'crystal-violet': { hi: '#f3e8ff', mid: '#c084fc', dark: '#4c1d95', ink: '#1e1033', accent: '#e879f9', glow: 'rgba(192,132,252,0.36)', style: 'crystal' },
    'cyber-cyan': { hi: '#cffafe', mid: '#22d3ee', dark: '#164e63', ink: '#081b24', accent: '#38bdf8', glow: 'rgba(34,211,238,0.36)', style: 'cyber' },
    'royal-gold': { hi: '#fef3c7', mid: '#f59e0b', dark: '#78350f', ink: '#291204', accent: '#fde68a', glow: 'rgba(251,191,36,0.34)', style: 'royal' },
    'crimson-blade': { hi: '#ffe4e6', mid: '#f43f5e', dark: '#881337', ink: '#1f050d', accent: '#fb7185', glow: 'rgba(244,63,94,0.36)', style: 'blade' },
    'sakura-bloom': { hi: '#fce7f3', mid: '#f472b6', dark: '#831843', ink: '#2b0719', accent: '#fbcfe8', glow: 'rgba(244,114,182,0.36)', style: 'sakura' },
    'frost-ice': { hi: '#f0f9ff', mid: '#38bdf8', dark: '#0c4a6e', ink: '#061f30', accent: '#bae6fd', glow: 'rgba(56,189,248,0.38)', style: 'frost' },
    'emerald-tech': { hi: '#d1fae5', mid: '#34d399', dark: '#065f46', ink: '#022219', accent: '#6ee7b7', glow: 'rgba(52,211,153,0.34)', style: 'emerald' }
  };

  const p = palettes[frameId as keyof typeof palettes];
  if (!p) return null;
  const uid = `cf_${frameId}`;

  const CornerSculpt = ({ pos }: { pos: 'tl' | 'tr' | 'bl' | 'br' }) => {
    const flip =
      pos === 'tl' ? '' : pos === 'tr' ? 'scale-x-[-1]' : pos === 'bl' ? 'scale-y-[-1]' : 'scale-x-[-1] scale-y-[-1]';
    const place =
      pos === 'tl'
        ? '-top-2.5 -left-2.5'
        : pos === 'tr'
          ? '-top-2.5 -right-2.5'
          : pos === 'bl'
            ? '-bottom-2.5 -left-2.5'
            : '-bottom-2.5 -right-2.5';

    return (
      <svg
        viewBox="0 0 110 110"
        fill="none"
        className={`pointer-events-none select-none absolute ${place} w-20 h-20 sm:w-24 sm:h-24 ${flip} z-30`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`${uid}_${pos}_g1`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={p.hi} />
            <stop offset="45%" stopColor={p.mid} />
            <stop offset="100%" stopColor={p.dark} />
          </linearGradient>
          <linearGradient id={`${uid}_${pos}_g2`} x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={p.hi} />
            <stop offset="60%" stopColor={p.dark} />
            <stop offset="100%" stopColor={p.ink} />
          </linearGradient>
          <filter id={`${uid}_${pos}_sh`} x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#000000" floodOpacity="0.75" />
          </filter>
        </defs>
        <g filter={`url(#${uid}_${pos}_sh)`}>
          {p.style === 'gothic' && (
            <>
              <path d="M12 96 C6 72 4 44 10 22 C14 10 22 6 38 6 C60 6 82 10 102 18 C82 22 62 20 42 22 C28 24 22 30 20 44 C18 62 22 80 12 96 Z" fill={`url(#${uid}_${pos}_g1)`} stroke={p.ink} strokeWidth="2.4" strokeLinejoin="round" />
              <path d="M28 18 L42 36 L22 28 Z M16 42 L34 52 L14 54 Z M48 12 L62 28 L56 10 Z" fill={p.ink} stroke={p.hi} strokeWidth="1.2" />
              <path d="M14 78 C11 58 11 36 16 22 C20 14 28 11 44 11 C62 11 76 14 88 17" stroke={p.hi} strokeWidth="1.6" strokeLinecap="round" strokeOpacity="0.85" />
            </>
          )}
          {(p.style === 'crystal' || p.style === 'frost') && (
            <>
              <polygon points="10,92 6,28 28,6 94,12 72,22 34,20 20,34 22,72" fill={`url(#${uid}_${pos}_g2)`} stroke={p.ink} strokeWidth="2.2" strokeLinejoin="round" />
              <polygon points="6,28 28,6 38,24 24,38" fill={`url(#${uid}_${pos}_g1)`} stroke={p.hi} strokeWidth="1.4" />
              <polygon points="18,18 28,6 34,20 22,22" fill={p.hi} fillOpacity="0.7" />
              <polygon points="44,6 64,2 56,18 40,16" fill={`url(#${uid}_${pos}_g1)`} stroke={p.ink} strokeWidth="1.5" />
              <polygon points="6,44 2,66 18,58 16,40" fill={`url(#${uid}_${pos}_g1)`} stroke={p.ink} strokeWidth="1.5" />
            </>
          )}
          {(p.style === 'cyber' || p.style === 'emerald') && (
            <>
              <path d="M8 94 L8 30 L30 8 L96 8 L88 22 L38 22 L22 38 L22 86 Z" fill={`url(#${uid}_${pos}_g2)`} stroke={p.ink} strokeWidth="2.4" strokeLinejoin="round" />
              <path d="M13 84 L13 33 L33 13 L84 13" stroke={p.hi} strokeWidth="2" strokeLinecap="round" />
              <path d="M26 30 L34 22 L66 22 M22 64 L22 36 L30 28" stroke={p.accent} strokeWidth="3" strokeLinecap="round" />
              <circle cx="15" cy="15" r="3" fill={p.hi} stroke={p.ink} strokeWidth="1.2" />
            </>
          )}
          {p.style === 'royal' && (
            <>
              <path d="M10 92 C6 64 6 34 18 18 C34 6 64 6 94 10 C78 20 56 18 38 24 C24 28 22 44 20 62 C18 76 16 86 10 92 Z" fill={`url(#${uid}_${pos}_g1)`} stroke={p.ink} strokeWidth="2.2" />
              <path d="M22 22 C36 22 44 30 40 38 C36 44 26 40 28 32" stroke={p.hi} strokeWidth="2.6" strokeLinecap="round" />
              <circle cx="20" cy="20" r="6" fill={`url(#${uid}_${pos}_g1)`} stroke={p.hi} strokeWidth="1.5" />
            </>
          )}
          {p.style === 'blade' && (
            <>
              <path d="M6 98 L10 24 L24 10 L98 6 L72 22 L32 22 L22 32 L22 74 Z" fill={`url(#${uid}_${pos}_g2)`} stroke={p.ink} strokeWidth="2.4" strokeLinejoin="round" />
              <polygon points="4,4 36,12 22,22 12,36" fill={`url(#${uid}_${pos}_g1)`} stroke={p.hi} strokeWidth="1.4" />
              <path d="M18 18 L52 14 M18 18 L14 52" stroke={p.hi} strokeWidth="1.8" strokeLinecap="round" />
            </>
          )}
          {p.style === 'sakura' && (
            <>
              <path d="M10 90 C8 60 12 32 24 20 C38 8 66 8 92 14 C72 20 48 20 34 30 C22 40 20 64 10 90 Z" fill={`url(#${uid}_${pos}_g2)`} stroke={p.ink} strokeWidth="2" />
              <g transform="translate(26, 26)">
                {[0, 72, 144, 216, 288].map((deg) => (
                  <ellipse key={deg} cx="0" cy="-9" rx="5.5" ry="8.5" transform={`rotate(${deg})`} fill={`url(#${uid}_${pos}_g1)`} stroke={p.ink} strokeWidth="1.1" />
                ))}
                <circle cx="0" cy="0" r="3.5" fill={p.hi} stroke={p.dark} strokeWidth="1.2" />
              </g>
            </>
          )}
        </g>
      </svg>
    );
  };

  return (
    <div className="pointer-events-none select-none absolute inset-0 rounded-[inherit] z-20">
      <div
        style={{ boxShadow: `inset 0 0 0 2px ${p.mid}78, inset 0 0 36px ${p.glow}, 0 0 26px ${p.glow}` }}
        className="absolute inset-0 rounded-[inherit]"
      />
      <svg viewBox="0 0 240 44" fill="none" className="pointer-events-none select-none absolute -top-4 left-1/2 -translate-x-1/2 w-48 sm:w-56 h-9 z-30" aria-hidden="true">
        <defs>
          <linearGradient id={`${uid}_top`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={p.hi} />
            <stop offset="50%" stopColor={p.mid} />
            <stop offset="100%" stopColor={p.dark} />
          </linearGradient>
          <filter id={`${uid}_top_sh`} x="-15%" y="-25%" width="130%" height="160%">
            <feDropShadow dx="0" dy="3" stdDeviation="2.5" floodColor="#000000" floodOpacity="0.78" />
          </filter>
        </defs>
        <g filter={`url(#${uid}_top_sh)`}>
          <path d="M16 24 C46 12 78 10 102 18 L120 6 L138 18 C162 10 194 12 224 24 C192 24 166 26 142 30 L120 38 L98 30 C74 26 48 24 16 24 Z" fill={`url(#${uid}_top)`} stroke={p.ink} strokeWidth="2.2" strokeLinejoin="round" />
          <polygon points="120,8 134,21 120,34 106,21" fill={p.dark} stroke={p.hi} strokeWidth="1.8" />
          <polygon points="120,12 128,21 120,29 112,21" fill={p.hi} fillOpacity="0.88" />
        </g>
      </svg>
      <CornerSculpt pos="tl" />
      <CornerSculpt pos="tr" />
      <CornerSculpt pos="bl" />
      <CornerSculpt pos="br" />
    </div>
  );
};
