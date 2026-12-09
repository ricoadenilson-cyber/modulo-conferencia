import { useEffect, useMemo, useRef, useState } from 'react';
import { AtualizadoTab } from './components/AtualizadoTab';
import { Header } from './components/Header';
import { LoadsTab } from './components/LoadsTab';
import { NewProductModal } from './components/NewProductModal';
import { ProductCard } from './components/ProductCard';
import { Toolbar } from './components/Toolbar';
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
import { computeItemTotals, getTodayKey, parseOptionalInt } from './utils/formatters';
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
  const [isOrganizing, setIsOrganizing] = useState<boolean>(false);
  const [isNewProductOpen, setIsNewProductOpen] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 3500);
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

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.codigo.toLowerCase().includes(q) || p.descricao.toLowerCase().includes(q),
    );
  }, [products, searchQuery]);

  const hasPendingDrafts = (): boolean => {
    for (const product of products) {
      const d = drafts[product.codigo];
      if (!d) continue;
      const pal = parseOptionalInt(d.paletes) ?? 0;
      const fd = parseOptionalInt(d.fardos) ?? 0;
      if (pal > 0 || fd > 0) {
        showToast(
          `⚠ ${product.codigo} tem valor digitado sem lançar. Toque em Lançar ou limpe o campo.`,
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
      return {
        ...prev,
        [codigo]: {
          ...current,
          movimentos: [
            ...current.movimentos,
            {
              id: generateId(),
              tipo,
              paletes,
              fardos,
              timestamp: now,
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
      return {
        ...prev,
        [codigo]: {
          ...current,
          movimentos: current.movimentos.map((m) =>
            m.id === movementId ? { ...m, tipo, paletes, fardos, timestamp: now } : m,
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
      return {
        ...prev,
        [codigo]: {
          ...current,
          movimentos: current.movimentos.filter((m) => m.id !== movementId),
          lastModifiedAt: now,
        },
      };
    });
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
    window.setTimeout(() => {
      document.getElementById(`card-${codigo}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 60);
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
    setLoadsConfig((prev) => ({
      ...prev,
      lines: DEFAULT_LOADS_CONFIG.lines,
      dif: DEFAULT_LOADS_CONFIG.dif,
      cmp: DEFAULT_LOADS_CONFIG.cmp,
    }));
  };

  const handleCopy = async (): Promise<boolean> => {
    if (hasPendingDrafts()) return false;
    const summary = buildCopySummary(products, items, loadsConfig);
    return copyTextToClipboard(summary);
  };

  const handleDownload = async (): Promise<boolean> => {
    if (hasPendingDrafts()) return false;
    await exportToExcel(products, items, loadsConfig);
    return true;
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
    <div className="min-h-dvh bg-[#F1F5F9] dark:bg-[#0B1120] text-slate-900 dark:text-slate-50 pb-[max(28px,env(safe-area-inset-bottom))]">
      <Header
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab);
          window.scrollTo({ top: 0 });
        }}
        totalFardos={grandTotals.totalFardos}
        entradasFardos={grandTotals.entradasFardos}
        saidasFardos={grandTotals.saidasFardos}
        avariasFardos={grandTotals.avariasFardos}
      />

      <main className="max-w-[520px] mx-auto px-2.5 sm:px-3 pt-3 space-y-3">
        {activeTab === 'conferencia' ? (
          <>
            <Toolbar
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onCopy={handleCopy}
              onDownload={handleDownload}
              onResetAll={handleResetAll}
              onOpenNewProduct={() => setIsNewProductOpen(true)}
              isOrganizing={isOrganizing}
              onToggleOrganize={() => setIsOrganizing((v) => !v)}
            />

            {filteredProducts.length === 0 ? (
              <div className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-2xl py-10 px-4 text-center text-[14px] font-medium text-slate-500 dark:text-slate-400 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
                Nenhum item encontrado
              </div>
            ) : (
              <div className="space-y-3">
                {filteredProducts.map((product, index) => {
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
                      isLast={index === filteredProducts.length - 1}
                      onMoveUp={(code) => handleMoveProduct(code, -1)}
                      onMoveDown={(code) => handleMoveProduct(code, 1)}
                      onRemoveProduct={handleRemoveProduct}
                      onUpdateFardosPorPalete={handleUpdateFardosPorPalete}
                      onUpdateEstoqueFisico={handleUpdateEstoqueFisico}
                      onUpdateAvariasFisico={handleUpdateAvariasFisico}
                      onUpdateEstoqueSap={handleUpdateEstoqueSap}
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
              setActiveTab('conferencia');
              window.setTimeout(() => {
                document.getElementById(`card-${codigo}`)?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'center',
                });
              }, 80);
            }}
          />
        ) : (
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
        )}
      </main>

      <NewProductModal
        isOpen={isNewProductOpen}
        existingCodes={products.map((p) => p.codigo)}
        onClose={() => setIsNewProductOpen(false)}
        onAddProduct={handleAddProduct}
      />

      {toastMessage && (
        <div
          role="status"
          className="fixed left-1/2 -translate-x-1/2 bottom-[max(20px,env(safe-area-inset-bottom))] z-50 bg-[#0F172A] border border-slate-700 text-white text-[13px] font-medium px-4 py-2.5 rounded-xl shadow-2xl max-w-[90%] text-center"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
