import { ArrowUpRight, Check, Copy, PackageCheck, Search, Share2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { FixedProduct, LoadsConfig, PalletBreakdown, ProductItemState } from '../types/inventory';
import { copyTextToClipboard } from '../utils/export';
import {
  calcPalletBreakdown,
  calculateFleetPlan,
  computeItemTotals,
  formatDateBR,
  formatDecimalBR,
  formatNumberBR,
  formatTimeBR,
  pluralize,
} from '../utils/formatters';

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
    let totalFaltaSapFardos = 0;
    let totalFaltaPaletesNecessarios = 0;
    let totalFaltaPaletesCompletos = 0;
    let totalFaltaFardosRestantes = 0;
    let latestModifiedAt: number | null = null;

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
      totalFaltaSapFardos += totals.faltaSapFardos;
      totalFaltaPaletesNecessarios += totals.faltaPaletes.necessarios;
      totalFaltaPaletesCompletos += totals.faltaPaletes.completos;
      totalFaltaFardosRestantes += totals.faltaPaletes.restantes;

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

    const totalFaltaFrota = calculateFleetPlan(
      totalFaltaPaletesNecessarios,
      loadsConfig.carretaPaletes,
      loadsConfig.trukPaletes,
      loadsConfig.maxCarretas,
      loadsConfig.maxTruks,
    );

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
      totalFaltaSapFardos,
      totalFaltaPaletesNecessarios,
      totalFaltaPaletesCompletos,
      totalFaltaFardosRestantes,
      totalFaltaFrota,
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
      `Paletes ocupados: ${formatNumberBR(computed.totalPaletesNecessarios)} (${formatNumberBR(computed.totalPaletesCompletos)} completos + ${formatNumberBR(computed.totalFardosRestantes)} fd soltos)`,
      `Estoque atualizado: ${formatNumberBR(computed.totalFardos)} fardos`,
      `Entradas: +${formatNumberBR(computed.totalEntradasFardos)} fd | Saídas: -${formatNumberBR(computed.totalSaidasFardos)} fd | Avarias: ${formatNumberBR(computed.totalAvariasFardos)} fd`,
    ];

    if (computed.totalFaltaSapFardos > 0) {
      lines.push(
        `Falta p/ completar SAP: ${formatNumberBR(computed.totalFaltaSapFardos)} fd | ${formatNumberBR(computed.totalFaltaPaletesNecessarios)} pal (${computed.totalFaltaPaletesCompletos}c + ${computed.totalFaltaFardosRestantes}fd) | ${computed.totalFaltaFrota.carretas} carreta(s) + ${computed.totalFaltaFrota.truks} TRUK(s)`,
      );
    }
    lines.push('');

    if (computed.activeRows.length === 0) {
      lines.push('Nenhum produto com estoque no momento.');
      return lines.join('\n');
    }

    for (const row of computed.activeRows) {
      const { product, state, totals, stockPal, totalComAvariasFardos, totalComAvariasPal } = row;
      const palLabel =
        totals.totalFardos < 0
          ? `Saldo negativo (${formatNumberBR(totals.totalFardos)} fd)`
          : `${formatPalShort(stockPal)} (${formatNumberBR(stockPal.necessarios)} pal ocup.)`;
      const parts = [
        `${product.codigo} ${product.descricao}`,
        `  Estoque: ${formatNumberBR(totals.totalFardos)} fd | Paletes: ${palLabel}`,
        `  Inicial: ${formatNumberBR(totals.estoqueFisicoInicialFardos)} fd | Entradas: +${formatNumberBR(totals.entradasFardos)} | Saídas: -${formatNumberBR(totals.saidasFardos)} | Avarias: ${formatNumberBR(totals.avariasFardos)}`,
      ];
      if (totals.avariasFardos > 0) {
        parts.push(
          `  Total c/ avarias: ${formatNumberBR(totalComAvariasFardos)} fd (${formatPalShort(totalComAvariasPal)})`,
        );
      }
      if (!state.somarAoSap && totals.faltaSapFardos > 0) {
        parts.push(
          `  Falta p/ SAP: ${formatNumberBR(totals.faltaSapFardos)} fd | ${formatNumberBR(totals.faltaPaletes.necessarios)} pal (${totals.faltaPaletes.completos}c + ${totals.faltaPaletes.restantes}fd) | ${totals.faltaFrota.carretas} carreta(s) + ${totals.faltaFrota.truks} TRUK(s)`,
        );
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

  return (
    <div className="space-y-3">
      {/* Resumo Geral Atualizado */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-2xl p-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5">
            <PackageCheck size={16} className="text-blue-700 dark:text-blue-400 shrink-0" />
            <h2 className="text-[12.5px] font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
              Estoque atualizado
            </h2>
          </div>
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
            {pluralize(computed.activeRows.length, 'produto ativo', 'produtos ativos')}
            {computed.latestModifiedAt ? ` · ${formatTimeBR(computed.latestModifiedAt)}` : ''}
          </span>
        </div>

        {/* Paletes e Fardos atualizados */}
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-blue-700 text-white p-2.5 text-center shadow-xs">
            <div className="text-[10px] font-bold uppercase tracking-wide text-blue-100">
              Paletes atualizados
            </div>
            <div className="text-[24px] font-bold leading-tight tabular-nums mt-0.5">
              {formatNumberBR(computed.totalPaletesNecessarios)}
            </div>
            <div className="text-[10.5px] text-blue-100 tabular-nums mt-0.5">
              {formatNumberBR(computed.totalPaletesCompletos)} compl.
              {computed.totalFardosRestantes > 0
                ? ` + ${formatNumberBR(computed.totalFardosRestantes)} fd`
                : ''}
              {' · '}
              {formatDecimalBR(computed.totalPaletesEquivalentes, 1)} eq.
            </div>
          </div>

          <div className="rounded-xl bg-slate-100/90 dark:bg-slate-800/80 p-2.5 text-center">
            <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Fardos em estoque
            </div>
            <div className="text-[24px] font-bold text-slate-900 dark:text-slate-50 leading-tight tabular-nums mt-0.5">
              {formatNumberBR(computed.totalFardos)}
            </div>
            <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
              Inicial: {formatNumberBR(computed.totalInicialFardos)} fd
            </div>
          </div>
        </div>

        {/* Entradas, Saídas e Avarias */}
        <div className="grid grid-cols-3 gap-1.5">
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 px-1.5 py-2 text-center">
            <div className="text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-400">
              Entradas
            </div>
            <div className="text-[15px] font-bold text-emerald-700 dark:text-emerald-400 tabular-nums leading-tight mt-0.5">
              +{formatNumberBR(computed.totalEntradasFardos)}
            </div>
            <div className="text-[10px] text-emerald-700/80 dark:text-emerald-400/80 tabular-nums">
              {pluralize(computed.totalEntradasCount, 'lanç.', 'lanç.')}
            </div>
          </div>

          <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 px-1.5 py-2 text-center">
            <div className="text-[10.5px] font-semibold text-red-700 dark:text-red-400">
              Saídas
            </div>
            <div className="text-[15px] font-bold text-red-700 dark:text-red-400 tabular-nums leading-tight mt-0.5">
              −{formatNumberBR(computed.totalSaidasFardos)}
            </div>
            <div className="text-[10px] text-red-700/80 dark:text-red-400/80 tabular-nums">
              {pluralize(computed.totalSaidasCount, 'lanç.', 'lanç.')}
            </div>
          </div>

          <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 px-1.5 py-2 text-center">
            <div className="text-[10.5px] font-semibold text-amber-700 dark:text-amber-400">
              Avarias
            </div>
            <div className="text-[15px] font-bold text-amber-700 dark:text-amber-400 tabular-nums leading-tight mt-0.5">
              {formatNumberBR(computed.totalAvariasFardos)}
            </div>
            <div className="text-[10px] text-amber-700/80 dark:text-amber-400/80 tabular-nums">
              {computed.totalAvariasPaletesNecessarios > 0
                ? `${formatNumberBR(computed.totalAvariasPaletesNecessarios)} pal`
                : '0 pal'}
            </div>
          </div>
        </div>

        {/* Falta para completar o Estoque SAP (Paletes, Fardos, Carretas, TRUKs) */}
        {computed.totalFaltaSapFardos > 0 ? (
          <div className="rounded-xl border border-amber-300/80 bg-amber-50/70 dark:bg-amber-950/30 dark:border-amber-800/70 p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                Falta p/ completar Estoque SAP
              </span>
              <span className="text-[10.5px] font-semibold text-amber-800 dark:text-amber-300 tabular-nums">
                {pluralize(computed.totalFaltaFrota.carretas, 'carreta', 'carretas')} +{' '}
                {pluralize(computed.totalFaltaFrota.truks, 'TRUK', 'TRUKs')}
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1.5 text-center">
              <div className="rounded-lg bg-white/90 dark:bg-slate-900/80 py-1.5 px-1">
                <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  Paletes
                </div>
                <div className="text-[15px] font-bold text-slate-900 dark:text-slate-50 tabular-nums leading-tight mt-0.5">
                  {formatNumberBR(computed.totalFaltaPaletesNecessarios)}
                </div>
                <div className="text-[9.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {computed.totalFaltaFardosRestantes > 0
                    ? `${computed.totalFaltaPaletesCompletos}c + ${computed.totalFaltaFardosRestantes}fd`
                    : 'completos'}
                </div>
              </div>

              <div className="rounded-lg bg-white/90 dark:bg-slate-900/80 py-1.5 px-1">
                <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  Fardos
                </div>
                <div className="text-[15px] font-bold text-slate-900 dark:text-slate-50 tabular-nums leading-tight mt-0.5">
                  {formatNumberBR(computed.totalFaltaSapFardos)}
                </div>
                <div className="text-[9.5px] text-slate-500 dark:text-slate-400">
                  faltantes
                </div>
              </div>

              <div className="rounded-lg bg-white/90 dark:bg-slate-900/80 py-1.5 px-1">
                <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  Carretas
                </div>
                <div className="text-[15px] font-bold text-slate-900 dark:text-slate-50 tabular-nums leading-tight mt-0.5">
                  {formatNumberBR(computed.totalFaltaFrota.carretas)}
                </div>
                <div className="text-[9.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {loadsConfig.carretaPaletes} pal
                </div>
              </div>

              <div className="rounded-lg bg-white/90 dark:bg-slate-900/80 py-1.5 px-1">
                <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  TRUKs
                </div>
                <div className="text-[15px] font-bold text-slate-900 dark:text-slate-50 tabular-nums leading-tight mt-0.5">
                  {formatNumberBR(computed.totalFaltaFrota.truks)}
                </div>
                <div className="text-[9.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {loadsConfig.trukPaletes} pal
                </div>
              </div>
            </div>

            <div className="text-[10.5px] text-amber-800 dark:text-amber-300 tabular-nums text-center">
              Capacidade da frota: {formatNumberBR(computed.totalFaltaFrota.capacidadeTotal)} pal ·
              Utilizada: {formatNumberBR(computed.totalFaltaFrota.utilizada)} pal · Restante:{' '}
              {formatNumberBR(computed.totalFaltaFrota.restante)} pal
            </div>

            {computed.totalFaltaFrota.semVeiculo > 0 && (
              <div className="rounded-lg bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 px-2 py-1 text-[11px] font-semibold text-center tabular-nums">
                ⛔ {formatNumberBR(computed.totalFaltaFrota.semVeiculo)} palete(s) sem veículo (limite de frota)
              </div>
            )}
          </div>
        ) : computed.totalSapFardos > 0 ? (
          <div className="rounded-xl border border-emerald-300/80 bg-emerald-50/70 dark:bg-emerald-950/30 dark:border-emerald-800/70 px-3 py-2 text-[11.5px] font-semibold text-emerald-800 dark:text-emerald-300 text-center">
            ✓ Estoque SAP completo — nenhum palete, fardo ou veículo faltando.
          </div>
        ) : null}

        {/* Ações rápidas de compartilhamento */}
        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <button
            type="button"
            onClick={handleCopySummary}
            className="min-h-[40px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[13px] font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all"
          >
            {copied ? (
              <>
                <Check size={15} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="text-emerald-700 dark:text-emerald-400">Copiado!</span>
              </>
            ) : (
              <>
                <Copy size={15} className="text-slate-500 dark:text-slate-400 shrink-0" />
                <span>Copiar resumo</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleWhatsAppShare}
            className="min-h-[40px] px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[13px] font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all shadow-xs"
          >
            <Share2 size={15} className="shrink-0" />
            <span>WhatsApp</span>
          </button>
        </div>
      </section>

      {/* Busca rápida dentro dos produtos em estoque */}
      {(computed.activeRows.length > 0 || showZeroStock) && (
        <div className="relative">
          <Search
            size={17}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 pointer-events-none"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filtrar produtos em estoque..."
            aria-label="Filtrar produtos em estoque"
            className="w-full h-[42px] pl-10 pr-10 rounded-xl bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 text-[15px] text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
          />
          {searchQuery !== '' && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Limpar filtro"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400"
            >
              <X size={17} />
            </button>
          )}
        </div>
      )}

      {/* Bloco de produtos atualizados (sem estoque zerado por padrão) */}
      {visibleRows.length === 0 ? (
        <div className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-2xl py-8 px-4 text-center space-y-1.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="text-[14px] font-semibold text-slate-900 dark:text-slate-50">
            {searchQuery.trim()
              ? 'Nenhum produto encontrado'
              : 'Nenhum produto com estoque no momento'}
          </div>
          <p className="text-[12px] text-slate-500 dark:text-slate-400">
            {searchQuery.trim()
              ? 'Tente outro código ou descrição.'
              : 'Produtos com estoque zerado não são exibidos aqui. Lance o estoque ou movimentações na aba Conferência.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleRows.map((row) => {
            const {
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
            } = row;
            const photo = photos[product.codigo];
            const isZero = totals.totalFardos === 0;
            const isNegative = totals.totalFardos < 0;
            const hasComparableSap =
              !state.somarAoSap &&
              (totals.estoqueSapFardos > 0 || totals.estoqueFisicoTotalFardos !== 0);

            return (
              <article
                key={product.codigo}
                className={`bg-white dark:bg-[#111827] border rounded-2xl p-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-2.5 ${
                  isZero
                    ? 'border-slate-200 dark:border-slate-800 opacity-75'
                    : isNegative
                      ? 'border-red-300 dark:border-red-800'
                      : 'border-slate-200/90 dark:border-slate-800'
                }`}
              >
                {/* Cabeçalho do produto */}
                <div className="flex items-center gap-2.5">
                  {photo && (
                    <img
                      src={photo}
                      alt={product.descricao}
                      className="w-[44px] h-[44px] rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="text-[15.5px] font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                        {product.codigo}
                      </span>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                        {fpp} fd/pal
                      </span>
                    </div>
                    <div
                      title={product.descricao}
                      className="text-[12px] font-medium text-slate-500 dark:text-slate-400 truncate"
                    >
                      {product.descricao}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onGoToProduct(product.codigo)}
                    aria-label={`Abrir ${product.codigo} na aba Conferência`}
                    className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[12px] font-semibold flex items-center gap-1 shrink-0 active:scale-95 transition-all"
                  >
                    <span>Editar</span>
                    <ArrowUpRight size={13} />
                  </button>
                </div>

                {/* Paletes atualizados + Fardos atualizados */}
                <div className="grid grid-cols-2 gap-2">
                  <div
                    className={`rounded-xl px-2.5 py-2 ${
                      isNegative
                        ? 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                        : 'bg-blue-50/90 dark:bg-blue-950/40 text-slate-900 dark:text-slate-50'
                    }`}
                  >
                    <div className="text-[10px] font-bold uppercase tracking-wide text-blue-700 dark:text-blue-400">
                      Paletes atualizados
                    </div>
                    {isNegative ? (
                      <div className="text-[16px] font-bold tabular-nums mt-0.5">
                        Saldo negativo
                      </div>
                    ) : (
                      <>
                        <div className="text-[18px] font-bold tabular-nums leading-tight mt-0.5">
                          {formatNumberBR(stockPal.completos)} pal
                          {stockPal.restantes > 0 ? (
                            <span className="text-[14px] font-semibold">
                              {' '}
                              + {formatNumberBR(stockPal.restantes)} fd
                            </span>
                          ) : null}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {pluralize(stockPal.necessarios, 'palete ocupado', 'paletes ocupados')} (
                          {formatDecimalBR(stockPal.equivalentes, 2)} eq.)
                        </div>
                      </>
                    )}
                  </div>

                  <div className="rounded-xl bg-slate-100/90 dark:bg-slate-800/80 px-2.5 py-2">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {state.somarAoSap ? 'Total (Fís. + SAP)' : 'Estoque atualizado'}
                    </div>
                    <div
                      className={`text-[18px] font-bold tabular-nums leading-tight mt-0.5 ${
                        isNegative
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-slate-900 dark:text-slate-50'
                      }`}
                    >
                      {formatNumberBR(totals.totalFardos)} fd
                    </div>
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {state.somarAoSap
                        ? `Fís: ${formatNumberBR(totals.estoqueFisicoTotalFardos)} + SAP: ${formatNumberBR(totals.estoqueSapFardos)}`
                        : `Inicial: ${formatNumberBR(totals.estoqueFisicoInicialFardos)} fd`}
                    </div>
                  </div>
                </div>

                {/* Entradas, Saídas e Avarias atualizadas */}
                <div className="grid grid-cols-3 gap-1.5">
                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 px-2 py-1.5 text-center">
                    <div className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                      Entradas
                    </div>
                    <div className="text-[14px] font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      +{formatNumberBR(totals.entradasFardos)} fd
                    </div>
                    <div className="text-[9.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {totals.entradasFardos > 0
                        ? `${formatPalShort(entradasPal)} (${totals.entradasCount})`
                        : '0 lanç.'}
                    </div>
                  </div>

                  <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 px-2 py-1.5 text-center">
                    <div className="text-[10px] font-semibold text-red-700 dark:text-red-400">
                      Saídas
                    </div>
                    <div className="text-[14px] font-bold text-red-700 dark:text-red-400 tabular-nums">
                      −{formatNumberBR(totals.saidasFardos)} fd
                    </div>
                    <div className="text-[9.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {totals.saidasFardos > 0
                        ? `${formatPalShort(saidasPal)} (${totals.saidasCount})`
                        : '0 lanç.'}
                    </div>
                  </div>

                  <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 px-2 py-1.5 text-center">
                    <div className="text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                      Avarias
                    </div>
                    <div className="text-[14px] font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                      {formatNumberBR(totals.avariasFardos)} fd
                    </div>
                    <div className="text-[9.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {totals.avariasFardos > 0
                        ? formatPalShort(avariasPal)
                        : 'Sem avaria'}
                    </div>
                  </div>
                </div>

                {/* Falta p/ completar o Estoque SAP por produto */}
                {!state.somarAoSap && totals.faltaSapFardos > 0 && (
                  <div className="rounded-xl border border-amber-300/80 bg-amber-50/70 dark:bg-amber-950/30 dark:border-amber-800/70 p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[10.5px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                        Falta p/ completar SAP
                      </span>
                      <span className="text-[10.5px] font-semibold text-red-700 dark:text-red-400 tabular-nums">
                        {formatNumberBR(totals.faltaSapFardos)} fd faltantes
                      </span>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5 text-center">
                      <div className="rounded-lg bg-white/90 dark:bg-slate-900/80 px-1 py-1.5">
                        <div className="text-[9.5px] font-semibold text-slate-500 dark:text-slate-400">
                          Paletes
                        </div>
                        <div className="text-[14px] font-bold text-slate-900 dark:text-slate-50 tabular-nums leading-tight mt-0.5">
                          {formatNumberBR(totals.faltaPaletes.necessarios)}
                        </div>
                        <div className="text-[9px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {totals.faltaPaletes.restantes > 0
                            ? `${totals.faltaPaletes.completos}c + ${totals.faltaPaletes.restantes}fd`
                            : 'completos'}
                        </div>
                      </div>

                      <div className="rounded-lg bg-white/90 dark:bg-slate-900/80 px-1 py-1.5">
                        <div className="text-[9.5px] font-semibold text-slate-500 dark:text-slate-400">
                          Fardos
                        </div>
                        <div className="text-[14px] font-bold text-slate-900 dark:text-slate-50 tabular-nums leading-tight mt-0.5">
                          {formatNumberBR(totals.faltaSapFardos)}
                        </div>
                        <div className="text-[9px] text-slate-500 dark:text-slate-400">
                          faltantes
                        </div>
                      </div>

                      <div className="rounded-lg bg-white/90 dark:bg-slate-900/80 px-1 py-1.5">
                        <div className="text-[9.5px] font-semibold text-slate-500 dark:text-slate-400">
                          Carretas
                        </div>
                        <div className="text-[14px] font-bold text-slate-900 dark:text-slate-50 tabular-nums leading-tight mt-0.5">
                          {formatNumberBR(totals.faltaFrota.carretas)}
                        </div>
                        <div className="text-[9px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {loadsConfig.carretaPaletes} pal
                        </div>
                      </div>

                      <div className="rounded-lg bg-white/90 dark:bg-slate-900/80 px-1 py-1.5">
                        <div className="text-[9.5px] font-semibold text-slate-500 dark:text-slate-400">
                          TRUKs
                        </div>
                        <div className="text-[14px] font-bold text-slate-900 dark:text-slate-50 tabular-nums leading-tight mt-0.5">
                          {formatNumberBR(totals.faltaFrota.truks)}
                        </div>
                        <div className="text-[9px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {loadsConfig.trukPaletes} pal
                        </div>
                      </div>
                    </div>

                    {totals.faltaFrota.semVeiculo > 0 && (
                      <div className="text-[10px] font-semibold text-red-700 dark:text-red-400 text-center tabular-nums">
                        ⛔ {formatNumberBR(totals.faltaFrota.semVeiculo)} pal sem veículo (limite de frota)
                      </div>
                    )}
                  </div>
                )}

                {/* Detalhes complementares: Avarias detalhadas / Total com avarias / SAP */}
                {(totals.avariasFardos > 0 || (hasComparableSap && totals.estoqueSapFardos > 0)) && (
                  <div className="rounded-xl bg-slate-100/90 dark:bg-slate-800/70 px-2.5 py-1.5 text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5 tabular-nums">
                    {totals.avariasFardos > 0 && (
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span>
                          Avarias:{' '}
                          <strong className="text-amber-700 dark:text-amber-400">
                            fís. {formatNumberBR(totals.avariasFisicoFardos)} + lanç.{' '}
                            {formatNumberBR(totals.avariasMovFardos)}
                          </strong>
                        </span>
                        <span>
                          Total c/ avarias:{' '}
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
                          Estoque SAP:{' '}
                          <strong className="text-slate-900 dark:text-slate-50">
                            {formatNumberBR(totals.estoqueSapFardos)} fd
                          </strong>
                        </span>
                        <span
                          className={`font-semibold ${
                            totals.diferencaFisicoSap < 0
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          Dif. pendente: {totals.diferencaFisicoSap > 0 ? '+' : ''}
                          {formatNumberBR(totals.diferencaFisicoSap)} fd
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </article>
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
              : `${pluralize(computed.zeroRows.length, 'produto com estoque zerado oculto', 'produtos com estoque zerado ocultos')}`}
          </span>
          <button
            type="button"
            onClick={() => setShowZeroStock((v) => !v)}
            className="font-semibold text-blue-700 dark:text-blue-400 underline underline-offset-2"
          >
            {showZeroStock ? 'Ocultar zerados' : 'Mostrar'}
          </button>
        </div>
      )}
    </div>
  );
}
