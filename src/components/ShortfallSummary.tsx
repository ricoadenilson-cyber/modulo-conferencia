import { ArrowDown, ArrowUp, Check, ChevronDown, Container, Package, Truck } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import type { FleetPlan, LoadsConfig, PalletBreakdown } from '../types/inventory';
import {
  calcPalletBreakdown,
  formatCarretasDetail,
  formatNumberBR,
  formatShortPalExpr,
  formatTruksDetail,
  formatVehicleVariationLine,
  validateFleetPlan,
} from '../utils/formatters';
import { StatusBadge } from './ui/StatusBadge';

export interface SapFormulaContext {
  contagem: number;
  avaria: number;
  sap: number;
  faturado: number;
  devolucao: number;
}

function formatFormulaLine(ctx?: SapFormulaContext): string | null {
  if (!ctx) return null;
  const parts = [
    `Contagem ${formatNumberBR(ctx.contagem)}`,
    `+ Avaria ${formatNumberBR(ctx.avaria)}`,
    `− SAP ${formatNumberBR(ctx.sap)}`,
  ];
  if (ctx.faturado > 0) parts.push(`− Faturado ${formatNumberBR(ctx.faturado)}`);
  if (ctx.devolucao > 0) parts.push(`− Devolução ${formatNumberBR(ctx.devolucao)}`);
  return parts.join(' ');
}

