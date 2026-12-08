import { Check, ChevronDown, ChevronUp } from 'lucide-react';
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
  computeItemTotals,
  formatDateTimeBR,
  formatNumberBR,
  formatTimeBR,
  getMovementLabel,
  parseOptionalInt,
  sanitizeIntegerInput,
} from '../utils/formatters';
import { ProductPhoto } from './ProductPhoto';

interface ProductCardProps {
  product: FixedProduct;
  item: ProductItemState;
  draft: MovementDraft;
  loadsConfig: LoadsConfig;
  photoUrl?: string;
  isOrganizing: boolean;
  isFirst: boolean;
  isLast: boolean;
  onMoveUp: (codigo: string) => void;
  onMoveDown: (codigo: string) => void;
  onRemoveProduct: (codigo: string) => void;
  onUpdateFardosPorPalete: (codigo: string, value: number | null) => void;
  onUpdateEstoqueFisico: (codigo: string, field: 'paletes' | 'fardos', value: number | null) => void;
  onUpdateAvariasFisico: (codigo: string, field: 'paletes' | 'fardos', value: number | null) => void;
  onUpdateEstoqueSap: (codigo: string, field: 'paletes' | 'fardos', value: number | null) => void;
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
    activeBtn: string;
    borderClass: string;
    bgTint: string;
    textClass: string;
    launchLabel: string;
  }
> = {
  entrada: {
    color: '#1E8E4E',
    activeBtn: 'bg-[#1E8E4E] text-white border-[#1E8E4E]',
    borderClass: 'border-[#1E8E4E]/45 dark:border-[#1E8E4E]/60',
    bgTint: 'bg-[#1E8E4E]/[0.04] dark:bg-[#1E8E4E]/[0.08]',
    textClass: 'text-[#1E8E4E] dark:text-[#45C279]',
    launchLabel: 'Lançar Entrada',
  },
  saida: {
    color: '#D33F3F',
    activeBtn: 'bg-[#D33F3F] text-white border-[#D33F3F]',
    borderClass: 'border-[#D33F3F]/45 dark:border-[#D33F3F]/60',
    bgTint: 'bg-[#D33F3F]/[0.04] dark:bg-[#D33F3F]/[0.08]',
    textClass: 'text-[#D33F3F] dark:text-[#F06B6B]',
    launchLabel: 'Lançar Saída',
  },
  avaria: {
    color: '#E08A00',
    activeBtn: 'bg-[#E08A00] text-white border-[#E08A00]',
    borderClass: 'border-[#E08A00]/45 dark:border-[#E08A00]/60',
    bgTint: 'bg-[#E08A00]/[0.04] dark:bg-[#E08A00]/[0.08]',
    textClass: 'text-[#E08A00] dark:text-[#F5A82E]',
    launchLabel: 'Lançar Avaria',
  },
};

