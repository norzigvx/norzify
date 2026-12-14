import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FolderOpen,
  Check,
  X,
  Minus,
  Send,
  ExternalLink,
  Sparkles,
  Download,
  Play,
  AlertCircle,
  CheckCircle2
} from 'lucide-react';

type InstallStep = 'ready' | 'installing' | 'done' | 'error';

const OledCheckbox: React.FC<{
  checked: boolean;
  onChange: () => void;
  label: string;
  sub?: string;
}> = ({ checked, onChange, label, sub }) => (
  <button
    type="button"
    onClick={onChange}
    className="w-full flex items-center gap-3.5 px-3.5 py-2.5 rounded-2xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.08] transition-colors text-left"
  >
    <div
      className={`w-5 h-5 rounded-md flex items-center justify-center border transition-all shrink-0 ${
        checked
          ? 'bg-white border-white text-black shadow-[0_0_16px_rgba(255,255,255,0.45)]'
          : 'bg-black/60 border-white/25 text-transparent'
      }`}
    >
      <Check className="w-3.5 h-3.5 stroke-[3]" />
    </div>
    <div className="min-w-0">
      <div className="text-xs font-semibold text-white">{label}</div>
      {sub && <div className="text-[10px] text-zinc-500 mt-0.5">{sub}</div>}
    </div>
  </button>
);

