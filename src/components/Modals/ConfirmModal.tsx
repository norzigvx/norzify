import React from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import { getThemeBloomColor, isCoverDrivenTheme } from '../../utils/themeColors';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  accentColor?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Подтвердить',
  cancelLabel = 'Отмена',
  danger = false,
  accentColor,
  onConfirm,
  onCancel
}) => {
  const { settings, coverBloomColor } = usePlayerStore();

  if (typeof document === 'undefined') return null;

  const coverDriven = isCoverDrivenTheme(settings.theme);
  const resolvedBloom = coverDriven
    ? coverBloomColor || accentColor || '#ffffff'
    : getThemeBloomColor(settings.theme, settings.customTheme) || '#8B5CF6';

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="confirm-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { duration: 0.2, ease: 'easeOut' } }}
          exit={{ opacity: 0, transition: { duration: 0.16, ease: 'easeIn' } }}
          onClick={onCancel}
          className="fixed inset-0 z-[140] bg-black/68 backdrop-blur-md flex items-center justify-center p-5"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{
              opacity: 1,
              scale: 1,
              y: 0,
              transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] }
            }}
            exit={{
              opacity: 0,
              scale: 0.95,
              y: 10,
              transition: { duration: 0.16, ease: [0.4, 0, 1, 1] }
            }}
            onClick={(e) => e.stopPropagation()}
            style={{
              willChange: 'transform, opacity',
              fontFamily: "'Montserrat', sans-serif",
              boxShadow: `0 28px 80px rgba(0,0,0,0.85), 0 0 46px ${resolvedBloom}28`
            }}
            className="relative w-full max-w-[390px] rounded-[28px] bg-[#0a0a0f]/94 backdrop-blur-2xl p-6 overflow-hidden space-y-6"
          >
            {/* Ambient Bloom Halo following global OLED/GLOW vs Theme rule */}
            <div
              aria-hidden="true"
              style={{
                background: `radial-gradient(circle at 86% 8%, ${resolvedBloom}3d 0%, transparent 62%), radial-gradient(circle at 12% 94%, ${resolvedBloom}22 0%, transparent 58%)`
              }}
              className="pointer-events-none absolute inset-0"
            />

            <div className="relative z-10 flex items-start justify-between gap-4">
              <div className="space-y-2 min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    style={{
                      backgroundColor: resolvedBloom,
                      boxShadow: `0 0 12px ${resolvedBloom}`
                    }}
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                  />
                  <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-zinc-400">
                    {danger ? 'Подтверждение' : 'Действие'}
                  </span>
                </div>
                <h3 className="text-[17px] font-bold tracking-tight text-white leading-snug">
                  {title}
                </h3>
                <p className="text-[13px] text-zinc-400 leading-relaxed">
                  {description}
                </p>
              </div>
              <button
                type="button"
                onClick={onCancel}
                aria-label="Закрыть"
                className="p-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.11] text-zinc-400 hover:text-white transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative z-10 flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={onCancel}
                className="px-4 py-2.5 rounded-2xl bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-zinc-200 hover:text-white transition-colors cursor-pointer"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                onClick={onConfirm}
                style={
                  !danger
                    ? {
                        boxShadow: `0 8px 26px ${resolvedBloom}33`
                      }
                    : undefined
                }
                className={`px-5 py-2.5 rounded-2xl text-xs font-semibold transition-all cursor-pointer ${
                  danger
                    ? 'bg-rose-500 hover:bg-rose-400 text-white shadow-[0_8px_28px_rgba(244,63,94,0.38)]'
                    : 'bg-white hover:bg-zinc-200 text-black'
                }`}
              >
                {confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
