import { Plus } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { sanitizeIntegerInput } from '../utils/formatters';
import { BottomSheet } from './ui/BottomSheet';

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
      window.setTimeout(() => codeInputRef.current?.focus(), 120);
    }
  }, [isOpen]);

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
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Novo produto"
      subtitle="Adicione um item ao catálogo desta conferência"
      footer={
        <div className="grid grid-cols-2 gap-2.5">
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={onClose}
            className="min-h-[48px] rounded-[12px] border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[14px] font-semibold transition-colors"
          >
            Cancelar
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={handleSubmit}
            className="min-h-[48px] rounded-[12px] bg-[#2563EB] hover:bg-blue-700 text-white text-[14px] font-bold flex items-center justify-center gap-1.5 transition-colors shadow-xs"
          >
            <Plus size={18} />
            <span>Cadastrar</span>
          </motion.button>
        </div>
      }
    >
      <div className="space-y-3.5 py-1">
        <label className="block space-y-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Código do produto
          </span>
          <input
            ref={codeInputRef}
            type="text"
            autoComplete="off"
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
            placeholder="Ex.: 59160"
            className="w-full min-h-[48px] px-3.5 rounded-[12px] border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[16px] font-mono-num font-semibold text-slate-900 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:bg-white dark:focus:bg-slate-900"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Descrição
          </span>
          <input
            type="text"
            autoComplete="off"
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            placeholder="Ex.: FT FINNA ESPECIAL 5KG"
            className="w-full min-h-[48px] px-3.5 rounded-[12px] border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[16px] font-medium text-slate-900 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:bg-white dark:focus:bg-slate-900"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Fardos por palete
          </span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            value={fardosPorPalete}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => setFardosPorPalete(sanitizeIntegerInput(e.target.value))}
            placeholder="Ex.: 42"
            className="w-full min-h-[48px] px-3.5 rounded-[12px] border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[16px] font-mono-num text-center font-bold text-slate-900 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:bg-white dark:focus:bg-slate-900"
          />
        </label>

        {error !== '' && (
          <div className="rounded-[12px] bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 px-3 py-2 text-[13px] font-semibold text-red-700 dark:text-red-300">
            {error}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
