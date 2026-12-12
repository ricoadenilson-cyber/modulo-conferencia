import {
  Bookmark,
  Calculator,
  Check,
  Copy,
  History,
  Layers,
  Package,
  Plus,
  RotateCcw,
  Scale,
  Share2,
  Trash2,
  Truck,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AutoLoadBase,
  FixedProduct,
  FleetPlan,
  LoadHistoryEntry,
  LoadLineInput,
  LoadsConfig,
  PalletBreakdown,
  ProductItemState,
} from '../types/inventory';
import { copyTextToClipboard } from '../utils/export';
import {
  calcPalletBreakdown,
  calculateFleetPlanForLines,
  computeItemTotals,
  type FleetLineInput,
  formatCompactFleetText,
  formatDateBR,
  formatDateTimeBR,
  formatDecimalBR,
  formatFaltaCopyLine,
  formatFaltaPalExpr,
  formatNumberBR,
  formatShortPalExpr,
  formatTimeBR,
  parseOptionalInt,
  sanitizeIntegerInput,
  validateFleetPlan,
} from '../utils/formatters';
import { FleetAccountToggle, FleetCardsGrid, ShortfallSummary } from './ShortfallSummary';
import { ConfirmSheet } from './ui/BottomSheet';
import { Chip, type ChipTone } from './ui/Chip';
import { EmptyState } from './ui/EmptyState';
import { SectionCard } from './ui/SectionCard';
import { StatTile } from './ui/StatTile';

interface LoadsTabProps {
  products: FixedProduct[];
  items: Record<string, ProductItemState>;
  loadsConfig: LoadsConfig;
  history: LoadHistoryEntry[];
  onChangeLoadsConfig: (next: LoadsConfig) => void;
  onUpdateEstoqueFisico: (codigo: string, field: 'paletes' | 'fardos', value: number | null) => void;
  onUpdateAvariasFisico: (codigo: string, field: 'paletes' | 'fardos', value: number | null) => void;
  onUpdateEstoqueSap: (codigo: string, field: 'paletes' | 'fardos', value: number | null) => void;
  onToggleSomarAoSap: (codigo: string, value: boolean) => void;
  onToggleAllSomarAoSap: (value: boolean) => void;
  onSaveHistory: (tipo: string, texto: string) => void;
  onDeleteHistoryItem: (id: string) => void;
  onClearHistory: () => void;
}

interface LoadRowResult {
  nome: string;
  fardos: number;
  fardosPorPalete: number;
  completos: number;
  restantes: number;
  necessarios: number;
  equivalentes: number;
}

interface LoadSummaryResult {
  rows: LoadRowResult[];
  fardos: number;
  completos: number;
  restantes: number;
  necessarios: number;
  incompletos: number;
  equivalentes: number;
  frota: FleetPlan;
}

const BASE_LABELS: Record<AutoLoadBase, string> = {
  falta_sap: 'Falta p/ completar SAP',
  cnt: 'Estoque físico total',
  tot: 'Total (fardos)',
  sap: 'Estoque SAP',
};

function buildLoadSummary(
  rowInputs: Array<{ nome: string; fardos: number; fardosPorPalete: number }>,
  cfg: LoadsConfig,
): LoadSummaryResult {
  let fardos = 0;
  let completos = 0;
  let restantes = 0;
  let necessarios = 0;
  let incompletos = 0;
  let equivalentes = 0;

  const rows: LoadRowResult[] = rowInputs.map((r) => {
    const p = calcPalletBreakdown(r.fardos, r.fardosPorPalete);
    fardos += p.fardos;
    completos += p.completos;
    restantes += p.restantes;
    necessarios += p.necessarios;
    equivalentes += p.equivalentes;
    if (p.restantes > 0) incompletos += 1;
    return {
      nome: r.nome,
      fardos: p.fardos,
      fardosPorPalete: r.fardosPorPalete,
      completos: p.completos,
      restantes: p.restantes,
      necessarios: p.necessarios,
      equivalentes: p.equivalentes,
    };
  });

  const frota = calculateFleetPlanForLines(
    rowInputs,
    cfg.carretaPaletes,
    cfg.trukPaletes,
    cfg.maxCarretas,
    cfg.maxTruks,
  );

  return {
    rows,
    fardos,
    completos,
    restantes,
    necessarios,
    incompletos,
    equivalentes,
    frota,
  };
}

function formatLoadResultText(
  result: LoadSummaryResult,
  cfg: LoadsConfig,
  mode: 'falta' | 'carga' = 'carga',
): string {
  const hasMaxLimit = Boolean(
    cfg.maxCarretas.trim() !== '' || cfg.maxTruks.trim() !== '',
  );
  const check = validateFleetPlan(result.fardos, result.frota, hasMaxLimit, true);
  if (!check.valid) {
    console.warn('Inconsistência no plano de frota:', check.errors.join(' '));
  }

  const lines: string[] = [];
  for (const r of result.rows) {
    if (r.fardos <= 0) continue;
    lines.push(
      `${r.nome}: ${formatNumberBR(r.fardos)} fd | ${formatFaltaPalExpr(r.completos, r.restantes, r.necessarios)}`,
    );
  }

  if (mode === 'falta') {
    lines.push(
      formatFaltaCopyLine(
        result.fardos,
        { completos: result.completos, restantes: result.restantes },
        result.frota,
      ),
    );
  } else {
    const palStr = formatShortPalExpr(result.completos, result.restantes);
    const fleetStr = formatCompactFleetText(result.frota);
    const warnStr =
      result.frota.semVeiculo > 0
        ? ` | ⚠ ${formatNumberBR(result.frota.semVeiculo)} pal sem veículo`
        : '';
    lines.push(`TOTAL ${formatNumberBR(result.fardos)} fd (${palStr}) | ${fleetStr}${warnStr}`);
  }
  return lines.join('\n');
}

