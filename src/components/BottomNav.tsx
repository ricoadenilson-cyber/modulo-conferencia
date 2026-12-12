import { ClipboardCheck, FileSpreadsheet, PackageCheck, Truck } from 'lucide-react';
import { motion } from 'motion/react';
import type { AppTab } from '../types/inventory';

interface BottomNavProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
}

const NAV_ITEMS: Array<{
  key: AppTab;
  label: string;
  Icon: typeof ClipboardCheck;
}> = [
  { key: 'conferencia', label: 'Conferência', Icon: ClipboardCheck },
  { key: 'atualizado', label: 'Atualizado', Icon: PackageCheck },
  { key: 'cargas', label: 'Cargas', Icon: Truck },
  { key: 'faturado', label: 'Faturado', Icon: FileSpreadsheet },
];

export function BottomNav({ activeTab, onTabChange }: BottomNavProps) {
  return (
    <nav
      aria-label="Navegação principal"
      className="fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-md border-t border-slate-200/90 dark:border-slate-800 shadow-[var(--shadow-sheet)] pb-[max(8px,env(safe-area-inset-bottom))] pt-1.5 px-2"
    >
      <div className="max-w-[560px] mx-auto grid grid-cols-4 gap-1">
        {NAV_ITEMS.map(({ key, label, Icon }) => {
          const isActive = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onTabChange(key)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative min-h-[52px] px-0.5 sm:px-1 py-1.5 rounded-[14px] flex flex-col items-center justify-center gap-1 transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                isActive
                  ? 'text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="bottom-nav-active-pill"
                  transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                  className="absolute inset-0 rounded-[14px] bg-[#2563EB] shadow-xs"
                />
              )}
              <Icon size={19} strokeWidth={isActive ? 2.3 : 2} className="relative z-10 shrink-0" />
              <span className="relative z-10 text-[11px] font-bold leading-tight text-center tracking-tight">
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
