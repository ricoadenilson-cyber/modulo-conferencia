import type { AppTab } from '../types/inventory';
import { formatDateBR, formatNumberBR } from '../utils/formatters';

interface HeaderProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  totalFardos: number;
  entradasFardos: number;
  saidasFardos: number;
  avariasFardos: number;
}

export function Header({
  activeTab,
  onTabChange,
  totalFardos,
  entradasFardos,
  saidasFardos,
  avariasFardos,
}: HeaderProps) {
  const todayStr = formatDateBR(new Date());

  return (
    <header className="sticky top-0 z-30 bg-[#0F172A] text-white border-b border-slate-800/90 shadow-[0_4px_16px_rgba(15,23,42,0.18)] pt-[max(10px,env(safe-area-inset-top))] pb-2.5 px-3">
      <div className="max-w-[520px] mx-auto">
        <div className="flex items-center justify-between gap-2">
          <h1
            title="ADENILSON CONFLOG M DIAS BRANCO"
            className="text-[13px] sm:text-[14.5px] font-bold tracking-tight text-white whitespace-nowrap truncate min-w-0"
          >
            ADENILSON CONFLOG M DIAS BRANCO
          </h1>
          <span className="text-[12px] sm:text-[12.5px] font-medium text-slate-300 tabular-nums whitespace-nowrap shrink-0">
            {todayStr}
          </span>
        </div>

        {activeTab === 'conferencia' && (
          <div className="grid grid-cols-4 gap-1.5 mt-2">
            <div className="bg-slate-800/80 border border-slate-700/60 rounded-xl px-1.5 py-1.5 text-center">
              <div className="text-[9.5px] font-semibold tracking-wider text-slate-400">
                TOTAL
              </div>
              <div className="text-[15px] font-bold text-white tabular-nums leading-tight mt-0.5 truncate">
                {formatNumberBR(totalFardos)}
              </div>
            </div>

            <div className="bg-slate-800/80 border border-emerald-500/25 rounded-xl px-1.5 py-1.5 text-center">
              <div className="text-[9.5px] font-semibold tracking-wider text-emerald-400">
                ENTRADAS
              </div>
              <div className="text-[15px] font-bold text-emerald-300 tabular-nums leading-tight mt-0.5 truncate">
                {formatNumberBR(entradasFardos)}
              </div>
            </div>

            <div className="bg-slate-800/80 border border-red-500/25 rounded-xl px-1.5 py-1.5 text-center">
              <div className="text-[9.5px] font-semibold tracking-wider text-red-400">
                SAÍDAS
              </div>
              <div className="text-[15px] font-bold text-red-300 tabular-nums leading-tight mt-0.5 truncate">
                {formatNumberBR(saidasFardos)}
              </div>
            </div>

            <div className="bg-slate-800/80 border border-amber-500/25 rounded-xl px-1.5 py-1.5 text-center">
              <div className="text-[9.5px] font-semibold tracking-wider text-amber-400">
                AVARIAS
              </div>
              <div className="text-[15px] font-bold text-amber-300 tabular-nums leading-tight mt-0.5 truncate">
                {formatNumberBR(avariasFardos)}
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-1 mt-2 p-1 rounded-xl bg-slate-800/90 border border-slate-700/70">
          <button
            type="button"
            onClick={() => onTabChange('conferencia')}
            className={`min-h-[34px] px-1 rounded-lg text-[12.5px] sm:text-[13px] font-semibold transition-all whitespace-nowrap ${
              activeTab === 'conferencia'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-300 hover:text-white hover:bg-slate-700/60'
            }`}
          >
            Conferência
          </button>
          <button
            type="button"
            onClick={() => onTabChange('atualizado')}
            className={`min-h-[34px] px-1 rounded-lg text-[12.5px] sm:text-[13px] font-semibold transition-all whitespace-nowrap ${
              activeTab === 'atualizado'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-300 hover:text-white hover:bg-slate-700/60'
            }`}
          >
            Atualizado
          </button>
          <button
            type="button"
            onClick={() => onTabChange('cargas')}
            className={`min-h-[34px] px-1 rounded-lg text-[12.5px] sm:text-[13px] font-semibold transition-all whitespace-nowrap ${
              activeTab === 'cargas'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-300 hover:text-white hover:bg-slate-700/60'
            }`}
          >
            Cargas
          </button>
        </div>
      </div>
    </header>
  );
}
