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
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[420px] bg-white dark:bg-[#192238] text-[#14213D] dark:text-[#E8EDF8] border border-[#DDE3EE] dark:border-[#2A3654] rounded-[16px] p-4 space-y-3 shadow-xl"
      >
        <h2 className="text-[17px] font-bold">Novo produto</h2>

        <label className="block space-y-1">
          <span className="text-[11px] font-bold uppercase text-[#52607A] dark:text-[#98A6C3]">
            Código
          </span>
          <input
            ref={codeInputRef}
            type="text"
            autoComplete="off"
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
            placeholder="Ex.: 59160"
            className="w-full h-[44px] px-3 rounded-[10px] border border-[#DDE3EE] dark:border-[#2A3654] bg-[#F3F5F9] dark:bg-[#0F1524] text-[16px] text-[#14213D] dark:text-[#E8EDF8] focus:outline-none focus:ring-2 focus:ring-[#1B2A4E]"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-[11px] font-bold uppercase text-[#52607A] dark:text-[#98A6C3]">
            Descrição
          </span>
          <input
            type="text"
            autoComplete="off"
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            placeholder="Ex.: FT FINNA ESPECIAL 5KG"
            className="w-full h-[44px] px-3 rounded-[10px] border border-[#DDE3EE] dark:border-[#2A3654] bg-[#F3F5F9] dark:bg-[#0F1524] text-[16px] text-[#14213D] dark:text-[#E8EDF8] focus:outline-none focus:ring-2 focus:ring-[#1B2A4E]"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-[11px] font-bold uppercase text-[#52607A] dark:text-[#98A6C3]">
            Fardos por palete
          </span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            value={fardosPorPalete}
            onChange={(e) => setFardosPorPalete(sanitizeIntegerInput(e.target.value))}
            placeholder="Ex.: 42"
            className="w-full h-[44px] px-3 rounded-[10px] border border-[#DDE3EE] dark:border-[#2A3654] bg-[#F3F5F9] dark:bg-[#0F1524] text-[16px] text-center font-semibold text-[#14213D] dark:text-[#E8EDF8] focus:outline-none focus:ring-2 focus:ring-[#1B2A4E]"
          />
        </label>

        {error !== '' && (
          <div className="text-[12px] font-medium text-[#D33F3F]">{error}</div>
        )}

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-[10px] border border-[#DDE3EE] dark:border-[#2A3654] bg-[#F3F5F9] dark:bg-[#0F1524] text-[#52607A] dark:text-[#C0CBE0] text-[14px] font-semibold"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className="min-h-[44px] rounded-[10px] bg-[#1B2A4E] dark:bg-[#253B6E] text-white text-[14px] font-semibold"
          >
            Cadastrar
          </button>
        </div>
      </div>
    </div>
  );
}
