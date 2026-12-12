import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Copy,
  FileText,
  Package,
  PackageCheck,
  Search,
  Share2,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { FixedProduct, LoadsConfig, PalletBreakdown, ProductItemState } from '../types/inventory';
import { copyTextToClipboard } from '../utils/export';
import {
  calcPalletBreakdown,
  calculateFleetPlanForLines,
  computeItemTotals,
  type FleetLineInput,
  formatDateBR,
  formatDecimalBR,
  formatDiffSigned,
  formatFaltaCopyLine,
  formatNumberBR,
  formatShortPalExpr,
  formatTimeBR,
  pluralize,
} from '../utils/formatters';
import { ShortfallSummary } from './ShortfallSummary';
import { AnimatedNumber } from './ui/AnimatedNumber';
import { Chip } from './ui/Chip';
import { EmptyState } from './ui/EmptyState';
import { SectionCard } from './ui/SectionCard';
import { StatusBadge } from './ui/StatusBadge';

interface AtualizadoTabProps {
  products: FixedProduct[];
  items: Record<string, ProductItemState>;
  loadsConfig: LoadsConfig;
  photos: Record<string, string>;
  onGoToProduct: (codigo: string) => void;
}

interface ActiveProductRow {
  product: FixedProduct;
  state: ProductItemState;
  totals: ReturnType<typeof computeItemTotals>;
  fpp: number;
  stockPal: PalletBreakdown;
  entradasPal: PalletBreakdown;
  saidasPal: PalletBreakdown;
  avariasPal: PalletBreakdown;
  totalComAvariasFardos: number;
  totalComAvariasPal: PalletBreakdown;
}

function formatPalShort(pal: PalletBreakdown): string {
  if (pal.fardos === 0) return '0 pal';
  if (pal.restantes === 0) return `${formatNumberBR(pal.completos)} pal`;
  if (pal.completos === 0) return `${formatNumberBR(pal.restantes)} fd`;
  return `${formatNumberBR(pal.completos)} pal + ${formatNumberBR(pal.restantes)} fd`;
}

