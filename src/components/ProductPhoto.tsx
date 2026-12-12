import { Camera, RefreshCw, Trash2, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useRef, useState } from 'react';
import { resizeImageToJpeg } from '../utils/storage';
import { ConfirmSheet } from './ui/BottomSheet';

interface ProductPhotoProps {
  codigo: string;
  descricao: string;
  photoUrl?: string;
  size?: 'sm' | 'md';
  onSavePhoto: (codigo: string, dataUrl: string) => void;
  onRemovePhoto: (codigo: string) => void;
}

export function ProductPhoto({
  codigo,
  descricao,
  photoUrl,
  size = 'md',
  onSavePhoto,
  onRemovePhoto,
}: ProductPhotoProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const dimClass = size === 'sm' ? 'w-[52px] h-[52px]' : 'w-[60px] h-[60px]';

  const handleOpenPicker = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsProcessing(true);
    try {
      const jpegDataUrl = await resizeImageToJpeg(file, 600, 0.8);
      onSavePhoto(codigo, jpegDataUrl);
    } catch {
      // Silently ignore invalid image files without crashing
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setConfirmRemoveOpen(false);
  };

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
      />

      {photoUrl ? (
        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          onClick={(e) => {
            e.stopPropagation();
            setIsModalOpen(true);
          }}
          aria-label={`Ver foto do produto ${codigo} ${descricao}`}
          className={`${dimClass} shrink-0 rounded-[12px] overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]`}
        >
          <img
            src={photoUrl}
            alt={`${codigo} ${descricao}`}
            className="w-full h-full object-cover"
          />
        </motion.button>
      ) : (
        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          onClick={handleOpenPicker}
          disabled={isProcessing}
          aria-label={`Adicionar foto do produto ${codigo} ${descricao}`}
          className={`${dimClass} shrink-0 rounded-[12px] border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 flex flex-col items-center justify-center gap-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] transition-colors`}
        >
          <Camera size={size === 'sm' ? 17 : 19} />
          <span className="text-[11px] font-semibold leading-none">
            {isProcessing ? '...' : 'Foto'}
          </span>
        </motion.button>
      )}

      {isModalOpen && photoUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Foto do produto ${codigo}`}
          onClick={handleCloseModal}
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex flex-col items-center justify-center p-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(16px,env(safe-area-inset-bottom))]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[460px] flex flex-col items-center gap-4"
          >
            <div className="text-center text-white px-2">
              <div className="text-[16px] font-bold font-mono-num">{codigo}</div>
              <div className="text-[13px] text-slate-300 leading-snug break-words max-w-[320px] mt-0.5">
                {descricao}
              </div>
            </div>

            <img
              src={photoUrl}
              alt={`${codigo} ${descricao}`}
              className="max-w-full max-h-[58vh] w-auto h-auto rounded-[16px] object-contain shadow-2xl border border-slate-700/60 bg-black"
            />

            <div className="grid grid-cols-3 gap-2 w-full">
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => handleOpenPicker()}
                disabled={isProcessing}
                className="min-h-[48px] px-2 rounded-[12px] bg-white hover:bg-slate-100 text-slate-900 text-[13px] font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <RefreshCw size={15} className="shrink-0" />
                <span>Trocar</span>
              </motion.button>

              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => setConfirmRemoveOpen(true)}
                className="min-h-[48px] px-2 rounded-[12px] bg-red-600/90 hover:bg-red-600 text-white text-[13px] font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Trash2 size={15} className="shrink-0" />
                <span>Remover</span>
              </motion.button>

              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={handleCloseModal}
                className="min-h-[48px] px-2 rounded-[12px] bg-slate-800/95 hover:bg-slate-800 text-white border border-slate-700 text-[13px] font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <X size={15} className="shrink-0" />
                <span>Fechar</span>
              </motion.button>
            </div>
          </div>
        </div>
      )}

      <ConfirmSheet
        isOpen={confirmRemoveOpen}
        onClose={() => setConfirmRemoveOpen(false)}
        onConfirm={() => {
          onRemovePhoto(codigo);
          handleCloseModal();
        }}
        title="Remover foto?"
        description={`A foto salva para o produto ${codigo} será removida deste aparelho.`}
        confirmLabel="Remover foto"
      />
    </>
  );
}
