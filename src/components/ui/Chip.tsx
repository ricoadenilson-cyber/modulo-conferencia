import { motion } from 'motion/react';
import type { ReactNode } from 'react';

export type ChipTone = 'neutral' | 'blue' | 'green' | 'red' | 'amber' | 'orange';

interface ChipProps {
  children: ReactNode;
  tone?: ChipTone;
  active?: boolean;
  onClick?: () => void;
  icon?: ReactNode;
  className?: string;
  ariaLabel?: string;
  type?: 'button' | 'submit';
  compact?: boolean;
}

const TONE_CLASSES: Record<ChipTone, { base: string; active: string }> = {
  neutral: {
    base: 'bg-slate-100/90 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border-slate-200/80 dark:border-slate-700/80',
    active: 'bg-[#0F172A] dark:bg-[#2563EB] text-white border-transparent shadow-xs',
  },
  blue: {
    base: 'bg-blue-50/90 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200/80 dark:border-blue-800/70',
    active: 'bg-[#2563EB] text-white border-transparent shadow-xs',
  },
  green: {
    base: 'bg-emerald-50/90 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/70',
    active: 'bg-emerald-600 text-white border-transparent shadow-xs',
  },
  red: {
    base: 'bg-red-50/90 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200/80 dark:border-red-800/70',
    active: 'bg-red-600 text-white border-transparent shadow-xs',
  },
  amber: {
    base: 'bg-amber-50/90 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-300/80 dark:border-amber-700/70',
    active: 'bg-amber-600 text-white border-transparent shadow-xs',
  },
  orange: {
    base: 'bg-orange-50/95 dark:bg-orange-950/50 text-[#C2410C] dark:text-orange-300 border-orange-300/80 dark:border-orange-800/70',
    active: 'bg-[#C2410C] text-white border-transparent shadow-xs',
  },
};

export function Chip({
  children,
  tone = 'neutral',
  active = false,
  onClick,
  icon,
  className = '',
  ariaLabel,
  type = 'button',
  compact = false,
}: ChipProps) {
  const palette = TONE_CLASSES[tone];
  const colorClasses = active ? palette.active : palette.base;

  if (onClick) {
    return (
      <motion.button
        type={type}
        onClick={onClick}
        aria-label={ariaLabel}
        aria-pressed={active}
        whileTap={{ scale: 0.96 }}
        className={`inline-flex items-center justify-center gap-1.5 rounded-[12px] border font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
          compact ? 'min-h-[36px] px-2.5 text-[12px]' : 'min-h-[44px] px-3.5 text-[13px]'
        } ${colorClasses} ${className}`}
      >
        {icon && <span className="shrink-0 inline-flex items-center">{icon}</span>}
        <span>{children}</span>
      </motion.button>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center gap-1 rounded-[12px] border font-semibold whitespace-nowrap ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-[12px]'
      } ${colorClasses} ${className}`}
    >
      {icon && <span className="shrink-0 inline-flex items-center">{icon}</span>}
      <span>{children}</span>
    </span>
  );
}