export function AtualizadoTab({
  products,
  items,
  loadsConfig,
  photos,
  onGoToProduct,
}: AtualizadoTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [showZeroStock, setShowZeroStock] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const computed = useMemo(() => {
    const activeRows: ActiveProductRow[] = [];
    const zeroRows: ActiveProductRow[] = [];

    let totalFardos = 0;
    let totalPaletesCompletos = 0;
    let totalFardosRestantes = 0;
    let totalPaletesNecessarios = 0;
    let totalPaletesEquivalentes = 0;
    let totalEntradasFardos = 0;
    let totalEntradasCount = 0;
    let totalSaidasFardos = 0;
    let totalSaidasCount = 0;
    let totalAvariasFardos = 0;
    let totalAvariasPaletesNecessarios = 0;
    let totalInicialFardos = 0;
    let totalSapFardos = 0;
    let totalFaltaInicialFardos = 0;
    let totalFaltaSapFardos = 0;
    let totalFaltaPaletesNecessarios = 0;
    let totalFaltaPaletesCompletos = 0;
    let totalFaltaFardosRestantes = 0;
    let totalFaltaIncompleteCount = 0;
    let totalFaltaPaletesEquivalentes = 0;
    let totalSobraSapFardos = 0;
    let totalSobraPaletesCompletos = 0;
    let totalSobraFardosRestantes = 0;
    let totalSobraIncompleteCount = 0;
    let totalDiferencaFisicoSap = 0;
    let totalComparableContagem = 0;
    let totalComparableAvaria = 0;
    let totalComparableSap = 0;
    let totalComparableFaturado = 0;
    let totalComparableDevolucao = 0;
    let latestModifiedAt: number | null = null;
    const faltaLines: FleetLineInput[] = [];

    for (const product of products) {
      const state = items[product.codigo];
      if (!state) continue;

      const totals = computeItemTotals(state, loadsConfig);
      const fpp = totals.fardosPorPalete || product.defaultFardosPorPalete || 1;
      const positiveStock = Math.max(0, totals.totalFardos);
      const stockPal = calcPalletBreakdown(positiveStock, fpp);
      const entradasPal = calcPalletBreakdown(totals.entradasFardos, fpp);
      const saidasPal = calcPalletBreakdown(totals.saidasFardos, fpp);
      const avariasPal = calcPalletBreakdown(totals.avariasFardos, fpp);
      const sobraPal = calcPalletBreakdown(totals.excedenteSapFardos, fpp);
      const totalComAvariasFardos = positiveStock + totals.avariasFardos;
      const totalComAvariasPal = calcPalletBreakdown(totalComAvariasFardos, fpp);

      totalInicialFardos += totals.estoqueFisicoInicialFardos;
      totalEntradasFardos += totals.entradasFardos;
      totalEntradasCount += totals.entradasCount;
      totalSaidasFardos += totals.saidasFardos;
      totalSaidasCount += totals.saidasCount;
      totalAvariasFardos += totals.avariasFardos;
      totalAvariasPaletesNecessarios += avariasPal.necessarios;
      totalSapFardos += totals.estoqueSapFardos;
      if (!state.somarAoSap && totals.estoqueSapFardos > 0) {
        totalFaltaInicialFardos += totals.faltaInicialFardos;
        totalDiferencaFisicoSap += totals.diferencaFisicoSap;
        totalComparableContagem += totals.estoqueFisicoTotalFardos;
        totalComparableAvaria += totals.avariasFardos;
        totalComparableSap += totals.estoqueSapFardos;
        totalComparableFaturado += totals.faturadoFardos;
        totalComparableDevolucao += totals.devolucaoFardos;
      }
      totalFaltaSapFardos += totals.faltaSapFardos;
      totalFaltaPaletesNecessarios += totals.faltaPaletes.necessarios;
      totalFaltaPaletesCompletos += totals.faltaPaletes.completos;
      totalFaltaFardosRestantes += totals.faltaPaletes.restantes;
      totalFaltaPaletesEquivalentes += totals.faltaPaletes.equivalentes;
      if (totals.faltaPaletes.restantes > 0) totalFaltaIncompleteCount += 1;
      if (totals.faltaSapFardos > 0) {
        faltaLines.push({
          nome: `${product.codigo} ${product.descricao}`,
          fardos: totals.faltaSapFardos,
          fardosPorPalete: fpp,
        });
      }

      totalSobraSapFardos += totals.excedenteSapFardos;
      totalSobraPaletesCompletos += sobraPal.completos;
      totalSobraFardosRestantes += sobraPal.restantes;
      if (sobraPal.restantes > 0) totalSobraIncompleteCount += 1;

      if (state.lastModifiedAt && (!latestModifiedAt || state.lastModifiedAt > latestModifiedAt)) {
        latestModifiedAt = state.lastModifiedAt;
      }

      const row: ActiveProductRow = {
        product,
        state,
        totals,
        fpp,
        stockPal,
        entradasPal,
        saidasPal,
        avariasPal,
        totalComAvariasFardos,
        totalComAvariasPal,
      };

      if (totals.totalFardos !== 0) {
        activeRows.push(row);
        totalFardos += totals.totalFardos;
        totalPaletesCompletos += stockPal.completos;
        totalFardosRestantes += stockPal.restantes;
        totalPaletesNecessarios += stockPal.necessarios;
        totalPaletesEquivalentes += stockPal.equivalentes;
      } else {
        zeroRows.push(row);
      }
    }

    const totalFaltaFrota = calculateFleetPlanForLines(
      faltaLines,
      loadsConfig.carretaPaletes,
      loadsConfig.trukPaletes,
      loadsConfig.maxCarretas,
      loadsConfig.maxTruks,
    );

    const totalFaltaPaletes: PalletBreakdown = {
      fardos: totalFaltaSapFardos,
      fardosPorPalete: 1,
      completos: totalFaltaPaletesCompletos,
      restantes: totalFaltaFardosRestantes,
      necessarios: totalFaltaPaletesNecessarios,
      equivalentes: totalFaltaPaletesEquivalentes,
    };

    return {
      activeRows,
      zeroRows,
      totalFardos,
      totalPaletesCompletos,
      totalFardosRestantes,
      totalPaletesNecessarios,
      totalPaletesEquivalentes,
      totalEntradasFardos,
      totalEntradasCount,
      totalSaidasFardos,
      totalSaidasCount,
      totalAvariasFardos,
      totalAvariasPaletesNecessarios,
      totalInicialFardos,
      totalSapFardos,
      totalFaltaInicialFardos,
      totalDiferencaFisicoSap,
      totalFaltaSapFardos,
      totalFaltaPaletesNecessarios,
      totalFaltaPaletesCompletos,
      totalFaltaFardosRestantes,
      totalFaltaIncompleteCount,
      totalFaltaPaletes,
      totalFaltaFrota,
      totalSobraSapFardos,
      totalSobraPaletesCompletos,
      totalSobraFardosRestantes,
      totalSobraIncompleteCount,
      totalComparableContagem,
      totalComparableAvaria,
      totalComparableSap,
      totalComparableFaturado,
      totalComparableDevolucao,
      latestModifiedAt,
    };
  }, [products, items, loadsConfig]);

  const visibleRows = useMemo(() => {
    const base = showZeroStock ? [...computed.activeRows, ...computed.zeroRows] : computed.activeRows;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (r) =>
        r.product.codigo.toLowerCase().includes(q) ||
        r.product.descricao.toLowerCase().includes(q),
    );
  }, [computed.activeRows, computed.zeroRows, showZeroStock, searchQuery]);

  const buildUpdatedSummaryText = (): string => {
    const now = new Date();
    const header = `ESTOQUE ATUALIZADO — ${formatDateBR(now)} ${formatTimeBR(now.getTime())}`;
    const lines: string[] = [
      header,
      `Paletes ocupados: ${formatNumberBR(computed.totalPaletesNecessarios)} (${formatNumberBR(computed.totalPaletesCompletos)} pal + ${formatNumberBR(computed.totalFardosRestantes)} fd)`,
      `Estoque atualizado: ${formatNumberBR(computed.totalFardos)} fardos`,
      `Entradas: +${formatNumberBR(computed.totalEntradasFardos)} fd | Saídas: -${formatNumberBR(computed.totalSaidasFardos)} fd | Avarias: ${formatNumberBR(computed.totalAvariasFardos)} fd`,
    ];

    if (computed.totalFaltaSapFardos > 0) {
      lines.push(
        formatFaltaCopyLine(
          computed.totalFaltaSapFardos,
          computed.totalFaltaPaletes,
          computed.totalFaltaFrota,
        ),
      );
    }
    if (computed.totalSobraSapFardos > 0) {
      const sobraStr = formatShortPalExpr(
        computed.totalSobraPaletesCompletos,
        computed.totalSobraFardosRestantes,
      );
      lines.push(`Sobra SAP +${formatNumberBR(computed.totalSobraSapFardos)} fd | ${sobraStr}`);
    }
    if (
      computed.totalSapFardos > 0 &&
      computed.totalFaltaSapFardos === 0 &&
      computed.totalSobraSapFardos === 0
    ) {
      lines.push('✓ Conferido');
    }
    lines.push('');

    if (computed.activeRows.length === 0) {
      lines.push('Nenhum produto com estoque no momento.');
      return lines.join('\n');
    }

    for (const row of computed.activeRows) {
      const { product, state, totals, fpp, stockPal, totalComAvariasFardos, totalComAvariasPal } =
        row;
      const palLabel =
        totals.totalFardos < 0
          ? `Saldo negativo (${formatNumberBR(totals.totalFardos)} fd)`
          : `${formatPalShort(stockPal)} (${formatNumberBR(stockPal.necessarios)} pal ocup.)`;
      const parts = [
        `${product.codigo} ${product.descricao}`,
        `  Estoque: ${formatNumberBR(totals.totalFardos)} fd | Paletes: ${palLabel}`,
        `  Inicial: ${formatNumberBR(totals.estoqueFisicoInicialFardos)} fd | Entradas: +${formatNumberBR(totals.entradasFardos)} | Saídas: -${formatNumberBR(totals.saidasFardos)} | Avarias: ${formatNumberBR(totals.avariasFardos)}${
          totals.faturadoFardos > 0 ? ` | Faturado: ${formatNumberBR(totals.faturadoFardos)} fd` : ''
        }${
          totals.devolucaoFardos > 0 ? ` | Devolução: ${formatNumberBR(totals.devolucaoFardos)} fd` : ''
        }`,
      ];
      if (totals.avariasFardos > 0) {
        parts.push(
          `  Total c/ avarias: ${formatNumberBR(totalComAvariasFardos)} fd (${formatPalShort(totalComAvariasPal)})`,
        );
      }
      if (!state.somarAoSap && totals.estoqueSapFardos > 0) {
        if (totals.faltaSapFardos > 0) {
          parts.push(
            `  ${formatFaltaCopyLine(totals.faltaSapFardos, totals.faltaPaletes, totals.faltaFrota)}`,
          );
        } else if (totals.excedenteSapFardos > 0) {
          const sobraPal = calcPalletBreakdown(totals.excedenteSapFardos, fpp);
          parts.push(
            `  Sobra SAP +${formatNumberBR(totals.excedenteSapFardos)} fd (${formatShortPalExpr(sobraPal.completos, sobraPal.restantes)})`,
          );
        } else {
          parts.push('  ✓ Conferido');
        }
      }
      lines.push(parts.join('\n'));
    }

    return lines.join('\n');
  };

  const handleCopySummary = async () => {
    const ok = await copyTextToClipboard(buildUpdatedSummaryText());
    if (ok) {
      setCopied(true);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleWhatsAppShare = () => {
    const url = `https://wa.me/?text=${encodeURIComponent(buildUpdatedSummaryText())}`;
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // Composition bar segments
  const compBase = Math.max(0, computed.totalInicialFardos);
  const compEnt = Math.max(0, computed.totalEntradasFardos);
  const compSai = Math.max(0, computed.totalSaidasFardos);
  const compAv = Math.max(0, computed.totalAvariasFardos);
  const compTotal = compBase + compEnt + compSai + compAv;

  const pct = (val: number) => (compTotal > 0 ? Math.round((val / compTotal) * 100) : 0);

  return (
    <div className="space-y-3">
      {/* Resumo Geral Atualizado */}
      <SectionCard
        title="Estoque atualizado"
        icon={<PackageCheck size={17} />}
        headerRight={
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 font-mono-num">
            {pluralize(computed.activeRows.length, 'ativo', 'ativos')}
            {computed.latestModifiedAt ? ` · ${formatTimeBR(computed.latestModifiedAt)}` : ''}
          </span>
        }
      >
        <div className="space-y-3">
          {/* 3 números principais em destaque */}
          <div className="grid grid-cols-2 min-[430px]:grid-cols-3 gap-2">
            <div className="rounded-[12px] bg-[#0F172A] dark:bg-[#1E293B] text-white p-2.5 text-center">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                Paletes
              </div>
              <div className="text-[clamp(20px,5.8vw,28px)] font-bold leading-none mt-1 break-words">
                <AnimatedNumber value={computed.totalPaletesNecessarios} />
              </div>
              <div className="text-[11px] font-mono-num text-slate-300 mt-1">
                {formatDecimalBR(computed.totalPaletesEquivalentes, 1)} eq.
              </div>
            </div>

            <div className="rounded-[12px] bg-[#2563EB] text-white p-2.5 text-center shadow-xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-blue-100">
                Fardos
              </div>
              <div className="text-[clamp(20px,5.8vw,28px)] font-bold leading-none mt-1 break-words">
                <AnimatedNumber value={computed.totalFardos} />
              </div>
              <div className="text-[11px] font-mono-num text-blue-100 mt-1">
                Inic. {formatNumberBR(computed.totalInicialFardos)}
              </div>
            </div>

            <div className="col-span-2 min-[430px]:col-span-1 rounded-[12px] border border-orange-300/80 dark:border-orange-800/70 bg-orange-50/80 dark:bg-orange-950/35 p-2.5 text-center">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#C2410C] dark:text-orange-300">
                Avarias
              </div>
              <div className="text-[clamp(20px,5.8vw,28px)] font-bold leading-none mt-1 text-[#C2410C] dark:text-orange-300 break-words">
                <AnimatedNumber value={computed.totalAvariasFardos} />
              </div>
              <div className="text-[11px] font-mono-num text-[#C2410C]/85 dark:text-orange-300/85 mt-1">
                {formatNumberBR(computed.totalAvariasPaletesNecessarios)} pal
              </div>
            </div>
          </div>

          {/* Barra de composição empilhada do estoque */}
          <div className="rounded-[12px] border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <span>Composição do estoque</span>
              <span className="font-mono-num">
                {compTotal > 0 ? `${formatNumberBR(compTotal)} fd mov.` : 'Sem movimentação'}
              </span>
            </div>

            <div className="h-3 w-full rounded-full overflow-hidden bg-slate-200 dark:bg-slate-800 flex">
              {compTotal > 0 ? (
                <>
                  {compBase > 0 && (
                    <div
                      style={{ width: `${(compBase / compTotal) * 100}%` }}
                      className="h-full bg-[#2563EB]"
                      title={`Inicial: ${formatNumberBR(compBase)} fd`}
                    />
                  )}
                  {compEnt > 0 && (
                    <div
                      style={{ width: `${(compEnt / compTotal) * 100}%` }}
                      className="h-full bg-emerald-500"
                      title={`Entradas: ${formatNumberBR(compEnt)} fd`}
                    />
                  )}
                  {compSai > 0 && (
                    <div
                      style={{ width: `${(compSai / compTotal) * 100}%` }}
                      className="h-full bg-red-500"
                      title={`Saídas: ${formatNumberBR(compSai)} fd`}
                    />
                  )}
                  {compAv > 0 && (
                    <div
                      style={{ width: `${(compAv / compTotal) * 100}%` }}
                      className="h-full bg-[#C2410C]"
                      title={`Avarias: ${formatNumberBR(compAv)} fd`}
                    />
                  )}
                </>
              ) : (
                <div className="h-full w-full bg-slate-200 dark:bg-slate-800" />
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold font-mono-num">
              <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200">
                <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB]" />
                Inic. {pct(compBase)}%
              </span>
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                +{formatNumberBR(compEnt)} Ent.
              </span>
              <span className="inline-flex items-center gap-1 text-red-700 dark:text-red-400">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
                −{formatNumberBR(compSai)} Saí.
              </span>
              <span className="inline-flex items-center gap-1 text-[#C2410C] dark:text-orange-400">
                <span className="w-2.5 h-2.5 rounded-full bg-[#C2410C]" />
                {formatNumberBR(compAv)} Av.
              </span>
            </div>
          </div>

          {/* Falta p/ completar SAP / Sobra vs SAP / Conferido */}
          {(computed.totalFaltaSapFardos > 0 ||
            computed.totalSobraSapFardos > 0 ||
            computed.totalSapFardos > 0) && (
            <ShortfallSummary
              faltaSapFardos={computed.totalFaltaSapFardos}
              excedenteSapFardos={computed.totalSobraSapFardos}
              fardosPorPalete={1}
              faltaPaletes={computed.totalFaltaPaletes}
              faltaFrota={computed.totalFaltaFrota}
              loadsConfig={loadsConfig}
              sobraCompletosOverride={computed.totalSobraPaletesCompletos}
              sobraRestantesOverride={computed.totalSobraFardosRestantes}
              formulaContext={{
                contagem: computed.totalComparableContagem,
                avaria: computed.totalComparableAvaria,
                sap: computed.totalComparableSap,
                faturado: computed.totalComparableFaturado,
                devolucao: computed.totalComparableDevolucao,
              }}
            />
          )}

          {/* Ações rápidas */}
          <div className="grid grid-cols-2 gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={handleCopySummary}
              className="min-h-[44px] px-3 rounded-[12px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-[13px] font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              {copied ? (
                <>
                  <Check size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="text-emerald-700 dark:text-emerald-400">Copiado!</span>
                </>
              ) : (
                <>
                  <Copy size={15} className="text-slate-500 dark:text-slate-400 shrink-0" />
                  <span>Copiar resumo</span>
                </>
              )}
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={handleWhatsAppShare}
              className="min-h-[44px] px-3 rounded-[12px] bg-emerald-600 hover:bg-emerald-700 text-white text-[13px] font-bold flex items-center justify-center gap-1.5 transition-colors shadow-xs"
            >
              <Share2 size={15} className="shrink-0" />
              <span>WhatsApp</span>
            </motion.button>
          </div>
        </div>
      </SectionCard>

      {/* Busca rápida dentro dos produtos em estoque */}
      {(computed.activeRows.length > 0 || showZeroStock) && (
        <div className="relative">
          <Search
            size={18}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 pointer-events-none"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filtrar produtos em estoque..."
            aria-label="Filtrar produtos em estoque"
            className="w-full min-h-[48px] pl-11 pr-12 rounded-[16px] bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 text-[14px] font-medium text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#2563EB] shadow-[var(--shadow-card)]"
          />
          {searchQuery !== '' && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Limpar filtro"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center rounded-[12px] text-slate-500 dark:text-slate-400"
            >
              <X size={18} />
            </button>
          )}
        </div>
      )}

      {/* Linhas compactas de produtos atualizados */}
      {visibleRows.length === 0 ? (
        <EmptyState
          icon={<PackageCheck size={26} />}
          title={
            searchQuery.trim()
              ? 'Nenhum item encontrado'
              : 'Nenhum produto com estoque no momento'
          }
          description={
            searchQuery.trim()
              ? 'Tente buscar por outro código ou descrição.'
              : 'Lance o estoque ou movimentações na aba Conferência para acompanhar aqui.'
          }
        />
      ) : (
        <div className="space-y-2.5">
          {visibleRows.map((row) => {
            const {
              product,
              state,
              totals,
              fpp,
              stockPal,
              totalComAvariasFardos,
              totalComAvariasPal,
            } = row;
            const photo = photos[product.codigo];
            const isZero = totals.totalFardos === 0;
            const isNegative = totals.totalFardos < 0;
            const hasComparableSap =
              !state.somarAoSap &&
              (totals.estoqueSapFardos > 0 || totals.estoqueFisicoTotalFardos !== 0);

            return (
              <motion.article
                key={product.codigo}
                whileTap={{ scale: 0.99 }}
                className={`bg-white dark:bg-[#111827] border rounded-[16px] p-3 sm:p-3.5 shadow-[var(--shadow-card)] space-y-2.5 ${
                  isZero
                    ? 'border-slate-200 dark:border-slate-800 opacity-80'
                    : isNegative
                      ? 'border-red-300 dark:border-red-800'
                      : 'border-slate-200/90 dark:border-slate-800'
                }`}
              >
                {/* Linha principal clicável -> abre na Conferência */}
                <button
                  type="button"
                  onClick={() => onGoToProduct(product.codigo)}
                  className="w-full flex items-start gap-2.5 sm:gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-[12px]"
                >
                  {photo ? (
                    <img
                      src={photo}
                      alt={product.descricao}
                      className="w-[48px] h-[48px] rounded-[12px] object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                    />
                  ) : (
                    <div className="w-[48px] h-[48px] rounded-[12px] bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 flex items-center justify-center shrink-0">
                      <Package size={20} />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-x-2 gap-y-0.5 flex-wrap">
                      <span className="text-[15px] font-bold font-mono-num text-slate-900 dark:text-slate-50">
                        {product.codigo}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 font-mono-num">
                        {fpp} fd/pal
                      </span>
                    </div>
                    <div
                      title={product.descricao}
                      className="text-[13.5px] sm:text-[14px] font-semibold text-slate-700 dark:text-slate-200 leading-snug break-words"
                    >
                      {product.descricao}
                    </div>
                  </div>

                  <div className="text-right shrink-0 max-w-[44%]">
                    {isNegative ? (
                      <StatusBadge variant="erro" label={`${formatNumberBR(totals.totalFardos)} fd`} />
                    ) : (
                      <>
                        <div className="text-[14px] sm:text-[16px] font-bold font-mono-num text-slate-900 dark:text-slate-50 leading-tight break-words">
                          {formatPalShort(stockPal)}
                        </div>
                        <div className="text-[11px] font-semibold font-mono-num text-slate-500 dark:text-slate-400">
                          {formatNumberBR(totals.totalFardos)} fd
                        </div>
                      </>
                    )}
                  </div>
                </button>

                {/* Chips de Entradas, Saídas, Avarias e Faturado */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <Chip
                    tone="green"
                    compact
                    icon={<ArrowDownLeft size={12} />}
                  >
                    <span className="font-mono-num">
                      +{formatNumberBR(totals.entradasFardos)}
                    </span>{' '}
                    Ent.
                  </Chip>

                  <Chip tone="red" compact icon={<ArrowUpRight size={12} />}>
                    <span className="font-mono-num">−{formatNumberBR(totals.saidasFardos)}</span>{' '}
                    Saí.
                  </Chip>

                  <Chip tone="orange" compact icon={<AlertTriangle size={12} />}>
                    <span className="font-mono-num">{formatNumberBR(totals.avariasFardos)}</span>{' '}
                    Av.
                  </Chip>

                  {totals.faturadoFardos > 0 && (
                    <Chip tone="blue" compact icon={<FileText size={12} />}>
                      Fat.{' '}
                      <span className="font-mono-num">{formatNumberBR(totals.faturadoFardos)}</span>
                    </Chip>
                  )}

                  {totals.devolucaoFardos > 0 && (
                    <Chip tone="neutral" compact>
                      Dev.{' '}
                      <span className="font-mono-num">
                        {formatNumberBR(totals.devolucaoFardos)}
                      </span>
                    </Chip>
                  )}
                </div>

                {/* Falta / Sobra / Conferido */}
                {!state.somarAoSap && totals.estoqueSapFardos > 0 && (
                  <ShortfallSummary
                    faltaSapFardos={totals.faltaSapFardos}
                    excedenteSapFardos={totals.excedenteSapFardos}
                    fardosPorPalete={fpp}
                    faltaPaletes={totals.faltaPaletes}
                    faltaFrota={totals.faltaFrota}
                    loadsConfig={loadsConfig}
                    formulaContext={{
                      contagem: totals.estoqueFisicoTotalFardos,
                      avaria: totals.avariasFardos,
                      sap: totals.estoqueSapFardos,
                      faturado: totals.faturadoFardos,
                      devolucao: totals.devolucaoFardos,
                    }}
                  />
                )}

                {/* Detalhes complementares */}
                {(totals.avariasFardos > 0 || (hasComparableSap && totals.estoqueSapFardos > 0)) && (
                  <div className="rounded-[12px] bg-slate-50 dark:bg-slate-900/75 border border-slate-200/70 dark:border-slate-800 px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300 space-y-1 font-mono-num">
                    {totals.avariasFardos > 0 && (
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span>
                          Avarias:{' '}
                          <strong className="text-[#C2410C] dark:text-orange-400">
                            fís. {formatNumberBR(totals.avariasFisicoFardos)} + lanç.{' '}
                            {formatNumberBR(totals.avariasMovFardos)}
                          </strong>
                        </span>
                        <span>
                          c/ avarias:{' '}
                          <strong className="text-slate-900 dark:text-slate-50">
                            {formatPalShort(totalComAvariasPal)} (
                            {formatNumberBR(totalComAvariasFardos)} fd)
                          </strong>
                        </span>
                      </div>
                    )}

                    {hasComparableSap && totals.estoqueSapFardos > 0 && (
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span>
                          SAP:{' '}
                          <strong className="text-slate-900 dark:text-slate-50">
                            {formatNumberBR(totals.estoqueSapFardos)} fd
                          </strong>
                        </span>
                        <span
                          className={`font-bold ${
                            totals.diferencaFisicoSap < 0
                              ? 'text-[#DC2626] dark:text-red-400'
                              : totals.diferencaFisicoSap > 0
                                ? 'text-amber-700 dark:text-amber-300'
                                : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          Dif.: {formatDiffSigned(totals.diferencaFisicoSap)} fd
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </motion.article>
            );
          })}
        </div>
      )}

      {/* Rodapé sobre produtos com estoque zerado */}
      {computed.zeroRows.length > 0 && (
        <div className="flex items-center justify-center gap-2 py-2 text-[12px] text-slate-500 dark:text-slate-400">
          <span>
            {showZeroStock
              ? `Exibindo também ${pluralize(computed.zeroRows.length, 'produto zerado', 'produtos zerados')}`
              : `${pluralize(computed.zeroRows.length, 'produto zerado oculto', 'produtos zerados ocultos')}`}
          </span>
          <button
            type="button"
            onClick={() => setShowZeroStock((v) => !v)}
            className="min-h-[36px] px-2 font-bold text-[#2563EB] dark:text-blue-400 underline underline-offset-2"
          >
            {showZeroStock ? 'Ocultar zerados' : 'Mostrar'}
          </button>
        </div>
      )}
    </div>
  );
}
