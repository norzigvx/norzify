import React from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { Check, Crown, Globe, Loader2, Lock, Shield, Users, X } from 'lucide-react';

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

  // Note: index.css automatically inverts `.bg-white.text-black` to `#09090b` with white text in pure-white / white-* themes
  const activeBtnClass = 'bg-white text-black border-white';
  const inactiveBtnClass =
    'bg-white/[0.04] text-zinc-300 border-white/[0.10] hover:bg-white/[0.08]';

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
    >
      <motion.form
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={onSubmit}
        className="w-full max-w-md rounded-3xl mono-surface border border-white/15 p-6 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-white">Создать комнату</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-zinc-400">Название комнаты</label>
          <input
            type="text"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            placeholder={defaultTitlePlaceholder}
            className="w-full h-11 px-3.5 rounded-xl bg-white/[0.06] border border-white/[0.12] text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-white/35"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-zinc-400">Максимум участников</label>
          <div className="grid grid-cols-6 gap-1.5">
            {MAX_MEMBERS_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onMaxMembersChange(opt.value)}
                className={`py-2 rounded-xl text-xs font-semibold border transition-all ${
                  maxMembers === opt.value ? activeBtnClass : inactiveBtnClass
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-zinc-400">Доступ к комнате</label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onIsPublicChange(true)}
              className={`p-3 rounded-xl border text-left transition-all ${
                isPublic ? activeBtnClass : inactiveBtnClass
              }`}
            >
              <Globe className="w-4 h-4 mb-1" />
              <div className="text-xs font-semibold">Публичная</div>
            </button>
            <button
              type="button"
              onClick={() => onIsPublicChange(false)}
              className={`p-3 rounded-xl border text-left transition-all ${
                !isPublic ? activeBtnClass : inactiveBtnClass
              }`}
            >
              <Lock className="w-4 h-4 mb-1" />
              <div className="text-xs font-semibold">По коду</div>
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-zinc-400">Управление плеером</label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onAllowGuestControlChange(false)}
              className={`p-3 rounded-xl border text-left transition-all ${
                !allowGuestControl ? activeBtnClass : inactiveBtnClass
              }`}
            >
              <Crown className="w-4 h-4 mb-1" />
              <div className="text-xs font-semibold">Только хост</div>
              <div
                className={`text-[10px] mt-0.5 leading-snug ${
                  !allowGuestControl ? 'opacity-70' : 'text-zinc-400'
                }`}
              >
                Треками управляет создатель
              </div>
            </button>
            <button
              type="button"
              onClick={() => onAllowGuestControlChange(true)}
              className={`p-3 rounded-xl border text-left transition-all ${
                allowGuestControl ? activeBtnClass : inactiveBtnClass
              }`}
            >
              <Users className="w-4 h-4 mb-1" />
              <div className="text-xs font-semibold">Общее управление</div>
              <div
                className={`text-[10px] mt-0.5 leading-snug ${
                  allowGuestControl ? 'opacity-70' : 'text-zinc-400'
                }`}
              >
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
          className="w-full flex items-center justify-between p-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.07] border border-white/[0.08] cursor-pointer transition-colors"
        >
          <div className="flex items-center gap-2 text-xs text-zinc-200">
            <Shield className="w-4 h-4 text-zinc-400" />
            <span>Вход только по одобрению</span>
          </div>
          <span
            className={`w-4 h-4 rounded-md border flex items-center justify-center transition-all ${
              requireApproval
                ? 'bg-white text-black border-white'
                : 'bg-transparent border-white/25'
            }`}
          >
            {requireApproval && <Check className="w-3 h-3 stroke-[3]" />}
          </span>
        </button>

        <button
          type="submit"
          disabled={busy}
          className="w-full h-11 rounded-xl bg-white text-black hover:bg-zinc-200 font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Создать и запустить'}
        </button>
      </motion.form>
    </div>,
    document.body
  );
};
