import { Check, Copy, Download, FileSpreadsheet } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { FixedProduct, LoadsConfig, ProductItemState } from '../types/inventory';
import {
  buildFaturadoCopyText,
  copyTextToClipboard,
  exportFaturadoToExcel,
} from '../utils/export';
import {
  computeItemTotals,
  formatDiffSigned,
  formatNumberBR,
  parseOptionalInt,
} from '../utils/formatters';
import { createEmptyItemState } from '../utils/storage';
import { SectionCard } from './ui/SectionCard';

interface FaturadoTabProps {
  products: FixedProduct[];
  items: Record<string, ProductItemState>;
  loadsConfig: LoadsConfig;
  onUpdateFaturado: (
    codigo: string,
    field: 'paletes' | 'fardos' | 'total',
    value: number | null,
  ) => void;
  onUpdateDevolucao: (
    codigo: string,
    field: 'paletes' | 'fardos' | 'total',
    value: number | null,
  ) => void;
}

export function FaturadoTab({
  products,
  items,
  loadsConfig,
  onUpdateFaturado,
  onUpdateDevolucao,
}: FaturadoTabProps) {
  const [copied, setCopied] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const dlTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      if (dlTimerRef.current) window.clearTimeout(dlTimerRef.current);
    };
  }, []);

  const computed = useMemo(() => {
    let sumSap = 0;
    let sumContagem = 0;
    let sumAvaria = 0;
    let sumFaturado = 0;
    let sumDevolucao = 0;
    let sumDiferenca = 0;

    const rows = products.map((product) => {
      const state = items[product.codigo] ?? createEmptyItemState(product);
      const totals = computeItemTotals(state, loadsConfig);

      sumSap += totals.estoqueSapFardos;
      sumContagem += totals.estoqueFisicoTotalFardos;
      sumAvaria += totals.avariasFardos;
      sumFaturado += totals.faturadoFardos;
      sumDevolucao += totals.devolucaoFardos;
      sumDiferenca += totals.diferencaFisicoSap;

      return {
        product,
        state,
        totals,
      };
    });

    return {
      rows,
      sumSap,
      sumContagem,
      sumAvaria,
      sumFaturado,
      sumDevolucao,
      sumDiferenca,
    };
  }, [products, items, loadsConfig]);

  const handleCopy = async () => {
    const text = buildFaturadoCopyText(products, items, loadsConfig);
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopied(true);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDownload = async () => {
    await exportFaturadoToExcel(products, items, loadsConfig);
    setDownloaded(true);
    if (dlTimerRef.current) window.clearTimeout(dlTimerRef.current);
    dlTimerRef.current = window.setTimeout(() => setDownloaded(false), 2000);
  };

  const getDiffCellStyle = (dif: number) => {
    if (dif === 0) {
      return 'bg-emerald-50/90 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300';
    }
    if (dif < 0) {
      return 'bg-rose-50/95 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300';
    }
    return 'bg-amber-50/95 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300';
  };

  return (
    <div className="space-y-3">
      {/* Cabeçalho da aba com ações rápidas */}
      <SectionCard
        title="Conferência de Faturado"
        icon={<FileSpreadsheet size={17} />}
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <p className="text-[12px] font-medium text-slate-500 dark:text-slate-400 font-mono-num">
            Diferença = Contagem + Avaria − SAP − Faturado − Devolução
          </p>

          <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={handleCopy}
              className="min-h-[44px] px-4 rounded-[12px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-[13px] font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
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
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={handleDownload}
              className="min-h-[44px] px-4 rounded-[12px] bg-[#2563EB] hover:bg-blue-700 text-white text-[13px] font-bold flex items-center justify-center gap-1.5 transition-colors shadow-xs whitespace-nowrap"
            >
              {downloaded ? (
                <>
                  <Check size={16} className="shrink-0" />
                  <span>Baixado!</span>
                </>
              ) : (
                <>
                  <Download size={15} className="shrink-0" />
                  <span>Baixar Excel</span>
                </>
              )}
            </motion.button>
          </div>
        </div>
      </SectionCard>

      {/* Planilha */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-[16px] shadow-[var(--shadow-card)] overflow-hidden">
        <div className="overflow-x-auto max-h-[70dvh]">
          <table className="w-full border-collapse text-[13px] font-mono-num">
            <thead className="sticky top-0 z-20">
              <tr className="bg-[#0F172A] text-white">
                <th
                  scope="col"
                  className="sticky left-0 z-30 bg-[#0F172A] text-left px-2 sm:px-3 py-3 text-[11px] font-sans font-bold uppercase tracking-wider whitespace-nowrap border-r border-slate-800 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.3)]"
                >
                  Código
                </th>
                <th
                  scope="col"
                  className="text-left px-3 py-3 text-[11px] font-sans font-bold uppercase tracking-wider whitespace-nowrap"
                >
                  Descrição
                </th>
                <th
                  scope="col"
                  className="text-center px-2.5 py-3 text-[11px] font-sans font-bold uppercase tracking-wider whitespace-nowrap"
                >
                  Un
                </th>
                <th
                  scope="col"
                  className="text-right px-2.5 py-3 text-[11px] font-sans font-bold uppercase tracking-wider whitespace-nowrap"
                >
                  Paletiz.
                </th>
                <th
                  scope="col"
                  className="text-right px-2.5 py-3 text-[11px] font-sans font-bold uppercase tracking-wider whitespace-nowrap"
                >
                  Est. SAP
                </th>
                <th
                  scope="col"
                  className="text-right px-2.5 py-3 text-[11px] font-sans font-bold uppercase tracking-wider whitespace-nowrap"
                >
                  Contagem
                </th>
                <th
                  scope="col"
                  className="text-right px-2.5 py-3 text-[11px] font-sans font-bold uppercase tracking-wider whitespace-nowrap"
                >
                  Avaria
                </th>
                <th
                  scope="col"
                  className="text-center px-2.5 py-3 text-[11px] font-sans font-bold uppercase tracking-wider whitespace-nowrap"
                >
                  Faturado
                </th>
                <th
                  scope="col"
                  className="text-center px-2.5 py-3 text-[11px] font-sans font-bold uppercase tracking-wider whitespace-nowrap"
                >
                  Devolução
                </th>
                <th
                  scope="col"
                  className="text-right px-3 py-3 text-[11px] font-sans font-bold uppercase tracking-wider whitespace-nowrap"
                >
                  Diferença
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
              {computed.rows.map(({ product, state, totals }, idx) => {
                const isEven = idx % 2 === 0;
                const rowBg = isEven
                  ? 'bg-white dark:bg-[#111827]'
                  : 'bg-[#F8FAFC] dark:bg-[#161F33]';
                const dif = totals.diferencaFisicoSap;

                const hasFatInput =
                  (state.faturado?.paletes !== null && state.faturado?.paletes !== undefined) ||
                  (state.faturado?.fardos !== null && state.faturado?.fardos !== undefined);
                const hasDevInput =
                  (state.devolucao?.paletes !== null && state.devolucao?.paletes !== undefined) ||
                  (state.devolucao?.fardos !== null && state.devolucao?.fardos !== undefined);

                return (
                  <tr key={product.codigo} className={rowBg}>
                    <td
                      className={`sticky left-0 z-10 ${rowBg} px-2 sm:px-3 py-2 text-[12.5px] sm:text-[13px] font-bold text-slate-900 dark:text-slate-50 whitespace-nowrap border-r border-slate-200/80 dark:border-slate-800 shadow-[2px_0_4px_-2px_rgba(15,23,42,0.08)]`}
                    >
                      {product.codigo}
                    </td>
                    <td className="px-3 py-2 text-left font-sans text-[13px] font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">
                      {product.descricao}
                    </td>
                    <td className="px-2.5 py-2 text-center text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {product.unidade || '—'}
                    </td>
                    <td className="px-2.5 py-2 text-right text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {formatNumberBR(totals.fardosPorPalete)}
                    </td>
                    <td className="px-2.5 py-2 text-right font-semibold text-slate-900 dark:text-slate-50 whitespace-nowrap">
                      {formatNumberBR(totals.estoqueSapFardos)}
                    </td>
                    <td className="px-2.5 py-2 text-right font-semibold text-slate-900 dark:text-slate-50 whitespace-nowrap">
                      {formatNumberBR(totals.estoqueFisicoTotalFardos)}
                    </td>
                    <td className="px-2.5 py-2 text-right font-semibold text-[#C2410C] dark:text-orange-400 whitespace-nowrap">
                      {formatNumberBR(totals.avariasFardos)}
                    </td>
                    <td className="px-2 py-1.5 text-center whitespace-nowrap">
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        placeholder="0"
                        onFocus={(e) => e.currentTarget.select()}
                        aria-label={`Faturado ${product.codigo}`}
                        value={hasFatInput ? String(totals.faturadoFardos) : ''}
                        onChange={(e) =>
                          onUpdateFaturado(
                            product.codigo,
                            'total',
                            parseOptionalInt(e.target.value),
                          )
                        }
                        className="w-[88px] sm:w-[96px] min-h-[44px] px-2.5 rounded-[12px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 text-[14px] font-bold text-right font-mono-num focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                      />
                    </td>
                    <td className="px-2 py-1.5 text-center whitespace-nowrap">
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        placeholder="0"
                        onFocus={(e) => e.currentTarget.select()}
                        aria-label={`Devolução ${product.codigo}`}
                        value={hasDevInput ? String(totals.devolucaoFardos) : ''}
                        onChange={(e) =>
                          onUpdateDevolucao(
                            product.codigo,
                            'total',
                            parseOptionalInt(e.target.value),
                          )
                        }
                        className="w-[88px] sm:w-[96px] min-h-[44px] px-2.5 rounded-[12px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 text-[14px] font-bold text-right font-mono-num focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                      />
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-bold whitespace-nowrap ${getDiffCellStyle(dif)}`}
                    >
                      {formatDiffSigned(dif)}
                    </td>
                  </tr>
                );
              })}
            </tbody>

            <tfoot className="sticky bottom-0 z-20">
              <tr className="bg-slate-100 dark:bg-[#1E293B] border-t-2 border-slate-300 dark:border-slate-700 font-bold text-slate-900 dark:text-slate-50 shadow-[0_-2px_6px_rgba(15,23,42,0.08)]">
                <td className="sticky left-0 z-30 bg-slate-100 dark:bg-[#1E293B] px-2 sm:px-3 py-3 text-left font-sans text-[12px] uppercase tracking-wider whitespace-nowrap border-r border-slate-200 dark:border-slate-700 shadow-[2px_0_4px_-2px_rgba(15,23,42,0.08)]">
                  TOTAL
                </td>
                <td className="px-3 py-3 text-left font-sans text-[12px] text-slate-500 dark:text-slate-400 font-medium whitespace-nowrap">
                  {computed.rows.length} {computed.rows.length === 1 ? 'produto' : 'produtos'}
                </td>
                <td className="px-2.5 py-3 text-center text-slate-400 dark:text-slate-500 whitespace-nowrap">
                  —
                </td>
                <td className="px-2.5 py-3 text-right text-slate-400 dark:text-slate-500 whitespace-nowrap">
                  —
                </td>
                <td className="px-2.5 py-3 text-right whitespace-nowrap">
                  {formatNumberBR(computed.sumSap)}
                </td>
                <td className="px-2.5 py-3 text-right whitespace-nowrap">
                  {formatNumberBR(computed.sumContagem)}
                </td>
                <td className="px-2.5 py-3 text-right text-[#C2410C] dark:text-orange-400 whitespace-nowrap">
                  {formatNumberBR(computed.sumAvaria)}
                </td>
                <td className="px-2.5 py-3 text-right whitespace-nowrap">
                  {formatNumberBR(computed.sumFaturado)}
                </td>
                <td className="px-2.5 py-3 text-right whitespace-nowrap">
                  {formatNumberBR(computed.sumDevolucao)}
                </td>
                <td
                  className={`px-3 py-3 text-right font-bold whitespace-nowrap ${getDiffCellStyle(computed.sumDiferenca)}`}
                >
                  {formatDiffSigned(computed.sumDiferenca)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
}
