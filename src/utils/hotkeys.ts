export type HotkeyAction =
  | 'playPause'
  | 'nextTrack'
  | 'prevTrack'
  | 'seekForward'
  | 'seekBackward'
  | 'volumeUp'
  | 'volumeDown'
  | 'mute'
  | 'toggleLike'
  | 'toggleShuffle'
  | 'cycleRepeat'
  | 'openSearch'
  | 'toggleImmersive'
  | 'toggleQueue'
  | 'toggleEq'
  | 'startWave';

export type HotkeyMap = Record<HotkeyAction, string>;

export const DEFAULT_HOTKEYS: HotkeyMap = {
  playPause: 'Space',
  nextTrack: 'Ctrl+ArrowRight',
  prevTrack: 'Ctrl+ArrowLeft',
  seekForward: 'KeyL',
  seekBackward: 'KeyJ',
  volumeUp: 'Ctrl+ArrowUp',
  volumeDown: 'Ctrl+ArrowDown',
  mute: 'KeyM',
  toggleLike: 'KeyH',
  toggleShuffle: 'KeyS',
  cycleRepeat: 'KeyR',
  openSearch: 'Ctrl+KeyK',
  toggleImmersive: 'KeyF',
  toggleQueue: 'KeyQ',
  toggleEq: 'KeyE',
  startWave: 'KeyW'
};

export const HOTKEY_META: Array<{ action: HotkeyAction; label: string; group: string }> = [
  { action: 'playPause', label: 'Воспроизвести / Пауза', group: 'Воспроизведение' },
  { action: 'nextTrack', label: 'Следующий трек', group: 'Воспроизведение' },
  { action: 'prevTrack', label: 'Предыдущий трек', group: 'Воспроизведение' },
  { action: 'seekForward', label: 'Перемотка вперёд (+10с)', group: 'Воспроизведение' },
  { action: 'seekBackward', label: 'Перемотка назад (-10с)', group: 'Воспроизведение' },
  { action: 'volumeUp', label: 'Увеличить громкость', group: 'Звук' },
  { action: 'volumeDown', label: 'Уменьшить громкость', group: 'Звук' },
  { action: 'mute', label: 'Выключить / включить звук', group: 'Звук' },
  { action: 'toggleLike', label: 'Лайкнуть текущий трек', group: 'Действия' },
  { action: 'toggleShuffle', label: 'Перемешать очередь', group: 'Действия' },
  { action: 'cycleRepeat', label: 'Переключить повтор', group: 'Действия' },
  { action: 'startWave', label: 'Запустить Мою волну', group: 'Действия' },
  { action: 'openSearch', label: 'Открыть поиск', group: 'Навигация' },
  { action: 'toggleImmersive', label: 'Полноэкранный плеер', group: 'Навигация' },
  { action: 'toggleQueue', label: 'Открыть очередь', group: 'Навигация' },
  { action: 'toggleEq', label: 'Открыть эквалайзер', group: 'Навигация' }
];

export function keyboardEventToCombo(e: KeyboardEvent): string | null {
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return null;
  const parts: string[] = [];
  if (e.ctrlKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  parts.push(e.code);
  return parts.join('+');
}

export function formatCombo(combo: string): string {
  return combo
    .replace(/Key([A-Z])/g, '$1')
    .replace(/Digit(\d)/g, '$1')
    .replace('ArrowRight', '→')
    .replace('ArrowLeft', '←')
    .replace('ArrowUp', '↑')
    .replace('ArrowDown', '↓')
    .replace('Space', 'Пробел');
}
