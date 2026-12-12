import type { ReactNode } from 'react';
import { AnimatedNumber } from './AnimatedNumber';

export type StatTileTone = 'neutral' | 'navy' | 'blue' | 'green' | 'red' | 'amber' | 'orange';

interface StatTileProps {
  label: string;
  value: number | string;
  sublabel?: string;
  icon?: ReactNode;
  tone?: StatTileTone;
  size?: 'default' | 'hero';
  className?: string;
}

const TILE_TONES: Record<
  StatTileTone,
  { container: string; iconBg: string; label: string; value: string; sub: string }
> = {
  neutral: {
    container:
      'bg-slate-50/90 dark:bg-slate-800/75 border-slate-200/80 dark:border-slate-700/80',
    iconBg: 'bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200',
    label: 'text-slate-500 dark:text-slate-400',
    value: 'text-slate-900 dark:text-slate-50',
    sub: 'text-slate-500 dark:text-slate-400',
  },
  navy: {
    container: 'bg-[#0F172A] dark:bg-[#1E293B] border-slate-800',
    iconBg: 'bg-white/10 text-white',
    label: 'text-slate-300',
    value: 'text-white',
    sub: 'text-slate-300',
  },
  blue: {
    container: 'bg-[#2563EB] border-blue-600 shadow-xs',
    iconBg: 'bg-white/15 text-white',
    label: 'text-blue-100',
    value: 'text-white',
    sub: 'text-blue-100',
  },
  green: {
    container:
      'bg-emerald-50/80 dark:bg-emerald-950/35 border-emerald-200/90 dark:border-emerald-900/60',
    iconBg: 'bg-emerald-100 dark:bg-emerald-900/70 text-emerald-700 dark:text-emerald-300',
    label: 'text-emerald-700 dark:text-emerald-300',
    value: 'text-emerald-700 dark:text-emerald-300',
    sub: 'text-emerald-700/85 dark:text-emerald-300/85',
  },
  red: {
    container: 'bg-red-50/80 dark:bg-red-950/35 border-red-200/90 dark:border-red-900/60',
    iconBg: 'bg-red-100 dark:bg-red-900/70 text-red-700 dark:text-red-300',
    label: 'text-red-700 dark:text-red-300',
    value: 'text-red-700 dark:text-red-300',
    sub: 'text-red-700/85 dark:text-red-300/85',
  },
  amber: {
    container:
      'bg-amber-50/80 dark:bg-amber-950/35 border-amber-300/80 dark:border-amber-800/70',
    iconBg: 'bg-amber-100 dark:bg-amber-900/70 text-amber-800 dark:text-amber-300',
    label: 'text-amber-800 dark:text-amber-300',
    value: 'text-amber-800 dark:text-amber-300',
    sub: 'text-amber-800/85 dark:text-amber-300/85',
  },
  orange: {
    container:
      'bg-orange-50/85 dark:bg-orange-950/35 border-orange-300/80 dark:border-orange-800/70',
    iconBg: 'bg-orange-100 dark:bg-orange-900/70 text-[#C2410C] dark:text-orange-300',
    label: 'text-[#C2410C] dark:text-orange-300',
    value: 'text-[#C2410C] dark:text-orange-300',
    sub: 'text-[#C2410C]/85 dark:text-orange-300/85',
  },
};

export function StatTile({
  label,
  value,
  sublabel,
  icon,
  tone = 'neutral',
  size = 'default',
  className = '',
}: StatTileProps) {
  const palette = TILE_TONES[tone];

  return (
    <div
      className={`rounded-[16px] border p-3 flex flex-col justify-between gap-1 ${palette.container} ${className}`}
    >
      <div className="flex items-center justify-between gap-1.5">
        <span
          className={`text-[11px] font-bold uppercase tracking-wider leading-tight ${palette.label}`}
        >
          {label}
        </span>
        {icon && (
          <span
            className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${palette.iconBg}`}
          >
            {icon}
          </span>
        )}
      </div>

      <div
        className={`font-mono-num font-bold leading-none tracking-tight break-words ${
          size === 'hero'
            ? 'text-[clamp(22px,6vw,30px)]'
            : 'text-[clamp(18px,5vw,24px)]'
        } ${palette.value}`}
      >
        {typeof value === 'number' ? <AnimatedNumber value={value} /> : value}
      </div>

      {sublabel && (
        <div className={`text-[11px] font-medium leading-tight font-mono-num ${palette.sub}`}>
          {sublabel}
        </div>
      )}
    </div>
  );
}
