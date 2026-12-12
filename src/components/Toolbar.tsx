import { Search, X } from 'lucide-react';
import { Chip } from './ui/Chip';

export type ConferenceFilter = 'todos' | 'falta' | 'sobra' | 'conferidos';

interface ToolbarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  activeFilter: ConferenceFilter;
  onFilterChange: (filter: ConferenceFilter) => void;
  counts: {
    todos: number;
    falta: number;
    sobra: number;
    conferidos: number;
  };
}

const FILTER_OPTIONS: Array<{ key: ConferenceFilter; label: string }> = [
  { key: 'todos', label: 'Todos' },
  { key: 'falta', label: 'Com falta' },
  { key: 'sobra', label: 'Com sobra' },
  { key: 'conferidos', label: 'Conferidos' },
];

export function Toolbar({
  searchQuery,
  onSearchChange,
  activeFilter,
  onFilterChange,
  counts,
}: ToolbarProps) {
  return (
    <section aria-label="Busca e filtros" className="space-y-2.5">
      <div className="relative">
        <Search
          size={18}
          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 pointer-events-none"
        />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Buscar por código ou descrição"
          aria-label="Buscar por código ou descrição"
          className="w-full min-h-[48px] pl-11 pr-12 rounded-[16px] bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 text-[14px] font-medium text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 shadow-[var(--shadow-card)] focus:outline-none focus:ring-2 focus:ring-[#2563EB] transition-shadow"
        />
        {searchQuery !== '' && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            aria-label="Limpar busca"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center rounded-[12px] text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-[0.95] transition-all"
          >
            <X size={18} />
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {FILTER_OPTIONS.map(({ key, label }) => {
          const isSelected = activeFilter === key;
          const count = counts[key];
          const tone =
            key === 'falta' || key === 'sobra'
              ? 'amber'
              : key === 'conferidos'
                ? 'green'
                : 'blue';

          return (
            <Chip
              key={key}
              tone={tone}
              active={isSelected}
              onClick={() => onFilterChange(key)}
              compact
              className="min-h-[40px] px-3 text-[12.5px]"
            >
              <span>{label}</span>
              <span
                className={`ml-0.5 text-[11px] font-mono-num px-1.5 py-0.5 rounded-md ${
                  isSelected
                    ? 'bg-white/20 text-white'
                    : 'bg-black/5 dark:bg-white/10 text-current opacity-85'
                }`}
              >
                {count}
              </span>
            </Chip>
          );
        })}
      </div>
    </section>
  );
}
