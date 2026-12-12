import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Database,
  FileText,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import type {
  FixedProduct,
  LoadsConfig,
  Movement,
  MovementDraft,
  MovementType,
  ProductItemState,
} from '../types/inventory';
import {
  calcBales,
  calcPalletBreakdown,
  computeItemTotals,
  formatDateTimeBR,
  formatNumberBR,
  formatShortPalExpr,
  formatTimeBR,
  getMovementLabel,
  parseOptionalInt,
  sanitizeIntegerInput,
} from '../utils/formatters';
import { ProductPhoto } from './ProductPhoto';
import { ShortfallSummary } from './ShortfallSummary';
import { ConfirmSheet } from './ui/BottomSheet';
import { StatusBadge, type StatusBadgeVariant } from './ui/StatusBadge';

interface ProductCardProps {
  product: FixedProduct;
  item: ProductItemState;
  draft: MovementDraft;
  loadsConfig: LoadsConfig;
  photoUrl?: string;
  isOrganizing: boolean;
  isFirst: boolean;
  isLast: boolean;
  forceExpandSignal?: number;
  onMoveUp: (codigo: string) => void;
  onMoveDown: (codigo: string) => void;
  onRemoveProduct: (codigo: string) => void;
  onUpdateFardosPorPalete: (codigo: string, value: number | null) => void;
  onUpdateEstoqueFisico: (codigo: string, field: 'paletes' | 'fardos', value: number | null) => void;
  onUpdateAvariasFisico: (codigo: string, field: 'paletes' | 'fardos', value: number | null) => void;
  onUpdateEstoqueSap: (codigo: string, field: 'paletes' | 'fardos', value: number | null) => void;
  onUpdateFaturado: (codigo: string, field: 'paletes' | 'fardos', value: number | null) => void;
  onUpdateDevolucao: (codigo: string, field: 'paletes' | 'fardos', value: number | null) => void;
  onToggleSomarAoSap: (codigo: string, value: boolean) => void;
  onDraftChange: (codigo: string, next: MovementDraft) => void;
  onAddMovement: (codigo: string, tipo: MovementType, paletes: number, fardos: number) => void;
  onUpdateMovement: (
    codigo: string,
    movementId: string,
    tipo: MovementType,
    paletes: number,
    fardos: number,
  ) => void;
  onDeleteMovement: (codigo: string, movementId: string) => void;
  onSavePhoto: (codigo: string, dataUrl: string) => void;
  onRemovePhoto: (codigo: string) => void;
}

const MOVEMENT_STYLES: Record<
  MovementType,
  {
    color: string;
    borderClass: string;
    bgTint: string;
    textClass: string;
    dotBg: string;
    launchLabel: string;
  }
> = {
  entrada: {
    color: '#059669',
    borderClass: 'border-emerald-200 dark:border-emerald-800/70',
    bgTint: 'bg-emerald-50/55 dark:bg-emerald-950/25',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    dotBg: 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800',
    launchLabel: 'Lançar Entrada',
  },
  saida: {
    color: '#DC2626',
    borderClass: 'border-red-200 dark:border-red-800/70',
    bgTint: 'bg-red-50/55 dark:bg-red-950/25',
    textClass: 'text-red-700 dark:text-red-400',
    dotBg: 'bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300 border-red-300 dark:border-red-800',
    launchLabel: 'Lançar Saída',
  },
  avaria: {
    color: '#C2410C',
    borderClass: 'border-orange-300/80 dark:border-orange-800/70',
    bgTint: 'bg-orange-50/60 dark:bg-orange-950/25',
    textClass: 'text-[#C2410C] dark:text-orange-400',
    dotBg: 'bg-orange-100 dark:bg-orange-950 text-[#C2410C] dark:text-orange-300 border-orange-300 dark:border-orange-800',
    launchLabel: 'Lançar Avaria',
  },
};

function hasEntryValue(entry?: { paletes: number | null; fardos: number | null }): boolean {
  if (!entry) return false;
  return (entry.paletes !== null && entry.paletes !== undefined) ||
    (entry.fardos !== null && entry.fardos !== undefined);
}

