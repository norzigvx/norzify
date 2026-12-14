import React from 'react';
import { HardDrive } from 'lucide-react';
import { TrackSource } from '../types';

interface SourceBadgeProps {
  source: TrackSource;
  compact?: boolean;
  onClick?: (e: React.MouseEvent) => void;
  title?: string;
}

export const SourceBadge: React.FC<SourceBadgeProps> = ({
  source,
  compact = false,
  onClick,
  title
}) => {
  const interactiveCls = onClick
    ? 'cursor-pointer hover:scale-110 active:scale-95 transition-transform'
    : '';

  if (source === 'youtube') {
    const labelTitle = title || (onClick ? 'Открыть на YouTube Music' : 'YouTube Music');
    const cls = `inline-flex items-center justify-center rounded-lg bg-red-500/15 border border-red-500/30 text-red-400 shrink-0 ${
      compact ? 'w-5 h-4' : 'px-2 py-1 gap-1.5'
    } ${interactiveCls}`;
    const icon = (
      <svg viewBox="0 0 24 24" className={compact ? 'w-3 h-3 fill-current' : 'w-3.5 h-3.5 fill-current'}>
        <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
      </svg>
    );
    return onClick ? (
      <button type="button" onClick={onClick} title={labelTitle} className={cls}>
        {icon}
      </button>
    ) : (
      <span title={labelTitle} className={cls}>
        {icon}
      </span>
    );
  }

  if (source === 'soundcloud') {
    const labelTitle = title || (onClick ? 'Открыть на SoundCloud' : 'SoundCloud');
    const cls = `inline-flex items-center justify-center rounded-lg bg-orange-500/15 border border-orange-500/30 text-orange-400 shrink-0 ${
      compact ? 'w-5 h-4' : 'px-2 py-1 gap-1.5'
    } ${interactiveCls}`;
    const icon = (
      <svg viewBox="0 0 24 24" className={compact ? 'w-3.5 h-3.5 fill-current' : 'w-4 h-4 fill-current'}>
        <path d="M11.56 8.87V17h8.76c1.46 0 2.68-1.17 2.68-2.62 0-1.45-1.22-2.62-2.68-2.62-.34 0-.66.07-.96.18-.28-2.29-2.23-4.07-4.61-4.07-1.25 0-2.38.5-3.19 1zm-1.45.88c-.35 0-.64.28-.64.64v6.61h1.28v-6.61c0-.36-.29-.64-.64-.64zm-2.34 1.38c-.35 0-.64.28-.64.64v5.23h1.28v-5.23c0-.36-.29-.64-.64-.64zm-2.34 1.62c-.35 0-.64.29-.64.64v3.61h1.28v-3.61c0-.35-.29-.64-.64-.64zm-2.34 1.15c-.35 0-.64.28-.64.64v2.46h1.28v-2.46c0-.36-.29-.64-.64-.64zm-2.34.96c-.35 0-.64.29-.64.64v1.5h1.28v-1.5c0-.35-.29-.64-.64-.64z" />
      </svg>
    );
    return onClick ? (
      <button type="button" onClick={onClick} title={labelTitle} className={cls}>
        {icon}
      </button>
    ) : (
      <span title={labelTitle} className={cls}>
        {icon}
      </span>
    );
  }

  const labelTitle = title || (onClick ? 'Показать файл в папке' : 'Локальный файл');
  const cls = `inline-flex items-center justify-center rounded-lg bg-white/[0.08] border border-white/15 text-zinc-300 shrink-0 ${
    compact ? 'w-5 h-4' : 'px-2 py-1'
  } ${interactiveCls}`;
  const icon = <HardDrive className={compact ? 'w-2.5 h-2.5' : 'w-3.5 h-3.5'} />;
  return onClick ? (
    <button type="button" onClick={onClick} title={labelTitle} className={cls}>
      {icon}
    </button>
  ) : (
    <span title={labelTitle} className={cls}>
      {icon}
    </span>
  );
};