export function FleetCardsGrid({ frota }: { frota: FleetPlan }) {
  const hasCarretas = frota.carretas > 0;
  const hasTruks = frota.truks > 0;
  const hasSobra = frota.sobraPaletes > 0 || frota.sobraFardosSoltos > 0;
  const cardCount = (hasCarretas ? 1 : 0) + (hasTruks ? 1 : 0) + (hasSobra ? 1 : 0);

  if (cardCount === 0 && frota.semVeiculo === 0) return null;

  const gridColsClass =
    cardCount === 1
      ? 'grid-cols-1'
      : cardCount === 2
        ? 'grid-cols-2'
        : 'grid-cols-2 min-[380px]:grid-cols-3';

  const carretaDetail = hasCarretas ? formatCarretasDetail(frota) : '';
  const trukDetail = hasTruks ? formatTruksDetail(frota) : '';
  const sobraValue = hasSobra
    ? formatShortPalExpr(frota.sobraPaletes, frota.sobraFardosSoltos)
    : '';
  const sobraDetail =
    hasSobra && frota.sobraPaletes > 0 && frota.sobraTotalFardos > 0
      ? `${formatNumberBR(frota.sobraTotalFardos)} fd`
      : '';

  return (
    <div className="space-y-2">
      {cardCount > 0 && (
        <div className={`grid ${gridColsClass} gap-2 items-stretch text-center`}>
          {hasCarretas && (
            <div className="rounded-[12px] bg-white/95 dark:bg-slate-900/90 border border-amber-200/80 dark:border-slate-700/80 px-2 py-2.5 flex flex-col items-center justify-center gap-0.5 font-mono-num">
              <div className="inline-flex items-center justify-center gap-1.5 leading-none">
                <Truck size={16} className="text-[#2563EB] dark:text-blue-400 shrink-0" />
                <span className="text-[18px] font-bold text-slate-900 dark:text-slate-50">
                  {formatNumberBR(frota.carretas)}
                </span>
              </div>
              <span className="font-sans text-[12px] font-bold text-slate-700 dark:text-slate-200 leading-tight">
                {frota.carretas === 1 ? 'Carreta' : 'Carretas'}
              </span>
              {carretaDetail && (
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-tight">
                  {carretaDetail}
                </span>
              )}
            </div>
          )}

          {hasTruks && (
            <div className="rounded-[12px] bg-white/95 dark:bg-slate-900/90 border border-amber-200/80 dark:border-slate-700/80 px-2 py-2.5 flex flex-col items-center justify-center gap-0.5 font-mono-num">
              <div className="inline-flex items-center justify-center gap-1.5 leading-none">
                <Container size={16} className="text-teal-600 dark:text-teal-400 shrink-0" />
                <span className="text-[18px] font-bold text-slate-900 dark:text-slate-50">
                  {formatNumberBR(frota.truks)}
                </span>
              </div>
              <span className="font-sans text-[12px] font-bold text-slate-700 dark:text-slate-200 leading-tight">
                {frota.truks === 1 ? 'TRUK' : 'TRUKs'}
              </span>
              {trukDetail && (
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-tight">
                  {trukDetail}
                </span>
              )}
            </div>
          )}

          {hasSobra && (
            <div
              className={`rounded-[12px] border border-dashed border-amber-400/90 dark:border-amber-600/80 bg-amber-50/80 dark:bg-amber-950/40 px-1.5 sm:px-2 py-2.5 flex flex-col items-center justify-center gap-0.5 font-mono-num ${
                cardCount === 3 ? 'col-span-2 min-[380px]:col-span-1' : ''
              }`}
            >
              <div className="inline-flex items-center justify-center gap-1 flex-wrap leading-tight max-w-full">
                <Package size={15} className="text-amber-600 dark:text-amber-400 shrink-0" />
                <span className="text-[15px] sm:text-[17px] font-bold text-slate-900 dark:text-slate-50 leading-tight break-words text-center">
                  {sobraValue}
                </span>
              </div>
              <span className="font-sans text-[12px] font-bold text-slate-700 dark:text-slate-200 leading-tight">
                Sobra
              </span>
              {sobraDetail && (
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-tight">
                  {sobraDetail}
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {frota.semVeiculo > 0 && (
        <div className="rounded-[12px] bg-red-100 dark:bg-red-950/60 border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300 px-3 py-1.5 text-[11px] font-bold font-mono-num text-center">
          ⚠ {formatNumberBR(frota.semVeiculo)} pal sem veículo
        </div>
      )}
    </div>
  );
}

export function FleetAccountToggle({
  frota,
  formulaContext,
}: {
  frota?: FleetPlan;
  formulaContext?: SapFormulaContext;
}) {
  const [isOpen, setIsOpen] = useState(false);

  const formulaLine = formatFormulaLine(formulaContext);
  const variationLine = frota ? formatVehicleVariationLine(frota) : null;
  const sobraByProduct =
    frota?.sobraPorProduto && frota.sobraPorProduto.length > 0
      ? frota.sobraPorProduto
          .map((item) =>
            item.nome
              ? `${item.nome}: ${formatNumberBR(item.fardosSoltos)} fd`
              : `${formatNumberBR(item.fardosSoltos)} fd`,
          )
          .join(' · ')
      : null;

  if (!formulaLine && !variationLine && !sobraByProduct) return null;

  return (
    <div>
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-expanded={isOpen}
        className="min-h-[36px] inline-flex items-center gap-1.5 text-[12px] font-semibold text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white transition-colors"
      >
        <span>Ver conta</span>
        <ChevronDown
          size={15}
          className={`transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>

      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.16 }}
            className="overflow-hidden"
          >
            <div className="pt-1.5 space-y-1 text-[11px] text-slate-600 dark:text-slate-300 font-mono-num leading-snug">
              {formulaLine && <div>{formulaLine}</div>}
              {variationLine && <div>{variationLine}</div>}
              {sobraByProduct && <div>Sobra: {sobraByProduct}</div>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export interface ShortfallSummaryProps {
  faltaSapFardos: number;
  excedenteSapFardos: number;
  fardosPorPalete: number;
  faltaPaletes: PalletBreakdown;
  faltaFrota: FleetPlan;
  loadsConfig: Pick<LoadsConfig, 'maxCarretas' | 'maxTruks'>;
  sobraCompletosOverride?: number;
  sobraRestantesOverride?: number;
  showZeroDiffBanner?: boolean;
  formulaContext?: SapFormulaContext;
}

export function ShortfallSummary({
  faltaSapFardos,
  excedenteSapFardos,
  fardosPorPalete,
  faltaPaletes,
  faltaFrota,
  loadsConfig,
  sobraCompletosOverride,
  sobraRestantesOverride,
  showZeroDiffBanner = true,
  formulaContext,
}: ShortfallSummaryProps) {
  const hasMaxLimit = Boolean(
    loadsConfig.maxCarretas.trim() !== '' || loadsConfig.maxTruks.trim() !== '',
  );

  if (faltaSapFardos <= 0 && excedenteSapFardos <= 0) {
    if (!showZeroDiffBanner) return null;
    return (
      <div>
        <StatusBadge variant="conferido" label="Conferido" />
      </div>
    );
  }

  const renderFaltaBlock = () => {
    const check = validateFleetPlan(faltaSapFardos, faltaFrota, hasMaxLimit, true);
    if (!check.valid) {
      console.warn('Inconsistência no plano de frota:', check.errors.join(' '));
    }

    return (
      <div className="rounded-[12px] border border-amber-300/90 bg-amber-50/75 dark:bg-amber-950/35 dark:border-amber-800/75 p-3 space-y-2.5">
        {/* Linha 1: cabeçalho em duas colunas */}
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300 pt-0.5 min-w-0 leading-snug">
            <ArrowDown size={14} strokeWidth={2.5} className="shrink-0" />
            <span>FALTA P/ COMPLETAR SAP</span>
          </span>
          <div className="text-right font-mono-num shrink-0 ml-auto">
            <div className="text-[17px] sm:text-[19px] font-bold text-[#DC2626] dark:text-red-400 leading-none">
              −{formatNumberBR(faltaSapFardos)} fd
            </div>
            <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mt-1 leading-none">
              {formatShortPalExpr(faltaPaletes.completos, faltaPaletes.restantes)}
            </div>
          </div>
        </div>

        {/* Linha 2: cards de resumo em grid */}
        <FleetCardsGrid frota={faltaFrota} />

        {/* Linha 3: rodapé recolhido ("Ver conta") */}
        <FleetAccountToggle frota={faltaFrota} formulaContext={formulaContext} />
      </div>
    );
  };

  const renderSobraBlock = () => {
    const computedSobra = calcPalletBreakdown(excedenteSapFardos, fardosPorPalete || 1);
    const completos = sobraCompletosOverride ?? computedSobra.completos;
    const restantes = sobraRestantesOverride ?? computedSobra.restantes;

    return (
      <div className="rounded-[12px] border border-amber-300/90 bg-amber-50/75 dark:bg-amber-950/35 dark:border-amber-800/75 p-3 space-y-2.5">
        {/* Linha 1: cabeçalho em duas colunas */}
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300 pt-0.5 min-w-0 leading-snug">
            <ArrowUp size={14} strokeWidth={2.5} className="shrink-0" />
            <span>SOBRA EM RELAÇÃO AO ESTOQUE SAP</span>
          </span>
          <div className="text-right font-mono-num shrink-0 ml-auto">
            <div className="text-[17px] sm:text-[19px] font-bold text-amber-800 dark:text-amber-300 leading-none">
              +{formatNumberBR(excedenteSapFardos)} fd
            </div>
            <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mt-1 leading-none">
              {formatShortPalExpr(completos, restantes)}
            </div>
          </div>
        </div>

        {/* Linha 3: rodapé recolhido ("Ver conta") */}
        <FleetAccountToggle formulaContext={formulaContext} />
      </div>
    );
  };

  return (
    <div className="space-y-2">
      {faltaSapFardos > 0 && renderFaltaBlock()}
      {excedenteSapFardos > 0 && renderSobraBlock()}
    </div>
  );
}