function LoadSummaryView({
  result,
  cfg,
  emptyMessage,
}: {
  result: LoadSummaryResult;
  cfg: LoadsConfig;
  mode?: 'falta' | 'carga';
  emptyMessage?: string;
}) {
  if (result.fardos === 0) {
    return (
      <div className="rounded-[12px] bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 px-3.5 py-3 text-[13px] font-medium text-slate-500 dark:text-slate-400">
        {emptyMessage ?? 'Informe a quantidade de fardos para calcular.'}
      </div>
    );
  }

  const fl = result.frota;
  const hasMaxLimit = Boolean(
    cfg.maxCarretas.trim() !== '' || cfg.maxTruks.trim() !== '',
  );
  const check = validateFleetPlan(result.fardos, fl, hasMaxLimit, true);
  if (!check.valid) {
    console.warn('Inconsistência no plano de frota:', check.errors.join(' '));
  }

  return (
    <div className="space-y-2.5 pt-1">
      <div className="grid grid-cols-2 gap-2">
        <StatTile label="Total de fardos" value={result.fardos} tone="neutral" />
        <StatTile label="Paletes completos" value={result.completos} tone="neutral" />
        <StatTile label="Fardos soltos" value={result.restantes} tone="neutral" />
        <StatTile label="Paletes necessários" value={result.necessarios} tone="blue" />
      </div>

      {result.rows.filter((r) => r.fardos > 0).length > 0 && (
        <div className="rounded-[12px] bg-slate-50/90 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 p-2.5 text-[12px] text-slate-600 dark:text-slate-300 space-y-1 font-mono-num">
          {result.rows
            .filter((r) => r.fardos > 0)
            .map((r, i) => (
              <div key={`${r.nome}-${i}`} className="flex items-start justify-between gap-2 flex-wrap">
                <span className="min-w-0 flex-1 font-sans font-medium break-words">{r.nome}</span>
                <span className="shrink-0 font-bold text-slate-900 dark:text-slate-50 text-right">
                  {formatShortPalExpr(r.completos, r.restantes)} ({formatNumberBR(r.fardos)} fd)
                </span>
              </div>
            ))}
          <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
            Eq.: <strong className="text-slate-900 dark:text-slate-50">{formatDecimalBR(result.equivalentes, 2)}</strong> pal
          </div>
        </div>
      )}

      {/* Bloco visual de frota */}
      <div className="rounded-[12px] border border-amber-300/80 bg-amber-50/75 dark:bg-amber-950/35 dark:border-amber-800/70 p-3 space-y-2.5">
        <FleetCardsGrid frota={fl} />
        <FleetAccountToggle frota={fl} />
      </div>
    </div>
  );
}

function getHistoryChipTone(tipo: string): ChipTone {
  const lower = tipo.toLowerCase();
  if (lower.includes('manual')) return 'green';
  if (lower.includes('diferença')) return 'amber';
  if (lower.includes('comparação')) return 'orange';
  return 'blue';
}