export function ProductCard({
  product,
  item,
  draft,
  loadsConfig,
  photoUrl,
  isOrganizing,
  isFirst,
  isLast,
  forceExpandSignal,
  onMoveUp,
  onMoveDown,
  onRemoveProduct,
  onUpdateFardosPorPalete,
  onUpdateEstoqueFisico,
  onUpdateAvariasFisico,
  onUpdateEstoqueSap,
  onUpdateFaturado,
  onUpdateDevolucao,
  onToggleSomarAoSap,
  onDraftChange,
  onAddMovement,
  onUpdateMovement,
  onDeleteMovement,
  onSavePhoto,
  onRemovePhoto,
}: ProductCardProps) {
  const hasAnyData =
    hasEntryValue(item.estoqueFisico) ||
    hasEntryValue(item.avariasFisico) ||
    hasEntryValue(item.estoqueSap) ||
    hasEntryValue(item.faturado) ||
    hasEntryValue(item.devolucao) ||
    item.movimentos.length > 0;

  const [manualExpanded, setManualExpanded] = useState(false);
  const [movementPanelOpen, setMovementPanelOpen] = useState(false);
  const [devolucaoExpanded, setDevolucaoExpanded] = useState(false);
  const [pendingDeleteMov, setPendingDeleteMov] = useState<Movement | null>(null);
  const [confirmRemoveProductOpen, setConfirmRemoveProductOpen] = useState(false);

  const [launchPulse, setLaunchPulse] = useState<'idle' | 'saved'>('idle');
  const [lastLaunchedType, setLastLaunchedType] = useState<MovementType | null>(null);
  const [isShaking, setIsShaking] = useState(false);
  const [wasEditingLaunch, setWasEditingLaunch] = useState(false);

  const draftPaletesRef = useRef<HTMLInputElement | null>(null);
  const launchPulseTimerRef = useRef<number | null>(null);
  const shakeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (forceExpandSignal && forceExpandSignal > 0) {
      setManualExpanded(true);
    }
  }, [forceExpandSignal]);

  useEffect(() => {
    return () => {
      if (launchPulseTimerRef.current) window.clearTimeout(launchPulseTimerRef.current);
      if (shakeTimerRef.current) window.clearTimeout(shakeTimerRef.current);
    };
  }, []);

  const totals = computeItemTotals(item, loadsConfig);
  const fpp = totals.fardosPorPalete || product.defaultFardosPorPalete || 1;
  const isExpanded = hasAnyData || manualExpanded || isOrganizing;

  const hasDevolucaoValue = hasEntryValue(item.devolucao);
  const isDevolucaoOpen = devolucaoExpanded || hasDevolucaoValue;
  const activeStyle = MOVEMENT_STYLES[draft.tipo];
  const orderedMovements = [...item.movimentos].sort((a, b) => b.timestamp - a.timestamp);

  const draftPalNum = parseOptionalInt(draft.paletes) ?? 0;
  const draftFdNum = parseOptionalInt(draft.fardos) ?? 0;
  const hasPendingDraft = draftPalNum > 0 || draftFdNum > 0;
  const isMovementSectionOpen = movementPanelOpen || Boolean(draft.editingId) || hasPendingDraft;

  // Card status strip & badge derivation
  let stripColorClass = 'bg-slate-300 dark:bg-slate-700';
  let statusBadge: { variant: StatusBadgeVariant; label: string } = {
    variant: 'neutro',
    label: 'Sem contagem',
  };

  if (hasAnyData) {
    if (!item.somarAoSap && totals.estoqueSapFardos > 0) {
      if (totals.faltaSapFardos > 0) {
        stripColorClass = 'bg-amber-500';
        statusBadge = {
          variant: 'falta',
          label: `Falta ${formatNumberBR(totals.faltaSapFardos)} fd`,
        };
      } else if (totals.excedenteSapFardos > 0) {
        stripColorClass = 'bg-amber-500';
        const sobraPal = calcPalletBreakdown(totals.excedenteSapFardos, fpp);
        statusBadge = {
          variant: 'sobra',
          label: `Sobra ${formatShortPalExpr(sobraPal.completos, sobraPal.restantes)}`,
        };
      } else {
        stripColorClass = 'bg-emerald-500';
        statusBadge = { variant: 'conferido', label: 'Conferido' };
      }
    } else if (totals.totalFardos > 0 || totals.avariasFardos > 0) {
      stripColorClass = 'bg-emerald-500';
      statusBadge = {
        variant: 'neutro',
        label: `${formatNumberBR(totals.totalFardos)} fd`,
      };
    } else {
      stripColorClass = 'bg-slate-400 dark:bg-slate-600';
      statusBadge = { variant: 'neutro', label: 'Em andamento' };
    }
  }

  const handleFppChange = (raw: string) => {
    onUpdateFardosPorPalete(product.codigo, parseOptionalInt(raw));
  };

  const handleFppBlur = () => {
    if (item.fardosPorPalete === null) {
      onUpdateFardosPorPalete(product.codigo, product.defaultFardosPorPalete);
    }
  };

  const handleSubmitMovement = () => {
    if (!hasPendingDraft) {
      setIsShaking(true);
      if (shakeTimerRef.current) window.clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = window.setTimeout(() => setIsShaking(false), 380);
      draftPaletesRef.current?.focus();
      return;
    }

    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(18);
    }

    const editing = Boolean(draft.editingId);
    const submittedType = draft.tipo;

    if (draft.editingId) {
      onUpdateMovement(product.codigo, draft.editingId, draft.tipo, draftPalNum, draftFdNum);
    } else {
      onAddMovement(product.codigo, draft.tipo, draftPalNum, draftFdNum);
    }

    setWasEditingLaunch(editing);
    setLaunchPulse('saved');
    setLastLaunchedType(submittedType);
    if (launchPulseTimerRef.current) window.clearTimeout(launchPulseTimerRef.current);
    launchPulseTimerRef.current = window.setTimeout(() => {
      setLaunchPulse('idle');
      setLastLaunchedType(null);
    }, 950);

    onDraftChange(product.codigo, {
      tipo: draft.tipo,
      paletes: '',
      fardos: '',
      editingId: null,
    });
  };

  const handleStartEdit = (mov: Movement) => {
    setMovementPanelOpen(true);
    onDraftChange(product.codigo, {
      tipo: mov.tipo,
      paletes: mov.paletes > 0 ? String(mov.paletes) : '',
      fardos: mov.fardos > 0 ? String(mov.fardos) : '',
      editingId: mov.id,
    });
    window.setTimeout(() => draftPaletesRef.current?.focus(), 60);
  };

  const handleCancelEdit = () => {
    onDraftChange(product.codigo, {
      tipo: 'entrada',
      paletes: '',
      fardos: '',
      editingId: null,
    });
  };

  const inputBaseClass =
    'w-full min-h-[44px] px-1 rounded-[12px] border border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-900 text-slate-900 dark:text-slate-50 text-[15px] sm:text-[16px] font-bold font-mono-num text-center focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:bg-white dark:focus:bg-slate-900 transition-colors';

  const handleSelectAll = (e: React.FocusEvent<HTMLInputElement>) => {
    e.currentTarget.select();
  };

  const renderMovIcon = (tipo: MovementType) => {
    if (tipo === 'entrada') return <ArrowDownLeft size={13} strokeWidth={2.5} />;
    if (tipo === 'saida') return <ArrowUpRight size={13} strokeWidth={2.5} />;
    return <AlertTriangle size={12} strokeWidth={2.4} />;
  };

  return (
    <article
      id={`card-${product.codigo}`}
      className="relative bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-[16px] shadow-[var(--shadow-card)] overflow-hidden flex"
    >
      {/* 4px left status strip */}
      <div className={`w-1 shrink-0 transition-colors ${stripColorClass}`} aria-hidden="true" />

      <div className="flex-1 min-w-0 p-3 sm:p-3.5 space-y-3">
        {/* Organize mode bar */}
        {isOrganizing && (
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isFirst}
                onClick={() => onMoveUp(product.codigo)}
                aria-label={`Mover ${product.codigo} para cima`}
                className="min-h-[44px] min-w-[44px] rounded-[12px] border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 flex items-center justify-center disabled:opacity-35 active:scale-[0.96]"
              >
                <ChevronUp size={18} />
              </button>
              <button
                type="button"
                disabled={isLast}
                onClick={() => onMoveDown(product.codigo)}
                aria-label={`Mover ${product.codigo} para baixo`}
                className="min-h-[44px] min-w-[44px] rounded-[12px] border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 flex items-center justify-center disabled:opacity-35 active:scale-[0.96]"
              >
                <ChevronDown size={18} />
              </button>
            </div>

            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => setConfirmRemoveProductOpen(true)}
              className="min-h-[44px] px-3.5 rounded-[12px] border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/35 text-red-700 dark:text-red-300 text-[13px] font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Trash2 size={15} />
              <span>Excluir</span>
            </motion.button>
          </div>
        )}

        {/* MINIMIZED CARD VIEW when empty and not expanded */}
        {!isExpanded ? (
          <div
            role="button"
            tabIndex={0}
            onClick={() => setManualExpanded(true)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setManualExpanded(true);
              }
            }}
            aria-expanded={false}
            className="flex items-center gap-3 cursor-pointer text-left select-none active:scale-[0.99] transition-transform"
          >
            <ProductPhoto
              codigo={product.codigo}
              descricao={product.descricao}
              photoUrl={photoUrl}
              size="sm"
              onSavePhoto={onSavePhoto}
              onRemovePhoto={onRemovePhoto}
            />

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1.5 flex-wrap">
                <span className="text-[15px] font-bold font-mono-num text-slate-900 dark:text-slate-50">
                  {product.codigo}
                </span>
                <StatusBadge variant="neutro" label="Sem contagem" showIcon={false} />
              </div>
              <p
                title={product.descricao}
                className="text-[13px] font-medium text-slate-600 dark:text-slate-300 leading-snug break-words mt-0.5"
              >
                {product.descricao}
              </p>
            </div>

            <ChevronDown size={18} className="text-slate-400 shrink-0" />
          </div>
        ) : (
          <>
            {/* 1. TOPO: Foto | Código + Descrição (2 linhas) | Status + Fardos/palete chip */}
            <div className="flex items-start gap-3">
              <ProductPhoto
                codigo={product.codigo}
                descricao={product.descricao}
                photoUrl={photoUrl}
                onSavePhoto={onSavePhoto}
                onRemovePhoto={onRemovePhoto}
              />

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-1.5 flex-wrap">
                  <span className="text-[16px] font-bold font-mono-num text-slate-900 dark:text-slate-50 leading-none">
                    {product.codigo}
                  </span>

                  <div className="flex items-center gap-1.5">
                    {!isOrganizing && (
                      <StatusBadge variant={statusBadge.variant} label={statusBadge.label} />
                    )}
                    {!hasAnyData && !isOrganizing && (
                      <button
                        type="button"
                        onClick={() => setManualExpanded(false)}
                        aria-label={`Recolher ${product.codigo}`}
                        className="w-8 h-8 rounded-[10px] flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <ChevronUp size={16} />
                      </button>
                    )}
                  </div>
                </div>

                <p
                  title={product.descricao}
                  className="text-[14px] font-medium text-slate-700 dark:text-slate-200 leading-snug break-words"
                >
                  {product.descricao}
                </p>

                {!isOrganizing && (
                  <div className="pt-0.5 flex items-center gap-2">
                    <label
                      htmlFor={`fpp-${product.codigo}`}
                      className="inline-flex items-center gap-1.5 rounded-[10px] border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 py-1 min-h-[34px] focus-within:ring-2 focus-within:ring-[#2563EB]"
                    >
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        Paletização
                      </span>
                      <input
                        id={`fpp-${product.codigo}`}
                        type="number"
                        inputMode="numeric"
                        min={0}
                        onFocus={handleSelectAll}
                        value={item.fardosPorPalete === null ? '' : String(item.fardosPorPalete)}
                        onChange={(e) => handleFppChange(e.target.value)}
                        onBlur={handleFppBlur}
                        className="w-[46px] bg-transparent text-center font-mono-num text-[14px] font-bold text-slate-900 dark:text-slate-50 focus:outline-none"
                      />
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        fd/pal
                      </span>
                    </label>
                  </div>
                )}
              </div>
            </div>

            {!isOrganizing && (
              <>
                {/* 2. Grade de Estoque alinhada */}
                <div className="space-y-2 pt-2.5 border-t border-slate-100 dark:border-slate-800/80">
                  <div className="grid grid-cols-[minmax(72px,auto)_minmax(50px,1fr)_minmax(50px,1fr)_minmax(52px,auto)] gap-1.5 items-center text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <div />
                    <div className="text-center">Paletes</div>
                    <div className="text-center">Fardos</div>
                    <div className="text-right whitespace-nowrap">= Fardos</div>
                  </div>

                  {/* Estoque físico */}
                  <div className="grid grid-cols-[minmax(72px,auto)_minmax(50px,1fr)_minmax(50px,1fr)_minmax(52px,auto)] gap-1.5 items-center">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 text-[12.5px] sm:text-[13px] font-bold text-slate-900 dark:text-slate-50 leading-tight">
                        <Package size={14} className="text-[#2563EB] dark:text-blue-400 shrink-0" />
                        <span className="break-words">Est. físico</span>
                      </div>
                      {item.estoqueFisico.updatedAt && (
                        <div className="text-[11px] text-slate-400 dark:text-slate-500 font-mono-num leading-tight mt-0.5 pl-4 sm:pl-5">
                          {formatTimeBR(item.estoqueFisico.updatedAt)}
                        </div>
                      )}
                    </div>

                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      placeholder="0"
                      onFocus={handleSelectAll}
                      aria-label={`Estoque físico paletes ${product.codigo}`}
                      value={
                        item.estoqueFisico.paletes === null ? '' : String(item.estoqueFisico.paletes)
                      }
                      onChange={(e) =>
                        onUpdateEstoqueFisico(
                          product.codigo,
                          'paletes',
                          parseOptionalInt(e.target.value),
                        )
                      }
                      className={inputBaseClass}
                    />

                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      placeholder="0"
                      onFocus={handleSelectAll}
                      aria-label={`Estoque físico fardos ${product.codigo}`}
                      value={
                        item.estoqueFisico.fardos === null ? '' : String(item.estoqueFisico.fardos)
                      }
                      onChange={(e) =>
                        onUpdateEstoqueFisico(
                          product.codigo,
                          'fardos',
                          parseOptionalInt(e.target.value),
                        )
                      }
                      className={inputBaseClass}
                    />

                    <div className="text-[13px] sm:text-[14px] font-bold text-right text-slate-900 dark:text-slate-50 font-mono-num whitespace-nowrap">
                      {formatNumberBR(totals.estoqueFisicoInicialFardos)}
                    </div>
                  </div>

                  {/* Avarias (físico) - laranja escuro */}
                  <div className="grid grid-cols-[minmax(72px,auto)_minmax(50px,1fr)_minmax(50px,1fr)_minmax(52px,auto)] gap-1.5 items-center">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 text-[12.5px] sm:text-[13px] font-bold text-[#C2410C] dark:text-orange-400 leading-tight">
                        <AlertTriangle size={14} className="shrink-0" />
                        <span className="break-words">Avarias</span>
                      </div>
                      {item.avariasFisico?.updatedAt && (
                        <div className="text-[11px] text-slate-400 dark:text-slate-500 font-mono-num leading-tight mt-0.5 pl-4 sm:pl-5">
                          {formatTimeBR(item.avariasFisico.updatedAt)}
                        </div>
                      )}
                    </div>

                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      placeholder="0"
                      onFocus={handleSelectAll}
                      aria-label={`Avarias estoque físico paletes ${product.codigo}`}
                      value={
                        item.avariasFisico?.paletes === null ||
                        item.avariasFisico?.paletes === undefined
                          ? ''
                          : String(item.avariasFisico.paletes)
                      }
                      onChange={(e) =>
                        onUpdateAvariasFisico(
                          product.codigo,
                          'paletes',
                          parseOptionalInt(e.target.value),
                        )
                      }
                      className={inputBaseClass}
                    />

                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      placeholder="0"
                      onFocus={handleSelectAll}
                      aria-label={`Avarias estoque físico fardos ${product.codigo}`}
                      value={
                        item.avariasFisico?.fardos === null ||
                        item.avariasFisico?.fardos === undefined
                          ? ''
                          : String(item.avariasFisico.fardos)
                      }
                      onChange={(e) =>
                        onUpdateAvariasFisico(
                          product.codigo,
                          'fardos',
                          parseOptionalInt(e.target.value),
                        )
                      }
                      className={inputBaseClass}
                    />

                    <div className="text-[13px] sm:text-[14px] font-bold text-right text-[#C2410C] dark:text-orange-400 font-mono-num whitespace-nowrap">
                      {formatNumberBR(totals.avariasFisicoFardos)}
                    </div>
                  </div>

                  {/* Estoque SAP */}
                  <div className="grid grid-cols-[minmax(72px,auto)_minmax(50px,1fr)_minmax(50px,1fr)_minmax(52px,auto)] gap-1.5 items-center">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 text-[12.5px] sm:text-[13px] font-bold text-slate-900 dark:text-slate-50 leading-tight">
                        <Database size={14} className="text-slate-500 dark:text-slate-400 shrink-0" />
                        <span className="break-words">Est. SAP</span>
                      </div>
                      {item.estoqueSap.updatedAt && (
                        <div className="text-[11px] text-slate-400 dark:text-slate-500 font-mono-num leading-tight mt-0.5 pl-4 sm:pl-5">
                          {formatTimeBR(item.estoqueSap.updatedAt)}
                        </div>
                      )}
                    </div>

                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      placeholder="0"
                      onFocus={handleSelectAll}
                      aria-label={`Estoque SAP paletes ${product.codigo}`}
                      value={
                        item.estoqueSap.paletes === null ? '' : String(item.estoqueSap.paletes)
                      }
                      onChange={(e) =>
                        onUpdateEstoqueSap(
                          product.codigo,
                          'paletes',
                          parseOptionalInt(e.target.value),
                        )
                      }
                      className={inputBaseClass}
                    />

                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      placeholder="0"
                      onFocus={handleSelectAll}
                      aria-label={`Estoque SAP fardos ${product.codigo}`}
                      value={item.estoqueSap.fardos === null ? '' : String(item.estoqueSap.fardos)}
                      onChange={(e) =>
                        onUpdateEstoqueSap(
                          product.codigo,
                          'fardos',
                          parseOptionalInt(e.target.value),
                        )
                      }
                      className={inputBaseClass}
                    />

                    <div className="text-[13px] sm:text-[14px] font-bold text-right text-slate-900 dark:text-slate-50 font-mono-num whitespace-nowrap">
                      {formatNumberBR(totals.estoqueSapFardos)}
                    </div>
                  </div>

                  {/* Faturado */}
                  <div className="grid grid-cols-[minmax(72px,auto)_minmax(50px,1fr)_minmax(50px,1fr)_minmax(52px,auto)] gap-1.5 items-center">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 text-[12.5px] sm:text-[13px] font-bold text-slate-900 dark:text-slate-50 leading-tight">
                        <FileText size={14} className="text-blue-600 dark:text-blue-400 shrink-0" />
                        <span className="break-words">Faturado</span>
                      </div>
                      {item.faturado?.updatedAt && (
                        <div className="text-[11px] text-slate-400 dark:text-slate-500 font-mono-num leading-tight mt-0.5 pl-4 sm:pl-5">
                          {formatTimeBR(item.faturado.updatedAt)}
                        </div>
                      )}
                    </div>

                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      placeholder="0"
                      onFocus={handleSelectAll}
                      aria-label={`Faturado paletes ${product.codigo}`}
                      value={
                        item.faturado?.paletes === null || item.faturado?.paletes === undefined
                          ? ''
                          : String(item.faturado.paletes)
                      }
                      onChange={(e) =>
                        onUpdateFaturado(
                          product.codigo,
                          'paletes',
                          parseOptionalInt(e.target.value),
                        )
                      }
                      className={inputBaseClass}
                    />

                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      placeholder="0"
                      onFocus={handleSelectAll}
                      aria-label={`Faturado fardos ${product.codigo}`}
                      value={
                        item.faturado?.fardos === null || item.faturado?.fardos === undefined
                          ? ''
                          : String(item.faturado.fardos)
                      }
                      onChange={(e) =>
                        onUpdateFaturado(product.codigo, 'fardos', parseOptionalInt(e.target.value))
                      }
                      className={inputBaseClass}
                    />

                    <div className="text-[13px] sm:text-[14px] font-bold text-right text-slate-900 dark:text-slate-50 font-mono-num whitespace-nowrap">
                      {formatNumberBR(totals.faturadoFardos)}
                    </div>
                  </div>

                  {/* Devolução (colapsável) */}
                  {isDevolucaoOpen ? (
                    <div className="grid grid-cols-[minmax(72px,auto)_minmax(50px,1fr)_minmax(50px,1fr)_minmax(52px,auto)] gap-1.5 items-center">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 text-[12.5px] sm:text-[13px] font-bold text-slate-900 dark:text-slate-50 leading-tight">
                          <RotateCcw size={14} className="text-slate-500 dark:text-slate-400 shrink-0" />
                          <span className="break-words">Devolução</span>
                        </div>
                        {item.devolucao?.updatedAt && (
                          <div className="text-[11px] text-slate-400 dark:text-slate-500 font-mono-num leading-tight mt-0.5 pl-4 sm:pl-5">
                            {formatTimeBR(item.devolucao.updatedAt)}
                          </div>
                        )}
                      </div>

                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        placeholder="0"
                        onFocus={handleSelectAll}
                        aria-label={`Devolução paletes ${product.codigo}`}
                        value={
                          item.devolucao?.paletes === null || item.devolucao?.paletes === undefined
                            ? ''
                            : String(item.devolucao.paletes)
                        }
                        onChange={(e) =>
                          onUpdateDevolucao(
                            product.codigo,
                            'paletes',
                            parseOptionalInt(e.target.value),
                          )
                        }
                        className={inputBaseClass}
                      />

                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        placeholder="0"
                        onFocus={handleSelectAll}
                        aria-label={`Devolução fardos ${product.codigo}`}
                        value={
                          item.devolucao?.fardos === null || item.devolucao?.fardos === undefined
                            ? ''
                            : String(item.devolucao.fardos)
                        }
                        onChange={(e) =>
                          onUpdateDevolucao(
                            product.codigo,
                            'fardos',
                            parseOptionalInt(e.target.value),
                          )
                        }
                        className={inputBaseClass}
                      />

                      <div className="text-[13px] sm:text-[14px] font-bold text-right text-slate-900 dark:text-slate-50 font-mono-num whitespace-nowrap">
                        {formatNumberBR(totals.devolucaoFardos)}
                      </div>
                    </div>
                  ) : (
                    <div className="pt-0.5">
                      <button
                        type="button"
                        onClick={() => setDevolucaoExpanded(true)}
                        className="min-h-[38px] inline-flex items-center gap-1.5 rounded-[12px] border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 px-3 text-[12px] font-semibold text-slate-600 dark:text-slate-300 transition-colors"
                      >
                        <Plus size={14} />
                        <span>Devolução</span>
                      </button>
                    </div>
                  )}

                  {/* Controle explícito: somar físico ao Estoque SAP completo */}
                  <div className="flex items-center justify-between gap-2 flex-wrap pt-1.5">
                    <span className="text-[12px] font-medium text-slate-500 dark:text-slate-400">
                      Somar físico ao Estoque SAP?
                    </span>
                    <div className="inline-flex rounded-[12px] p-0.5 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleSomarAoSap(product.codigo, false)}
                        className={`min-h-[34px] px-3 rounded-[10px] text-[12px] font-bold transition-colors whitespace-nowrap ${
                          !item.somarAoSap
                            ? 'bg-[#0F172A] dark:bg-[#2563EB] text-white'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        Não
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleSomarAoSap(product.codigo, true)}
                        className={`min-h-[34px] px-3 rounded-[10px] text-[12px] font-bold transition-colors whitespace-nowrap ${
                          item.somarAoSap
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        Sim
                      </button>
                    </div>
                  </div>
                </div>

                {/* 3. Bloco NOVO MOVIMENTO (recolhido por padrão atrás do botão + Movimento) */}
                <div>
                  {!isMovementSectionOpen ? (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      onClick={() => setMovementPanelOpen(true)}
                      className="w-full min-h-[44px] rounded-[12px] border border-dashed border-blue-300 dark:border-blue-800 bg-blue-50/60 dark:bg-blue-950/30 hover:bg-blue-50 dark:hover:bg-blue-950/50 text-[#2563EB] dark:text-blue-300 text-[13px] font-bold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Plus size={16} strokeWidth={2.5} />
                      <span>Movimento</span>
                    </motion.button>
                  ) : (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.16 }}
                      className={`rounded-[12px] border p-3 space-y-2.5 transition-colors ${activeStyle.borderClass} ${activeStyle.bgTint}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                          {draft.editingId ? 'Editando movimento' : 'Novo movimento'}
                        </span>
                        {!draft.editingId && !hasPendingDraft && (
                          <button
                            type="button"
                            onClick={() => setMovementPanelOpen(false)}
                            className="text-[12px] font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 px-2 py-1"
                          >
                            Recolher
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-1.5">
                        {(['entrada', 'saida', 'avaria'] as MovementType[]).map((tipo) => {
                          const isSelected = draft.tipo === tipo;
                          const style = MOVEMENT_STYLES[tipo];
                          const label =
                            tipo === 'entrada' ? 'Entrada' : tipo === 'saida' ? 'Saída' : 'Avaria';

                          return (
                            <motion.button
                              key={tipo}
                              type="button"
                              whileTap={{ scale: 0.95 }}
                              onClick={() =>
                                onDraftChange(product.codigo, {
                                  ...draft,
                                  tipo,
                                })
                              }
                              className={`relative overflow-hidden min-h-[44px] px-1 rounded-[12px] border text-[12px] sm:text-[13px] font-bold transition-colors ${
                                isSelected
                                  ? 'border-transparent text-white shadow-xs'
                                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                              }`}
                            >
                              {isSelected && (
                                <motion.span
                                  layoutId={`mov-type-pill-${product.codigo}`}
                                  transition={{ type: 'spring', stiffness: 520, damping: 34 }}
                                  style={{ backgroundColor: style.color }}
                                  className="absolute inset-0 rounded-[11px]"
                                />
                              )}
                              <span className="relative z-10 inline-flex items-center gap-1">
                                {renderMovIcon(tipo)}
                                <span>{label}</span>
                              </span>
                            </motion.button>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label
                            htmlFor={`mov-pal-${product.codigo}`}
                            className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 text-center mb-1"
                          >
                            Paletes
                          </label>
                          <input
                            ref={draftPaletesRef}
                            id={`mov-pal-${product.codigo}`}
                            type="number"
                            inputMode="numeric"
                            min={0}
                            placeholder="0"
                            onFocus={handleSelectAll}
                            value={draft.paletes}
                            onChange={(e) =>
                              onDraftChange(product.codigo, {
                                ...draft,
                                paletes: sanitizeIntegerInput(e.target.value),
                              })
                            }
                            className="w-full min-h-[44px] rounded-[12px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 text-[16px] font-bold font-mono-num text-center focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`mov-fd-${product.codigo}`}
                            className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 text-center mb-1"
                          >
                            Fardos
                          </label>
                          <input
                            id={`mov-fd-${product.codigo}`}
                            type="number"
                            inputMode="numeric"
                            min={0}
                            placeholder="0"
                            onFocus={handleSelectAll}
                            value={draft.fardos}
                            onChange={(e) =>
                              onDraftChange(product.codigo, {
                                ...draft,
                                fardos: sanitizeIntegerInput(e.target.value),
                              })
                            }
                            className="w-full min-h-[44px] rounded-[12px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 text-[16px] font-bold font-mono-num text-center focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                          />
                        </div>
                      </div>

                      <motion.button
                        type="button"
                        onClick={handleSubmitMovement}
                        whileTap={{ scale: 0.97 }}
                        animate={{
                          x: isShaking ? [0, -7, 7, -5, 5, -2, 0] : 0,
                          backgroundColor:
                            launchPulse === 'saved' ? '#047857' : activeStyle.color,
                        }}
                        transition={{
                          x: { duration: 0.36, ease: 'easeInOut' },
                          backgroundColor: { duration: 0.2 },
                        }}
                        className="w-full min-h-[48px] px-3 rounded-[12px] text-white text-[14px] font-bold flex items-center justify-center gap-1.5 shadow-xs"
                      >
                        <AnimatePresence mode="wait" initial={false}>
                          {launchPulse === 'saved' ? (
                            <motion.span
                              key="saved"
                              initial={{ opacity: 0, scale: 0.8 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.85 }}
                              transition={{ type: 'spring', stiffness: 480, damping: 26 }}
                              className="inline-flex items-center gap-1.5"
                            >
                              <Check size={17} strokeWidth={2.75} />
                              <span>{wasEditingLaunch ? 'Salvo!' : 'Lançado!'}</span>
                            </motion.span>
                          ) : (
                            <motion.span
                              key={draft.editingId ? 'save' : draft.tipo}
                              initial={{ opacity: 0, y: 3 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -3 }}
                              transition={{ duration: 0.14 }}
                            >
                              {draft.editingId ? 'Salvar alterações' : activeStyle.launchLabel}
                            </motion.span>
                          )}
                        </AnimatePresence>
                      </motion.button>

                      <AnimatePresence>
                        {hasPendingDraft && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.18 }}
                            className="overflow-hidden text-[12px] font-semibold text-amber-800 dark:text-amber-300"
                          >
                            ⚠ Valor digitado sem lançar. Toque em{' '}
                            {draft.editingId ? 'Salvar alterações' : activeStyle.launchLabel}.
                          </motion.div>
                        )}
                      </AnimatePresence>

                      {draft.editingId && (
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          onClick={handleCancelEdit}
                          className="w-full min-h-[44px] rounded-[12px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-[13px] font-semibold"
                        >
                          Cancelar edição
                        </motion.button>
                      )}
                    </motion.div>
                  )}
                </div>

                {/* 4. Três pílulas/cards de totais por tipo */}
                <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                  <motion.div
                    animate={{
                      scale: lastLaunchedType === 'entrada' ? [1, 1.06, 1] : 1,
                    }}
                    transition={{ duration: 0.35, ease: 'easeOut' }}
                    className="rounded-[12px] border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/75 dark:bg-emerald-950/30 px-1.5 sm:px-2 py-2 text-center"
                  >
                    <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      Entradas
                    </div>
                    <div className="text-[clamp(13px,3.8vw,16px)] font-bold font-mono-num text-emerald-700 dark:text-emerald-300 mt-0.5 break-all leading-tight">
                      {formatNumberBR(totals.entradasFardos)}
                    </div>
                  </motion.div>

                  <motion.div
                    animate={{
                      scale: lastLaunchedType === 'saida' ? [1, 1.06, 1] : 1,
                    }}
                    transition={{ duration: 0.35, ease: 'easeOut' }}
                    className="rounded-[12px] border border-red-200 dark:border-red-900/60 bg-red-50/75 dark:bg-red-950/30 px-1.5 sm:px-2 py-2 text-center"
                  >
                    <div className="text-[11px] font-bold uppercase tracking-wider text-red-700 dark:text-red-400">
                      Saídas
                    </div>
                    <div className="text-[clamp(13px,3.8vw,16px)] font-bold font-mono-num text-red-700 dark:text-red-300 mt-0.5 break-all leading-tight">
                      {formatNumberBR(totals.saidasFardos)}
                    </div>
                  </motion.div>

                  <motion.div
                    animate={{
                      scale: lastLaunchedType === 'avaria' ? [1, 1.06, 1] : 1,
                    }}
                    transition={{ duration: 0.35, ease: 'easeOut' }}
                    className="rounded-[12px] border border-orange-300/80 dark:border-orange-900/60 bg-orange-50/75 dark:bg-orange-950/30 px-1.5 sm:px-2 py-2 text-center"
                  >
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#C2410C] dark:text-orange-400">
                      Avarias
                    </div>
                    <div className="text-[clamp(13px,3.8vw,16px)] font-bold font-mono-num text-[#C2410C] dark:text-orange-300 mt-0.5 break-all leading-tight">
                      {formatNumberBR(totals.avariasMovFardos)}
                    </div>
                  </motion.div>
                </div>

                {/* 5. Total em destaque */}
                <div className="space-y-1">
                  <div className="rounded-[12px] bg-slate-100/95 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70 px-3 sm:px-3.5 py-2.5 flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[13px] font-bold text-slate-800 dark:text-slate-100">
                      {item.somarAoSap ? 'Total (Físico + SAP)' : 'Físico contado (fardos)'}
                    </span>
                    <span className="text-[clamp(22px,6.5vw,28px)] font-bold font-mono-num text-slate-900 dark:text-slate-50 leading-none whitespace-nowrap">
                      {formatNumberBR(totals.totalFardos)}
                    </span>
                  </div>

                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 text-center font-mono-num">
                    {item.somarAoSap
                      ? `Físico contado: ${formatNumberBR(totals.estoqueFisicoTotalFardos)} · Estoque SAP: ${formatNumberBR(totals.estoqueSapFardos)} (somado)`
                      : `Contado: ${formatNumberBR(totals.estoqueFisicoTotalFardos)} · Avarias: ${formatNumberBR(totals.avariasFardos)} · SAP: ${formatNumberBR(totals.estoqueSapFardos)} · Faturado: ${formatNumberBR(totals.faturadoFardos)}${
                          totals.devolucaoFardos > 0
                            ? ` · Devolução: ${formatNumberBR(totals.devolucaoFardos)}`
                            : ''
                        }`}
                  </div>
                </div>

                {/* 6. Bloco resultado SAP em toda a largura */}
                {!item.somarAoSap && totals.estoqueSapFardos > 0 && (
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

                {/* 7. Timeline vertical compacta dos movimentos do dia */}
                <div className="space-y-2 pt-0.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <ClipboardList size={13} />
                      <span>Movimentos do dia</span>
                    </span>
                    {orderedMovements.length > 0 && (
                      <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                        Deslize para editar/excluir
                      </span>
                    )}
                  </div>

                  {orderedMovements.length === 0 ? (
                    <div className="text-[13px] text-slate-400 dark:text-slate-500 py-1">
                      Nenhum movimento lançado hoje
                    </div>
                  ) : (
                    <ul className="relative pl-3 border-l-2 border-slate-200 dark:border-slate-800 space-y-1.5">
                      <AnimatePresence initial={false}>
                        {orderedMovements.map((mov) => {
                          const movBales = calcBales(mov.paletes, mov.fardos, fpp);
                          const style = MOVEMENT_STYLES[mov.tipo];
                          const isBeingEdited = draft.editingId === mov.id;

                          return (
                            <motion.li
                              key={mov.id}
                              layout
                              initial={{ opacity: 0, y: -8 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, x: -24 }}
                              drag="x"
                              dragConstraints={{ left: -80, right: 80 }}
                              dragSnapToOrigin
                              dragElastic={0.25}
                              onDragEnd={(_, info) => {
                                if (info.offset.x > 52) {
                                  handleStartEdit(mov);
                                } else if (info.offset.x < -52) {
                                  setPendingDeleteMov(mov);
                                }
                              }}
                              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                              className={`relative rounded-[12px] px-2.5 py-2 flex items-center justify-between gap-2 touch-pan-y cursor-grab active:cursor-grabbing ${
                                isBeingEdited
                                  ? 'bg-blue-50/90 dark:bg-blue-950/40 ring-1 ring-[#2563EB]'
                                  : 'bg-slate-50/85 dark:bg-slate-900/75'
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className={`-left-[19px] absolute w-5 h-5 rounded-full border flex items-center justify-center ${style.dotBg}`}
                              >
                                {renderMovIcon(mov.tipo)}
                              </span>

                              <div className="min-w-0 flex-1 pl-1">
                                <div className="flex items-center gap-1.5 flex-wrap text-[13px]">
                                  <span className={`font-bold ${style.textClass}`}>
                                    {getMovementLabel(mov.tipo)}
                                  </span>
                                  <span className="font-mono-num font-bold text-slate-900 dark:text-slate-50">
                                    {formatNumberBR(movBales)} fd
                                  </span>
                                  <span className="text-[12px] text-slate-500 dark:text-slate-400 font-mono-num">
                                    ({mov.paletes}p + {mov.fardos}f)
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-400 dark:text-slate-500 font-mono-num">
                                  {formatTimeBR(mov.timestamp)}
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleStartEdit(mov)}
                                  aria-label="Editar movimento"
                                  className="min-h-[40px] min-w-[40px] rounded-[10px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 flex items-center justify-center active:scale-95 transition-transform"
                                >
                                  <Pencil size={15} />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setPendingDeleteMov(mov)}
                                  aria-label="Excluir movimento"
                                  className="min-h-[40px] min-w-[40px] rounded-[10px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-red-600 dark:text-red-400 flex items-center justify-center active:scale-95 transition-transform"
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>
                            </motion.li>
                          );
                        })}
                      </AnimatePresence>
                    </ul>
                  )}
                </div>

                {/* 8. Rodapé do card */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-right text-[11px] font-medium text-slate-400 dark:text-slate-500 font-mono-num">
                  {item.lastModifiedAt
                    ? `Última alteração: ${formatDateTimeBR(item.lastModifiedAt)}`
                    : 'Sem lançamentos'}
                </div>
              </>
            )}
          </>
        )}
      </div>

      {/* Confirmação de exclusão de movimento via BottomSheet */}
      <ConfirmSheet
        isOpen={Boolean(pendingDeleteMov)}
        onClose={() => setPendingDeleteMov(null)}
        onConfirm={() => {
          if (!pendingDeleteMov) return;
          if (draft.editingId === pendingDeleteMov.id) {
            handleCancelEdit();
          }
          onDeleteMovement(product.codigo, pendingDeleteMov.id);
        }}
        title="Excluir movimento?"
        description={
          pendingDeleteMov
            ? `${getMovementLabel(pendingDeleteMov.tipo)} de ${pendingDeleteMov.paletes} pal + ${pendingDeleteMov.fardos} fd será revertido do estoque físico.`
            : ''
        }
        confirmLabel="Excluir"
      />

      {/* Confirmação de remoção de produto via BottomSheet */}
      <ConfirmSheet
        isOpen={confirmRemoveProductOpen}
        onClose={() => setConfirmRemoveProductOpen(false)}
        onConfirm={() => onRemoveProduct(product.codigo)}
        title="Remover produto?"
        description={`${product.codigo} — ${product.descricao} será removido desta lista.`}
        confirmLabel="Remover produto"
      />
    </article>
  );
}
