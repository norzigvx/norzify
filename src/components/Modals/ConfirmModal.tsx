import React from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';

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
  accentColor = '#ffffff',
  onConfirm,
  onCancel
}) => {
  if (typeof document === 'undefined') return null;

  const bloom = danger ? '#f43f5e' : accentColor || '#ffffff';

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="confirm-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onCancel}
          className="fixed inset-0 z-[130] bg-black/70 backdrop-blur-md flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 10 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            style={{
              fontFamily: "'Montserrat', sans-serif",
              boxShadow: `0 24px 70px rgba(0,0,0,0.75), 0 0 42px ${bloom}24`,
              borderColor: `${bloom}35`
            }}
            className="relative w-full max-w-sm rounded-[26px] bg-[#0b0b10]/95 border p-6 overflow-hidden space-y-5"
          >
            {/* Soft Bloom Halo */}
            <div
              style={{
                background: `radial-gradient(circle at 85% 12%, ${bloom}36 0%, transparent 64%)`
              }}
              className="pointer-events-none absolute inset-0"
            />

            <div className="relative z-10 flex items-start justify-between gap-3">
              <div className="space-y-1.5">
                <h3 className="text-base font-bold text-white leading-snug">{title}</h3>
                <p className="text-xs text-zinc-400 leading-relaxed">{description}</p>
              </div>
              <button
                type="button"
                onClick={onCancel}
                className="p-1.5 rounded-xl text-zinc-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative z-10 flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={onCancel}
                className="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.10] text-xs font-semibold text-zinc-200 transition-colors"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                onClick={onConfirm}
                className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                  danger
                    ? 'bg-rose-500 hover:bg-rose-400 text-white shadow-[0_0_24px_rgba(244,63,94,0.35)]'
                    : 'bg-white hover:bg-zinc-200 text-black shadow-[0_0_24px_rgba(255,255,255,0.2)]'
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
