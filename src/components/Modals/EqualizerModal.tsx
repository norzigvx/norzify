import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Save, Trash2, Sparkles, Volume2 } from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import { EQ_FREQUENCIES, formatFreq } from '../../utils/format';

export const EqualizerModal: React.FC = () => {
  const {
    eqModalOpen,
    setEqModalOpen,
    eqBands,
    eqPresets,
    activePresetId,
    crossfadeSec,
    normalizeEnabled,
    setEqBand,
    applyEqPreset,
    saveCustomPreset,
    deleteCustomPreset,
    setCrossfade,
    toggleNormalize
  } = usePlayerStore();

  const [presetName, setPresetName] = useState('');

  return (
    <AnimatePresence>
      {eqModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/75 backdrop-blur-md z-50 flex items-center justify-center p-4"
          onClick={() => setEqModalOpen(false)}
        >
          <motion.div
            initial={{ scale: 0.94, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.94, opacity: 0, y: 12 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-3xl bg-[#09090B]/95 backdrop-blur-2xl border border-white/12 p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="text-lg font-bold font-display text-white">Аудио-движок · 10-полосный эквалайзер</h2>
                <p className="text-xs text-zinc-400">Web Audio API · Biquad EQ, Crossfade и нормализация громкости</p>
              </div>
              <button
                onClick={() => setEqModalOpen(false)}
                className="p-2 rounded-xl hover:bg-white/[0.08] text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Presets */}
            <div className="flex flex-wrap gap-2 mb-6">
              {eqPresets.map((preset) => (
                <div key={preset.id} className="flex items-center">
                  <button
                    onClick={() => applyEqPreset(preset)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                      activePresetId === preset.id
                        ? 'bg-white text-black border-white'
                        : 'bg-white/[0.05] text-zinc-400 hover:text-white border-white/[0.08]'
                    }`}
                  >
                    {preset.name}
                  </button>
                  {preset.isCustom && (
                    <button
                      onClick={() => deleteCustomPreset(preset.id)}
                      className="ml-1 p-1 text-zinc-500 hover:text-white"
                      title="Удалить пресет"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {/* 10-Band Vertical Sliders */}
            <div className="grid grid-cols-10 gap-2 p-4 rounded-2xl bg-black/70 border border-white/[0.08] mb-5">
              {EQ_FREQUENCIES.map((freq, idx) => (
                <div key={freq} className="flex flex-col items-center gap-2">
                  <span className="text-[10px] font-mono text-white">
                    {eqBands[idx] > 0 ? `+${eqBands[idx].toFixed(0)}` : eqBands[idx].toFixed(0)}
                  </span>
                  <div className="h-32 flex items-center justify-center">
                    <input
                      type="range"
                      min={-12}
                      max={12}
                      step={0.5}
                      value={eqBands[idx]}
                      onChange={(e) => setEqBand(idx, parseFloat(e.target.value))}
                      className="w-28 -rotate-90 accent-white cursor-pointer"
                    />
                  </div>
                  <span className="text-[10px] font-mono text-zinc-500">{formatFreq(freq)}</span>
                </div>
              ))}
            </div>

            {/* Save Custom Preset */}
            <div className="flex items-center gap-2 mb-6">
              <input
                type="text"
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                placeholder="Название своего пресета..."
                className="flex-1 h-9 px-3 rounded-xl bg-white/[0.05] border border-white/[0.10] text-xs text-white focus:outline-none focus:border-white/40"
              />
              <button
                onClick={async () => {
                  if (!presetName.trim()) return;
                  await saveCustomPreset(presetName.trim());
                  setPresetName('');
                }}
                className="flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-white text-black hover:bg-zinc-200 text-xs font-semibold"
              >
                <Save className="w-3.5 h-3.5" />
                Сохранить пресет
              </button>
            </div>

            {/* Crossfade & ReplayGain Normalization */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-white/[0.08]">
              <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/[0.08]">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold flex items-center gap-1.5 text-white">
                    <Sparkles className="w-3.5 h-3.5" />
                    Crossfade (Плавный переход)
                  </span>
                  <span className="text-xs font-mono text-white">{crossfadeSec} сек</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={12}
                  step={1}
                  value={crossfadeSec}
                  onChange={(e) => setCrossfade(parseInt(e.target.value, 10))}
                  className="w-full accent-white cursor-pointer"
                />
              </div>

              <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold flex items-center gap-1.5 text-white">
                    <Volume2 className="w-3.5 h-3.5" />
                    Нормализация громкости
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-0.5">ReplayGain + Loudness EQ</div>
                </div>
                <button
                  onClick={toggleNormalize}
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors ${
                    normalizeEnabled ? 'bg-white' : 'bg-white/15'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full transition-transform ${
                      normalizeEnabled ? 'translate-x-5 bg-black' : 'translate-x-0 bg-zinc-400'
                    }`}
                  />
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
