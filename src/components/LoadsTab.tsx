import {
  Bookmark,
  Calculator,
  Check,
  ChevronDown,
  Copy,
  History,
  Layers,
  Plus,
  RotateCcw,
  Scale,
  Share2,
  Trash2,
  Truck,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AutoLoadBase,
  FixedProduct,
  FleetPlan,
  LoadHistoryEntry,
  LoadLineInput,
  LoadsConfig,
  ProductItemState,
} from '../types/inventory';
import { copyTextToClipboard } from '../utils/export';
import {
  calcPalletBreakdown,
  calculateFleetPlan,
  computeItemTotals,
  formatDateBR,
  formatDateTimeBR,
  formatDecimalBR,
  formatNumberBR,
  formatTimeBR,
  parseOptionalInt,
  pluralize,
  sanitizeIntegerInput,
} from '../utils/formatters';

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
  falta_sap: 'Falta p/ Estoque SAP',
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
      fardosPorPalete: p.fardosPorPalete,
      completos: p.completos,
      restantes: p.restantes,
      necessarios: p.necessarios,
      equivalentes: p.equivalentes,
    };
  });

  const frota = calculateFleetPlan(
    necessarios,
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

function buildFleetTextLines(fl: FleetPlan): string[] {
  const lines: string[] = [];
  const fullCarretas = fl.veiculos.filter(
    (v) => v.tipo === 'Carreta' && v.carga === v.capacidade,
  ).length;
  const fullTruks = fl.veiculos.filter(
    (v) => v.tipo === 'TRUK' && v.carga === v.capacidade,
  ).length;

  if (fullCarretas > 0) {
    lines.push(
      `${pluralize(fullCarretas, 'carreta completa', 'carretas completas')} (${fl.carretaCap} pal) = ${fullCarretas * fl.carretaCap} pal`,
    );
  }
  if (fullTruks > 0) {
    lines.push(
      `${pluralize(fullTruks, 'TRUK completo', 'TRUKs completos')} (${fl.trukCap} pal) = ${fullTruks * fl.trukCap} pal`,
    );
  }
  for (const v of fl.veiculos) {
    if (v.carga < v.capacidade) {
      const pct = v.capacidade > 0 ? Math.round((v.carga / v.capacidade) * 100) : 0;
      lines.push(`1 ${v.tipo} com ${v.carga} de ${v.capacidade} pal (${pct}%)`);
    }
  }
  return lines;
}

function formatLoadResultText(result: LoadSummaryResult, cfg: LoadsConfig): string {
  const lines: string[] = [];
  for (const r of result.rows) {
    if (r.fardos <= 0) continue;
    lines.push(
      `${r.nome}: ${formatNumberBR(r.fardos)} fd (${r.fardosPorPalete} fd/pal) → ${formatNumberBR(r.completos)} pal completos${r.restantes > 0 ? ` + ${r.restantes} fd (1 incompleto)` : ''} = ${formatNumberBR(r.necessarios)} pal`,
    );
  }
  lines.push(
    `TOTAL: ${formatNumberBR(result.fardos)} fardos | ${formatNumberBR(result.completos)} pal completos | ${formatNumberBR(result.restantes)} fd restantes | ${formatNumberBR(result.necessarios)} pal necessários`,
  );
  if (result.incompletos > 0) {
    lines.push(`⚠ ${result.incompletos} palete(s) incompleto(s)`);
  }
  lines.push(`Carreta ${cfg.carretaPaletes} pal / TRUK ${cfg.trukPaletes} pal`);
  lines.push(...buildFleetTextLines(result.frota));
  lines.push(
    `Veículos: ${result.frota.carretas} carreta(s) + ${result.frota.truks} TRUK(s) | Capacidade ${result.frota.capacidadeTotal} | Utilizada ${result.frota.utilizada} | Restante ${result.frota.restante}`,
  );
  if (result.frota.semVeiculo > 0) {
    lines.push(`SEM VEÍCULO: ${result.frota.semVeiculo} pal`);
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
  emptyMessage?: string;
}) {
  if (result.fardos === 0) {
    return (
      <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 px-3 py-2.5 text-[12px] text-slate-500 dark:text-slate-400">
        {emptyMessage ?? 'Informe a quantidade de fardos para calcular.'}
      </div>
    );
  }

  const fl = result.frota;
  const fullCarretas = fl.veiculos.filter(
    (v) => v.tipo === 'Carreta' && v.carga === v.capacidade,
  ).length;
  const fullTruks = fl.veiculos.filter(
    (v) => v.tipo === 'TRUK' && v.carga === v.capacidade,
  ).length;
  const partialVehicles = fl.veiculos.filter((v) => v.carga < v.capacidade);

  const cmp26 = calculateFleetPlan(
    result.necessarios,
    26,
    cfg.trukPaletes,
    cfg.maxCarretas,
    cfg.maxTruks,
  );
  const cmp27 = calculateFleetPlan(
    result.necessarios,
    27,
    cfg.trukPaletes,
    cfg.maxCarretas,
    cfg.maxTruks,
  );

  return (
    <div className="space-y-2.5 pt-1">
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-slate-100/90 dark:bg-slate-800/80 p-2.5 text-center">
          <b className="block text-[22px] leading-tight text-slate-900 dark:text-slate-50 tabular-nums">
            {formatNumberBR(result.fardos)}
          </b>
          <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Total de fardos
          </span>
        </div>

        <div className="rounded-xl bg-slate-100/90 dark:bg-slate-800/80 p-2.5 text-center">
          <b className="block text-[22px] leading-tight text-slate-900 dark:text-slate-50 tabular-nums">
            {formatNumberBR(result.completos)}
          </b>
          <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Paletes completos
          </span>
        </div>

        <div className="rounded-xl bg-slate-100/90 dark:bg-slate-800/80 p-2.5 text-center">
          <b className="block text-[22px] leading-tight text-slate-900 dark:text-slate-50 tabular-nums">
            {formatNumberBR(result.restantes)}
          </b>
          <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Fardos restantes
          </span>
        </div>

        <div className="rounded-xl bg-blue-700 text-white p-2.5 text-center shadow-xs">
          <b className="block text-[22px] leading-tight tabular-nums">
            {formatNumberBR(result.necessarios)}
          </b>
          <span className="text-[10px] font-bold uppercase tracking-wide text-blue-100">
            Paletes necessários
          </span>
        </div>
      </div>

      <div className="text-[12px] text-slate-500 dark:text-slate-400 tabular-nums">
        Paletes equivalentes:{' '}
        <strong className="text-slate-900 dark:text-slate-50">
          {formatDecimalBR(result.equivalentes, 2)}
        </strong>
      </div>

      {result.incompletos > 0 && (
        <div className="rounded-xl border border-amber-300/80 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 px-2.5 py-2 text-[12px] font-semibold">
          ⚠ {pluralize(result.incompletos, 'palete incompleto', 'paletes incompletos')} — ocupa
          {result.incompletos > 1 ? 'm' : ''}{' '}
          {pluralize(result.incompletos, 'espaço', 'espaços')} de carga
        </div>
      )}

      <div className="text-[12px] text-slate-600 dark:text-slate-300 leading-relaxed space-y-0.5 tabular-nums">
        {result.rows
          .filter((r) => r.fardos > 0)
          .map((r, i) => (
            <div key={`${r.nome}-${i}`}>
              {r.nome}: {formatNumberBR(r.fardos)} fd ÷ {r.fardosPorPalete} ={' '}
              <strong className="text-slate-900 dark:text-slate-50">
                {formatNumberBR(r.completos)}
              </strong>{' '}
              pal
              {r.restantes > 0 ? (
                <>
                  {' '}
                  +{' '}
                  <strong className="text-slate-900 dark:text-slate-50">
                    {r.restantes}
                  </strong>{' '}
                  fd (incompleto)
                </>
              ) : null}{' '}
              → {formatNumberBR(r.necessarios)} pal
            </div>
          ))}
      </div>

      <div className="space-y-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
        <div className="text-[13px] font-semibold text-slate-900 dark:text-slate-50">
          <b>{fl.carretas + fl.truks}</b> veículo(s):{' '}
          {pluralize(fl.carretas, 'carreta', 'carretas')} +{' '}
          {pluralize(fl.truks, 'TRUK', 'TRUKs')}
        </div>

        {fullCarretas > 0 && (
          <VehicleBar
            label={pluralize(fullCarretas, 'carreta completa', 'carretas completas')}
            load={fullCarretas * fl.carretaCap}
            cap={fullCarretas * fl.carretaCap}
          />
        )}
        {fullTruks > 0 && (
          <VehicleBar
            label={pluralize(fullTruks, 'TRUK completo', 'TRUKs completos')}
            load={fullTruks * fl.trukCap}
            cap={fullTruks * fl.trukCap}
          />
        )}
        {partialVehicles.map((v, idx) => (
          <VehicleBar
            key={`${v.tipo}-${idx}`}
            label={`${v.tipo} (parcial)`}
            load={v.carga}
            cap={v.capacidade}
          />
        ))}

        <div className="text-[12px] text-slate-500 dark:text-slate-400 tabular-nums pt-0.5">
          Capacidade:{' '}
          <strong className="text-slate-900 dark:text-slate-50">
            {formatNumberBR(fl.capacidadeTotal)}
          </strong>{' '}
          pal · Utilizada:{' '}
          <strong className="text-slate-900 dark:text-slate-50">
            {formatNumberBR(fl.utilizada)}
          </strong>{' '}
          · Restante:{' '}
          <strong className="text-slate-900 dark:text-slate-50">
            {formatNumberBR(fl.restante)}
          </strong>
        </div>

        {fl.semVeiculo > 0 && (
          <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 text-red-700 dark:text-red-400 px-2.5 py-2 text-[12px] font-semibold">
            ⛔ {formatNumberBR(fl.semVeiculo)} palete(s) ficaram SEM VEÍCULO (limite de frota)
          </div>
        )}

        <div className="rounded-xl bg-slate-100/90 dark:bg-slate-800/70 p-2.5 text-[12px] text-slate-600 dark:text-slate-300 leading-relaxed tabular-nums">
          <div>
            Carreta 26 + TRUK {cfg.trukPaletes}:{' '}
            <strong className="text-slate-900 dark:text-slate-50">
              {cmp26.carretas + cmp26.truks}
            </strong>{' '}
            veíc. ({cmp26.carretas} carr. + {cmp26.truks} TRUK)
            {cmp26.semVeiculo > 0 ? ` · sem veículo: ${cmp26.semVeiculo}` : ''}
          </div>
          <div>
            Carreta 27 + TRUK {cfg.trukPaletes}:{' '}
            <strong className="text-slate-900 dark:text-slate-50">
              {cmp27.carretas + cmp27.truks}
            </strong>{' '}
            veíc. ({cmp27.carretas} carr. + {cmp27.truks} TRUK)
            {cmp27.semVeiculo > 0 ? ` · sem veículo: ${cmp27.semVeiculo}` : ''}
          </div>
        </div>
      </div>
    </div>
  );
}

function VehicleBar({ label, load, cap }: { label: string; load: number; cap: number }) {
  const pct = cap > 0 ? Math.round((load / cap) * 100) : 0;
  return (
    <div className="py-1.5 border-b border-dashed border-slate-200 dark:border-slate-800 text-[12.5px] space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-slate-700 dark:text-slate-200 font-medium">{label}</span>
        <b className="tabular-nums text-slate-900 dark:text-slate-50">
          {formatNumberBR(load)}/{formatNumberBR(cap)} pal · {pct}%
        </b>
      </div>
      <div className="h-[7px] rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
        <div
          className="h-full bg-blue-600 rounded-full transition-all"
          style={{ width: `${Math.min(100, pct)}%` }}
        />
      </div>
    </div>
  );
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
  const [confirmHistId, setConfirmHistId] = useState<string | null>(null);
  const [confirmClearHist, setConfirmClearHist] = useState(false);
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
    let faltaFardosTotal = 0;
    let faltaPaletesTotal = 0;

    for (const p of products) {
      const state = items[p.codigo];
      if (!state) continue;
      const t = computeItemTotals(state, loadsConfig);
      sapTotal += t.estoqueSapFardos;
      fisicoTotal += t.estoqueFisicoTotalFardos;
      avariaTotal += t.avariasFardos;
      if (t.estoqueSapFardos > 0 || t.estoqueFisicoTotalFardos !== 0) {
        difTotal += t.diferencaFisicoSap;
      }
      faltaFardosTotal += t.faltaSapFardos;
      faltaPaletesTotal += t.faltaPaletes.necessarios;
    }

    const faltaFrotaTotal = calculateFleetPlan(
      faltaPaletesTotal,
      loadsConfig.carretaPaletes,
      loadsConfig.trukPaletes,
      loadsConfig.maxCarretas,
      loadsConfig.maxTruks,
    );

    return {
      sapTotal,
      fisicoTotal,
      avariaTotal,
      difTotal,
      faltaFardosTotal,
      faltaPaletesTotal,
      faltaFrotaTotal,
    };
  }, [products, items, loadsConfig]);

  const buildSectionText = (section: 'auto' | 'carga' | 'dif' | 'cmp'): string => {
    const header = `${formatDateBR(new Date())} ${formatTimeBR(Date.now())}`;
    if (section === 'auto') {
      return `CARGA AUTOMÁTICA (base: ${BASE_LABELS[loadsConfig.base]}) ${header}\n${formatLoadResultText(autoResult, loadsConfig)}`;
    }
    if (section === 'carga') {
      return `CONFERÊNCIA DE CARGA ${header}\n${formatLoadResultText(manualResult, loadsConfig)}`;
    }
    if (section === 'dif') {
      return `DIFERENÇA DE FARDOS ${header}\n${formatLoadResultText(difResult, loadsConfig)}`;
    }
    const status =
      cmpData.dif < 0 ? 'FALTA' : cmpData.dif > 0 ? 'SOBRA' : 'SEM DIFERENÇA';
    return `COMPARAÇÃO DE CONFERÊNCIA ${header}\n${cmpData.nome}\nSistema: ${formatNumberBR(cmpData.sis)} | Conferido: ${formatNumberBR(cmpData.conf)}\n${status}: ${formatNumberBR(Math.abs(cmpData.dif))} fardos\n${formatLoadResultText(cmpData.result, loadsConfig)}`;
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
          className="w-full h-[44px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[14px] font-medium text-slate-900 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-600"
        >
          {products.map((p) => (
            <option key={p.codigo} value={p.codigo}>
              {p.codigo} — {p.descricao}
            </option>
          ))}
          <option value="">Personalizado (informar fardos/palete)</option>
        </select>

        {selectedProd ? (
          <div className="text-[12px] text-slate-500 dark:text-slate-400 text-center">
            <strong className="text-slate-900 dark:text-slate-50">{effectiveFpp}</strong>{' '}
            fardos por palete
          </div>
        ) : (
          <label className="block space-y-1">
            <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Fardos por palete
            </span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              value={value.fardosPorPalete || ''}
              onChange={(e) =>
                onChange({
                  ...value,
                  fardosPorPalete: Number.parseInt(sanitizeIntegerInput(e.target.value), 10) || 0,
                })
              }
              className="w-full h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 text-[16px] text-center font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </label>
        )}
      </div>
    );
  };

  const renderActions = (section: 'auto' | 'carga' | 'dif' | 'cmp', allowClear = true) => (
    <div className="flex flex-wrap gap-1.5 pt-2">
      <button
        type="button"
        onClick={() => handleActionCopy(section)}
        className="flex-1 min-w-[22%] min-h-[40px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[13px] font-semibold flex items-center justify-center gap-1 active:scale-[0.98] transition-all"
      >
        {flashKey === `copy-${section}` ? (
          <>
            <Check size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="text-emerald-700 dark:text-emerald-400">{flashLabel}</span>
          </>
        ) : (
          <>
            <Copy size={14} className="text-slate-500 dark:text-slate-400 shrink-0" />
            <span>Copiar</span>
          </>
        )}
      </button>
      <button
        type="button"
        onClick={() => handleActionWhatsApp(section)}
        className="flex-1 min-w-[22%] min-h-[40px] px-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[13px] font-semibold flex items-center justify-center gap-1 active:scale-[0.98] transition-all shadow-xs"
      >
        <Share2 size={14} className="shrink-0" />
        <span>WhatsApp</span>
      </button>
      <button
        type="button"
        onClick={() => handleActionSave(section)}
        className="flex-1 min-w-[22%] min-h-[40px] px-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-[13px] font-semibold flex items-center justify-center gap-1 active:scale-[0.98] transition-all shadow-xs"
      >
        <Bookmark size={14} className="shrink-0" />
        <span>{flashKey === `save-${section}` ? flashLabel : 'Salvar'}</span>
      </button>
      {allowClear && (
        <button
          type="button"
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
          className="flex-1 min-w-[22%] min-h-[40px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[13px] font-semibold flex items-center justify-center gap-1 active:scale-[0.98] transition-all"
        >
          <RotateCcw size={14} className="text-slate-500 dark:text-slate-400 shrink-0" />
          <span>Limpar</span>
        </button>
      )}
    </div>
  );

  const inputClass =
    'w-full h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 text-[16px] font-semibold text-center tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600';

  return (
    <div className="space-y-3">
      {/* Veículos e base de cálculo */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-2xl p-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-2.5">
        <div className="flex items-center gap-1.5">
          <Truck size={16} className="text-blue-700 dark:text-blue-400 shrink-0" />
          <h2 className="text-[12.5px] font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
            Veículos e base de cálculo
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="block space-y-1">
            <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Carreta (paletes)
            </span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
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
            <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              TRUK (paletes)
            </span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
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
            className={`min-h-[38px] rounded-xl text-[12.5px] font-semibold border transition-colors ${
              loadsConfig.carretaPaletes === 26
                ? 'bg-blue-700 text-white border-blue-700 shadow-xs'
                : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            Carreta 26
          </button>
          <button
            type="button"
            onClick={() => onChangeLoadsConfig({ ...loadsConfig, carretaPaletes: 27 })}
            className={`min-h-[38px] rounded-xl text-[12.5px] font-semibold border transition-colors ${
              loadsConfig.carretaPaletes === 27
                ? 'bg-blue-700 text-white border-blue-700 shadow-xs'
                : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            Carreta 27
          </button>
          <button
            type="button"
            onClick={() => onChangeLoadsConfig({ ...loadsConfig, trukPaletes: 14 })}
            className={`min-h-[38px] rounded-xl text-[12.5px] font-semibold border transition-colors ${
              loadsConfig.trukPaletes === 14
                ? 'bg-blue-700 text-white border-blue-700 shadow-xs'
                : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            TRUK 14
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="block space-y-1">
            <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Máx. carretas (opcional)
            </span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              placeholder="ilimitado"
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
            <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Máx. TRUKs (opcional)
            </span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              placeholder="ilimitado"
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
          <div className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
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
                className={`min-h-[38px] px-2 rounded-xl text-[12.5px] font-semibold border transition-colors ${
                  loadsConfig.base === baseKey
                    ? 'bg-blue-700 text-white border-blue-700 shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Somar físico ao Estoque SAP (todos):
          </span>
          <div className="flex gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onToggleAllSomarAoSap(false)}
              className="min-h-[32px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11.5px] font-semibold transition-colors"
            >
              Todos Não
            </button>
            <button
              type="button"
              onClick={() => onToggleAllSomarAoSap(true)}
              className="min-h-[32px] px-2.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 text-[11.5px] font-semibold transition-colors"
            >
              Todos Sim
            </button>
          </div>
        </div>
      </section>

      {/* Carga automática */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-2xl p-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-2">
        <div className="flex items-center gap-1.5">
          <Layers size={16} className="text-blue-700 dark:text-blue-400 shrink-0" />
          <h2 className="text-[12.5px] font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
            Carga automática
          </h2>
        </div>
        <div className="text-[12px] text-slate-500 dark:text-slate-400">
          Base:{' '}
          <strong className="text-slate-900 dark:text-slate-50">
            {BASE_LABELS[loadsConfig.base]}
          </strong>
          . Calculada automaticamente a partir do estoque físico, movimentações e SAP.
        </div>

        <LoadSummaryView
          result={autoResult}
          cfg={loadsConfig}
          emptyMessage={
            loadsConfig.base === 'falta_sap'
              ? 'Nenhum fardo faltando para completar o Estoque SAP.'
              : 'Sem estoque para calcular. Lance o Estoque físico e o Estoque SAP abaixo ou na aba Conferência.'
          }
        />

        {renderActions('auto', false)}
      </section>

      {/* Estoque por produto + Resumo Falta p/ SAP */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-2xl p-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-3">
        <h2 className="text-[12.5px] font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
          Estoque por produto
        </h2>

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-slate-100/90 dark:bg-slate-800/80 p-2.5 text-center">
            <b className="block text-[22px] leading-tight text-slate-900 dark:text-slate-50 tabular-nums">
              {formatNumberBR(stockOverview.fisicoTotal)}
            </b>
            <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Físico contado (fd)
            </span>
          </div>

          <div className="rounded-xl bg-slate-100/90 dark:bg-slate-800/80 p-2.5 text-center">
            <b className="block text-[22px] leading-tight text-slate-900 dark:text-slate-50 tabular-nums">
              {formatNumberBR(stockOverview.sapTotal)}
            </b>
            <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Estoque SAP (fd)
            </span>
          </div>

          <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-2.5 text-center">
            <b className="block text-[22px] leading-tight text-amber-700 dark:text-amber-400 tabular-nums">
              {formatNumberBR(stockOverview.avariaTotal)}
            </b>
            <span className="text-[10px] font-bold uppercase tracking-wide text-amber-700/80 dark:text-amber-400/80">
              Avaria
            </span>
          </div>

          <div className="rounded-xl bg-slate-100/90 dark:bg-slate-800/80 p-2.5 text-center">
            <b className="block text-[22px] leading-tight text-slate-900 dark:text-slate-50 tabular-nums">
              {stockOverview.sapTotal > 0 || stockOverview.fisicoTotal !== 0
                ? `${stockOverview.difTotal > 0 ? '+' : ''}${formatNumberBR(stockOverview.difTotal)}`
                : '—'}
            </b>
            <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Diferença pendente
            </span>
          </div>
        </div>

        {stockOverview.faltaFardosTotal > 0 && (
          <div className="rounded-xl border border-amber-300/80 bg-amber-50/70 dark:bg-amber-950/30 dark:border-amber-800/70 p-2.5 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
              Total faltante para completar o Estoque SAP
            </div>
            <div className="grid grid-cols-4 gap-1.5 text-center">
              <div className="rounded-lg bg-white/90 dark:bg-slate-900/80 py-1.5 px-1">
                <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  Paletes
                </div>
                <div className="text-[15px] font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                  {formatNumberBR(stockOverview.faltaPaletesTotal)}
                </div>
              </div>
              <div className="rounded-lg bg-white/90 dark:bg-slate-900/80 py-1.5 px-1">
                <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  Fardos
                </div>
                <div className="text-[15px] font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                  {formatNumberBR(stockOverview.faltaFardosTotal)}
                </div>
              </div>
              <div className="rounded-lg bg-white/90 dark:bg-slate-900/80 py-1.5 px-1">
                <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  Carretas
                </div>
                <div className="text-[15px] font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                  {formatNumberBR(stockOverview.faltaFrotaTotal.carretas)}
                </div>
              </div>
              <div className="rounded-lg bg-white/90 dark:bg-slate-900/80 py-1.5 px-1">
                <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  TRUKs
                </div>
                <div className="text-[15px] font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                  {formatNumberBR(stockOverview.faltaFrotaTotal.truks)}
                </div>
              </div>
            </div>
          </div>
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
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 p-2.5 space-y-2"
              >
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[15px] font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                      {product.codigo}
                    </span>
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                      {product.descricao}
                    </span>
                  </div>
                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                    {product.unidade ? `UN ${product.unidade} · ` : ''}
                    Paletização {t.fardosPorPalete} fardos/palete
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-200/80 dark:border-slate-800">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Somar físico ao Estoque SAP?
                  </span>
                  <div className="inline-flex rounded-lg p-0.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700">
                    <button
                      type="button"
                      onClick={() => onToggleSomarAoSap(product.codigo, false)}
                      className={`min-h-[26px] px-2 rounded-md text-[11px] font-semibold transition-colors ${
                        !state.somarAoSap
                          ? 'bg-slate-900 dark:bg-blue-700 text-white'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      Não
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleSomarAoSap(product.codigo, true)}
                      className={`min-h-[26px] px-2 rounded-md text-[11px] font-semibold transition-colors ${
                        state.somarAoSap
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      Sim
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-[84px_1fr_1fr_76px] gap-1.5 items-center">
                  <span className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                    Est. físico
                  </span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    placeholder="Paletes"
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
                    placeholder="Fardos"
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
                  <b className="text-right text-[14px] text-slate-900 dark:text-slate-50 tabular-nums">
                    {formatNumberBR(t.estoqueFisicoInicialFardos)}
                  </b>
                </div>

                <div className="grid grid-cols-[84px_1fr_1fr_76px] gap-1.5 items-center">
                  <span className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-400">
                    Avarias (fís.)
                  </span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    placeholder="Paletes"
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
                    placeholder="Fardos"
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
                  <b className="text-right text-[14px] text-amber-700 dark:text-amber-400 tabular-nums">
                    {formatNumberBR(t.avariasFisicoFardos)}
                  </b>
                </div>

                <div className="grid grid-cols-[84px_1fr_1fr_76px] gap-1.5 items-center">
                  <span className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                    Estoque SAP
                  </span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    placeholder="Paletes"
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
                    placeholder="Fardos"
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
                  <b className="text-right text-[14px] text-slate-900 dark:text-slate-50 tabular-nums">
                    {formatNumberBR(t.estoqueSapFardos)}
                  </b>
                </div>

                <div className="pt-1 border-t border-slate-200/70 dark:border-slate-800 space-y-1">
                  <div className="grid grid-cols-[84px_1fr_76px] gap-1.5 items-center text-[11px]">
                    <span className="font-bold uppercase text-slate-500 dark:text-slate-400">
                      Avaria total
                    </span>
                    <span className="text-center text-slate-500 dark:text-slate-400">
                      est. físico + lançamentos
                    </span>
                    <b className="text-right text-[13.5px] text-slate-900 dark:text-slate-50 tabular-nums">
                      {formatNumberBR(t.avariasFardos)}
                    </b>
                  </div>

                  <div className="grid grid-cols-[84px_1fr_76px] gap-1.5 items-center text-[11px]">
                    <span className="font-bold uppercase text-slate-500 dark:text-slate-400">
                      Faturado
                    </span>
                    <span className="text-center text-slate-500 dark:text-slate-400">
                      lançamentos de saída
                    </span>
                    <b className="text-right text-[13.5px] text-slate-900 dark:text-slate-50 tabular-nums">
                      {formatNumberBR(t.saidasFardos)}
                    </b>
                  </div>

                  <div className="grid grid-cols-[84px_1fr_76px] gap-1.5 items-center text-[11px]">
                    <span className="font-bold uppercase text-slate-500 dark:text-slate-400">
                      Devolução
                    </span>
                    <span className="text-center text-slate-500 dark:text-slate-400">
                      lançamentos de entrada
                    </span>
                    <b className="text-right text-[13.5px] text-slate-900 dark:text-slate-50 tabular-nums">
                      {formatNumberBR(t.entradasFardos)}
                    </b>
                  </div>

                  <div className="grid grid-cols-[84px_1fr_76px] gap-1.5 items-center text-[11px]">
                    <span className="font-bold uppercase text-slate-500 dark:text-slate-400">
                      Físico contado
                    </span>
                    <span className="text-center text-slate-500 dark:text-slate-400">
                      contagem + E − S
                    </span>
                    <b className="text-right text-[13.5px] text-slate-900 dark:text-slate-50 tabular-nums">
                      {formatNumberBR(t.estoqueFisicoTotalFardos)}
                    </b>
                  </div>

                  <div className="grid grid-cols-[84px_1fr_76px] gap-1.5 items-center text-[11px] pt-0.5">
                    <span className="font-bold uppercase text-slate-500 dark:text-slate-400">
                      Dif. pendente
                    </span>
                    <span className="text-center text-slate-500 dark:text-slate-400">
                      falta inicial abatida p/ avarias
                    </span>
                    <b
                      className={`rounded-lg py-1.5 px-1 text-center text-[13px] tabular-nums ${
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
                  <div className="rounded-xl border border-amber-300/80 bg-amber-50/70 dark:bg-amber-950/30 dark:border-amber-800/70 px-2.5 py-2 text-[11.5px] tabular-nums space-y-0.5">
                    <div className="font-bold text-amber-800 dark:text-amber-300">
                      {t.faltaSapFardos > 0
                        ? `Falta não explicada: ${formatNumberBR(t.faltaSapFardos)} fd`
                        : t.excedenteSapFardos > 0
                          ? `Sobra: +${formatNumberBR(t.excedenteSapFardos)} fd (0 fd faltando)`
                          : 'Estoque SAP completo (0 fd faltando)'}
                    </div>
                    {t.faltaSapFardos > 0 && (
                      <div className="text-slate-600 dark:text-slate-300">
                        Paletes: <b className="text-slate-900 dark:text-slate-50">{formatNumberBR(t.faltaPaletes.necessarios)}</b> (
                        {t.faltaPaletes.completos} comp
                        {t.faltaPaletes.restantes > 0 ? ` + ${t.faltaPaletes.restantes} fd` : ''}) ·{' '}
                        <b className="text-slate-900 dark:text-slate-50">{t.faltaFrota.carretas}</b> carr. ·{' '}
                        <b className="text-slate-900 dark:text-slate-50">{t.faltaFrota.truks}</b> TRUK(s)
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Carga manual */}
      <details
        open={Boolean(loadsConfig.openSections.man)}
        onToggle={(e) => toggleSection('man', (e.target as HTMLDetailsElement).open)}
        className="group bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-2xl p-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
      >
        <summary className="cursor-pointer text-[12.5px] font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200 flex items-center justify-between list-none">
          <span className="flex items-center gap-1.5">
            <Calculator size={16} className="text-blue-700 dark:text-blue-400 shrink-0" />
            <span>Carga manual</span>
          </span>
          <ChevronDown
            size={18}
            className="text-slate-400 dark:text-slate-500 transition-transform group-open:rotate-180"
          />
        </summary>

        <div className="mt-3 space-y-2.5">
          {loadsConfig.lines.map((line, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 p-2.5 space-y-2"
            >
              {renderProductPicker(line, (next) => {
                const updated = [...loadsConfig.lines];
                updated[idx] = { ...line, ...next };
                onChangeLoadsConfig({ ...loadsConfig, lines: updated });
              })}

              <label className="block space-y-1">
                <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Quantidade de fardos
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  placeholder="Digite a quantidade"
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

              <div className="flex gap-1.5">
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
                    className="flex-1 min-h-[36px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[12px] font-semibold transition-colors"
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
                    className="min-h-[36px] px-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-900 hover:bg-red-50 dark:hover:bg-red-950/30 text-[12px] font-semibold text-red-600 dark:text-red-400 flex items-center gap-1 transition-colors"
                  >
                    <Trash2 size={13} />
                    <span>Remover</span>
                  </button>
                )}
              </div>
            </div>
          ))}

          <div className="grid grid-cols-2 gap-1.5">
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
              className="min-h-[40px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[13px] font-semibold flex items-center justify-center gap-1 transition-colors"
            >
              <Plus size={15} />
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
              className="min-h-[40px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[13px] font-semibold transition-colors"
            >
              {flashKey === 'pullAll' ? flashLabel : 'Todos os totais do app'}
            </button>
          </div>

          <LoadSummaryView result={manualResult} cfg={loadsConfig} />
          {renderActions('carga')}
        </div>
      </details>

      {/* Calculadora de diferença */}
      <details
        open={Boolean(loadsConfig.openSections.dif)}
        onToggle={(e) => toggleSection('dif', (e.target as HTMLDetailsElement).open)}
        className="group bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-2xl p-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
      >
        <summary className="cursor-pointer text-[12.5px] font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200 flex items-center justify-between list-none">
          <span className="flex items-center gap-1.5">
            <Scale size={16} className="text-blue-700 dark:text-blue-400 shrink-0" />
            <span>Calculadora de diferença</span>
          </span>
          <ChevronDown
            size={18}
            className="text-slate-400 dark:text-slate-500 transition-transform group-open:rotate-180"
          />
        </summary>

        <div className="mt-3 space-y-2.5">
          {renderProductPicker(loadsConfig.dif, (next) =>
            onChangeLoadsConfig({
              ...loadsConfig,
              dif: { ...loadsConfig.dif, ...next },
            }),
          )}

          <label className="block space-y-1">
            <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Fardos divergentes
            </span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              placeholder="Informe a quantidade"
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
      </details>

      {/* Comparação de conferência */}
      <details
        open={Boolean(loadsConfig.openSections.cmp)}
        onToggle={(e) => toggleSection('cmp', (e.target as HTMLDetailsElement).open)}
        className="group bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-2xl p-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
      >
        <summary className="cursor-pointer text-[12.5px] font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200 flex items-center justify-between list-none">
          <span className="flex items-center gap-1.5">
            <Scale size={16} className="text-blue-700 dark:text-blue-400 shrink-0" />
            <span>Comparação de conferência</span>
          </span>
          <ChevronDown
            size={18}
            className="text-slate-400 dark:text-slate-500 transition-transform group-open:rotate-180"
          />
        </summary>

        <div className="mt-3 space-y-2.5">
          {renderProductPicker(loadsConfig.cmp, (next) =>
            onChangeLoadsConfig({
              ...loadsConfig,
              cmp: { ...loadsConfig.cmp, ...next },
            }),
          )}

          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                No sistema
              </span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                placeholder="0"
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
              <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Conferido
              </span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                placeholder="0"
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
            className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[13px] font-semibold transition-colors"
          >
            {flashKey === 'pullConf' ? flashLabel : 'Usar total do app como conferido'}
          </button>

          {cmpData.sis === 0 && cmpData.conf === 0 ? (
            <div className="text-[12px] text-slate-500 dark:text-slate-400">
              Informe as quantidades do sistema e da conferência.
            </div>
          ) : (
            <div className="space-y-2">
              <div
                className={`rounded-xl p-2.5 text-center font-bold text-[14.5px] tabular-nums border ${
                  cmpData.dif < 0
                    ? 'bg-red-50/80 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-900/60'
                    : cmpData.dif > 0
                      ? 'bg-amber-50/80 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/70'
                      : 'bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900/60'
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
      </details>

      {/* Histórico */}
      <details
        open={Boolean(loadsConfig.openSections.hist)}
        onToggle={(e) => toggleSection('hist', (e.target as HTMLDetailsElement).open)}
        className="group bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-2xl p-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
      >
        <summary className="cursor-pointer text-[12.5px] font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200 flex items-center justify-between list-none">
          <span className="flex items-center gap-1.5">
            <History size={16} className="text-blue-700 dark:text-blue-400 shrink-0" />
            <span>Histórico ({history.length})</span>
          </span>
          <ChevronDown
            size={18}
            className="text-slate-400 dark:text-slate-500 transition-transform group-open:rotate-180"
          />
        </summary>

        <div className="mt-3 space-y-2">
          {history.length === 0 ? (
            <div className="text-[12px] text-slate-500 dark:text-slate-400">
              Nenhum cálculo salvo. Use o botão Salvar em cada ferramenta.
            </div>
          ) : (
            <>
              <div className="divide-y divide-dashed divide-slate-200 dark:divide-slate-800">
                {history.map((entry) => {
                  const isConfirming = confirmHistId === entry.id;
                  return (
                    <div key={entry.id} className="py-2 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[12px]">
                        <b className="text-slate-900 dark:text-slate-50">{entry.tipo}</b>
                        <span className="text-slate-500 dark:text-slate-400 flex-1 tabular-nums">
                          {formatDateTimeBR(entry.timestamp)}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (!isConfirming) {
                              setConfirmHistId(entry.id);
                              window.setTimeout(() => setConfirmHistId(null), 3000);
                              return;
                            }
                            setConfirmHistId(null);
                            onDeleteHistoryItem(entry.id);
                          }}
                          className={`min-h-[30px] px-2 rounded-lg text-[11.5px] font-semibold transition-colors ${
                            isConfirming
                              ? 'bg-red-600 text-white'
                              : 'border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {isConfirming ? 'Confirmar?' : '✕'}
                        </button>
                      </div>
                      <pre className="whitespace-pre-wrap font-sans text-[11.5px] text-slate-700 dark:text-slate-200 leading-snug">
                        {entry.texto}
                      </pre>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  if (!confirmClearHist) {
                    setConfirmClearHist(true);
                    window.setTimeout(() => setConfirmClearHist(false), 3000);
                    return;
                  }
                  setConfirmClearHist(false);
                  onClearHistory();
                }}
                className={`w-full min-h-[40px] rounded-xl text-[13px] font-semibold transition-colors ${
                  confirmClearHist
                    ? 'bg-red-600 text-white'
                    : 'border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                {confirmClearHist ? 'Confirmar limpeza?' : 'Limpar histórico'}
              </button>
            </>
          )}
        </div>
      </details>
    </div>
  );
}
