import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  MoreHorizontal,
  Package,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import type { AppTab } from '../types/inventory';
import { formatDateBR, formatNumberBR } from '../utils/formatters';
import { AnimatedNumber } from './ui/AnimatedNumber';

interface HeaderProps {
  activeTab: AppTab;
  onOpenMenu: () => void;
  totalFardos: number;
  entradasFardos: number;
  saidasFardos: number;
  avariasFardos: number;
}

const TAB_TITLES: Record<AppTab, string> = {
  conferencia: 'Conferência',
  atualizado: 'Atualizado',
  cargas: 'Cargas',
  faturado: 'Faturado',
};

export function Header({
  activeTab,
  onOpenMenu,
  totalFardos,
  entradasFardos,
  saidasFardos,
  avariasFardos,
}: HeaderProps) {
  const [isCompact, setIsCompact] = useState(false);
  const todayStr = formatDateBR(new Date());

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setIsCompact((prev) => (prev ? y > 18 : y > 44));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header className="sticky top-0 z-30 bg-[#0F172A] text-white border-b border-slate-800/90 shadow-[var(--shadow-elevated)] pt-[max(10px,env(safe-area-inset-top))] pb-2.5 px-3">
      <div
        className={`${
          activeTab === 'faturado' ? 'max-w-[1140px]' : 'max-w-[520px]'
        } mx-auto space-y-2`}
      >
        {/* Top Row: Short Title + Date | Subtitle | Overflow Menu Button */}
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <h1 className="text-[17px] font-bold tracking-tight text-white leading-tight">
                {TAB_TITLES[activeTab]}
              </h1>
              <span className="text-[12px] font-semibold text-slate-300 font-mono-num">
                {todayStr}
              </span>
            </div>
            <p
              title="ADENILSON CONFLOG M DIAS BRANCO"
              className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 leading-snug mt-0.5 break-words"
            >
              ADENILSON CONFLOG M DIAS BRANCO
            </p>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={onOpenMenu}
            aria-label="Abrir ações e menu"
            className="min-w-[44px] min-h-[44px] rounded-[12px] bg-[#1E293B] hover:bg-slate-700/80 border border-slate-700/80 text-white flex items-center justify-center shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            <MoreHorizontal size={20} />
          </motion.button>
        </div>

        {/* 4 Totals Strip (Conferência tab) - collapses to a single compact row on scroll */}
        {activeTab === 'conferencia' && (
          <AnimatePresence mode="wait" initial={false}>
            {isCompact ? (
              <motion.div
                key="compact-strip"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-[12px] bg-[#1E293B]/95 border border-slate-700/70 px-3 py-2 text-[12px] font-mono-num"
              >
                <div className="flex items-center gap-1.5 whitespace-nowrap shrink-0">
                  <span className="w-2 h-2 rounded-full bg-blue-400" />
                  <span className="text-[11px] uppercase tracking-wider text-slate-400 font-sans font-bold">
                    Total
                  </span>
                  <strong className="text-white font-bold">{formatNumberBR(totalFardos)}</strong>
                </div>

                <div className="flex items-center gap-1.5 whitespace-nowrap shrink-0">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  <span className="text-[11px] uppercase tracking-wider text-emerald-400 font-sans font-bold">
                    Ent
                  </span>
                  <strong className="text-emerald-300 font-bold">
                    +{formatNumberBR(entradasFardos)}
                  </strong>
                </div>

                <div className="flex items-center gap-1.5 whitespace-nowrap shrink-0">
                  <span className="w-2 h-2 rounded-full bg-red-400" />
                  <span className="text-[11px] uppercase tracking-wider text-red-400 font-sans font-bold">
                    Saí
                  </span>
                  <strong className="text-red-300 font-bold">
                    −{formatNumberBR(saidasFardos)}
                  </strong>
                </div>

                <div className="flex items-center gap-1.5 whitespace-nowrap shrink-0">
                  <span className="w-2 h-2 rounded-full bg-orange-400" />
                  <span className="text-[11px] uppercase tracking-wider text-orange-400 font-sans font-bold">
                    Av
                  </span>
                  <strong className="text-orange-300 font-bold">
                    {formatNumberBR(avariasFardos)}
                  </strong>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="expanded-strip"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5"
              >
                <div className="min-w-[120px] shrink-0 flex-1 rounded-[14px] bg-[#1E293B] border border-slate-700/70 px-2.5 py-2 flex items-center gap-2">
                  <span className="w-8 h-8 rounded-full bg-blue-500/20 text-blue-300 flex items-center justify-center shrink-0">
                    <Package size={15} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 leading-none">
                      Total
                    </div>
                    <div className="text-[17px] sm:text-[18px] font-bold text-white leading-tight mt-0.5 whitespace-nowrap">
                      <AnimatedNumber value={totalFardos} />
                    </div>
                  </div>
                </div>

                <div className="min-w-[120px] shrink-0 flex-1 rounded-[14px] bg-[#1E293B] border border-emerald-500/30 px-2.5 py-2 flex items-center gap-2">
                  <span className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                    <ArrowDownLeft size={16} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-400 leading-none">
                      Entradas
                    </div>
                    <div className="text-[17px] sm:text-[18px] font-bold text-emerald-300 leading-tight mt-0.5 whitespace-nowrap">
                      <AnimatedNumber value={entradasFardos} />
                    </div>
                  </div>
                </div>

                <div className="min-w-[120px] shrink-0 flex-1 rounded-[14px] bg-[#1E293B] border border-red-500/30 px-2.5 py-2 flex items-center gap-2">
                  <span className="w-8 h-8 rounded-full bg-red-500/20 text-red-300 flex items-center justify-center shrink-0">
                    <ArrowUpRight size={16} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-red-400 leading-none">
                      Saídas
                    </div>
                    <div className="text-[17px] sm:text-[18px] font-bold text-red-300 leading-tight mt-0.5 whitespace-nowrap">
                      <AnimatedNumber value={saidasFardos} />
                    </div>
                  </div>
                </div>

                <div className="min-w-[120px] shrink-0 flex-1 rounded-[14px] bg-[#1E293B] border border-orange-500/30 px-2.5 py-2 flex items-center gap-2">
                  <span className="w-8 h-8 rounded-full bg-orange-500/20 text-orange-300 flex items-center justify-center shrink-0">
                    <AlertTriangle size={15} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-orange-400 leading-none">
                      Avarias
                    </div>
                    <div className="text-[17px] sm:text-[18px] font-bold text-orange-300 leading-tight mt-0.5 whitespace-nowrap">
                      <AnimatedNumber value={avariasFardos} />
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </div>
    </header>
  );
}
