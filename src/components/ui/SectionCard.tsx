import { ChevronDown } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { ReactNode } from 'react';

interface SectionCardProps {
  title?: string;
  icon?: ReactNode;
  headerRight?: ReactNode;
  collapsible?: boolean;
  isOpen?: boolean;
  onToggle?: (nextOpen: boolean) => void;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}

export function SectionCard({
  title,
  icon,
  headerRight,
  collapsible = false,
  isOpen = true,
  onToggle,
  children,
  className = '',
  bodyClassName = '',
}: SectionCardProps) {
  return (
    <section
      className={`bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800/90 rounded-[16px] shadow-[var(--shadow-card)] overflow-hidden ${className}`}
    >
      {title &&
        (collapsible ? (
          <button
            type="button"
            onClick={() => onToggle?.(!isOpen)}
            aria-expanded={isOpen}
            className="w-full min-h-[52px] px-3 sm:px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2563EB]"
          >
            <span className="flex items-center gap-2 min-w-0">
              {icon && (
                <span className="w-8 h-8 rounded-[12px] bg-blue-50 dark:bg-blue-950/60 text-[#2563EB] dark:text-blue-400 flex items-center justify-center shrink-0">
                  {icon}
                </span>
              )}
              <span className="text-[15.5px] sm:text-[16px] font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-snug break-words">
                {title}
              </span>
            </span>

            <span className="flex items-center gap-2 shrink-0">
              {headerRight}
              <ChevronDown
                size={18}
                className={`text-slate-400 dark:text-slate-500 transition-transform duration-200 ${
                  isOpen ? 'rotate-180' : ''
                }`}
              />
            </span>
          </button>
        ) : (
          <div className="px-3 sm:px-4 pt-3.5 pb-1 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {icon && (
                <span className="w-8 h-8 rounded-[12px] bg-blue-50 dark:bg-blue-950/60 text-[#2563EB] dark:text-blue-400 flex items-center justify-center shrink-0">
                  {icon}
                </span>
              )}
              <h2 className="text-[15.5px] sm:text-[16px] font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-snug break-words">
                {title}
              </h2>
            </div>
            {headerRight && <div className="shrink-0">{headerRight}</div>}
          </div>
        ))}

      {collapsible ? (
        <AnimatePresence initial={false}>
          {isOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="overflow-hidden"
            >
              <div className={`px-3 sm:px-4 pb-3.5 sm:pb-4 pt-2 border-t border-slate-100 dark:border-slate-800/80 ${bodyClassName}`}>
                {children}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      ) : (
        <div className={`p-3 sm:p-4 ${title ? 'pt-2.5' : ''} ${bodyClassName}`}>{children}</div>
      )}
    </section>
  );
}
