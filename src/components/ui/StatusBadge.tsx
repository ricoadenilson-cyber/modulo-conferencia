import { AlertTriangle, ArrowDown, ArrowUp, Check, Minus } from 'lucide-react';

export type StatusBadgeVariant =
  | 'conferido'
  | 'falta'
  | 'sobra'
  | 'avaria'
  | 'erro'
  | 'neutro';

interface StatusBadgeProps {
  variant: StatusBadgeVariant;
  label: string;
  showIcon?: boolean;
  className?: string;
}

const VARIANT_CLASSES: Record<StatusBadgeVariant, string> = {
  conferido:
    'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300/80 dark:border-emerald-800/70',
  falta:
    'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-300/90 dark:border-amber-700/70',
  sobra:
    'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-300/90 dark:border-amber-700/70',
  avaria:
    'bg-orange-50 dark:bg-orange-950/50 text-[#C2410C] dark:text-orange-300 border-orange-300/80 dark:border-orange-800/70',
  erro:
    'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-300/80 dark:border-red-800/70',
  neutro:
    'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200/90 dark:border-slate-700',
};

export function StatusBadge({
  variant,
  label,
  showIcon = true,
  className = '',
}: StatusBadgeProps) {
  const renderIcon = () => {
    if (!showIcon) return null;
    if (variant === 'conferido') return <Check size={13} strokeWidth={2.75} className="shrink-0" />;
    if (variant === 'falta') return <ArrowDown size={13} strokeWidth={2.5} className="shrink-0" />;
    if (variant === 'sobra') return <ArrowUp size={13} strokeWidth={2.5} className="shrink-0" />;
    if (variant === 'avaria' || variant === 'erro') {
      return <AlertTriangle size={13} strokeWidth={2.25} className="shrink-0" />;
    }
    return <Minus size={12} strokeWidth={2.5} className="shrink-0 opacity-75" />;
  };

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-[12px] border px-2.5 py-1 text-[11px] sm:text-[12px] font-bold leading-none whitespace-nowrap font-mono-num ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {renderIcon()}
      <span>{label}</span>
    </span>
  );
}
