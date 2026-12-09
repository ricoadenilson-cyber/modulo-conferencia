import { ArrowUpDown, Check, Copy, Download, Plus, RotateCcw, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface ToolbarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onCopy: () => Promise<boolean>;
  onDownload: () => Promise<boolean>;
  onResetAll: () => void;
  onOpenNewProduct: () => void;
  isOrganizing: boolean;
  onToggleOrganize: () => void;
}

export function Toolbar({
  searchQuery,
  onSearchChange,
  onCopy,
  onDownload,
  onResetAll,
  onOpenNewProduct,
  isOrganizing,
  onToggleOrganize,
}: ToolbarProps) {
  const [copied, setCopied] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const copyTimerRef = useRef<number | null>(null);
  const downloadTimerRef = useRef<number | null>(null);
  const resetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      if (downloadTimerRef.current) window.clearTimeout(downloadTimerRef.current);
      if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
    };
  }, []);

  const handleCopyClick = async () => {
    const ok = await onCopy();
    if (ok) {
      setCopied(true);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDownloadClick = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    try {
      const ok = await onDownload();
      if (ok) {
        setDownloaded(true);
        if (downloadTimerRef.current) window.clearTimeout(downloadTimerRef.current);
        downloadTimerRef.current = window.setTimeout(() => setDownloaded(false), 2000);
      }
    } finally {
      setIsDownloading(false);
    }
  };

  const handleResetClick = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = window.setTimeout(() => setConfirmReset(false), 3000);
      return;
    }

    if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
    setConfirmReset(false);
    onResetAll();
  };

  return (
    <section
      aria-label="Barra de ferramentas"
      className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-2xl p-3 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-2"
    >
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
          className="w-full h-[44px] pl-10 pr-10 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[15px] text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white dark:focus:bg-slate-900 transition-colors"
        />
        {searchQuery !== '' && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            aria-label="Limpar busca"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800"
          >
            <X size={18} />
          </button>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={handleCopyClick}
          className="min-h-[42px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[13.5px] font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all whitespace-nowrap"
        >
          {copied ? (
            <>
              <Check size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="text-emerald-700 dark:text-emerald-400">Copiado!</span>
            </>
          ) : (
            <>
              <Copy size={15} className="text-slate-500 dark:text-slate-400 shrink-0" />
              <span>Copiar</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleDownloadClick}
          disabled={isDownloading}
          className="min-h-[42px] px-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-[13.5px] font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all shadow-xs whitespace-nowrap disabled:opacity-75"
        >
          {downloaded ? (
            <>
              <Check size={16} className="shrink-0" />
              <span>Baixado!</span>
            </>
          ) : (
            <>
              <Download size={15} className="shrink-0" />
              <span>Baixar</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleResetClick}
          className={`min-h-[42px] px-2.5 rounded-xl text-[13.5px] font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all whitespace-nowrap ${
            confirmReset
              ? 'bg-red-600 text-white border border-red-600 shadow-xs'
              : 'bg-white dark:bg-slate-900 hover:bg-red-50/70 dark:hover:bg-red-950/30 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700'
          }`}
        >
          <RotateCcw size={15} className={confirmReset ? 'shrink-0' : 'shrink-0 text-slate-500 dark:text-slate-400'} />
          <span>{confirmReset ? 'Confirmar?' : 'Zerar'}</span>
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onOpenNewProduct}
          className="min-h-[40px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/80 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[13px] font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all whitespace-nowrap"
        >
          <Plus size={15} className="text-blue-700 dark:text-blue-400 shrink-0" />
          <span>Novo produto</span>
        </button>

        <button
          type="button"
          onClick={onToggleOrganize}
          className={`min-h-[40px] px-2.5 rounded-xl border text-[13px] font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all whitespace-nowrap ${
            isOrganizing
              ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600 shadow-xs'
              : 'bg-slate-50 dark:bg-slate-900/80 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
          }`}
        >
          {isOrganizing ? (
            <>
              <Check size={15} className="shrink-0" />
              <span>Concluir</span>
            </>
          ) : (
            <>
              <ArrowUpDown size={15} className="text-slate-500 dark:text-slate-400 shrink-0" />
              <span>Organizar</span>
            </>
          )}
        </button>
      </div>
    </section>
  );
}