export const InstallerApp: React.FC = () => {
  const [step, setStep] = useState<InstallStep>('ready');
  const [targetDir, setTargetDir] = useState('');
  const [desktopShortcut, setDesktopShortcut] = useState(true);
  const [startMenuShortcut, setStartMenuShortcut] = useState(true);
  const [launchAfter, setLaunchAfter] = useState(true);

  const [percent, setPercent] = useState(0);
  const [stage, setStage] = useState('Подготовка...');
  const [currentFile, setCurrentFile] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const htmlSplash = document.getElementById('boot-splash');
    if (htmlSplash) htmlSplash.remove();

    window.norzi?.installerGetDefaultPath().then((p) => {
      if (p) setTargetDir(p);
    });

    const unsub = window.norzi?.onInstallerProgress((ev) => {
      setPercent(ev.percent);
      setStage(ev.stage);
      setCurrentFile(ev.currentFile || '');
    });

    return () => {
      unsub?.();
    };
  }, []);

  const handlePickFolder = async () => {
    const picked = await window.norzi?.installerPickFolder();
    if (picked) {
      const normalized = picked.toLowerCase().endsWith('norzify')
        ? picked
        : `${picked.replace(/[\\/]+$/, '')}\\Norzify`;
      setTargetDir(normalized);
    }
  };

  const handleInstall = async () => {
    if (!targetDir.trim() || !window.norzi) return;
    setErrorMsg(null);
    setStep('installing');
    setPercent(3);
    setStage('Запуск установки...');
    try {
      await window.norzi.installerRun({
        targetDir: targetDir.trim(),
        desktopShortcut,
        startMenuShortcut
      });
      setPercent(100);
      setStep('done');
    } catch (err: any) {
      const raw = String(err?.message || err || 'Ошибка установки').replace(
        /^Error invoking remote method '[^']+':\s*(Error:\s*)?/i,
        ''
      );
      setErrorMsg(raw);
      setStep('error');
    }
  };

  const handleFinish = async (shouldLaunch: boolean) => {
    if (shouldLaunch) {
      await window.norzi?.installerLaunchInstalled(targetDir.trim());
    } else {
      await window.norzi?.windowControl('close');
    }
  };

  const openPromo = () => {
    window.norzi?.openExternalUrl('https://t.me/programstool');
  };

  return (
    <div className="relative h-screen w-screen bg-black text-white overflow-hidden select-none flex flex-col border border-white/[0.12] rounded-none">
      {/* True OLED Animated Grid + Soft White Bloom Orbs */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute inset-0 mono-grid-bg opacity-70" />
        <motion.div
          animate={{ scale: [0.95, 1.08, 0.95], opacity: [0.55, 0.85, 0.55] }}
          transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -top-28 -left-20 w-[380px] h-[380px] rounded-full bg-white/[0.11] blur-[110px]"
        />
        <motion.div
          animate={{ scale: [1.06, 0.92, 1.06], opacity: [0.45, 0.75, 0.45] }}
          transition={{ duration: 7.5, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -bottom-32 -right-16 w-[400px] h-[400px] rounded-full bg-white/[0.09] blur-[120px]"
        />
      </div>

      {/* Custom Frameless Title Bar */}
      <header className="relative z-20 h-11 px-5 flex items-center justify-between border-b border-white/[0.08] bg-black/60 backdrop-blur-2xl app-drag shrink-0">
        <div className="flex items-center gap-2.5">
          <span
            style={{ fontFamily: "'Druk Wide Bold', sans-serif" }}
            className="text-xs font-bold tracking-[0.16em] uppercase text-white"
          >
            NORZIFY
          </span>
          <span className="px-2 py-0.5 rounded-full bg-white/[0.08] border border-white/[0.12] text-[9px] font-mono uppercase tracking-wider text-zinc-300">
            SETUP v1.0
          </span>
        </div>

        <div className="flex items-center gap-1 app-no-drag">
          <button
            onClick={() => window.norzi?.windowControl('minimize')}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors"
            title="Свернуть"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => window.norzi?.windowControl('close')}
            disabled={step === 'installing'}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-400 hover:text-black hover:bg-white disabled:opacity-30 transition-colors"
            title="Закрыть"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Body */}
      <main className="relative z-10 flex-1 flex flex-col justify-between px-8 py-6 overflow-hidden">
        <AnimatePresence mode="wait">
          {/* ==================== STEP 1: READY / CONFIG ==================== */}
          {(step === 'ready' || step === 'error') && (
            <motion.div
              key="step-ready"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.25 }}
              className="flex-1 flex flex-col justify-between gap-4"
            >
              {/* Brand Hero */}
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/[0.12] text-[10px] font-mono uppercase tracking-widest text-zinc-300">
                  <Sparkles className="w-3 h-3 text-white" />
                  <span>OLED Desktop Music Player</span>
                </div>
                <h1
                  style={{ fontFamily: "'Druk Wide Bold', sans-serif" }}
                  className="text-3xl font-bold tracking-wider uppercase text-white leading-tight drop-shadow-[0_0_24px_rgba(255,255,255,0.22)]"
                >
                  Установка Norzify
                </h1>
                <p className="text-xs text-zinc-400">
                  Чистая локальная установка со своей базой данных, статистикой и мгновенным запуском.
                </p>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-2xl bg-red-500/15 border border-red-500/35 text-xs text-red-200 flex items-center gap-2.5 overflow-hidden">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                  <span className="break-words min-w-0">{errorMsg}</span>
                </div>
              )}

              {/* Install Path Input */}
              <div className="space-y-2">
                <label className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                  Папка установки
                </label>
                <div className="flex items-center gap-2.5">
                  <div className="relative flex-1">
                    <FolderOpen className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      value={targetDir}
                      onChange={(e) => setTargetDir(e.target.value)}
                      className="w-full h-11 pl-10 pr-3.5 rounded-2xl bg-white/[0.05] border border-white/[0.12] text-xs font-mono text-white focus:outline-none focus:border-white/45 transition-colors"
                    />
                  </div>
                  <motion.button
                    whileTap={{ scale: 0.96 }}
                    type="button"
                    onClick={handlePickFolder}
                    className="h-11 px-4 rounded-2xl bg-white text-black hover:bg-zinc-200 text-xs font-semibold shrink-0 transition-colors shadow-[0_0_20px_rgba(255,255,255,0.18)]"
                  >
                    Обзор...
                  </motion.button>
                </div>
              </div>

              {/* Shortcut & Launch Checkboxes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <OledCheckbox
                  checked={desktopShortcut}
                  onChange={() => setDesktopShortcut((v) => !v)}
                  label="Ярлык на рабочем столе"
                  sub="Быстрый запуск Norzify"
                />
                <OledCheckbox
                  checked={startMenuShortcut}
                  onChange={() => setStartMenuShortcut((v) => !v)}
                  label="Ярлык в меню «Пуск»"
                  sub="Поиск через Windows"
                />
              </div>

              {/* @programstool Promo Card */}
              <div className="relative rounded-2xl bg-white/[0.04] border border-white/[0.12] p-3.5 flex items-center justify-between gap-4 overflow-hidden">
                <div className="absolute -right-8 -top-8 w-32 h-32 rounded-full bg-white/[0.10] blur-2xl pointer-events-none" />
                <div className="flex items-center gap-3 min-w-0 relative z-10">
                  <div className="w-10 h-10 rounded-xl bg-white text-black flex items-center justify-center shrink-0 shadow-[0_0_20px_rgba(255,255,255,0.3)]">
                    <Send className="w-4 h-4 -ml-0.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        style={{ fontFamily: "'Druk Wide Bold', sans-serif" }}
                        className="text-xs font-bold tracking-wider text-white"
                      >
                        @programstool
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-white/[0.10] text-[9px] font-mono text-zinc-300">
                        TELEGRAM
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                      Официальный канал — обновления Norzify и полезный софт
                    </div>
                  </div>
                </div>
                <motion.button
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.96 }}
                  type="button"
                  onClick={openPromo}
                  className="relative z-10 px-3.5 py-2 rounded-xl bg-white text-black hover:bg-zinc-200 text-[11px] font-semibold flex items-center gap-1.5 shrink-0 transition-colors"
                >
                  <span>Открыть</span>
                  <ExternalLink className="w-3 h-3" />
                </motion.button>
              </div>

              {/* Footer Action */}
              <div className="flex items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setLaunchAfter((v) => !v)}
                  className="flex items-center gap-2 text-xs text-zinc-400 hover:text-white transition-colors"
                >
                  <span
                    className={`w-4 h-4 rounded flex items-center justify-center border ${
                      launchAfter ? 'bg-white border-white text-black' : 'border-white/25 text-transparent'
                    }`}
                  >
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                  <span>Запустить после установки</span>
                </button>

                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  type="button"
                  onClick={handleInstall}
                  style={{ boxShadow: '0 0 34px rgba(255,255,255,0.28)' }}
                  className="h-12 px-8 rounded-2xl bg-white text-black hover:bg-zinc-100 font-bold text-xs flex items-center gap-2.5 transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Установить Norzify</span>
                </motion.button>
              </div>
            </motion.div>
          )}

          {/* ==================== STEP 2: INSTALLING ==================== */}
          {step === 'installing' && (
            <motion.div
              key="step-installing"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.03 }}
              transition={{ duration: 0.25 }}
              className="flex-1 flex flex-col justify-center gap-7"
            >
              <div className="text-center space-y-3">
                <div
                  style={{ fontFamily: "'Druk Wide Bold', sans-serif" }}
                  className="text-3xl font-bold tracking-[0.16em] uppercase text-white drop-shadow-[0_0_24px_rgba(255,255,255,0.25)]"
                >
                  NORZIFY
                </div>
                <div className="text-sm font-medium text-zinc-200">{stage}</div>
                {currentFile && (
                  <div className="text-[11px] font-mono text-zinc-500 truncate max-w-md mx-auto">
                    {currentFile}
                  </div>
                )}
              </div>

              {/* Glowing Monochrome Progress Bar */}
              <div className="space-y-2 max-w-lg w-full mx-auto">
                <div className="h-2.5 rounded-full bg-white/[0.10] overflow-hidden p-[2px]">
                  <motion.div
                    animate={{ width: `${percent}%` }}
                    transition={{ duration: 0.25, ease: 'easeOut' }}
                    style={{ boxShadow: '0 0 20px rgba(255,255,255,0.85)' }}
                    className="h-full rounded-full bg-white"
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
                  <span>Установка на этот ПК</span>
                  <span className="text-white font-bold">{percent}%</span>
                </div>
              </div>

              {/* @programstool Promo Banner during install */}
              <div className="max-w-lg w-full mx-auto rounded-2xl bg-white/[0.04] border border-white/[0.10] p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-white text-black flex items-center justify-center shrink-0">
                    <Send className="w-4 h-4 -ml-0.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white">@programstool</div>
                    <div className="text-[11px] text-zinc-400 truncate">Подпишись на обновления Norzify в Telegram</div>
                  </div>
                </div>
                <button
                  onClick={openPromo}
                  className="px-3 py-1.5 rounded-xl bg-white text-black text-[11px] font-semibold shrink-0 hover:bg-zinc-200 transition-colors"
                >
                  Перейти
                </button>
              </div>
            </motion.div>
          )}

          {/* ==================== STEP 3: DONE ==================== */}
          {step === 'done' && (
            <motion.div
              key="step-done"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className="flex-1 flex flex-col justify-between py-2"
            >
              <div className="flex-1 flex flex-col items-center justify-center text-center space-y-4">
                <motion.div
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 22 }}
                  style={{ boxShadow: '0 0 42px rgba(255,255,255,0.35)' }}
                  className="w-16 h-16 rounded-full bg-white text-black flex items-center justify-center"
                >
                  <CheckCircle2 className="w-9 h-9" />
                </motion.div>

                <div>
                  <h2
                    style={{ fontFamily: "'Druk Wide Bold', sans-serif" }}
                    className="text-2xl font-bold uppercase tracking-wider text-white"
                  >
                    Готово!
                  </h2>
                  <p className="text-xs text-zinc-400 mt-1.5">
                    Norzify установлен в <span className="font-mono text-zinc-200">{targetDir}</span>
                  </p>
                </div>

                {/* @programstool Promo Card */}
                <button
                  onClick={openPromo}
                  className="mt-2 px-4 py-2.5 rounded-2xl bg-white/[0.05] hover:bg-white/[0.10] border border-white/[0.12] flex items-center gap-2.5 text-xs text-zinc-200 transition-colors"
                >
                  <Send className="w-3.5 h-3.5 text-white" />
                  <span>
                    Подписывайся на <strong className="text-white">@programstool</strong> в Telegram
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 text-zinc-400" />
                </button>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  onClick={() => handleFinish(false)}
                  className="h-11 px-5 rounded-2xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.12] text-xs font-semibold text-white transition-colors"
                >
                  Закрыть
                </button>
                <motion.button
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => handleFinish(launchAfter)}
                  style={{ boxShadow: '0 0 34px rgba(255,255,255,0.3)' }}
                  className="h-11 px-7 rounded-2xl bg-white text-black hover:bg-zinc-100 text-xs font-bold flex items-center gap-2 transition-colors"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Запустить Norzify</span>
                </motion.button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
};
