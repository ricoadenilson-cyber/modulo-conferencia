import { AlertTriangle, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, type ReactNode } from 'react';

interface BottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  maxWidthClass?: string;
}

export function BottomSheet({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  footer,
  maxWidthClass = 'max-w-[520px]',
}: BottomSheetProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title || 'Menu'}
          className="fixed inset-0 z-50 flex items-end justify-center"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-950/65 backdrop-blur-xs"
          />

          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 32, stiffness: 360 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 200 }}
            dragElastic={{ top: 0, bottom: 0.35 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 90 || info.velocity.y > 500) {
                onClose();
              }
            }}
            onClick={(e) => e.stopPropagation()}
            className={`relative z-10 w-full ${maxWidthClass} bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-50 border-t border-x border-slate-200/80 dark:border-slate-800 rounded-t-[20px] shadow-[var(--shadow-sheet)] max-h-[88dvh] flex flex-col`}
          >
            {/* Drag Handle */}
            <div className="pt-2.5 pb-1 flex justify-center shrink-0 cursor-grab active:cursor-grabbing">
              <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
            </div>

            {title && (
              <div className="px-4 pb-3 pt-1 flex items-start justify-between gap-2 border-b border-slate-100 dark:border-slate-800/80 shrink-0">
                <div className="min-w-0">
                  <h2 className="text-[17px] font-bold tracking-tight text-slate-900 dark:text-slate-50">
                    {title}
                  </h2>
                  {subtitle && (
                    <p className="text-[12px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                      {subtitle}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Fechar"
                  className="w-11 h-11 -mr-2 -mt-1 rounded-full flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-[0.97] transition-all"
                >
                  <X size={20} />
                </button>
              </div>
            )}

            <div className="px-4 py-3 overflow-y-auto flex-1">{children}</div>

            {footer ? (
              <div className="px-4 pt-2.5 pb-[max(16px,env(safe-area-inset-bottom))] border-t border-slate-100 dark:border-slate-800/80 bg-white/95 dark:bg-[#111827]/95 shrink-0">
                {footer}
              </div>
            ) : (
              <div className="pb-[max(12px,env(safe-area-inset-bottom))] shrink-0" />
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

interface ConfirmSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'amber';
}

export function ConfirmSheet({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  tone = 'danger',
}: ConfirmSheetProps) {
  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      footer={
        <div className="grid grid-cols-2 gap-2.5">
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={onClose}
            className="min-h-[48px] rounded-[12px] border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[14px] font-semibold transition-colors"
          >
            {cancelLabel}
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className={`min-h-[48px] rounded-[12px] text-white text-[14px] font-bold transition-colors shadow-xs ${
              tone === 'danger'
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-amber-600 hover:bg-amber-700'
            }`}
          >
            {confirmLabel}
          </motion.button>
        </div>
      }
    >
      <div className="flex items-start gap-3 py-1">
        <div
          className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${
            tone === 'danger'
              ? 'bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400'
              : 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
          }`}
        >
          <AlertTriangle size={22} />
        </div>
        <div className="min-w-0 space-y-1">
          <h3 className="text-[17px] font-bold text-slate-900 dark:text-slate-50 leading-snug">
            {title}
          </h3>
          <p className="text-[14px] text-slate-600 dark:text-slate-300 leading-relaxed">
            {description}
          </p>
        </div>
      </div>
    </BottomSheet>
  );
}
