import React from 'react';
import { motion } from 'framer-motion';
import { Disc3, Headphones, Keyboard, Play, RefreshCw, Shield, Sliders, User } from 'lucide-react';
import { usePlayerStore } from '../store/usePlayerStore';
import { TiltCard3D } from './TiltCard3D';

function bloomRgba(color: string | null | undefined, alpha: number): string {
  const a = Math.max(0, Math.min(1, alpha));
  if (!color) return `rgba(148, 163, 255, ${a})`;
  const rgb = color.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgb) return `rgba(${rgb[1]}, ${rgb[2]}, ${rgb[3]}, ${a})`;
  const hex = color.replace('#', '').trim();
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }
  return `rgba(148, 163, 255, ${a})`;
}

interface SettingsLivePreviewProps {
  tab: string;
  subTab: string;
}

export const SettingsLivePreview: React.FC<SettingsLivePreviewProps> = ({ tab, subTab }) => {
  const { settings, crossfadeSec, normalizeEnabled, currentTrack, coverBloomColor, user, sidebarEditMode } = usePlayerStore();
  const bloom = coverBloomColor || 'rgb(148, 163, 255)';

  return (
    <TiltCard3D
      maxTilt={5}
      lift={3}
      glowColor={bloomRgba(bloom, 0.16)}
      borderGlowColor={bloomRgba(bloom, 0.58)}
      style={{
        boxShadow: `0 18px 48px rgba(0,0,0,0.48), 0 0 42px ${bloomRgba(bloom, 0.14)}`
      }}
      className="relative rounded-[24px] mono-surface px-4 py-3.5 overflow-hidden border border-white/[0.10]"
    >
      {/* Ambient bloom wash inside preview card */}
      <div
        aria-hidden="true"
        style={{
          background: `radial-gradient(ellipse 65% 95% at 88% 50%, ${bloomRgba(bloom, 0.28)} 0%, transparent 72%)`,
          transition: 'background 0.7s ease'
        }}
        className="pointer-events-none absolute inset-0 z-0"
      />

      <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
        {/* Left: Contextual Title & Current Live Parameters */}
        <div className="min-w-0 flex-1 space-y-1">
          <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-zinc-400">
            Живое 3D-превью · {tab === 'appearance' ? `Вид / ${subTab}` : tab}
          </div>

          {tab === 'appearance' && subTab === 'general' && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-200">
              <span className="px-2 py-0.5 rounded-lg bg-white/[0.08] border border-white/[0.10] font-semibold">
                Сайдбар: {settings.sidebarStyle || 'classic'}
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-white/[0.06] text-zinc-300">
                Шрифт: {settings.fontFamily || 'montserrat'}
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-white/[0.06] text-zinc-300">
                Масштаб: {Math.round((settings.uiScale || 1) * 100)}%
              </span>
              {sidebarEditMode && (
                <span className="px-2 py-0.5 rounded-lg bg-white text-black font-bold animate-pulse">
                  Режим перетаскивания iOS
                </span>
              )}
            </div>
          )}

          {tab === 'appearance' && subTab === 'themes' && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-200">
              <span className="px-2 py-0.5 rounded-lg bg-white/[0.08] border border-white/[0.10] font-semibold">
                Тема: {settings.theme}
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-white/[0.06] text-zinc-300">
                Паттерн: {settings.bgPattern || 'cosmos'}
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-white/[0.06] text-zinc-300">
                Блум: {settings.bloom}
              </span>
            </div>
          )}

          {tab === 'appearance' && subTab === 'miniplayer' && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-200">
              <span className="px-2 py-0.5 rounded-lg bg-white/[0.08] border border-white/[0.10] font-semibold">
                Стиль: {settings.miniPlayerStyle}
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-white/[0.06] text-zinc-300">
                Ползунок: {settings.progressStyle}
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-white/[0.06] text-zinc-300">
                Обложка: {settings.coverShape === 'vinyl' ? 'Винил' : 'Скруглённая'}
              </span>
            </div>
          )}

          {tab === 'appearance' && subTab === 'wave' && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-200">
              <span className="px-2 py-0.5 rounded-lg bg-white/[0.08] border border-white/[0.10] font-semibold">
                Кинетика: {settings.waveKineticStyle || 'nebula'}
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-white/[0.06] text-zinc-300">
                Бит: {Math.round((settings.waveBeatIntensity ?? 1.2) * 100)}%
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-white/[0.06] text-zinc-300">
                Блум: {Math.round((settings.waveBloomIntensity ?? 1.1) * 100)}%
              </span>
            </div>
          )}

          {tab === 'appearance' && subTab === 'fullscreen' && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-200">
              <span className="px-2 py-0.5 rounded-lg bg-white/[0.08] border border-white/[0.10] font-semibold">
                Макет: {settings.fullscreenLayout}
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-white/[0.06] text-zinc-300">
                Визуализатор: {settings.fullscreenViz}
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-white/[0.06] text-zinc-300">
                3D Космос: {settings.fullscreenSpace3d !== false ? 'Вкл' : 'Выкл'}
              </span>
            </div>
          )}

          {tab !== 'appearance' && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-200">
              {tab === 'audio' && (
                <>
                  <span className="px-2 py-0.5 rounded-lg bg-white/[0.08] font-semibold">
                    Кроссфейд: {crossfadeSec}с
                  </span>
                  <span className="px-2 py-0.5 rounded-lg bg-white/[0.06] text-zinc-300">
                    Нормализация: {normalizeEnabled ? 'Вкл' : 'Выкл'}
                  </span>
                </>
              )}
              {tab === 'system' && (
                <>
                  <span className="px-2 py-0.5 rounded-lg bg-white/[0.08] font-semibold">
                    Игровой режим: {settings.gameMode ? 'Вкл' : 'Выкл'}
                  </span>
                  <span className="px-2 py-0.5 rounded-lg bg-white/[0.06] text-zinc-300">
                    Оффлайн-кэш: {settings.autoCacheOnExit ? 'Вкл' : 'Выкл'}
                  </span>
                </>
              )}
              {tab === 'account' && (
                <span className="px-2 py-0.5 rounded-lg bg-white/[0.08] font-semibold">
                  {user ? `${user.displayName} (@${user.username})` : 'Гостевой режим'}
                </span>
              )}
              {tab === 'hotkeys' && (
                <span className="px-2 py-0.5 rounded-lg bg-white/[0.08] font-semibold">
                  Глобальные и локальные горячие клавиши
                </span>
              )}
              {tab === 'updates' && (
                <span className="px-2 py-0.5 rounded-lg bg-white/[0.08] font-semibold">
                  Автообновление Norzify Cloud
                </span>
              )}
            </div>
          )}
        </div>

        {/* Right: Crisp Live Mini Visual Widget Preview */}
        <div className="shrink-0">
          {tab === 'appearance' && (subTab === 'general' || subTab === 'themes') && (
            <div className="w-44 h-16 rounded-xl bg-black/55 border border-white/[0.12] p-1.5 flex gap-1.5 overflow-hidden relative">
              {/* Mini Sidebar Preview */}
              <div
                style={{
                  opacity:
                    settings.sidebarStyle === 'zen-rail'
                      ? settings.zenRailOpacity ?? 0.92
                      : settings.sidebarOpacity ?? 0.85,
                  boxShadow:
                    settings.sidebarStyle === 'zen-rail'
                      ? `0 0 12px ${bloomRgba(bloom, (settings.zenRailBloom ?? 0.65) * 0.6)}`
                      : undefined
                }}
                className={`h-full flex flex-col items-center justify-between py-1 shrink-0 transition-all ${
                  settings.sidebarStyle === 'zen-rail'
                    ? 'w-4 rounded-full bg-white/15 border border-white/20'
                    : settings.sidebarStyle === 'floating'
                      ? 'w-9 rounded-lg bg-white/10 border border-white/15'
                      : settings.sidebarStyle === 'neon-rail'
                        ? 'w-9 rounded-md bg-white/[0.08] border-r-2 border-white'
                        : 'w-9 rounded-md bg-white/[0.08] border border-white/10'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-white" />
                <span className="w-2.5 h-1 rounded-full bg-white/40" />
                <span className="w-2.5 h-1 rounded-full bg-white/40" />
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
              </div>
              {/* Mini Content Area */}
              <div className="flex-1 rounded-lg bg-white/[0.04] border border-white/[0.07] p-1.5 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="w-12 h-1.5 rounded-full bg-white/75" />
                  <span
                    style={{ background: bloom }}
                    className="w-2.5 h-2.5 rounded-full opacity-80 blur-[1px]"
                  />
                </div>
                <div className="grid grid-cols-3 gap-1">
                  <span className="h-5 rounded bg-white/[0.09]" />
                  <span className="h-5 rounded bg-white/[0.07]" />
                  <span className="h-5 rounded bg-white/[0.05]" />
                </div>
              </div>
            </div>
          )}

          {tab === 'appearance' && subTab === 'miniplayer' && (
            <div
              style={{
                borderColor: settings.miniPlayerGlowBorder ? bloomRgba(bloom, 0.55) : 'rgba(255,255,255,0.12)',
                boxShadow: settings.miniPlayerGlowBorder ? `0 0 18px ${bloomRgba(bloom, 0.30)}` : undefined
              }}
              className={`w-52 h-14 px-2.5 flex items-center gap-2.5 border bg-black/60 backdrop-blur-xl transition-all ${
                settings.miniPlayerStyle === 'floating'
                  ? 'rounded-2xl'
                  : settings.miniPlayerStyle === 'compact'
                    ? 'rounded-xl h-11'
                    : 'rounded-lg'
              }`}
            >
              {settings.miniPlayerShowCover && (
                <div
                  className={`w-8 h-8 shrink-0 overflow-hidden bg-zinc-800 border border-white/15 flex items-center justify-center ${
                    settings.coverShape === 'vinyl' ? 'rounded-full animate-spin' : 'rounded-lg'
                  }`}
                  style={{ animationDuration: '8s' }}
                >
                  {currentTrack?.coverUrl ? (
                    <img src={currentTrack.coverUrl} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <Disc3 className="w-4 h-4 text-zinc-400" />
                  )}
                </div>
              )}
              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="text-[10px] font-semibold text-white truncate">
                  {currentTrack?.title || 'Norzify Preview'}
                </div>
                <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    style={{
                      width: '62%',
                      background: settings.progressStyle === 'capsule-fill' ? bloom : '#ffffff',
                      boxShadow: settings.progressStyle === 'glow' ? `0 0 10px ${bloom}` : undefined
                    }}
                    className="h-full rounded-full"
                  />
                </div>
              </div>
              <div className="w-6 h-6 rounded-full bg-white text-black flex items-center justify-center shrink-0">
                <Play className="w-3 h-3 fill-current ml-0.5" />
              </div>
            </div>
          )}

          {tab === 'appearance' && (subTab === 'wave' || subTab === 'fullscreen') && (
            <div className="w-36 h-16 rounded-xl bg-[#05050a] border border-white/[0.12] flex items-center justify-center relative overflow-hidden">
              <motion.div
                animate={{ scale: [0.92, 1.12, 0.92] }}
                transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
                style={{
                  background: `radial-gradient(circle, ${bloomRgba(bloom, 0.75)} 0%, transparent 72%)`
                }}
                className="w-12 h-12 rounded-full blur-[6px]"
              />
              <div
                style={{ borderColor: bloomRgba(bloom, 0.55) }}
                className="absolute w-11 h-11 rounded-full border"
              />
              <Play className="w-3.5 h-3.5 text-white fill-current relative z-10 ml-0.5" />
            </div>
          )}

          {tab !== 'appearance' && (
            <div className="w-12 h-12 rounded-2xl bg-white/[0.08] border border-white/[0.12] flex items-center justify-center text-white">
              {tab === 'audio' && <Headphones className="w-5 h-5" />}
              {tab === 'system' && <Shield className="w-5 h-5" />}
              {tab === 'account' && <User className="w-5 h-5" />}
              {tab === 'hotkeys' && <Keyboard className="w-5 h-5" />}
              {tab === 'updates' && <RefreshCw className="w-5 h-5" />}
              {!['audio', 'system', 'account', 'hotkeys', 'updates'].includes(tab) && <Sliders className="w-5 h-5" />}
            </div>
          )}
        </div>
      </div>
    </TiltCard3D>
  );
};
