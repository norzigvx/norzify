import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  Home,
  Compass,
  Library,
  HardDriveDownload,
  BarChart3,
  Users,
  Settings,
  Radio,
  Palette,
  Moon,
  Gauge,
  Music2,
  SlidersHorizontal,
  Info,
  Sparkles
} from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import { ThemeId } from '../../types';

interface CommandItem {
  id: string;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  run: () => void;
}

export const CommandPaletteModal: React.FC = () => {
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    setActiveView,
    setSettingsTab,
    playlists,
    startWave,
    updateSettings,
    setPlaybackSpeed,
    setSleepTimer,
    setEqModalOpen
  } = usePlayerStore();

  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (commandPaletteOpen) {
      setQuery('');
      setSelectedIdx(0);
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [commandPaletteOpen]);

  const commands = useMemo<CommandItem[]>(() => {
    const close = () => setCommandPaletteOpen(false);
    const items: CommandItem[] = [
      { id: 'nav-home', title: 'Главная', subtitle: 'Перейти на главную и Мою волну', icon: <Home className="w-4 h-4" />, run: () => { setActiveView('home'); close(); } },
      { id: 'nav-discover', title: 'Обзор и Чарты', subtitle: 'Жанровые подборки и настроения', icon: <Compass className="w-4 h-4" />, run: () => { setActiveView('discover'); close(); } },
      { id: 'nav-search', title: 'Поиск треков', subtitle: 'SoundCloud, YouTube и локальные', icon: <Search className="w-4 h-4" />, run: () => { setActiveView('search'); close(); } },
      { id: 'nav-library', title: 'Медиатека', subtitle: 'Локальные папки и файлы', icon: <Library className="w-4 h-4" />, run: () => { setActiveView('library'); close(); } },
      { id: 'nav-offline', title: 'Оффлайн Музыка', subtitle: 'Скачанные треки без интернета', icon: <HardDriveDownload className="w-4 h-4" />, run: () => { setActiveView('offline'); close(); } },
      { id: 'nav-stats', title: 'Статистика', subtitle: 'Часы прослушивания и топ артистов', icon: <BarChart3 className="w-4 h-4" />, run: () => { setActiveView('stats'); close(); } },
      { id: 'nav-friends', title: 'Друзья и Комнаты', subtitle: 'Профили друзей и «Слушать вместе»', icon: <Users className="w-4 h-4" />, run: () => { setActiveView('friends'); close(); } },
      { id: 'nav-settings', title: 'Настройки и Студия дизайна', subtitle: 'Темы, блюр, скругления, хоткеи', icon: <Settings className="w-4 h-4" />, run: () => { setSettingsTab('appearance'); setActiveView('settings'); close(); } },
      { id: 'nav-about', title: 'О программе (Norzify v1.3)', subtitle: 'Версия и список изменений', icon: <Info className="w-4 h-4" />, run: () => { setSettingsTab('about'); setActiveView('settings'); close(); } },
      { id: 'act-wave', title: 'Запустить Мою волну', subtitle: 'Бесконечный поток под ваш вкус', icon: <Radio className="w-4 h-4" />, run: () => { startWave(); close(); } },
      { id: 'act-eq', title: 'Эквалайзер (10 полос)', subtitle: 'Пресеты баса, вокала и Crossfade', icon: <SlidersHorizontal className="w-4 h-4" />, run: () => { setEqModalOpen(true); close(); } },
      { id: 'fx-slowed', title: 'Эффект: Slowed (0.8x)', subtitle: 'Замедленное атмосферное звучание', icon: <Gauge className="w-4 h-4" />, run: () => { setPlaybackSpeed(0.8, false); close(); } },
      { id: 'fx-nightcore', title: 'Эффект: Nightcore (1.25x)', subtitle: 'Ускорение с повышением тона', icon: <Gauge className="w-4 h-4" />, run: () => { setPlaybackSpeed(1.25, false); close(); } },
      { id: 'fx-normal', title: 'Эффект: Обычная скорость (1.0x)', subtitle: 'Сбросить скорость и pitch', icon: <Gauge className="w-4 h-4" />, run: () => { setPlaybackSpeed(1.0, true); close(); } },
      { id: 'sleep-30', title: 'Таймер сна: 30 минут', subtitle: 'Автопауза через 30 минут', icon: <Moon className="w-4 h-4" />, run: () => { setSleepTimer(30); close(); } },
      { id: 'sleep-end', title: 'Таймер сна: В конце трека', subtitle: 'Остановить после текущего трека', icon: <Moon className="w-4 h-4" />, run: () => { setSleepTimer('track-end'); close(); } },
      { id: 'sleep-off', title: 'Отключить таймер сна', subtitle: 'Сбросить активный таймер', icon: <Moon className="w-4 h-4" />, run: () => { setSleepTimer(null); close(); } },
      ...(['oled', 'glow', 'gta6', 'violet', 'cyber', 'sakura', 'ocean', 'sunset', 'gold', 'pure-white'] as ThemeId[]).map((th) => ({
        id: `theme-${th}`,
        title: `Тема: ${th.toUpperCase()}`,
        subtitle: 'Мгновенно переключить тему оформления',
        icon: <Palette className="w-4 h-4" />,
        run: () => { updateSettings({ theme: th }); close(); }
      })),
      ...playlists.map((pl) => ({
        id: `pl-${pl.id}`,
        title: `Плейлист: ${pl.name}`,
        subtitle: `${pl.trackCount} треков`,
        icon: <Music2 className="w-4 h-4" />,
        run: () => { setActiveView('playlist', pl.id); close(); }
      }))
    ];

    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 14);
    return items.filter(
      (i) => i.title.toLowerCase().includes(q) || i.subtitle.toLowerCase().includes(q)
    );
  }, [query, playlists]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      setCommandPaletteOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIdx((i) => Math.min(commands.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && commands[selectedIdx]) {
      e.preventDefault();
      commands[selectedIdx].run();
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {commandPaletteOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setCommandPaletteOpen(false)}
          className="fixed inset-0 z-[9999] flex items-start justify-center pt-[12vh] px-4 bg-black/70 backdrop-blur-md"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => e.stopPropagation()}
            style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--surface-border)' }}
            className="w-full max-w-xl rounded-3xl border shadow-[0_30px_90px_rgba(0,0,0,0.9)] overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-white/10">
              <Sparkles className="w-4 h-4 text-zinc-400 shrink-0" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder="Быстрые команды: вкладки, темы, Slowed/Nightcore, плейлисты..."
                className="flex-1 bg-transparent text-sm text-white placeholder:text-zinc-500 focus:outline-none"
              />
              <kbd className="px-2 py-0.5 rounded-md bg-white/[0.08] text-[10px] font-mono text-zinc-400">
                ESC
              </kbd>
            </div>

            <div className="max-h-[52vh] overflow-y-auto p-2 space-y-0.5">
              {commands.length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-8">Команды не найдены</p>
              ) : (
                commands.map((cmd, idx) => (
                  <button
                    key={cmd.id}
                    onMouseEnter={() => setSelectedIdx(idx)}
                    onClick={cmd.run}
                    className={`w-full px-3 py-2.5 rounded-2xl flex items-center gap-3 text-left transition-colors ${
                      idx === selectedIdx ? 'bg-white text-black' : 'text-zinc-200 hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className={idx === selectedIdx ? 'text-black' : 'text-zinc-400'}>{cmd.icon}</div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold truncate">{cmd.title}</p>
                      <p className={`text-[10px] truncate ${idx === selectedIdx ? 'text-black/70' : 'text-zinc-500'}`}>
                        {cmd.subtitle}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