export function ProductCard({
  product,
  item,
  draft,
  loadsConfig,
  photoUrl,
  isOrganizing,
  isFirst,
  isLast,
  onMoveUp,
  onMoveDown,
  onRemoveProduct,
  onUpdateFardosPorPalete,
  onUpdateEstoqueFisico,
  onUpdateAvariasFisico,
  onUpdateEstoqueSap,
  onToggleSomarAoSap,
  onDraftChange,
  onAddMovement,
  onUpdateMovement,
  onDeleteMovement,
  onSavePhoto,
  onRemovePhoto,
}: ProductCardProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmRemoveProduct, setConfirmRemoveProduct] = useState(false);
  const [launchPulse, setLaunchPulse] = useState<'idle' | 'saved'>('idle');
  const [lastLaunchedType, setLastLaunchedType] = useState<MovementType | null>(null);
  const [isShaking, setIsShaking] = useState(false);
  const [wasEditingLaunch, setWasEditingLaunch] = useState(false);

  const draftPaletesRef = useRef<HTMLInputElement | null>(null);
  const deleteTimerRef = useRef<number | null>(null);
  const removeProductTimerRef = useRef<number | null>(null);
  const launchPulseTimerRef = useRef<number | null>(null);
  const shakeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (deleteTimerRef.current) window.clearTimeout(deleteTimerRef.current);
      if (removeProductTimerRef.current) window.clearTimeout(removeProductTimerRef.current);
      if (launchPulseTimerRef.current) window.clearTimeout(launchPulseTimerRef.current);
      if (shakeTimerRef.current) window.clearTimeout(shakeTimerRef.current);
    };
  }, []);

  const totals = computeItemTotals(item, loadsConfig);
  const activeStyle = MOVEMENT_STYLES[draft.tipo];
  const orderedMovements = [...item.movimentos].sort((a, b) => b.timestamp - a.timestamp);

  const draftPalNum = parseOptionalInt(draft.paletes) ?? 0;
  const draftFdNum = parseOptionalInt(draft.fardos) ?? 0;
  const hasPendingDraft = draftPalNum > 0 || draftFdNum > 0;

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
    onDraftChange(product.codigo, {
      tipo: mov.tipo,
      paletes: mov.paletes > 0 ? String(mov.paletes) : '',
      fardos: mov.fardos > 0 ? String(mov.fardos) : '',
      editingId: mov.id,
    });
    draftPaletesRef.current?.focus();
  };

  const handleCancelEdit = () => {
    onDraftChange(product.codigo, {
      tipo: 'entrada',
      paletes: '',
      fardos: '',
      editingId: null,
    });
  };

  const handleDeleteClick = (movId: string) => {
    if (confirmDeleteId !== movId) {
      setConfirmDeleteId(movId);
      if (deleteTimerRef.current) window.clearTimeout(deleteTimerRef.current);
      deleteTimerRef.current = window.setTimeout(() => setConfirmDeleteId(null), 3000);
      return;
    }

    if (deleteTimerRef.current) {
      window.clearTimeout(deleteTimerRef.current);
      deleteTimerRef.current = null;
    }
    setConfirmDeleteId(null);
    if (draft.editingId === movId) {
      handleCancelEdit();
    }
    onDeleteMovement(product.codigo, movId);
  };

  const handleRemoveProductClick = () => {
    if (!confirmRemoveProduct) {
      setConfirmRemoveProduct(true);
      if (removeProductTimerRef.current) window.clearTimeout(removeProductTimerRef.current);
      removeProductTimerRef.current = window.setTimeout(
        () => setConfirmRemoveProduct(false),
        3000,
      );
      return;
    }

    if (removeProductTimerRef.current) {
      window.clearTimeout(removeProductTimerRef.current);
      removeProductTimerRef.current = null;
    }
    setConfirmRemoveProduct(false);
    onRemoveProduct(product.codigo);
  };

  const inputBaseClass =
    'w-full h-[40px] rounded-[8px] border border-[#DDE3EE] dark:border-[#2A3654] bg-white dark:bg-[#0F1524] text-[#14213D] dark:text-[#E8EDF8] text-[16px] font-medium text-center tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1B2A4E] dark:focus:ring-[#4A68B0]';

  return (
    <article
      id={`card-${product.codigo}`}
      className="bg-white dark:bg-[#192238] border border-[#DDE3EE] dark:border-[#2A3654] rounded-[14px] p-3 space-y-2.5"
    >
      {/* Barra de organização / remoção */}
      {isOrganizing && (
        <div className="flex items-center justify-between gap-2 pb-1 border-b border-[#EDF1F7] dark:border-[#24304C]">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={isFirst}
              onClick={() => onMoveUp(product.codigo)}
              aria-label={`Mover ${product.codigo} para cima`}
              className="min-h-[34px] min-w-[38px] px-2 rounded-[8px] border border-[#DDE3EE] dark:border-[#2A3654] bg-[#F3F5F9] dark:bg-[#0F1524] text-[#14213D] dark:text-[#E8EDF8] flex items-center justify-center disabled:opacity-35"
            >
              <ChevronUp size={16} />
            </button>
            <button
              type="button"
              disabled={isLast}
              onClick={() => onMoveDown(product.codigo)}
              aria-label={`Mover ${product.codigo} para baixo`}
              className="min-h-[34px] min-w-[38px] px-2 rounded-[8px] border border-[#DDE3EE] dark:border-[#2A3654] bg-[#F3F5F9] dark:bg-[#0F1524] text-[#14213D] dark:text-[#E8EDF8] flex items-center justify-center disabled:opacity-35"
            >
              <ChevronDown size={16} />
            </button>
          </div>

          <button
            type="button"
            onClick={handleRemoveProductClick}
            className={`min-h-[34px] px-2.5 rounded-[8px] text-[12px] font-semibold transition-colors whitespace-nowrap ${
              confirmRemoveProduct
                ? 'bg-[#D33F3F] text-white border border-[#D33F3F]'
                : 'border border-[#DDE3EE] dark:border-[#2A3654] bg-[#F3F5F9] dark:bg-[#0F1524] text-[#52607A] dark:text-[#98A6C3]'
            }`}
          >
            {confirmRemoveProduct ? 'Confirmar remoção?' : 'Remover produto'}
          </button>
        </div>
      )}

      {/* 1. TOPO: Foto | Código + Descrição | Fardos/palete */}
      <div className="flex items-center gap-2.5">
        <ProductPhoto
          codigo={product.codigo}
          descricao={product.descricao}
          photoUrl={photoUrl}
          onSavePhoto={onSavePhoto}
          onRemovePhoto={onRemovePhoto}
        />

        <div className="min-w-0 flex-1">
          <div className="text-[16px] font-bold text-[#14213D] dark:text-[#E8EDF8] tabular-nums leading-tight">
            {product.codigo}
          </div>
          <div
            title={product.descricao}
            className="text-[clamp(10.5px,2.9vw,12.5px)] font-medium text-[#52607A] dark:text-[#98A6C3] whitespace-nowrap tracking-[-0.015em] leading-snug mt-0.5 overflow-hidden text-ellipsis"
          >
            {product.descricao}
          </div>
        </div>

        {!isOrganizing && (
          <div className="w-[68px] shrink-0 flex flex-col items-center">
            <label
              htmlFor={`fpp-${product.codigo}`}
              className="text-[10.5px] font-medium text-[#52607A] dark:text-[#98A6C3] whitespace-nowrap mb-1 leading-none"
            >
              Fardos/palete
            </label>
            <input
              id={`fpp-${product.codigo}`}
              type="number"
              inputMode="numeric"
              min={0}
              value={item.fardosPorPalete === null ? '' : String(item.fardosPorPalete)}
              onChange={(e) => handleFppChange(e.target.value)}
              onBlur={handleFppBlur}
              className="w-full h-[38px] rounded-[8px] border border-[#DDE3EE] dark:border-[#2A3654] bg-[#F3F5F9] dark:bg-[#0F1524] text-[#14213D] dark:text-[#E8EDF8] text-[16px] font-semibold text-center tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1B2A4E] dark:focus:ring-[#4A68B0]"
            />
          </div>
        )}
      </div>

      {!isOrganizing && (
        <>
          {/* 2. Cabeçalho da grade + 3. Linhas ESTOQUE FÍSICO e ESTOQUE SAP */}
          <div className="space-y-1.5">
            <div className="grid grid-cols-[minmax(76px,1fr)_64px_64px_76px] sm:grid-cols-[1fr_76px_76px_88px] gap-1.5 items-center text-[11px] font-semibold text-[#52607A] dark:text-[#98A6C3]">
              <div />
              <div className="text-center">Paletes</div>
              <div className="text-center">Fardos</div>
              <div className="text-center">= Fardos</div>
            </div>

            <div className="grid grid-cols-[minmax(76px,1fr)_64px_64px_76px] sm:grid-cols-[1fr_76px_76px_88px] gap-1.5 items-center">
              <div className="pr-1">
                <div className="text-[12.5px] font-bold text-[#14213D] dark:text-[#E8EDF8] leading-tight">
                  Estoque físico
                </div>
                {item.estoqueFisico.updatedAt && (
                  <div className="text-[11px] text-[#52607A] dark:text-[#98A6C3] tabular-nums leading-tight mt-0.5">
                    {formatTimeBR(item.estoqueFisico.updatedAt)}
                  </div>
                )}
              </div>

              <input
                type="number"
                inputMode="numeric"
                min={0}
                placeholder="0"
                aria-label={`Estoque físico paletes ${product.codigo}`}
                value={item.estoqueFisico.paletes === null ? '' : String(item.estoqueFisico.paletes)}
                onChange={(e) =>
                  onUpdateEstoqueFisico(product.codigo, 'paletes', parseOptionalInt(e.target.value))
                }
                className={inputBaseClass}
              />

              <input
                type="number"
                inputMode="numeric"
                min={0}
                placeholder="0"
                aria-label={`Estoque físico fardos ${product.codigo}`}
                value={item.estoqueFisico.fardos === null ? '' : String(item.estoqueFisico.fardos)}
                onChange={(e) =>
                  onUpdateEstoqueFisico(product.codigo, 'fardos', parseOptionalInt(e.target.value))
                }
                className={inputBaseClass}
              />

              <div className="text-[15px] font-bold text-center text-[#14213D] dark:text-[#E8EDF8] tabular-nums">
                {formatNumberBR(totals.estoqueFisicoInicialFardos)}
              </div>
            </div>

            <div className="grid grid-cols-[minmax(76px,1fr)_64px_64px_76px] sm:grid-cols-[1fr_76px_76px_88px] gap-1.5 items-center">
              <div className="pr-1 pl-2 border-l-2 border-[#E08A00]/65">
                <div className="text-[12px] font-bold text-[#E08A00] dark:text-[#F5A82E] leading-tight">
                  Avarias
                </div>
                {item.avariasFisico?.updatedAt && (
                  <div className="text-[10.5px] text-[#52607A] dark:text-[#98A6C3] tabular-nums leading-tight mt-0.5">
                    {formatTimeBR(item.avariasFisico.updatedAt)}
                  </div>
                )}
              </div>

              <input
                type="number"
                inputMode="numeric"
                min={0}
                placeholder="0"
                aria-label={`Avarias estoque físico paletes ${product.codigo}`}
                value={
                  item.avariasFisico?.paletes === null || item.avariasFisico?.paletes === undefined
                    ? ''
                    : String(item.avariasFisico.paletes)
                }
                onChange={(e) =>
                  onUpdateAvariasFisico(product.codigo, 'paletes', parseOptionalInt(e.target.value))
                }
                className={inputBaseClass}
              />

              <input
                type="number"
                inputMode="numeric"
                min={0}
                placeholder="0"
                aria-label={`Avarias estoque físico fardos ${product.codigo}`}
                value={
                  item.avariasFisico?.fardos === null || item.avariasFisico?.fardos === undefined
                    ? ''
                    : String(item.avariasFisico.fardos)
                }
                onChange={(e) =>
                  onUpdateAvariasFisico(product.codigo, 'fardos', parseOptionalInt(e.target.value))
                }
                className={inputBaseClass}
              />

              <div className="text-[15px] font-bold text-center text-[#E08A00] dark:text-[#F5A82E] tabular-nums">
                {formatNumberBR(totals.avariasFisicoFardos)}
              </div>
            </div>

            <div className="grid grid-cols-[minmax(76px,1fr)_64px_64px_76px] sm:grid-cols-[1fr_76px_76px_88px] gap-1.5 items-center">
              <div className="pr-1">
                <div className="text-[12.5px] font-bold text-[#14213D] dark:text-[#E8EDF8] leading-tight">
                  Estoque SAP
                </div>
                {item.estoqueSap.updatedAt && (
                  <div className="text-[11px] text-[#52607A] dark:text-[#98A6C3] tabular-nums leading-tight mt-0.5">
                    {formatTimeBR(item.estoqueSap.updatedAt)}
                  </div>
                )}
              </div>

              <input
                type="number"
                inputMode="numeric"
                min={0}
                placeholder="0"
                aria-label={`Estoque SAP paletes ${product.codigo}`}
                value={item.estoqueSap.paletes === null ? '' : String(item.estoqueSap.paletes)}
                onChange={(e) =>
                  onUpdateEstoqueSap(product.codigo, 'paletes', parseOptionalInt(e.target.value))
                }
                className={inputBaseClass}
              />

              <input
                type="number"
                inputMode="numeric"
                min={0}
                placeholder="0"
                aria-label={`Estoque SAP fardos ${product.codigo}`}
                value={item.estoqueSap.fardos === null ? '' : String(item.estoqueSap.fardos)}
                onChange={(e) =>
                  onUpdateEstoqueSap(product.codigo, 'fardos', parseOptionalInt(e.target.value))
                }
                className={inputBaseClass}
              />

              <div className="text-[15px] font-bold text-center text-[#14213D] dark:text-[#E8EDF8] tabular-nums">
                {formatNumberBR(totals.estoqueSapFardos)}
              </div>
            </div>

            {/* Controle explícito: somar físico ao Estoque SAP completo? */}
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11.5px] font-medium text-[#52607A] dark:text-[#98A6C3]">
                Somar físico ao Estoque SAP?
              </span>
              <div className="inline-flex rounded-[8px] p-0.5 bg-[#F3F5F9] dark:bg-[#0F1524] border border-[#DDE3EE] dark:border-[#2A3654] shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleSomarAoSap(product.codigo, false)}
                  className={`min-h-[28px] px-2.5 rounded-[6px] text-[11.5px] font-semibold transition-colors whitespace-nowrap ${
                    !item.somarAoSap
                      ? 'bg-[#1B2A4E] text-white'
                      : 'text-[#52607A] dark:text-[#98A6C3]'
                  }`}
                >
                  Não
                </button>
                <button
                  type="button"
                  onClick={() => onToggleSomarAoSap(product.codigo, true)}
                  className={`min-h-[28px] px-2.5 rounded-[6px] text-[11.5px] font-semibold transition-colors whitespace-nowrap ${
                    item.somarAoSap
                      ? 'bg-[#1E8E4E] text-white'
                      : 'text-[#52607A] dark:text-[#98A6C3]'
                  }`}
                >
                  Sim
                </button>
              </div>
            </div>
          </div>

          {/* 4. Bloco NOVO MOVIMENTO */}
          <div
            className={`rounded-[12px] border p-2.5 space-y-2.5 transition-colors ${activeStyle.borderClass} ${activeStyle.bgTint}`}
          >
            <div className="text-[12px] font-semibold text-[#14213D] dark:text-[#E8EDF8]">
              {draft.editingId ? 'Editando movimento' : 'Novo movimento'}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {(['entrada', 'saida', 'avaria'] as MovementType[]).map((tipo) => {
                const isSelected = draft.tipo === tipo;
                const style = MOVEMENT_STYLES[tipo];
                const label =
                  tipo === 'entrada' ? '+ Entrada' : tipo === 'saida' ? '− Saída' : 'Avaria';

                return (
                  <motion.button
                    key={tipo}
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    onClick={() =>
                      onDraftChange(product.codigo, {
                        ...draft,
                        tipo,
                      })
                    }
                    className={`relative overflow-hidden min-h-[40px] px-1.5 rounded-[10px] border text-[13px] font-semibold whitespace-nowrap transition-colors ${
                      isSelected
                        ? 'border-transparent text-white'
                        : 'bg-white dark:bg-[#192238] border-[#DDE3EE] dark:border-[#2A3654] text-[#52607A] dark:text-[#C0CBE0]'
                    }`}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId={`mov-type-pill-${product.codigo}`}
                        transition={{ type: 'spring', stiffness: 520, damping: 34 }}
                        style={{ backgroundColor: style.color }}
                        className="absolute inset-0 rounded-[9px]"
                      />
                    )}
                    <span className="relative z-10">{label}</span>
                  </motion.button>
                );
              })}
            </div>

            <div className="grid grid-cols-[1fr_1fr_1.2fr] gap-1.5 items-end">
              <div>
                <label
                  htmlFor={`mov-pal-${product.codigo}`}
                  className="block text-[11px] font-medium text-[#52607A] dark:text-[#98A6C3] text-center mb-1"
                >
                  Paletes
                </label>
                <input
                  ref={draftPaletesRef}
                  id={`mov-pal-${product.codigo}`}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={draft.paletes}
                  onChange={(e) =>
                    onDraftChange(product.codigo, {
                      ...draft,
                      paletes: sanitizeIntegerInput(e.target.value),
                    })
                  }
                  className={inputBaseClass}
                />
              </div>

              <div>
                <label
                  htmlFor={`mov-fd-${product.codigo}`}
                  className="block text-[11px] font-medium text-[#52607A] dark:text-[#98A6C3] text-center mb-1"
                >
                  Fardos
                </label>
                <input
                  id={`mov-fd-${product.codigo}`}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={draft.fardos}
                  onChange={(e) =>
                    onDraftChange(product.codigo, {
                      ...draft,
                      fardos: sanitizeIntegerInput(e.target.value),
                    })
                  }
                  className={inputBaseClass}
                />
              </div>

              <motion.button
                type="button"
                onClick={handleSubmitMovement}
                whileHover={{ scale: 1.015 }}
                whileTap={{ scale: 0.92 }}
                animate={{
                  x: isShaking ? [0, -7, 7, -5, 5, -2, 0] : 0,
                  backgroundColor: launchPulse === 'saved' ? '#14663A' : activeStyle.color,
                  boxShadow:
                    hasPendingDraft && launchPulse !== 'saved'
                      ? [
                          '0 0 0 0 rgba(224, 138, 0, 0)',
                          '0 0 0 4px rgba(224, 138, 0, 0.34)',
                          '0 0 0 0 rgba(224, 138, 0, 0)',
                        ]
                      : '0 2px 6px rgba(20, 33, 61, 0.14)',
                }}
                transition={{
                  x: { duration: 0.36, ease: 'easeInOut' },
                  backgroundColor: { duration: 0.2 },
                  boxShadow:
                    hasPendingDraft && launchPulse !== 'saved'
                      ? { duration: 1.4, repeat: Infinity, ease: 'easeInOut' }
                      : { duration: 0.2 },
                }}
                className="relative overflow-hidden h-[40px] px-2 rounded-[10px] text-white text-[12.5px] font-semibold leading-tight flex items-center justify-center gap-1"
              >
                <AnimatePresence mode="wait" initial={false}>
                  {launchPulse === 'saved' ? (
                    <motion.span
                      key="saved"
                      initial={{ opacity: 0, scale: 0.72, y: 5 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.85, y: -5 }}
                      transition={{ type: 'spring', stiffness: 480, damping: 26 }}
                      className="inline-flex items-center gap-1"
                    >
                      <Check size={15} strokeWidth={2.75} />
                      <span>{wasEditingLaunch ? 'Salvo!' : 'Lançado!'}</span>
                    </motion.span>
                  ) : (
                    <motion.span
                      key={draft.editingId ? 'save' : draft.tipo}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.14 }}
                    >
                      {draft.editingId ? 'Salvar' : activeStyle.launchLabel}
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.button>
            </div>

            <AnimatePresence>
              {hasPendingDraft && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.18 }}
                  className="overflow-hidden text-[11.5px] font-semibold text-[#E08A00] dark:text-[#F5A82E]"
                >
                  ⚠ Valor digitado ainda não foi lançado. Toque em{' '}
                  {draft.editingId ? 'Salvar' : activeStyle.launchLabel}.
                </motion.div>
              )}
            </AnimatePresence>

            {draft.editingId && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={handleCancelEdit}
                className="w-full min-h-[38px] rounded-[10px] border border-[#DDE3EE] dark:border-[#2A3654] bg-white dark:bg-[#192238] text-[#52607A] dark:text-[#C0CBE0] text-[13px] font-semibold"
              >
                Cancelar edição
              </motion.button>
            )}
          </div>

          {/* 5. Três quadradinhos de totais por tipo */}
          <div className="grid grid-cols-3 gap-2">
            <motion.div
              animate={{
                scale: lastLaunchedType === 'entrada' ? [1, 1.07, 1] : 1,
              }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
              className="rounded-[10px] border border-[#1E8E4E]/30 bg-[#1E8E4E]/[0.06] dark:bg-[#1E8E4E]/15 px-2 py-1.5 text-center"
            >
              <div className="text-[11px] font-semibold text-[#1E8E4E] dark:text-[#45C279]">
                Entradas
              </div>
              <div className="text-[15px] font-bold text-[#1E8E4E] dark:text-[#45C279] tabular-nums">
                {formatNumberBR(totals.entradasFardos)}
              </div>
            </motion.div>

            <motion.div
              animate={{
                scale: lastLaunchedType === 'saida' ? [1, 1.07, 1] : 1,
              }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
              className="rounded-[10px] border border-[#D33F3F]/30 bg-[#D33F3F]/[0.06] dark:bg-[#D33F3F]/15 px-2 py-1.5 text-center"
            >
              <div className="text-[11px] font-semibold text-[#D33F3F] dark:text-[#F06B6B]">
                Saídas
              </div>
              <div className="text-[15px] font-bold text-[#D33F3F] dark:text-[#F06B6B] tabular-nums">
                {formatNumberBR(totals.saidasFardos)}
              </div>
            </motion.div>

            <motion.div
              animate={{
                scale: lastLaunchedType === 'avaria' ? [1, 1.07, 1] : 1,
              }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
              className="rounded-[10px] border border-[#E08A00]/30 bg-[#E08A00]/[0.06] dark:bg-[#E08A00]/15 px-2 py-1.5 text-center"
            >
              <div className="text-[11px] font-semibold text-[#E08A00] dark:text-[#F5A82E]">
                Avarias
              </div>
              <div className="text-[15px] font-bold text-[#E08A00] dark:text-[#F5A82E] tabular-nums">
                {formatNumberBR(totals.avariasMovFardos)}
              </div>
            </motion.div>
          </div>

          {/* 6. Linha Total (fardos) em destaque + Saldo com avarias */}
          <div className="space-y-1">
            <div className="rounded-[10px] bg-[#F3F5F9] dark:bg-[#131B2E] px-3 py-2.5 flex items-center justify-between gap-2">
              <span className="text-[14px] font-bold text-[#14213D] dark:text-[#E8EDF8]">
                {item.somarAoSap ? 'Total (Físico + SAP)' : 'Estoque físico total (fardos)'}
              </span>
              <span className="text-[22px] font-bold text-[#14213D] dark:text-[#E8EDF8] tabular-nums leading-none">
                {formatNumberBR(totals.totalFardos)}
              </span>
            </div>

            <div className="text-[11.5px] text-[#52607A] dark:text-[#98A6C3] text-center tabular-nums">
              {item.somarAoSap
                ? `Físico: ${formatNumberBR(totals.estoqueFisicoTotalFardos)} · Estoque SAP: ${formatNumberBR(totals.estoqueSapFardos)} (somado)`
                : `Físico s/ perda: ${formatNumberBR(totals.fisicoComAvariasFardos)} · Avarias: −${formatNumberBR(totals.avariasFardos)} · SAP: ${formatNumberBR(totals.estoqueSapFardos)}`}
            </div>
          </div>

          {/* Bloco: Falta / diferença entre estoque físico e Estoque SAP */}
          {!item.somarAoSap && totals.estoqueSapFardos > 0 && (
            <div
              className={`rounded-[12px] border p-2.5 space-y-2 ${
                totals.faltaSapFardos > 0
                  ? 'border-[#E08A00]/45 bg-[#FFF7E6] dark:bg-[#2A2111] dark:border-[#E08A00]/50'
                  : 'border-[#1E8E4E]/40 bg-[#EAF8F0] dark:bg-[#11271C] dark:border-[#1E8E4E]/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span
                  className={`text-[11.5px] font-bold uppercase tracking-wide ${
                    totals.faltaSapFardos > 0
                      ? 'text-[#8A5A00] dark:text-[#F5B942]'
                      : 'text-[#14663A] dark:text-[#5AD48E]'
                  }`}
                >
                  {totals.faltaSapFardos > 0
                    ? 'Falta para completar o Estoque SAP'
                    : 'Estoque SAP completo'}
                </span>
                <span
                  className={`text-[11px] font-semibold tabular-nums ${
                    totals.diferencaFisicoSap < 0
                      ? 'text-[#A02323] dark:text-[#F57C7C]'
                      : 'text-[#14663A] dark:text-[#5AD48E]'
                  }`}
                >
                  Diferença: {totals.diferencaFisicoSap > 0 ? '+' : ''}
                  {formatNumberBR(totals.diferencaFisicoSap)} fd
                </span>
              </div>

              <div className="grid grid-cols-4 gap-1.5 text-center">
                <div className="rounded-[8px] bg-white/85 dark:bg-[#0F1524]/70 px-1 py-1.5">
                  <div className="text-[10px] font-semibold text-[#52607A] dark:text-[#98A6C3]">
                    Paletes
                  </div>
                  <div className="text-[15px] font-bold text-[#14213D] dark:text-[#E8EDF8] tabular-nums leading-tight mt-0.5">
                    {formatNumberBR(totals.faltaPaletes.necessarios)}
                  </div>
                  <div className="text-[9.5px] text-[#52607A] dark:text-[#98A6C3] tabular-nums">
                    {totals.faltaPaletes.restantes > 0
                      ? `${totals.faltaPaletes.completos}c + ${totals.faltaPaletes.restantes}fd`
                      : 'completos'}
                  </div>
                </div>

                <div className="rounded-[8px] bg-white/85 dark:bg-[#0F1524]/70 px-1 py-1.5">
                  <div className="text-[10px] font-semibold text-[#52607A] dark:text-[#98A6C3]">
                    Fardos
                  </div>
                  <div className="text-[15px] font-bold text-[#14213D] dark:text-[#E8EDF8] tabular-nums leading-tight mt-0.5">
                    {formatNumberBR(totals.faltaSapFardos)}
                  </div>
                  <div className="text-[9.5px] text-[#52607A] dark:text-[#98A6C3]">
                    faltantes
                  </div>
                </div>

                <div className="rounded-[8px] bg-white/85 dark:bg-[#0F1524]/70 px-1 py-1.5">
                  <div className="text-[10px] font-semibold text-[#52607A] dark:text-[#98A6C3]">
                    Carretas
                  </div>
                  <div className="text-[15px] font-bold text-[#14213D] dark:text-[#E8EDF8] tabular-nums leading-tight mt-0.5">
                    {formatNumberBR(totals.faltaFrota.carretas)}
                  </div>
                  <div className="text-[9.5px] text-[#52607A] dark:text-[#98A6C3] tabular-nums">
                    {loadsConfig.carretaPaletes} pal
                  </div>
                </div>

                <div className="rounded-[8px] bg-white/85 dark:bg-[#0F1524]/70 px-1 py-1.5">
                  <div className="text-[10px] font-semibold text-[#52607A] dark:text-[#98A6C3]">
                    TRUKs
                  </div>
                  <div className="text-[15px] font-bold text-[#14213D] dark:text-[#E8EDF8] tabular-nums leading-tight mt-0.5">
                    {formatNumberBR(totals.faltaFrota.truks)}
                  </div>
                  <div className="text-[9.5px] text-[#52607A] dark:text-[#98A6C3] tabular-nums">
                    {loadsConfig.trukPaletes} pal
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 7. Seção Movimentos do dia */}
          <div className="space-y-1.5 pt-0.5">
            <div className="text-[12px] font-semibold text-[#52607A] dark:text-[#98A6C3]">
              Movimentos do dia
            </div>

            {orderedMovements.length === 0 ? (
              <div className="text-[12.5px] text-[#7A87A0] dark:text-[#7D8BA8] py-1">
                Nenhum movimento lançado
              </div>
            ) : (
              <ul className="divide-y divide-[#EDF1F7] dark:divide-[#24304C]">
                <AnimatePresence initial={false}>
                  {orderedMovements.map((mov) => {
                    const movBales = calcBales(mov.paletes, mov.fardos, totals.fardosPorPalete);
                    const style = MOVEMENT_STYLES[mov.tipo];
                    const isConfirmingDelete = confirmDeleteId === mov.id;
                    const isBeingEdited = draft.editingId === mov.id;

                    return (
                      <motion.li
                        key={mov.id}
                        layout
                        initial={{ opacity: 0, y: -10, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, x: 24, scale: 0.96 }}
                        transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                        className={`py-1.5 flex items-center justify-between gap-1.5 text-[12.5px] ${
                          isBeingEdited
                            ? 'bg-[#1B2A4E]/[0.05] dark:bg-white/[0.05] -mx-1.5 px-1.5 rounded-[8px]'
                            : ''
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                          <span className="text-[11.5px] text-[#52607A] dark:text-[#98A6C3] tabular-nums shrink-0">
                            {formatTimeBR(mov.timestamp)}
                          </span>
                          <span className={`font-semibold shrink-0 ${style.textClass}`}>
                            {getMovementLabel(mov.tipo)}
                          </span>
                          <span className="text-[#14213D] dark:text-[#E8EDF8] tabular-nums whitespace-nowrap">
                            {mov.paletes} pal + {mov.fardos} fd ={' '}
                            <strong className="font-bold">{formatNumberBR(movBales)}</strong>
                          </span>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(mov)}
                            aria-label="Editar movimento"
                            className="min-h-[34px] min-w-[34px] px-2 rounded-[8px] border border-[#DDE3EE] dark:border-[#2A3654] bg-white dark:bg-[#0F1524] text-[#14213D] dark:text-[#E8EDF8] text-[14px] flex items-center justify-center active:scale-95 transition-transform"
                          >
                            ✎
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteClick(mov.id)}
                            aria-label={isConfirmingDelete ? 'Confirmar exclusão' : 'Excluir movimento'}
                            className={`min-h-[34px] px-2 rounded-[8px] text-[12px] font-semibold flex items-center justify-center transition-colors whitespace-nowrap ${
                              isConfirmingDelete
                                ? 'bg-[#D33F3F] text-white border border-[#D33F3F]'
                                : 'min-w-[34px] border border-[#DDE3EE] dark:border-[#2A3654] bg-white dark:bg-[#0F1524] text-[#52607A] dark:text-[#98A6C3] text-[13px]'
                            }`}
                          >
                            {isConfirmingDelete ? 'Confirmar?' : '✕'}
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
          <div className="pt-1 border-t border-[#EDF1F7] dark:border-[#24304C] text-right text-[11px] text-[#7A87A0] dark:text-[#7D8BA8] tabular-nums">
            {item.lastModifiedAt
              ? `Última alteração: ${formatDateTimeBR(item.lastModifiedAt)}`
              : 'Sem lançamentos'}
          </div>
        </>
      )}
    </article>
  );
}
