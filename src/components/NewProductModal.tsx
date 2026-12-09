import { useEffect, useRef, useState } from 'react';
import { sanitizeIntegerInput } from '../utils/formatters';

interface NewProductModalProps {
  isOpen: boolean;
  existingCodes: string[];
  onClose: () => void;
  onAddProduct: (codigo: string, descricao: string, fardosPorPalete: number) => void;
}

export function NewProductModal({
  isOpen,
  existingCodes,
  onClose,
  onAddProduct,
}: NewProductModalProps) {
  const [codigo, setCodigo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [fardosPorPalete, setFardosPorPalete] = useState('');
  const [error, setError] = useState('');
  const codeInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setCodigo('');
      setDescricao('');
      setFardosPorPalete('');
      setError('');
      window.setTimeout(() => codeInputRef.current?.focus(), 30);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = () => {
    const cleanCode = codigo.trim();
    const cleanDesc = descricao.trim();
    const fpp = Number.parseInt(fardosPorPalete, 10) || 0;

    if (!cleanCode || !cleanDesc || fpp <= 0) {
      setError('Preencha código, descrição e fardos por palete.');
      return;
    }

    if (!/^[\w-]+$/.test(cleanCode)) {
      setError('Código: use só letras, números, - ou _.');
      return;
    }

    if (existingCodes.includes(cleanCode)) {
      setError('Já existe um produto com esse código.');
      return;
    }

    onAddProduct(cleanCode, cleanDesc, fpp);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Novo produto"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[420px] bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-50 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 shadow-2xl"
      >
        <h2 className="text-[17px] font-bold tracking-tight">Novo produto</h2>

        <label className="block space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Código
          </span>
          <input
            ref={codeInputRef}
            type="text"
            autoComplete="off"
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
            placeholder="Ex.: 59160"
            className="w-full h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[16px] text-slate-900 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Descrição
          </span>
          <input
            type="text"
            autoComplete="off"
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            placeholder="Ex.: FT FINNA ESPECIAL 5KG"
            className="w-full h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[16px] text-slate-900 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Fardos por palete
          </span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            value={fardosPorPalete}
            onChange={(e) => setFardosPorPalete(sanitizeIntegerInput(e.target.value))}
            placeholder="Ex.: 42"
            className="w-full h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[16px] text-center font-semibold text-slate-900 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </label>

        {error !== '' && (
          <div className="text-[12px] font-medium text-red-600 dark:text-red-400">{error}</div>
        )}

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[14px] font-semibold transition-colors"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className="min-h-[44px] rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-[14px] font-semibold transition-colors shadow-xs"
          >
            Cadastrar
          </button>
        </div>
      </div>
    </div>
  );
}
