import {
  AlertTriangle,
  ArrowUpDown,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  Plus,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AtualizadoTab } from './components/AtualizadoTab';
import { BottomNav } from './components/BottomNav';
import { FaturadoTab } from './components/FaturadoTab';
import { Header } from './components/Header';
import { LoadsTab } from './components/LoadsTab';
import { NewProductModal } from './components/NewProductModal';
import { ProductCard } from './components/ProductCard';
import { type ConferenceFilter, Toolbar } from './components/Toolbar';
import { BottomSheet, ConfirmSheet } from './components/ui/BottomSheet';
import { EmptyState } from './components/ui/EmptyState';
import type {
  AppTab,
  LoadHistoryEntry,
  LoadsConfig,
  MovementDraft,
  MovementType,
  ProductCatalogConfig,
  ProductItemState,
} from './types/inventory';
import { buildCopySummary, copyTextToClipboard, exportToExcel } from './utils/export';
import {
  applyMovementToStockEntry,
  computeItemTotals,
  getTodayKey,
  parseOptionalInt,
  revertMovementFromStockEntry,
} from './utils/formatters';
import {
  buildProductsList,
  createEmptyItemState,
  createEmptyItemsState,
  DEFAULT_LOADS_CONFIG,
  loadAllPhotos,
  loadCatalogConfig,
  loadDailyState,
  loadHistory,
  loadLoadsConfig,
  removeProductPhoto,
  saveCatalogConfig,
  saveDailyState,
  saveHistory,
  saveLoadsConfig,
  saveProductPhoto,
} from './utils/storage';

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

const DEFAULT_DRAFT: MovementDraft = {
  tipo: 'entrada',
  paletes: '',
  fardos: '',
  editingId: null,
};

type ToastType = 'success' | 'warning' | 'error';

interface ToastState {
  message: string;
  type: ToastType;
}

