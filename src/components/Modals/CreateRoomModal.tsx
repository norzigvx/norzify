import React from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { Check, Loader2, X } from 'lucide-react';

const MAX_MEMBERS_OPTIONS = [
  { label: '2', value: 2 },
  { label: '4', value: 4 },
  { label: '6', value: 6 },
  { label: '10', value: 10 },
  { label: '25', value: 25 },
  { label: '∞', value: 999 }
];

export interface CreateRoomModalProps {
  open: boolean;
  isLightTheme: boolean;
  defaultTitlePlaceholder: string;
  title: string;
  onTitleChange: (val: string) => void;
  maxMembers: number;
  onMaxMembersChange: (val: number) => void;
  isPublic: boolean;
  onIsPublicChange: (val: boolean) => void;
  allowGuestControl: boolean;
  onAllowGuestControlChange: (val: boolean) => void;
  requireApproval: boolean;
  onRequireApprovalChange: (val: boolean) => void;
  busy: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const CreateRoomModal: React.FC<CreateRoomModalProps> = ({
  open,
  defaultTitlePlaceholder,
  title,
  onTitleChange,
  maxMembers,
  onMaxMembersChange,
  isPublic,
  onIsPublicChange,
  allowGuestControl,
  onAllowGuestControlChange,
  requireApproval,
  onRequireApprovalChange,
  busy,
  onClose,
  onSubmit
}) => {
  if (!open) return null;

  // Note: index.css auto-inverts `.bg-white.text-black` in pure-white, white-* and minimal-white themes
  const activeOptionCls = 'bg-white text-black';
  const inactiveOptionCls = 'bg-white/[0.06] text-zinc-300 hover:bg-white/[0.10]';

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-md flex items-center justify-center p-4"
    >
      <motion.form
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={onSubmit}
        className="w-full max-w-lg rounded-3xl mono-surface p-7 space-y-5 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-4">
          <h3 className="text-xl font-druk tracking-tight text-white">Создать комнату</h3>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          <label className="block text-[13px] font-medium text-zinc-400">Название</label>
          <input
            type="text"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            placeholder={defaultTitlePlaceholder}
            className="w-full h-12 px-4 rounded-2xl bg-white/[0.06] text-[15px] text-white placeholder-zinc-500 focus:outline-none focus:bg-white/[0.09] transition-colors"
          />
        </div>

        <div className="space-y-2">
          <label className="block text-[13px] font-medium text-zinc-400">Максимум участников</label>
          <div className="grid grid-cols-6 gap-2">
            {MAX_MEMBERS_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onMaxMembersChange(opt.value)}
                className={`h-10 rounded-xl text-[13px] font-semibold transition-all cursor-pointer ${
                  maxMembers === opt.value ? activeOptionCls : inactiveOptionCls
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-[13px] font-medium text-zinc-400">Доступ</label>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onIsPublicChange(true)}
              className={`p-4 rounded-2xl text-left transition-all cursor-pointer ${
                isPublic ? activeOptionCls : inactiveOptionCls
              }`}
            >
              <div className="text-[14px] font-semibold">Публичная</div>
              <div className={`text-[12px] mt-1 ${isPublic ? 'opacity-70' : 'text-zinc-400'}`}>
                Видна в общем списке
              </div>
            </button>
            <button
              type="button"
              onClick={() => onIsPublicChange(false)}
              className={`p-4 rounded-2xl text-left transition-all cursor-pointer ${
                !isPublic ? activeOptionCls : inactiveOptionCls
              }`}
            >
              <div className="text-[14px] font-semibold">По коду</div>
              <div className={`text-[12px] mt-1 ${!isPublic ? 'opacity-70' : 'text-zinc-400'}`}>
                Только по приглашению
              </div>
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-[13px] font-medium text-zinc-400">Управление плеером</label>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onAllowGuestControlChange(false)}
              className={`p-4 rounded-2xl text-left transition-all cursor-pointer ${
                !allowGuestControl ? activeOptionCls : inactiveOptionCls
              }`}
            >
              <div className="text-[14px] font-semibold">Только хост</div>
              <div className={`text-[12px] mt-1 ${!allowGuestControl ? 'opacity-70' : 'text-zinc-400'}`}>
                Треками управляет создатель
              </div>
            </button>
            <button
              type="button"
              onClick={() => onAllowGuestControlChange(true)}
              className={`p-4 rounded-2xl text-left transition-all cursor-pointer ${
                allowGuestControl ? activeOptionCls : inactiveOptionCls
              }`}
            >
              <div className="text-[14px] font-semibold">Общее управление</div>
              <div className={`text-[12px] mt-1 ${allowGuestControl ? 'opacity-70' : 'text-zinc-400'}`}>
                Любой участник меняет треки
              </div>
            </button>
          </div>
        </div>

        <button
          type="button"
          role="checkbox"
          aria-checked={requireApproval}
          onClick={() => onRequireApprovalChange(!requireApproval)}
          className="w-full flex items-center justify-between px-4 py-3.5 rounded-2xl bg-white/[0.05] hover:bg-white/[0.09] cursor-pointer transition-colors"
        >
          <span className="text-[14px] font-medium text-zinc-200">Вход только по одобрению</span>
          <span
            className={`w-5 h-5 rounded-md flex items-center justify-center transition-all ${
              requireApproval ? 'bg-white text-black' : 'bg-white/[0.10]'
            }`}
          >
            {requireApproval && <Check className="w-3.5 h-3.5 stroke-[3]" />}
          </span>
        </button>

        <button
          type="submit"
          disabled={busy}
          className="w-full h-12 rounded-2xl bg-white text-black hover:bg-zinc-200 font-semibold text-[14px] flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Создать и запустить'}
        </button>
      </motion.form>
    </div>,
    document.body
  );
};