export function LoadsTab({
  products,
  items,
  loadsConfig,
  history,
  onChangeLoadsConfig,
  onUpdateEstoqueFisico,
  onUpdateAvariasFisico,
  onUpdateEstoqueSap,
  onToggleSomarAoSap,
  onToggleAllSomarAoSap,
  onSaveHistory,
  onDeleteHistoryItem,
  onClearHistory,
}: LoadsTabProps) {
  const [flashKey, setFlashKey] = useState<string | null>(null);
  const [flashLabel, setFlashLabel] = useState<string>('');
  const [pendingDeleteHist, setPendingDeleteHist] = useState<LoadHistoryEntry | null>(null);
  const [confirmClearHistOpen, setConfirmClearHistOpen] = useState(false);
  const flashTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  const triggerFlash = (key: string, label: string) => {
    setFlashKey(key);
    setFlashLabel(label);
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setFlashKey(null), 1800);
  };

  const getProductInfo = (codigo: string) => products.find((p) => p.codigo === codigo);

  const getEffectiveFpp = (line: LoadLineInput) => {
    const prod = line.codigo ? getProductInfo(line.codigo) : undefined;
    if (prod && items[prod.codigo]) {
      return items[prod.codigo].fardosPorPalete ?? prod.defaultFardosPorPalete;
    }
    return Math.max(1, line.fardosPorPalete || 108);
  };

  const getLineName = (line: LoadLineInput) => {
    const prod = line.codigo ? getProductInfo(line.codigo) : undefined;
    return prod ? `${prod.codigo} ${prod.descricao}` : 'Personalizado';
  };

  // Carga automática result
  const autoResult = useMemo(() => {
    const rowInputs = products
      .map((p) => {
        const state = items[p.codigo];
        if (!state) return null;
        const t = computeItemTotals(state, loadsConfig);
        let qty = 0;
        if (loadsConfig.base === 'falta_sap') {
          qty = t.faltaSapFardos;
        } else if (loadsConfig.base === 'tot') {
          qty = t.totalFardos;
        } else if (loadsConfig.base === 'cnt') {
          qty = t.estoqueFisicoTotalFardos;
        } else {
          qty = t.estoqueSapFardos;
        }
        return {
          nome: `${p.codigo} ${p.descricao}`,
          fardos: Math.max(0, Math.round(qty)),
          fardosPorPalete: t.fardosPorPalete || p.defaultFardosPorPalete,
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null && r.fardos > 0);

    return buildLoadSummary(rowInputs, loadsConfig);
  }, [products, items, loadsConfig]);

  // Carga manual result
  const manualResult = useMemo(() => {
    const rowInputs = loadsConfig.lines.map((line) => ({
      nome: getLineName(line),
      fardos: Number.parseInt(line.fardos, 10) || 0,
      fardosPorPalete: getEffectiveFpp(line),
    }));
    return buildLoadSummary(rowInputs, loadsConfig);
  }, [loadsConfig, products, items]);

  // Diferença result
  const difResult = useMemo(() => {
    return buildLoadSummary(
      [
        {
          nome: getLineName(loadsConfig.dif),
          fardos: Number.parseInt(loadsConfig.dif.fardos, 10) || 0,
          fardosPorPalete: getEffectiveFpp(loadsConfig.dif),
        },
      ],
      loadsConfig,
    );
  }, [loadsConfig, products, items]);

  // Comparação result
  const cmpData = useMemo(() => {
    const sis = Number.parseInt(loadsConfig.cmp.sistema, 10) || 0;
    const conf = Number.parseInt(loadsConfig.cmp.conferido, 10) || 0;
    const dif = conf - sis;
    const prod = loadsConfig.cmp.codigo ? getProductInfo(loadsConfig.cmp.codigo) : undefined;
    const fpp =
      prod && items[prod.codigo]
        ? items[prod.codigo].fardosPorPalete ?? prod.defaultFardosPorPalete
        : Math.max(1, loadsConfig.cmp.fardosPorPalete || 108);
    const nome = prod ? `${prod.codigo} ${prod.descricao}` : 'Personalizado';

    return {
      sis,
      conf,
      dif,
      nome,
      result: buildLoadSummary(
        [{ nome, fardos: Math.abs(dif), fardosPorPalete: fpp }],
        loadsConfig,
      ),
    };
  }, [loadsConfig, products, items]);

  // Consolidated Stock & Missing SAP KPIs
  const stockOverview = useMemo(() => {
    let sapTotal = 0;
    let fisicoTotal = 0;
    let avariaTotal = 0;
    let difTotal = 0;
    let faltaInicialTotal = 0;
    let faltaFardosTotal = 0;
    let faltaPaletesTotal = 0;
    let faltaCompletosTotal = 0;
    let faltaRestantesTotal = 0;
    let faltaIncompleteCount = 0;
    let faltaEquivalentesTotal = 0;
    let sobraFardosTotal = 0;
    let sobraCompletosTotal = 0;
    let sobraRestantesTotal = 0;
    let sobraIncompleteCount = 0;
    let comparableContagem = 0;
    let comparableAvaria = 0;
    let comparableSap = 0;
    let comparableFaturado = 0;
    let comparableDevolucao = 0;
    const faltaLines: FleetLineInput[] = [];

    for (const p of products) {
      const state = items[p.codigo];
      if (!state) continue;
      const t = computeItemTotals(state, loadsConfig);
      const fpp = t.fardosPorPalete || p.defaultFardosPorPalete || 1;
      const sobraPal = calcPalletBreakdown(t.excedenteSapFardos, fpp);

      sapTotal += t.estoqueSapFardos;
      fisicoTotal += t.estoqueFisicoTotalFardos;
      avariaTotal += t.avariasFardos;
      if (!state.somarAoSap && (t.estoqueSapFardos > 0 || t.estoqueFisicoTotalFardos !== 0)) {
        difTotal += t.diferencaFisicoSap;
        faltaInicialTotal += t.faltaInicialFardos;
      }
      if (!state.somarAoSap && t.estoqueSapFardos > 0) {
        comparableContagem += t.estoqueFisicoTotalFardos;
        comparableAvaria += t.avariasFardos;
        comparableSap += t.estoqueSapFardos;
        comparableFaturado += t.faturadoFardos;
        comparableDevolucao += t.devolucaoFardos;
      }
      faltaFardosTotal += t.faltaSapFardos;
      faltaPaletesTotal += t.faltaPaletes.necessarios;
      faltaCompletosTotal += t.faltaPaletes.completos;
      faltaRestantesTotal += t.faltaPaletes.restantes;
      faltaEquivalentesTotal += t.faltaPaletes.equivalentes;
      if (t.faltaPaletes.restantes > 0) faltaIncompleteCount += 1;
      if (t.faltaSapFardos > 0) {
        faltaLines.push({
          nome: `${p.codigo} ${p.descricao}`,
          fardos: t.faltaSapFardos,
          fardosPorPalete: fpp,
        });
      }

      sobraFardosTotal += t.excedenteSapFardos;
      sobraCompletosTotal += sobraPal.completos;
      sobraRestantesTotal += sobraPal.restantes;
      if (sobraPal.restantes > 0) sobraIncompleteCount += 1;
    }

    const faltaFrotaTotal = calculateFleetPlanForLines(
      faltaLines,
      loadsConfig.carretaPaletes,
      loadsConfig.trukPaletes,
      loadsConfig.maxCarretas,
      loadsConfig.maxTruks,
    );

    const faltaPaletesBreakdown: PalletBreakdown = {
      fardos: faltaFardosTotal,
      fardosPorPalete: 1,
      completos: faltaCompletosTotal,
      restantes: faltaRestantesTotal,
      necessarios: faltaPaletesTotal,
      equivalentes: faltaEquivalentesTotal,
    };

    return {
      sapTotal,
      fisicoTotal,
      avariaTotal,
      difTotal,
      faltaInicialTotal,
      faltaFardosTotal,
      faltaPaletesTotal,
      faltaIncompleteCount,
      faltaPaletesBreakdown,
      faltaFrotaTotal,
      sobraFardosTotal,
      sobraCompletosTotal,
      sobraRestantesTotal,
      sobraIncompleteCount,
      comparableContagem,
      comparableAvaria,
      comparableSap,
      comparableFaturado,
      comparableDevolucao,
    };
  }, [products, items, loadsConfig]);

  const buildSectionText = (section: 'auto' | 'carga' | 'dif' | 'cmp'): string => {
    const header = `${formatDateBR(new Date())} ${formatTimeBR(Date.now())}`;
    if (section === 'auto') {
      const autoMode = loadsConfig.base === 'falta_sap' ? 'falta' : 'carga';
      return `CARGA AUTOMÁTICA (base: ${BASE_LABELS[loadsConfig.base]}) ${header}\n${formatLoadResultText(autoResult, loadsConfig, autoMode)}`;
    }
    if (section === 'carga') {
      return `CONFERÊNCIA DE CARGA ${header}\n${formatLoadResultText(manualResult, loadsConfig, 'carga')}`;
    }
    if (section === 'dif') {
      return `DIFERENÇA DE FARDOS ${header}\n${formatLoadResultText(difResult, loadsConfig, 'carga')}`;
    }
    const status =
      cmpData.dif < 0 ? 'FALTA' : cmpData.dif > 0 ? 'SOBRA' : 'SEM DIFERENÇA';
    return `COMPARAÇÃO DE CONFERÊNCIA ${header}\n${cmpData.nome}\nSistema: ${formatNumberBR(cmpData.sis)} | Conferido: ${formatNumberBR(cmpData.conf)}\n${status}: ${formatNumberBR(Math.abs(cmpData.dif))} fardos\n${formatLoadResultText(cmpData.result, loadsConfig, 'carga')}`;
  };

  const handleActionCopy = async (section: 'auto' | 'carga' | 'dif' | 'cmp') => {
    const ok = await copyTextToClipboard(buildSectionText(section));
    if (ok) triggerFlash(`copy-${section}`, 'Copiado!');
  };

  const handleActionWhatsApp = (section: 'auto' | 'carga' | 'dif' | 'cmp') => {
    const url = `https://wa.me/?text=${encodeURIComponent(buildSectionText(section))}`;
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleActionSave = (section: 'auto' | 'carga' | 'dif' | 'cmp') => {
    const hasContent =
      section === 'auto'
        ? autoResult.fardos > 0
        : section === 'carga'
          ? manualResult.fardos > 0
          : section === 'dif'
            ? difResult.fardos > 0
            : cmpData.sis > 0 || cmpData.conf > 0;

    if (!hasContent) {
      triggerFlash(`save-${section}`, 'Nada a salvar');
      return;
    }

    const tipoMap = {
      auto: 'Carga (estoque)',
      carga: 'Carga manual',
      dif: 'Diferença',
      cmp: 'Comparação',
    };
    onSaveHistory(tipoMap[section], buildSectionText(section));
    triggerFlash(`save-${section}`, 'Salvo!');
  };

  const toggleSection = (key: string, isOpen: boolean) => {
    onChangeLoadsConfig({
      ...loadsConfig,
      openSections: {
        ...loadsConfig.openSections,
        [key]: isOpen,
      },
    });
  };

  const isSectionOpen = (key: string, defaultOpen = false) => {
    const val = loadsConfig.openSections[key];
    return val === undefined ? defaultOpen : Boolean(val);
  };

  const handleSelectAll = (e: React.FocusEvent<HTMLInputElement>) => {
    e.currentTarget.select();
  };

  const inputClass =
    'w-full min-h-[44px] px-1 rounded-[12px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 text-[15px] sm:text-[16px] font-bold font-mono-num text-center focus:outline-none focus:ring-2 focus:ring-[#2563EB]';

  const renderProductPicker = (
    value: { codigo: string; fardosPorPalete: number },
    onChange: (next: { codigo: string; fardosPorPalete: number }) => void,
  ) => {
    const selectedProd = value.codigo ? getProductInfo(value.codigo) : undefined;
    const effectiveFpp =
      selectedProd && items[selectedProd.codigo]
        ? items[selectedProd.codigo].fardosPorPalete ?? selectedProd.defaultFardosPorPalete
        : value.fardosPorPalete;

    return (
      <div className="space-y-2">
        <select
          value={selectedProd ? selectedProd.codigo : ''}
          onChange={(e) => {
            const code = e.target.value;
            const prod = products.find((p) => p.codigo === code);
            onChange({
              codigo: code,
              fardosPorPalete: prod
                ? items[prod.codigo]?.fardosPorPalete ?? prod.defaultFardosPorPalete
                : value.fardosPorPalete || 108,
            });
          }}
          className="w-full min-h-[44px] px-3 rounded-[12px] border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[14px] font-medium text-slate-900 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
        >
          {products.map((p) => (
            <option key={p.codigo} value={p.codigo}>
              {p.codigo} — {p.descricao}
            </option>
          ))}
          <option value="">Personalizado (informar fardos/palete)</option>
        </select>

        {selectedProd ? (
          <div className="text-[12px] text-slate-500 dark:text-slate-400 text-center font-mono-num">
            <strong className="text-slate-900 dark:text-slate-50">{effectiveFpp}</strong>{' '}
            fardos por palete
          </div>
        ) : (
          <label className="block space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Fardos por palete
            </span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              onFocus={handleSelectAll}
              value={value.fardosPorPalete || ''}
              onChange={(e) =>
                onChange({
                  ...value,
                  fardosPorPalete: Number.parseInt(sanitizeIntegerInput(e.target.value), 10) || 0,
                })
              }
              className={inputClass}
            />
          </label>
        )}
      </div>
    );
  };

  const renderActions = (section: 'auto' | 'carga' | 'dif' | 'cmp', allowClear = true) => (
    <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 pt-2">
      <motion.button
        type="button"
        whileTap={{ scale: 0.97 }}
        onClick={() => handleActionCopy(section)}
        className="flex-1 min-h-[44px] px-2 sm:px-3 rounded-[12px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-[12.5px] sm:text-[13px] font-bold flex items-center justify-center gap-1.5 transition-colors"
      >
        {flashKey === `copy-${section}` ? (
          <>
            <Check size={15} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="text-emerald-700 dark:text-emerald-400">{flashLabel}</span>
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
        onClick={() => handleActionWhatsApp(section)}
        className="flex-1 min-h-[44px] px-2 sm:px-3 rounded-[12px] bg-emerald-600 hover:bg-emerald-700 text-white text-[12.5px] sm:text-[13px] font-bold flex items-center justify-center gap-1.5 transition-colors shadow-xs"
      >
        <Share2 size={15} className="shrink-0" />
        <span>WhatsApp</span>
      </motion.button>

      <motion.button
        type="button"
        whileTap={{ scale: 0.97 }}
        onClick={() => handleActionSave(section)}
        className="flex-1 min-h-[44px] px-2 sm:px-3 rounded-[12px] bg-[#2563EB] hover:bg-blue-700 text-white text-[12.5px] sm:text-[13px] font-bold flex items-center justify-center gap-1.5 transition-colors shadow-xs"
      >
        <Bookmark size={15} className="shrink-0" />
        <span>{flashKey === `save-${section}` ? flashLabel : 'Salvar'}</span>
      </motion.button>

      {allowClear && (
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={() => {
            if (section === 'carga') {
              onChangeLoadsConfig({
                ...loadsConfig,
                lines: [{ codigo: '', fardosPorPalete: 108, fardos: '' }],
              });
            } else if (section === 'dif') {
              onChangeLoadsConfig({
                ...loadsConfig,
                dif: { ...loadsConfig.dif, fardos: '' },
              });
            } else if (section === 'cmp') {
              onChangeLoadsConfig({
                ...loadsConfig,
                cmp: { ...loadsConfig.cmp, sistema: '', conferido: '' },
              });
            }
          }}
          className="flex-1 min-h-[44px] px-2 sm:px-3 rounded-[12px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[12.5px] sm:text-[13px] font-bold flex items-center justify-center gap-1.5 transition-colors"
        >
          <RotateCcw size={15} className="text-slate-500 dark:text-slate-400 shrink-0" />
          <span>Limpar</span>
        </motion.button>
      )}
    </div>
  );

  return (
    <div className="space-y-3">
      {/* Veículos e base de cálculo */}
      <SectionCard
        title="Veículos e base de cálculo"
        icon={<Truck size={17} />}
        collapsible
        isOpen={isSectionOpen('cfg', true)}
        onToggle={(open) => toggleSection('cfg', open)}
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Carreta (paletes)
              </span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                onFocus={handleSelectAll}
                value={loadsConfig.carretaPaletes || ''}
                onChange={(e) =>
                  onChangeLoadsConfig({
                    ...loadsConfig,
                    carretaPaletes: Math.max(
                      1,
                      Number.parseInt(sanitizeIntegerInput(e.target.value), 10) || 26,
                    ),
                  })
                }
                className={inputClass}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                TRUK (paletes)
              </span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                onFocus={handleSelectAll}
                value={loadsConfig.trukPaletes || ''}
                onChange={(e) =>
                  onChangeLoadsConfig({
                    ...loadsConfig,
                    trukPaletes: Math.max(
                      1,
                      Number.parseInt(sanitizeIntegerInput(e.target.value), 10) || 14,
                    ),
                  })
                }
                className={inputClass}
              />
            </label>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => onChangeLoadsConfig({ ...loadsConfig, carretaPaletes: 26 })}
              className={`min-h-[44px] px-1.5 rounded-[12px] text-[12px] sm:text-[13px] leading-tight font-bold border transition-colors ${
                loadsConfig.carretaPaletes === 26
                  ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs'
                  : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Carreta 26
            </button>
            <button
              type="button"
              onClick={() => onChangeLoadsConfig({ ...loadsConfig, carretaPaletes: 27 })}
              className={`min-h-[44px] px-1.5 rounded-[12px] text-[12px] sm:text-[13px] leading-tight font-bold border transition-colors ${
                loadsConfig.carretaPaletes === 27
                  ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs'
                  : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Carreta 27
            </button>
            <button
              type="button"
              onClick={() => onChangeLoadsConfig({ ...loadsConfig, trukPaletes: 14 })}
              className={`min-h-[44px] px-1.5 rounded-[12px] text-[12px] sm:text-[13px] leading-tight font-bold border transition-colors ${
                loadsConfig.trukPaletes === 14
                  ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs'
                  : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              TRUK 14
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Máx. carretas
              </span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                placeholder="ilimitado"
                onFocus={handleSelectAll}
                value={loadsConfig.maxCarretas}
                onChange={(e) =>
                  onChangeLoadsConfig({
                    ...loadsConfig,
                    maxCarretas: sanitizeIntegerInput(e.target.value),
                  })
                }
                className={inputClass}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Máx. TRUKs
              </span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                placeholder="ilimitado"
                onFocus={handleSelectAll}
                value={loadsConfig.maxTruks}
                onChange={(e) =>
                  onChangeLoadsConfig({
                    ...loadsConfig,
                    maxTruks: sanitizeIntegerInput(e.target.value),
                  })
                }
                className={inputClass}
              />
            </label>
          </div>

          <div className="pt-1 space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Base da carga automática
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['falta_sap', 'Falta p/ SAP'],
                  ['cnt', 'Físico total'],
                  ['tot', 'Total (fardos)'],
                  ['sap', 'Estoque SAP'],
                ] as Array<[AutoLoadBase, string]>
              ).map(([baseKey, label]) => (
                <button
                  key={baseKey}
                  type="button"
                  onClick={() => onChangeLoadsConfig({ ...loadsConfig, base: baseKey })}
                  className={`min-h-[44px] px-2 rounded-[12px] text-[12px] sm:text-[13px] leading-tight font-bold border transition-colors ${
                    loadsConfig.base === baseKey
                      ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs'
                      : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[12px] font-semibold text-slate-600 dark:text-slate-300">
              Somar físico ao SAP (todos):
            </span>
            <div className="flex gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onToggleAllSomarAoSap(false)}
                className="min-h-[38px] px-3 rounded-[10px] border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[12px] font-bold transition-colors"
              >
                Todos Não
              </button>
              <button
                type="button"
                onClick={() => onToggleAllSomarAoSap(true)}
                className="min-h-[38px] px-3 rounded-[10px] border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[12px] font-bold transition-colors"
              >
                Todos Sim
              </button>
            </div>
          </div>
        </div>
      </SectionCard>

      {/* Montar carga automática */}
      <SectionCard
        title="Carga automática"
        icon={<Layers size={17} />}
        collapsible
        isOpen={isSectionOpen('auto', true)}
        onToggle={(open) => toggleSection('auto', open)}
      >
        <div className="space-y-3">
          <div className="text-[13px] text-slate-600 dark:text-slate-300">
            Base:{' '}
            <strong className="text-slate-900 dark:text-slate-50">
              {BASE_LABELS[loadsConfig.base]}
            </strong>
          </div>

          <LoadSummaryView
            result={autoResult}
            cfg={loadsConfig}
            mode={loadsConfig.base === 'falta_sap' ? 'falta' : 'carga'}
            emptyMessage={
              loadsConfig.base === 'falta_sap'
                ? 'Nenhum fardo faltando para completar o Estoque SAP.'
                : 'Sem estoque para calcular. Lance o Estoque físico e o Estoque SAP abaixo ou na aba Conferência.'
            }
          />

          {renderActions('auto', false)}
        </div>
      </SectionCard>

      {/* Montar carga manual */}
      <SectionCard
        title="Montar carga"
        icon={<Calculator size={17} />}
        collapsible
        isOpen={isSectionOpen('man', false)}
        onToggle={(open) => toggleSection('man', open)}
      >
        <div className="space-y-2.5">
          {loadsConfig.lines.map((line, idx) => (
            <div
              key={idx}
              className="rounded-[12px] border border-slate-200 dark:border-slate-800 bg-slate-50/85 dark:bg-slate-900/60 p-3 space-y-2.5"
            >
              {renderProductPicker(line, (next) => {
                const updated = [...loadsConfig.lines];
                updated[idx] = { ...line, ...next };
                onChangeLoadsConfig({ ...loadsConfig, lines: updated });
              })}

              <label className="block space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Quantidade de fardos
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  placeholder="Digite a quantidade"
                  onFocus={handleSelectAll}
                  value={line.fardos}
                  onChange={(e) => {
                    const updated = [...loadsConfig.lines];
                    updated[idx] = {
                      ...line,
                      fardos: sanitizeIntegerInput(e.target.value),
                    };
                    onChangeLoadsConfig({ ...loadsConfig, lines: updated });
                  }}
                  className={inputClass}
                />
              </label>

              <div className="flex gap-2">
                {line.codigo && getProductInfo(line.codigo) && (
                  <button
                    type="button"
                    onClick={() => {
                      const state = items[line.codigo];
                      if (!state) return;
                      const t = computeItemTotals(state, loadsConfig);
                      const updated = [...loadsConfig.lines];
                      updated[idx] = {
                        ...line,
                        fardos: String(Math.max(0, t.totalFardos)),
                      };
                      onChangeLoadsConfig({ ...loadsConfig, lines: updated });
                    }}
                    className="flex-1 min-h-[44px] px-2.5 rounded-[12px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[13px] font-semibold transition-colors"
                  >
                    Usar total do app
                  </button>
                )}

                {loadsConfig.lines.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      const updated = loadsConfig.lines.filter((_, i) => i !== idx);
                      onChangeLoadsConfig({ ...loadsConfig, lines: updated });
                    }}
                    className="min-h-[44px] px-3.5 rounded-[12px] border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-900 hover:bg-red-50 dark:hover:bg-red-950/30 text-[13px] font-semibold text-red-600 dark:text-red-400 flex items-center gap-1.5 transition-colors"
                  >
                    <Trash2 size={15} />
                    <span>Remover</span>
                  </button>
                )}
              </div>
            </div>
          ))}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() =>
                onChangeLoadsConfig({
                  ...loadsConfig,
                  lines: [
                    ...loadsConfig.lines,
                    { codigo: '', fardosPorPalete: 108, fardos: '' },
                  ],
                })
              }
              className="min-h-[44px] px-2.5 rounded-[12px] border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-[13px] font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <Plus size={16} />
              <span>Produto</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const filled = products
                  .map((p) => {
                    const st = items[p.codigo];
                    if (!st) return null;
                    const t = computeItemTotals(st, loadsConfig);
                    if (t.totalFardos <= 0) return null;
                    return {
                      codigo: p.codigo,
                      fardosPorPalete: t.fardosPorPalete || p.defaultFardosPorPalete,
                      fardos: String(t.totalFardos),
                    };
                  })
                  .filter((x): x is LoadLineInput => x !== null);

                if (filled.length > 0) {
                  onChangeLoadsConfig({ ...loadsConfig, lines: filled });
                } else {
                  triggerFlash('pullAll', 'Sem totais no app');
                }
              }}
              className="min-h-[44px] px-2.5 rounded-[12px] border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-[13px] font-bold transition-colors"
            >
              {flashKey === 'pullAll' ? flashLabel : 'Todos do app'}
            </button>
          </div>

          <LoadSummaryView result={manualResult} cfg={loadsConfig} />
          {renderActions('carga')}
        </div>
      </SectionCard>

      {/* Calculadora de diferença */}
      <SectionCard
        title="Calculadora de diferença"
        icon={<Scale size={17} />}
        collapsible
        isOpen={isSectionOpen('dif', false)}
        onToggle={(open) => toggleSection('dif', open)}
      >
        <div className="space-y-2.5">
          {renderProductPicker(loadsConfig.dif, (next) =>
            onChangeLoadsConfig({
              ...loadsConfig,
              dif: { ...loadsConfig.dif, ...next },
            }),
          )}

          <label className="block space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Fardos divergentes
            </span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              placeholder="Informe a quantidade"
              onFocus={handleSelectAll}
              value={loadsConfig.dif.fardos}
              onChange={(e) =>
                onChangeLoadsConfig({
                  ...loadsConfig,
                  dif: {
                    ...loadsConfig.dif,
                    fardos: sanitizeIntegerInput(e.target.value),
                  },
                })
              }
              className={inputClass}
            />
          </label>

          <LoadSummaryView result={difResult} cfg={loadsConfig} />
          {renderActions('dif')}
        </div>
      </SectionCard>

      {/* Comparador */}
      <SectionCard
        title="Comparador"
        icon={<Scale size={17} />}
        collapsible
        isOpen={isSectionOpen('cmp', false)}
        onToggle={(open) => toggleSection('cmp', open)}
      >
        <div className="space-y-2.5">
          {renderProductPicker(loadsConfig.cmp, (next) =>
            onChangeLoadsConfig({
              ...loadsConfig,
              cmp: { ...loadsConfig.cmp, ...next },
            }),
          )}

          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                No sistema
              </span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                placeholder="0"
                onFocus={handleSelectAll}
                value={loadsConfig.cmp.sistema}
                onChange={(e) =>
                  onChangeLoadsConfig({
                    ...loadsConfig,
                    cmp: {
                      ...loadsConfig.cmp,
                      sistema: sanitizeIntegerInput(e.target.value),
                    },
                  })
                }
                className={inputClass}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Conferido
              </span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                placeholder="0"
                onFocus={handleSelectAll}
                value={loadsConfig.cmp.conferido}
                onChange={(e) =>
                  onChangeLoadsConfig({
                    ...loadsConfig,
                    cmp: {
                      ...loadsConfig.cmp,
                      conferido: sanitizeIntegerInput(e.target.value),
                    },
                  })
                }
                className={inputClass}
              />
            </label>
          </div>

          <button
            type="button"
            onClick={() => {
              const prod = loadsConfig.cmp.codigo
                ? getProductInfo(loadsConfig.cmp.codigo)
                : undefined;
              if (!prod || !items[prod.codigo]) {
                triggerFlash('pullConf', 'Escolha um produto');
                return;
              }
              const t = computeItemTotals(items[prod.codigo], loadsConfig);
              onChangeLoadsConfig({
                ...loadsConfig,
                cmp: {
                  ...loadsConfig.cmp,
                  conferido: String(Math.max(0, t.totalFardos)),
                },
              });
            }}
            className="w-full min-h-[44px] rounded-[12px] border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-[13px] font-bold transition-colors"
          >
            {flashKey === 'pullConf' ? flashLabel : 'Usar total do app como conferido'}
          </button>

          {cmpData.sis === 0 && cmpData.conf === 0 ? (
            <div className="text-[13px] text-slate-500 dark:text-slate-400">
              Informe as quantidades do sistema e da conferência.
            </div>
          ) : (
            <div className="space-y-2">
              <div
                className={`rounded-[12px] p-3 text-center font-bold text-[15px] font-mono-num border ${
                  cmpData.dif < 0
                    ? 'bg-red-50/85 dark:bg-red-950/40 text-[#DC2626] dark:text-red-300 border-red-200 dark:border-red-900/60'
                    : cmpData.dif > 0
                      ? 'bg-amber-50/85 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-300/80 dark:border-amber-800/70'
                      : 'bg-emerald-50/85 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900/60'
                }`}
              >
                {cmpData.dif < 0
                  ? `FALTA: ${formatNumberBR(Math.abs(cmpData.dif))} fardos`
                  : cmpData.dif > 0
                    ? `SOBRA: ${formatNumberBR(cmpData.dif)} fardos`
                    : 'SEM DIFERENÇA'}
              </div>

              {cmpData.dif !== 0 && (
                <LoadSummaryView result={cmpData.result} cfg={loadsConfig} />
              )}
            </div>
          )}

          {renderActions('cmp')}
        </div>
      </SectionCard>

      {/* Estoque por produto + Resumo Falta p/ SAP */}
      <SectionCard
        title="Estoque por produto"
        icon={<Package size={17} />}
        collapsible
        isOpen={isSectionOpen('prod', true)}
        onToggle={(open) => toggleSection('prod', open)}
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <StatTile
              label="Físico contado (fd)"
              value={stockOverview.fisicoTotal}
              tone="neutral"
            />
            <StatTile
              label="Estoque SAP (fd)"
              value={stockOverview.sapTotal}
              tone="neutral"
            />
            <StatTile
              label="Avaria"
              value={stockOverview.avariaTotal}
              tone="orange"
            />
            <StatTile
              label="Diferença pendente"
              value={
                stockOverview.sapTotal > 0 || stockOverview.fisicoTotal !== 0
                  ? `${stockOverview.difTotal > 0 ? '+' : ''}${formatNumberBR(stockOverview.difTotal)}`
                  : '—'
              }
              tone={
                stockOverview.difTotal < 0
                  ? 'red'
                  : stockOverview.difTotal > 0
                    ? 'amber'
                    : 'neutral'
              }
            />
          </div>

          {(stockOverview.faltaFardosTotal > 0 ||
            stockOverview.sobraFardosTotal > 0 ||
            stockOverview.sapTotal > 0) && (
            <ShortfallSummary
              faltaSapFardos={stockOverview.faltaFardosTotal}
              excedenteSapFardos={stockOverview.sobraFardosTotal}
              fardosPorPalete={1}
              faltaPaletes={stockOverview.faltaPaletesBreakdown}
              faltaFrota={stockOverview.faltaFrotaTotal}
              loadsConfig={loadsConfig}
              sobraCompletosOverride={stockOverview.sobraCompletosTotal}
              sobraRestantesOverride={stockOverview.sobraRestantesTotal}
              formulaContext={{
                contagem: stockOverview.comparableContagem,
                avaria: stockOverview.comparableAvaria,
                sap: stockOverview.comparableSap,
                faturado: stockOverview.comparableFaturado,
                devolucao: stockOverview.comparableDevolucao,
              }}
            />
          )}

          <div className="space-y-2.5">
            {products.map((product) => {
              const state = items[product.codigo];
              if (!state) return null;
              const t = computeItemTotals(state, loadsConfig);
              const hasComparable = t.estoqueSapFardos > 0 || t.estoqueFisicoTotalFardos !== 0;
              const difVal = hasComparable ? t.diferencaFisicoSap : null;

              return (
                <div
                  key={product.codigo}
                  className="rounded-[12px] border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 p-3 space-y-2.5"
                >
                  <div>
                    <div className="flex items-baseline gap-x-2 gap-y-0.5 flex-wrap">
                      <span className="text-[15px] font-bold font-mono-num text-slate-900 dark:text-slate-50 shrink-0">
                        {product.codigo}
                      </span>
                      <span className="text-[13px] font-medium text-slate-600 dark:text-slate-300 leading-snug break-words">
                        {product.descricao}
                      </span>
                    </div>
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 font-mono-num mt-0.5">
                      {product.unidade ? `UN ${product.unidade} · ` : ''}
                      Paletização {t.fardosPorPalete} fd/pal
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 flex-wrap pb-2 border-b border-slate-200/80 dark:border-slate-800">
                    <span className="text-[12px] font-semibold text-slate-600 dark:text-slate-300">
                      Somar físico ao SAP?
                    </span>
                    <div className="inline-flex rounded-[10px] p-0.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700">
                      <button
                        type="button"
                        onClick={() => onToggleSomarAoSap(product.codigo, false)}
                        className={`min-h-[34px] px-3 rounded-[8px] text-[12px] font-bold transition-colors ${
                          !state.somarAoSap
                            ? 'bg-[#0F172A] dark:bg-[#2563EB] text-white'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        Não
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleSomarAoSap(product.codigo, true)}
                        className={`min-h-[34px] px-3 rounded-[8px] text-[12px] font-bold transition-colors ${
                          state.somarAoSap
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        Sim
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-[minmax(68px,auto)_minmax(50px,1fr)_minmax(50px,1fr)_minmax(52px,auto)] gap-1.5 items-center">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 leading-tight">
                      Est. físico
                    </span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      placeholder="Pal"
                      onFocus={handleSelectAll}
                      value={
                        state.estoqueFisico.paletes === null
                          ? ''
                          : String(state.estoqueFisico.paletes)
                      }
                      onChange={(e) =>
                        onUpdateEstoqueFisico(
                          product.codigo,
                          'paletes',
                          parseOptionalInt(e.target.value),
                        )
                      }
                      className={inputClass}
                    />
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      placeholder="Fd"
                      onFocus={handleSelectAll}
                      value={
                        state.estoqueFisico.fardos === null
                          ? ''
                          : String(state.estoqueFisico.fardos)
                      }
                      onChange={(e) =>
                        onUpdateEstoqueFisico(
                          product.codigo,
                          'fardos',
                          parseOptionalInt(e.target.value),
                        )
                      }
                      className={inputClass}
                    />
                    <b className="text-right text-[13px] sm:text-[14px] text-slate-900 dark:text-slate-50 font-mono-num whitespace-nowrap">
                      {formatNumberBR(t.estoqueFisicoInicialFardos)}
                    </b>
                  </div>

                  <div className="grid grid-cols-[minmax(68px,auto)_minmax(50px,1fr)_minmax(50px,1fr)_minmax(52px,auto)] gap-1.5 items-center">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#C2410C] dark:text-orange-400 leading-tight">
                      Avarias
                    </span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      placeholder="Pal"
                      onFocus={handleSelectAll}
                      value={
                        state.avariasFisico?.paletes === null ||
                        state.avariasFisico?.paletes === undefined
                          ? ''
                          : String(state.avariasFisico.paletes)
                      }
                      onChange={(e) =>
                        onUpdateAvariasFisico(
                          product.codigo,
                          'paletes',
                          parseOptionalInt(e.target.value),
                        )
                      }
                      className={inputClass}
                    />
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      placeholder="Fd"
                      onFocus={handleSelectAll}
                      value={
                        state.avariasFisico?.fardos === null ||
                        state.avariasFisico?.fardos === undefined
                          ? ''
                          : String(state.avariasFisico.fardos)
                      }
                      onChange={(e) =>
                        onUpdateAvariasFisico(
                          product.codigo,
                          'fardos',
                          parseOptionalInt(e.target.value),
                        )
                      }
                      className={inputClass}
                    />
                    <b className="text-right text-[13px] sm:text-[14px] text-[#C2410C] dark:text-orange-400 font-mono-num whitespace-nowrap">
                      {formatNumberBR(t.avariasFisicoFardos)}
                    </b>
                  </div>

                  <div className="grid grid-cols-[minmax(68px,auto)_minmax(50px,1fr)_minmax(50px,1fr)_minmax(52px,auto)] gap-1.5 items-center">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 leading-tight">
                      Est. SAP
                    </span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      placeholder="Pal"
                      onFocus={handleSelectAll}
                      value={
                        state.estoqueSap.paletes === null ? '' : String(state.estoqueSap.paletes)
                      }
                      onChange={(e) =>
                        onUpdateEstoqueSap(
                          product.codigo,
                          'paletes',
                          parseOptionalInt(e.target.value),
                        )
                      }
                      className={inputClass}
                    />
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      placeholder="Fd"
                      onFocus={handleSelectAll}
                      value={state.estoqueSap.fardos === null ? '' : String(state.estoqueSap.fardos)}
                      onChange={(e) =>
                        onUpdateEstoqueSap(
                          product.codigo,
                          'fardos',
                          parseOptionalInt(e.target.value),
                        )
                      }
                      className={inputClass}
                    />
                    <b className="text-right text-[13px] sm:text-[14px] text-slate-900 dark:text-slate-50 font-mono-num whitespace-nowrap">
                      {formatNumberBR(t.estoqueSapFardos)}
                    </b>
                  </div>

                  <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-1.5 text-[11px] font-mono-num">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-sans font-semibold text-slate-500 dark:text-slate-400">
                        Avaria total (fís. + lanç.)
                      </span>
                      <strong className="text-[13px] text-[#C2410C] dark:text-orange-400">
                        {formatNumberBR(t.avariasFardos)}
                      </strong>
                    </div>

                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-sans font-semibold text-slate-500 dark:text-slate-400">
                        Entradas / Saídas
                      </span>
                      <strong className="text-[13px] text-slate-900 dark:text-slate-50">
                        <span className="text-emerald-700 dark:text-emerald-400">
                          +{formatNumberBR(t.entradasFardos)}
                        </span>{' '}
                        /{' '}
                        <span className="text-[#DC2626] dark:text-red-400">
                          −{formatNumberBR(t.saidasFardos)}
                        </span>
                      </strong>
                    </div>

                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-sans font-semibold text-slate-500 dark:text-slate-400">
                        Faturado / Devolução
                      </span>
                      <strong className="text-[13px] text-slate-900 dark:text-slate-50">
                        {formatNumberBR(t.faturadoFardos)} / {formatNumberBR(t.devolucaoFardos)}
                      </strong>
                    </div>

                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-sans font-semibold text-slate-500 dark:text-slate-400">
                        Físico contado
                      </span>
                      <strong className="text-[13px] text-slate-900 dark:text-slate-50">
                        {formatNumberBR(t.estoqueFisicoTotalFardos)}
                      </strong>
                    </div>

                    <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
                      <span className="font-sans font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                        Dif. pendente
                      </span>
                      <b
                        className={`rounded-[10px] py-1 px-2.5 text-[13px] font-mono-num ${
                          difVal === null
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 border border-slate-200 dark:border-slate-700'
                            : difVal === 0
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800'
                              : difVal < 0
                                ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800'
                                : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                        }`}
                      >
                        {difVal === null
                          ? '—'
                          : `${difVal > 0 ? '+' : ''}${formatNumberBR(difVal)}`}
                      </b>
                    </div>
                  </div>

                  {!state.somarAoSap && t.estoqueSapFardos > 0 && (
                    <ShortfallSummary
                      faltaSapFardos={t.faltaSapFardos}
                      excedenteSapFardos={t.excedenteSapFardos}
                      fardosPorPalete={t.fardosPorPalete || product.defaultFardosPorPalete || 1}
                      faltaPaletes={t.faltaPaletes}
                      faltaFrota={t.faltaFrota}
                      loadsConfig={loadsConfig}
                      formulaContext={{
                        contagem: t.estoqueFisicoTotalFardos,
                        avaria: t.avariasFardos,
                        sap: t.estoqueSapFardos,
                        faturado: t.faturadoFardos,
                        devolucao: t.devolucaoFardos,
                      }}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </SectionCard>

      {/* Histórico */}
      <SectionCard
        title={`Histórico (${history.length})`}
        icon={<History size={17} />}
        collapsible
        isOpen={isSectionOpen('hist', false)}
        onToggle={(open) => toggleSection('hist', open)}
      >
        <div className="space-y-3">
          {history.length === 0 ? (
            <EmptyState
              icon={<History size={24} />}
              title="Nenhum cálculo salvo"
              description="Use o botão Salvar nas ferramentas acima para guardar seus cálculos aqui."
            />
          ) : (
            <>
              <div className="space-y-2.5">
                {history.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-[12px] border border-slate-200/90 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-900/60 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-wrap">
                        <Chip tone={getHistoryChipTone(entry.tipo)} compact>
                          {entry.tipo}
                        </Chip>
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 font-mono-num">
                          {formatDateTimeBR(entry.timestamp)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.94 }}
                          onClick={async () => {
                            const ok = await copyTextToClipboard(entry.texto);
                            if (ok) triggerFlash(`hist-copy-${entry.id}`, 'Copiado');
                          }}
                          aria-label="Copiar item do histórico"
                          className="min-h-[40px] min-w-[40px] rounded-[10px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 flex items-center justify-center"
                        >
                          {flashKey === `hist-copy-${entry.id}` ? (
                            <Check size={16} className="text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy size={15} />
                          )}
                        </motion.button>

                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.94 }}
                          onClick={() => setPendingDeleteHist(entry)}
                          aria-label="Excluir item do histórico"
                          className="min-h-[40px] min-w-[40px] rounded-[10px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-red-600 dark:text-red-400 flex items-center justify-center"
                        >
                          <Trash2 size={15} />
                        </motion.button>
                      </div>
                    </div>

                    <pre className="whitespace-pre-wrap font-sans text-[12px] text-slate-700 dark:text-slate-200 leading-relaxed">
                      {entry.texto}
                    </pre>
                  </div>
                ))}
              </div>

              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => setConfirmClearHistOpen(true)}
                className="w-full min-h-[44px] rounded-[12px] border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 hover:bg-red-100/70 dark:hover:bg-red-950/50 text-red-700 dark:text-red-300 text-[13px] font-bold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Trash2 size={15} />
                <span>Limpar histórico</span>
              </motion.button>
            </>
          )}
        </div>
      </SectionCard>

      {/* BottomSheet de confirmação para excluir item do histórico */}
      <ConfirmSheet
        isOpen={Boolean(pendingDeleteHist)}
        onClose={() => setPendingDeleteHist(null)}
        onConfirm={() => {
          if (pendingDeleteHist) {
            onDeleteHistoryItem(pendingDeleteHist.id);
          }
        }}
        title="Excluir registro?"
        description={
          pendingDeleteHist
            ? `${pendingDeleteHist.tipo} de ${formatDateTimeBR(pendingDeleteHist.timestamp)} será removido do histórico.`
            : ''
        }
        confirmLabel="Excluir"
      />

      {/* BottomSheet de confirmação para limpar todo o histórico */}
      <ConfirmSheet
        isOpen={confirmClearHistOpen}
        onClose={() => setConfirmClearHistOpen(false)}
        onConfirm={onClearHistory}
        title="Limpar todo o histórico?"
        description="Todos os cálculos salvos no histórico serão removidos permanentemente."
        confirmLabel="Limpar histórico"
      />
    </div>
  );
}