export default function App() {
  const [dateKey, setDateKey] = useState<string>(() => getTodayKey());
  const [activeTab, setActiveTab] = useState<AppTab>('conferencia');
  const [catalogConfig, setCatalogConfig] = useState<ProductCatalogConfig>(() =>
    loadCatalogConfig(),
  );
  const products = useMemo(() => buildProductsList(catalogConfig), [catalogConfig]);

  const [items, setItems] = useState<Record<string, ProductItemState>>(() =>
    loadDailyState(buildProductsList(loadCatalogConfig())),
  );
  const [drafts, setDrafts] = useState<Record<string, MovementDraft>>({});
  const [photos, setPhotos] = useState<Record<string, string>>(() =>
    loadAllPhotos(buildProductsList(loadCatalogConfig())),
  );
  const [loadsConfig, setLoadsConfig] = useState<LoadsConfig>(() => loadLoadsConfig());
  const [history, setHistory] = useState<LoadHistoryEntry[]>(() => loadHistory());

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeFilter, setActiveFilter] = useState<ConferenceFilter>('todos');
  const [isOrganizing, setIsOrganizing] = useState<boolean>(false);
  const [isMenuOpen, setIsMenuOpen] = useState<boolean>(false);
  const [isNewProductOpen, setIsNewProductOpen] = useState<boolean>(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState<boolean>(false);
  const [expandSignals, setExpandSignals] = useState<Record<string, number>>({});

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (message: string, type: ToastType = 'warning') => {
    setToast({ message, type });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Persist catalog, daily entries, loads config, and history
  useEffect(() => {
    saveCatalogConfig(catalogConfig);
  }, [catalogConfig]);

  useEffect(() => {
    saveDailyState(items);
  }, [items]);

  useEffect(() => {
    saveLoadsConfig(loadsConfig);
  }, [loadsConfig]);

  useEffect(() => {
    saveHistory(history);
  }, [history]);

  // Day rollover check
  useEffect(() => {
    const checkDayRollover = () => {
      const today = getTodayKey();
      if (today !== dateKey) {
        const fresh = createEmptyItemsState(products);
        setDateKey(today);
        setItems(fresh);
        saveDailyState(fresh);
        setDrafts({});
        setSearchQuery('');
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkDayRollover();
      }
    };

    window.addEventListener('focus', checkDayRollover);
    document.addEventListener('visibilitychange', handleVisibility);
    const intervalId = window.setInterval(checkDayRollover, 60_000);

    return () => {
      window.removeEventListener('focus', checkDayRollover);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(intervalId);
    };
  }, [dateKey, products]);

  const grandTotals = useMemo(() => {
    let totalFardos = 0;
    let entradasFardos = 0;
    let saidasFardos = 0;
    let avariasFardos = 0;

    for (const product of products) {
      const item = items[product.codigo];
      if (!item) continue;
      const t = computeItemTotals(item, loadsConfig);
      totalFardos += t.totalFardos;
      entradasFardos += t.entradasFardos;
      saidasFardos += t.saidasFardos;
      avariasFardos += t.avariasFardos;
    }

    return { totalFardos, entradasFardos, saidasFardos, avariasFardos };
  }, [products, items, loadsConfig]);

  const conferenceSummary = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const searchMatched = q
      ? products.filter(
          (p) =>
            p.codigo.toLowerCase().includes(q) || p.descricao.toLowerCase().includes(q),
        )
      : products;

    let faltaCount = 0;
    let sobraCount = 0;
    let conferidosCount = 0;
    const filtered: typeof products = [];

    for (const p of searchMatched) {
      const st = items[p.codigo] ?? createEmptyItemState(p);
      const t = computeItemTotals(st, loadsConfig);
      const hasComparable = !st.somarAoSap && t.estoqueSapFardos > 0;
      const isFalta = hasComparable && t.faltaSapFardos > 0;
      const isSobra = hasComparable && t.excedenteSapFardos > 0;
      const isConferido = hasComparable && t.faltaSapFardos === 0 && t.excedenteSapFardos === 0;

      if (isFalta) faltaCount += 1;
      if (isSobra) sobraCount += 1;
      if (isConferido) conferidosCount += 1;

      if (
        activeFilter === 'todos' ||
        (activeFilter === 'falta' && isFalta) ||
        (activeFilter === 'sobra' && isSobra) ||
        (activeFilter === 'conferidos' && isConferido)
      ) {
        filtered.push(p);
      }
    }

    return {
      filteredProducts: filtered,
      counts: {
        todos: searchMatched.length,
        falta: faltaCount,
        sobra: sobraCount,
        conferidos: conferidosCount,
      },
    };
  }, [products, items, loadsConfig, searchQuery, activeFilter]);

  const hasPendingDrafts = (): boolean => {
    for (const product of products) {
      const d = drafts[product.codigo];
      if (!d) continue;
      const pal = parseOptionalInt(d.paletes) ?? 0;
      const fd = parseOptionalInt(d.fardos) ?? 0;
      if (pal > 0 || fd > 0) {
        showToast(
          `${product.codigo} tem valor digitado sem lançar. Toque em Lançar ou limpe o campo.`,
          'warning',
        );
        const el = document.getElementById(`card-${product.codigo}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return true;
      }
    }
    return false;
  };

  const handleUpdateFardosPorPalete = (codigo: string, value: number | null) => {
    const now = Date.now();
    setItems((prev) => {
      const current = prev[codigo];
      if (!current) return prev;
      return {
        ...prev,
        [codigo]: {
          ...current,
          fardosPorPalete: value,
          lastModifiedAt: now,
        },
      };
    });
  };

  const handleUpdateEstoqueFisico = (
    codigo: string,
    field: 'paletes' | 'fardos',
    value: number | null,
  ) => {
    const now = Date.now();
    setItems((prev) => {
      const current = prev[codigo];
      if (!current) return prev;
      return {
        ...prev,
        [codigo]: {
          ...current,
          estoqueFisico: {
            ...current.estoqueFisico,
            [field]: value,
            updatedAt: now,
          },
          lastModifiedAt: now,
        },
      };
    });
  };

  const handleUpdateAvariasFisico = (
    codigo: string,
    field: 'paletes' | 'fardos',
    value: number | null,
  ) => {
    const now = Date.now();
    setItems((prev) => {
      const current = prev[codigo];
      if (!current) return prev;
      return {
        ...prev,
        [codigo]: {
          ...current,
          avariasFisico: {
            ...current.avariasFisico,
            [field]: value,
            updatedAt: now,
          },
          lastModifiedAt: now,
        },
      };
    });
  };

  const handleUpdateEstoqueSap = (
    codigo: string,
    field: 'paletes' | 'fardos',
    value: number | null,
  ) => {
    const now = Date.now();
    setItems((prev) => {
      const current = prev[codigo];
      if (!current) return prev;
      return {
        ...prev,
        [codigo]: {
          ...current,
          estoqueSap: {
            ...current.estoqueSap,
            [field]: value,
            updatedAt: now,
          },
          lastModifiedAt: now,
        },
      };
    });
  };

  const handleUpdateFaturado = (
    codigo: string,
    field: 'paletes' | 'fardos' | 'total',
    value: number | null,
  ) => {
    const now = Date.now();
    setItems((prev) => {
      const current = prev[codigo];
      if (!current) return prev;
      return {
        ...prev,
        [codigo]: {
          ...current,
          faturado:
            field === 'total'
              ? {
                  paletes: null,
                  fardos: value,
                  updatedAt: now,
                }
              : {
                  ...current.faturado,
                  [field]: value,
                  updatedAt: now,
                },
          lastModifiedAt: now,
        },
      };
    });
  };

  const handleUpdateDevolucao = (
    codigo: string,
    field: 'paletes' | 'fardos' | 'total',
    value: number | null,
  ) => {
    const now = Date.now();
    setItems((prev) => {
      const current = prev[codigo];
      if (!current) return prev;
      return {
        ...prev,
        [codigo]: {
          ...current,
          devolucao:
            field === 'total'
              ? {
                  paletes: null,
                  fardos: value,
                  updatedAt: now,
                }
              : {
                  ...current.devolucao,
                  [field]: value,
                  updatedAt: now,
                },
          lastModifiedAt: now,
        },
      };
    });
  };

  const handleToggleSomarAoSap = (codigo: string, value: boolean) => {
    setItems((prev) => {
      const current = prev[codigo];
      if (!current) return prev;
      return {
        ...prev,
        [codigo]: {
          ...current,
          somarAoSap: value,
        },
      };
    });
  };

  const handleToggleAllSomarAoSap = (value: boolean) => {
    setItems((prev) => {
      const next: Record<string, ProductItemState> = {};
      for (const [code, item] of Object.entries(prev)) {
        next[code] = { ...item, somarAoSap: value };
      }
      return next;
    });
  };

  const handleDraftChange = (codigo: string, next: MovementDraft) => {
    setDrafts((prev) => ({ ...prev, [codigo]: next }));
  };

  const handleAddMovement = (
    codigo: string,
    tipo: MovementType,
    paletes: number,
    fardos: number,
  ) => {
    const now = Date.now();
    setItems((prev) => {
      const current = prev[codigo];
      if (!current) return prev;
      const fpp = current.fardosPorPalete ?? 0;
      const applied = applyMovementToStockEntry(
        current.estoqueFisico,
        tipo,
        paletes,
        fardos,
        fpp,
        now,
      );
      return {
        ...prev,
        [codigo]: {
          ...current,
          estoqueFisico: applied.nextEntry,
          movimentos: [
            ...current.movimentos,
            {
              id: generateId(),
              tipo,
              paletes,
              fardos,
              timestamp: now,
              appliedToFisico: applied.appliedToFisico,
              fisicoDeltaPaletes: applied.deltaPaletes,
              fisicoDeltaFardos: applied.deltaFardos,
            },
          ],
          lastModifiedAt: now,
        },
      };
    });
  };

  const handleUpdateMovement = (
    codigo: string,
    movementId: string,
    tipo: MovementType,
    paletes: number,
    fardos: number,
  ) => {
    const now = Date.now();
    setItems((prev) => {
      const current = prev[codigo];
      if (!current) return prev;
      const existingMov = current.movimentos.find((m) => m.id === movementId);
      const fpp = current.fardosPorPalete ?? 0;
      const revertedEntry = existingMov
        ? revertMovementFromStockEntry(current.estoqueFisico, existingMov, fpp, now)
        : current.estoqueFisico;
      const applied = applyMovementToStockEntry(
        revertedEntry,
        tipo,
        paletes,
        fardos,
        fpp,
        now,
      );
      return {
        ...prev,
        [codigo]: {
          ...current,
          estoqueFisico: applied.nextEntry,
          movimentos: current.movimentos.map((m) =>
            m.id === movementId
              ? {
                  ...m,
                  tipo,
                  paletes,
                  fardos,
                  timestamp: now,
                  appliedToFisico: applied.appliedToFisico,
                  fisicoDeltaPaletes: applied.deltaPaletes,
                  fisicoDeltaFardos: applied.deltaFardos,
                }
              : m,
          ),
          lastModifiedAt: now,
        },
      };
    });
  };

  const handleDeleteMovement = (codigo: string, movementId: string) => {
    const now = Date.now();
    setItems((prev) => {
      const current = prev[codigo];
      if (!current) return prev;
      const targetMov = current.movimentos.find((m) => m.id === movementId);
      const fpp = current.fardosPorPalete ?? 0;
      const nextEstoqueFisico = targetMov
        ? revertMovementFromStockEntry(current.estoqueFisico, targetMov, fpp, now)
        : current.estoqueFisico;
      return {
        ...prev,
        [codigo]: {
          ...current,
          estoqueFisico: nextEstoqueFisico,
          movimentos: current.movimentos.filter((m) => m.id !== movementId),
          lastModifiedAt: now,
        },
      };
    });
    showToast('Movimento excluído e estoque atualizado.', 'success');
  };

  const handleSavePhoto = (codigo: string, dataUrl: string) => {
    saveProductPhoto(codigo, dataUrl);
    setPhotos((prev) => ({
      ...prev,
      [codigo]: dataUrl,
    }));
  };

  const handleRemovePhoto = (codigo: string) => {
    removeProductPhoto(codigo);
    setPhotos((prev) => {
      const next = { ...prev };
      delete next[codigo];
      return next;
    });
  };

  const handleAddProduct = (codigo: string, descricao: string, fardosPorPalete: number) => {
    const nextConfig: ProductCatalogConfig = {
      custom: [
        ...catalogConfig.custom.filter((c) => c.codigo !== codigo),
        { codigo, descricao, fardosPorPalete },
      ],
      removed: catalogConfig.removed.filter((c) => c !== codigo),
      order: [...products.map((p) => p.codigo), codigo],
    };
    setCatalogConfig(nextConfig);
    setItems((prev) => ({
      ...prev,
      [codigo]: createEmptyItemState({
        codigo,
        descricao,
        defaultFardosPorPalete: fardosPorPalete,
        isCustom: true,
      }),
    }));
    setSearchQuery('');
    setActiveFilter('todos');
    setActiveTab('conferencia');
    setExpandSignals((prev) => ({ ...prev, [codigo]: (prev[codigo] ?? 0) + 1 }));
    showToast(`Produto ${codigo} cadastrado.`, 'success');
    window.setTimeout(() => {
      document.getElementById(`card-${codigo}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 100);
  };

  const handleRemoveProduct = (codigo: string) => {
    const isBase = !catalogConfig.custom.some((c) => c.codigo === codigo);
    setCatalogConfig((prev) => ({
      custom: prev.custom.filter((c) => c.codigo !== codigo),
      removed: isBase && !prev.removed.includes(codigo) ? [...prev.removed, codigo] : prev.removed,
      order: prev.order.filter((c) => c !== codigo),
    }));
    setItems((prev) => {
      const next = { ...prev };
      delete next[codigo];
      return next;
    });
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[codigo];
      return next;
    });
    removeProductPhoto(codigo);
    setPhotos((prev) => {
      const next = { ...prev };
      delete next[codigo];
      return next;
    });
    showToast(`Produto ${codigo} removido.`, 'success');
  };

  const handleMoveProduct = (codigo: string, direction: -1 | 1) => {
    const currentOrder = products.map((p) => p.codigo);
    const idx = currentOrder.indexOf(codigo);
    if (idx < 0) return;
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= currentOrder.length) return;

    const updatedOrder = [...currentOrder];
    const [moved] = updatedOrder.splice(idx, 1);
    updatedOrder.splice(targetIdx, 0, moved);

    setCatalogConfig((prev) => ({
      ...prev,
      order: updatedOrder,
    }));
  };

  const handleResetAll = () => {
    const fresh = createEmptyItemsState(products);
    setItems(fresh);
    saveDailyState(fresh);
    setDrafts({});
    setSearchQuery('');
    setActiveFilter('todos');
    setLoadsConfig((prev) => ({
      ...prev,
      lines: DEFAULT_LOADS_CONFIG.lines,
      dif: DEFAULT_LOADS_CONFIG.dif,
      cmp: DEFAULT_LOADS_CONFIG.cmp,
    }));
    showToast('Contagem zerada com sucesso.', 'success');
  };

  const handleCopy = async (): Promise<boolean> => {
    if (hasPendingDrafts()) return false;
    const summary = buildCopySummary(products, items, loadsConfig);
    const ok = await copyTextToClipboard(summary);
    if (ok) {
      showToast('Resumo copiado para a área de transferência.', 'success');
    } else {
      showToast('Não foi possível copiar o resumo.', 'error');
    }
    return ok;
  };

  const handleDownload = async (): Promise<boolean> => {
    if (hasPendingDrafts()) return false;
    try {
      await exportToExcel(products, items, loadsConfig);
      showToast('Planilha Excel gerada.', 'success');
      return true;
    } catch {
      showToast('Erro ao gerar planilha Excel.', 'error');
      return false;
    }
  };

  const handleSaveHistory = (tipo: string, texto: string) => {
    const entry: LoadHistoryEntry = {
      id: generateId(),
      timestamp: Date.now(),
      tipo,
      texto,
    };
    setHistory((prev) => [entry, ...prev]);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh overflow-x-clip bg-[#F1F5F9] dark:bg-[#0B1120] text-[#0F172A] dark:text-slate-50 pb-[calc(92px+env(safe-area-inset-bottom))]">
        <Header
          activeTab={activeTab}
          onOpenMenu={() => setIsMenuOpen(true)}
          totalFardos={grandTotals.totalFardos}
          entradasFardos={grandTotals.entradasFardos}
          saidasFardos={grandTotals.saidasFardos}
          avariasFardos={grandTotals.avariasFardos}
        />

        <main
          className={`${
            activeTab === 'faturado' ? 'max-w-[1140px]' : 'max-w-[520px]'
          } mx-auto px-2.5 sm:px-3 pt-3`}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              className="space-y-3"
            >
              {activeTab === 'conferencia' ? (
                <>
                  <Toolbar
                    searchQuery={searchQuery}
                    onSearchChange={setSearchQuery}
                    activeFilter={activeFilter}
                    onFilterChange={setActiveFilter}
                    counts={conferenceSummary.counts}
                  />

                  {isOrganizing && (
                    <div className="rounded-[14px] bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300/80 dark:border-emerald-800 px-3.5 py-2.5 flex items-center justify-between gap-2">
                      <span className="text-[13px] font-bold text-emerald-800 dark:text-emerald-300">
                        Modo organizar ativo
                      </span>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={() => setIsOrganizing(false)}
                        className="min-h-[38px] px-3.5 rounded-[10px] bg-emerald-600 text-white text-[13px] font-bold inline-flex items-center gap-1.5"
                      >
                        <Check size={15} />
                        <span>Concluir</span>
                      </motion.button>
                    </div>
                  )}

                  {conferenceSummary.filteredProducts.length === 0 ? (
                    <EmptyState
                      icon={<ClipboardCheck size={28} />}
                      title="Nenhum item encontrado"
                      description={
                        searchQuery.trim() || activeFilter !== 'todos'
                          ? 'Nenhum produto corresponde à busca ou ao filtro selecionado.'
                          : 'Adicione um produto pelo menu superior para começar.'
                      }
                      action={
                        (searchQuery.trim() !== '' || activeFilter !== 'todos') && (
                          <button
                            type="button"
                            onClick={() => {
                              setSearchQuery('');
                              setActiveFilter('todos');
                            }}
                            className="min-h-[44px] px-4 rounded-[12px] bg-[#2563EB] text-white text-[13px] font-bold"
                          >
                            Limpar filtros
                          </button>
                        )
                      }
                    />
                  ) : (
                    <div className="space-y-3">
                      {conferenceSummary.filteredProducts.map((product, index) => {
                        const item = items[product.codigo] ?? createEmptyItemState(product);
                        return (
                          <ProductCard
                            key={product.codigo}
                            product={product}
                            item={item}
                            draft={drafts[product.codigo] ?? DEFAULT_DRAFT}
                            loadsConfig={loadsConfig}
                            photoUrl={photos[product.codigo]}
                            isOrganizing={isOrganizing}
                            isFirst={index === 0}
                            isLast={index === conferenceSummary.filteredProducts.length - 1}
                            forceExpandSignal={expandSignals[product.codigo]}
                            onMoveUp={(code) => handleMoveProduct(code, -1)}
                            onMoveDown={(code) => handleMoveProduct(code, 1)}
                            onRemoveProduct={handleRemoveProduct}
                            onUpdateFardosPorPalete={handleUpdateFardosPorPalete}
                            onUpdateEstoqueFisico={handleUpdateEstoqueFisico}
                            onUpdateAvariasFisico={handleUpdateAvariasFisico}
                            onUpdateEstoqueSap={handleUpdateEstoqueSap}
                            onUpdateFaturado={handleUpdateFaturado}
                            onUpdateDevolucao={handleUpdateDevolucao}
                            onToggleSomarAoSap={handleToggleSomarAoSap}
                            onDraftChange={handleDraftChange}
                            onAddMovement={handleAddMovement}
                            onUpdateMovement={handleUpdateMovement}
                            onDeleteMovement={handleDeleteMovement}
                            onSavePhoto={handleSavePhoto}
                            onRemovePhoto={handleRemovePhoto}
                          />
                        );
                      })}
                    </div>
                  )}
                </>
              ) : activeTab === 'atualizado' ? (
                <AtualizadoTab
                  products={products}
                  items={items}
                  loadsConfig={loadsConfig}
                  photos={photos}
                  onGoToProduct={(codigo) => {
                    setSearchQuery('');
                    setActiveFilter('todos');
                    setExpandSignals((prev) => ({
                      ...prev,
                      [codigo]: (prev[codigo] ?? 0) + 1,
                    }));
                    setActiveTab('conferencia');
                    window.setTimeout(() => {
                      document.getElementById(`card-${codigo}`)?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'center',
                      });
                    }, 120);
                  }}
                />
              ) : activeTab === 'cargas' ? (
                <LoadsTab
                  products={products}
                  items={items}
                  loadsConfig={loadsConfig}
                  history={history}
                  onChangeLoadsConfig={setLoadsConfig}
                  onUpdateEstoqueFisico={handleUpdateEstoqueFisico}
                  onUpdateAvariasFisico={handleUpdateAvariasFisico}
                  onUpdateEstoqueSap={handleUpdateEstoqueSap}
                  onToggleSomarAoSap={handleToggleSomarAoSap}
                  onToggleAllSomarAoSap={handleToggleAllSomarAoSap}
                  onSaveHistory={handleSaveHistory}
                  onDeleteHistoryItem={(id) =>
                    setHistory((prev) => prev.filter((entry) => entry.id !== id))
                  }
                  onClearHistory={() => setHistory([])}
                />
              ) : (
                <FaturadoTab
                  products={products}
                  items={items}
                  loadsConfig={loadsConfig}
                  onUpdateFaturado={handleUpdateFaturado}
                  onUpdateDevolucao={handleUpdateDevolucao}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        <BottomNav
          activeTab={activeTab}
          onTabChange={(tab) => {
            setActiveTab(tab);
            window.scrollTo({ top: 0 });
          }}
        />

        {/* Overflow Menu BottomSheet (⋯) */}
        <BottomSheet
          isOpen={isMenuOpen}
          onClose={() => setIsMenuOpen(false)}
          title="Ações da conferência"
          subtitle="Exportar, organizar ou reiniciar os lançamentos"
        >
          <div className="space-y-2 py-1">
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={async () => {
                setIsMenuOpen(false);
                await handleCopy();
              }}
              className="w-full min-h-[52px] px-4 rounded-[14px] border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-3 text-left transition-colors"
            >
              <span className="w-9 h-9 rounded-[10px] bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                <Copy size={17} />
              </span>
              <div className="min-w-0">
                <div className="text-[14px] font-bold text-slate-900 dark:text-slate-50">
                  Copiar resumo
                </div>
                <div className="text-[12px] text-slate-500 dark:text-slate-400">
                  Copia texto formatado para WhatsApp
                </div>
              </div>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={async () => {
                setIsMenuOpen(false);
                await handleDownload();
              }}
              className="w-full min-h-[52px] px-4 rounded-[14px] border border-blue-200 dark:border-blue-900/60 bg-blue-50/75 dark:bg-blue-950/35 hover:bg-blue-100/70 dark:hover:bg-blue-950/55 flex items-center gap-3 text-left transition-colors"
            >
              <span className="w-9 h-9 rounded-[10px] bg-[#2563EB] text-white flex items-center justify-center shrink-0">
                <Download size={17} />
              </span>
              <div className="min-w-0">
                <div className="text-[14px] font-bold text-slate-900 dark:text-slate-50">
                  Baixar Excel
                </div>
                <div className="text-[12px] text-slate-500 dark:text-slate-400">
                  Exporta conferência completa em .xlsx
                </div>
              </div>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                setIsMenuOpen(false);
                setActiveTab('conferencia');
                setIsOrganizing((v) => !v);
              }}
              className="w-full min-h-[52px] px-4 rounded-[14px] border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-3 text-left transition-colors"
            >
              <span className="w-9 h-9 rounded-[10px] bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                <ArrowUpDown size={17} />
              </span>
              <div className="min-w-0">
                <div className="text-[14px] font-bold text-slate-900 dark:text-slate-50">
                  {isOrganizing ? 'Concluir organização' : 'Organizar produtos'}
                </div>
                <div className="text-[12px] text-slate-500 dark:text-slate-400">
                  Reordenar ou remover produtos da lista
                </div>
              </div>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                setIsMenuOpen(false);
                setIsNewProductOpen(true);
              }}
              className="w-full min-h-[52px] px-4 rounded-[14px] border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-3 text-left transition-colors"
            >
              <span className="w-9 h-9 rounded-[10px] bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                <Plus size={18} />
              </span>
              <div className="min-w-0">
                <div className="text-[14px] font-bold text-slate-900 dark:text-slate-50">
                  Novo produto
                </div>
                <div className="text-[12px] text-slate-500 dark:text-slate-400">
                  Adicionar item personalizado ao catálogo
                </div>
              </div>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                setIsMenuOpen(false);
                setConfirmResetOpen(true);
              }}
              className="w-full min-h-[52px] px-4 rounded-[14px] border border-red-200 dark:border-red-900/60 bg-red-50/75 dark:bg-red-950/30 hover:bg-red-100/70 dark:hover:bg-red-950/50 flex items-center gap-3 text-left transition-colors"
            >
              <span className="w-9 h-9 rounded-[10px] bg-red-600 text-white flex items-center justify-center shrink-0">
                <RotateCcw size={17} />
              </span>
              <div className="min-w-0">
                <div className="text-[14px] font-bold text-red-700 dark:text-red-300">
                  Zerar tudo
                </div>
                <div className="text-[12px] text-red-600/85 dark:text-red-400/85">
                  Limpa todas as contagens e movimentos do dia
                </div>
              </div>
            </motion.button>
          </div>
        </BottomSheet>

        {/* BottomSheet de confirmação para Zerar tudo */}
        <ConfirmSheet
          isOpen={confirmResetOpen}
          onClose={() => setConfirmResetOpen(false)}
          onConfirm={handleResetAll}
          title="Zerar toda a conferência?"
          description="Todos os valores digitados hoje (físico, avarias, SAP, faturado, devolução e movimentos) serão apagados."
          confirmLabel="Zerar tudo"
        />

        <NewProductModal
          isOpen={isNewProductOpen}
          existingCodes={products.map((p) => p.codigo)}
          onClose={() => setIsNewProductOpen(false)}
          onAddProduct={handleAddProduct}
        />

        {/* Top-positioned Toast (nunca colide com o BottomNav) */}
        <AnimatePresence>
          {toast && (
            <motion.div
              role="status"
              initial={{ opacity: 0, y: -18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -14, scale: 0.96 }}
              transition={{ duration: 0.18 }}
              className={`fixed left-1/2 -translate-x-1/2 top-[max(12px,env(safe-area-inset-top))] z-50 w-[min(92vw,460px)] rounded-[14px] border px-3.5 py-3 shadow-[var(--shadow-elevated)] flex items-center gap-2.5 text-[13px] font-semibold ${
                toast.type === 'success'
                  ? 'bg-emerald-950/95 border-emerald-700 text-emerald-50'
                  : toast.type === 'error'
                    ? 'bg-red-950/95 border-red-700 text-red-50'
                    : 'bg-[#0F172A]/95 border-amber-500/70 text-amber-50'
              }`}
            >
              {toast.type === 'success' ? (
                <CheckCircle2 size={18} className="text-emerald-400 shrink-0" />
              ) : toast.type === 'error' ? (
                <XCircle size={18} className="text-red-400 shrink-0" />
              ) : (
                <AlertTriangle size={18} className="text-amber-400 shrink-0" />
              )}
              <span className="flex-1 leading-snug">{toast.message}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
