import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800 rounded-[16px] py-10 px-5 text-center shadow-[var(--shadow-card)] flex flex-col items-center gap-2.5">
      <div className="w-14 h-14 rounded-full bg-slate-100 dark:bg-slate-800/90 text-slate-400 dark:text-slate-500 flex items-center justify-center">
        {icon}
      </div>
      <div className="text-[16px] font-bold text-slate-900 dark:text-slate-50">{title}</div>
      {description && (
        <p className="text-[14px] text-slate-500 dark:text-slate-400 max-w-[320px] leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}

export function SkeletonCard() {
  return (
    <div className="bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800 rounded-[16px] p-4 space-y-3 animate-pulse">
      <div className="flex items-center gap-3">
        <div className="w-14 h-14 rounded-[12px] bg-slate-200 dark:bg-slate-800 shrink-0" />
        <div className="flex-1 space-y-2">
          <div className="h-4 w-24 rounded-md bg-slate-200 dark:bg-slate-800" />
          <div className="h-3.5 w-3/4 rounded-md bg-slate-200 dark:bg-slate-800" />
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <div className="h-10 rounded-[12px] bg-slate-100 dark:bg-slate-800/70" />
        <div className="h-10 rounded-[12px] bg-slate-100 dark:bg-slate-800/70" />
        <div className="h-10 rounded-[12px] bg-slate-100 dark:bg-slate-800/70" />
      </div>
    </div>
  );
}
