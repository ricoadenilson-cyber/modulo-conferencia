import { BASE_PRODUCTS } from '../data/products';
import type {
  DailyInventoryStorage,
  FixedProduct,
  LoadHistoryEntry,
  LoadsConfig,
  ProductCatalogConfig,
  ProductItemState,
} from '../types/inventory';
import { getTodayKey } from './formatters';

const DAILY_STORAGE_KEY = 'modulo_conferencia_dados_v3';
const CATALOG_CONFIG_KEY = 'modulo_conferencia_catalog_v1';
const LOADS_CONFIG_KEY = 'modulo_conferencia_cargas_v2';
const LOAD_HISTORY_KEY = 'modulo_conferencia_hist_v1';
const PHOTO_KEY_PREFIX = 'foto_';

export const DEFAULT_LOADS_CONFIG: LoadsConfig = {
  version: 2,
  carretaPaletes: 26,
  trukPaletes: 14,
  maxCarretas: '',
  maxTruks: '',
  base: 'falta_sap',
  openSections: {},
  lines: [{ codigo: '', fardosPorPalete: 108, fardos: '' }],
  dif: { codigo: '', fardosPorPalete: 108, fardos: '' },
  cmp: { codigo: '', fardosPorPalete: 108, sistema: '', conferido: '' },
};

export function loadCatalogConfig(): ProductCatalogConfig {
  try {
    const raw = localStorage.getItem(CATALOG_CONFIG_KEY);
    if (!raw) return { custom: [], order: [], removed: [] };
    const parsed = JSON.parse(raw) as Partial<ProductCatalogConfig>;
    return {
      custom: Array.isArray(parsed.custom) ? parsed.custom : [],
      order: Array.isArray(parsed.order) ? parsed.order : [],
      removed: Array.isArray(parsed.removed) ? parsed.removed : [],
    };
  } catch {
    return { custom: [], order: [], removed: [] };
  }
}

export function saveCatalogConfig(config: ProductCatalogConfig): void {
  try {
    localStorage.setItem(CATALOG_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export function buildProductsList(config: ProductCatalogConfig): FixedProduct[] {
  const customMap = new Set(config.custom.map((c) => c.codigo));
  const customItems: FixedProduct[] = config.custom.map((c) => ({
    codigo: c.codigo,
    descricao: c.descricao,
    unidade: c.unidade ?? '',
    defaultFardosPorPalete: c.fardosPorPalete,
    isCustom: true,
  }));

  const combined = BASE_PRODUCTS.filter((b) => !customMap.has(b.codigo))
    .concat(customItems)
    .filter((item) => !config.removed.includes(item.codigo));

  const orderIndex = (codigo: string) => {
    const idx = config.order.indexOf(codigo);
    return idx < 0 ? 1_000_000 : idx;
  };

  return combined
    .map((item, idx) => ({ item, idx }))
    .sort((a, b) => orderIndex(a.item.codigo) - orderIndex(b.item.codigo) || a.idx - b.idx)
    .map((entry) => entry.item);
}

export function createEmptyItemState(product: FixedProduct): ProductItemState {
  return {
    codigo: product.codigo,
    fardosPorPalete: product.defaultFardosPorPalete,
    somarAoSap: false,
    estoqueFisico: {
      paletes: null,
      fardos: null,
      updatedAt: null,
    },
    avariasFisico: {
      paletes: null,
      fardos: null,
      updatedAt: null,
    },
    estoqueSap: {
      paletes: null,
      fardos: null,
      updatedAt: null,
    },
    faturado: {
      paletes: null,
      fardos: null,
      updatedAt: null,
    },
    devolucao: {
      paletes: null,
      fardos: null,
      updatedAt: null,
    },
    movimentos: [],
    lastModifiedAt: null,
  };
}

export function createEmptyItemsState(products: FixedProduct[]): Record<string, ProductItemState> {
  const items: Record<string, ProductItemState> = {};
  for (const product of products) {
    items[product.codigo] = createEmptyItemState(product);
  }
  return items;
}

export function loadDailyState(products: FixedProduct[]): Record<string, ProductItemState> {
  const today = getTodayKey();
  const empty = createEmptyItemsState(products);

  try {
    const raw = localStorage.getItem(DAILY_STORAGE_KEY);
    if (!raw) {
      saveDailyState(empty);
      return empty;
    }

    const parsed = JSON.parse(raw) as Partial<DailyInventoryStorage>;
    if (!parsed || parsed.date !== today || !parsed.items) {
      saveDailyState(empty);
      return empty;
    }

    const hydrated: Record<string, ProductItemState> = {};
    for (const product of products) {
      const saved = parsed.items[product.codigo];
      if (!saved) {
        hydrated[product.codigo] = empty[product.codigo];
        continue;
      }

      hydrated[product.codigo] = {
        codigo: product.codigo,
        fardosPorPalete:
          typeof saved.fardosPorPalete === 'number' && saved.fardosPorPalete >= 0
            ? saved.fardosPorPalete
            : product.defaultFardosPorPalete,
        somarAoSap: Boolean(saved.somarAoSap),
        estoqueFisico: {
          paletes:
            typeof saved.estoqueFisico?.paletes === 'number' && saved.estoqueFisico.paletes >= 0
              ? saved.estoqueFisico.paletes
              : null,
          fardos:
            typeof saved.estoqueFisico?.fardos === 'number' && saved.estoqueFisico.fardos >= 0
              ? saved.estoqueFisico.fardos
              : null,
          updatedAt:
            typeof saved.estoqueFisico?.updatedAt === 'number'
              ? saved.estoqueFisico.updatedAt
              : null,
        },
        avariasFisico: {
          paletes:
            typeof saved.avariasFisico?.paletes === 'number' && saved.avariasFisico.paletes >= 0
              ? saved.avariasFisico.paletes
              : null,
          fardos:
            typeof saved.avariasFisico?.fardos === 'number' && saved.avariasFisico.fardos >= 0
              ? saved.avariasFisico.fardos
              : null,
          updatedAt:
            typeof saved.avariasFisico?.updatedAt === 'number'
              ? saved.avariasFisico.updatedAt
              : null,
        },
        estoqueSap: {
          paletes:
            typeof saved.estoqueSap?.paletes === 'number' && saved.estoqueSap.paletes >= 0
              ? saved.estoqueSap.paletes
              : null,
          fardos:
            typeof saved.estoqueSap?.fardos === 'number' && saved.estoqueSap.fardos >= 0
              ? saved.estoqueSap.fardos
              : null,
          updatedAt:
            typeof saved.estoqueSap?.updatedAt === 'number' ? saved.estoqueSap.updatedAt : null,
        },
        faturado: (() => {
          const legacySaved = saved as Partial<ProductItemState> & {
            faturadoFardos?: number | null;
          };
          if (legacySaved.faturado && typeof legacySaved.faturado === 'object') {
            return {
              paletes:
                typeof legacySaved.faturado.paletes === 'number' &&
                legacySaved.faturado.paletes >= 0
                  ? legacySaved.faturado.paletes
                  : null,
              fardos:
                typeof legacySaved.faturado.fardos === 'number' &&
                legacySaved.faturado.fardos >= 0
                  ? legacySaved.faturado.fardos
                  : null,
              updatedAt:
                typeof legacySaved.faturado.updatedAt === 'number'
                  ? legacySaved.faturado.updatedAt
                  : null,
            };
          }
          if (typeof legacySaved.faturadoFardos === 'number' && legacySaved.faturadoFardos >= 0) {
            return {
              paletes: null,
              fardos: legacySaved.faturadoFardos,
              updatedAt:
                typeof legacySaved.lastModifiedAt === 'number'
                  ? legacySaved.lastModifiedAt
                  : null,
            };
          }
          return { paletes: null, fardos: null, updatedAt: null };
        })(),
        devolucao: (() => {
          const legacySaved = saved as Partial<ProductItemState> & {
            devolucaoFardos?: number | null;
          };
          if (legacySaved.devolucao && typeof legacySaved.devolucao === 'object') {
            return {
              paletes:
                typeof legacySaved.devolucao.paletes === 'number' &&
                legacySaved.devolucao.paletes >= 0
                  ? legacySaved.devolucao.paletes
                  : null,
              fardos:
                typeof legacySaved.devolucao.fardos === 'number' &&
                legacySaved.devolucao.fardos >= 0
                  ? legacySaved.devolucao.fardos
                  : null,
              updatedAt:
                typeof legacySaved.devolucao.updatedAt === 'number'
                  ? legacySaved.devolucao.updatedAt
                  : null,
            };
          }
          if (
            typeof legacySaved.devolucaoFardos === 'number' &&
            legacySaved.devolucaoFardos >= 0
          ) {
            return {
              paletes: null,
              fardos: legacySaved.devolucaoFardos,
              updatedAt:
                typeof legacySaved.lastModifiedAt === 'number'
                  ? legacySaved.lastModifiedAt
                  : null,
            };
          }
          return { paletes: null, fardos: null, updatedAt: null };
        })(),
        movimentos: Array.isArray(saved.movimentos)
          ? saved.movimentos.filter(
              (m) =>
                m &&
                typeof m.id === 'string' &&
                (m.tipo === 'entrada' || m.tipo === 'saida' || m.tipo === 'avaria') &&
                typeof m.paletes === 'number' &&
                typeof m.fardos === 'number' &&
                typeof m.timestamp === 'number',
            )
          : [],
        lastModifiedAt:
          typeof saved.lastModifiedAt === 'number' ? saved.lastModifiedAt : null,
      };
    }

    return hydrated;
  } catch {
    saveDailyState(empty);
    return empty;
  }
}

export function saveDailyState(items: Record<string, ProductItemState>): void {
  try {
    const payload: DailyInventoryStorage = {
      date: getTodayKey(),
      items,
    };
    localStorage.setItem(DAILY_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLoadsConfig(): LoadsConfig {
  try {
    const raw = localStorage.getItem(LOADS_CONFIG_KEY);
    if (!raw) return DEFAULT_LOADS_CONFIG;
    const parsed = JSON.parse(raw) as Partial<LoadsConfig>;
    return {
      ...DEFAULT_LOADS_CONFIG,
      ...parsed,
      version: 2,
      carretaPaletes:
        typeof parsed.carretaPaletes === 'number' && parsed.carretaPaletes > 0
          ? parsed.carretaPaletes
          : 26,
      trukPaletes:
        typeof parsed.trukPaletes === 'number' && parsed.trukPaletes > 0
          ? parsed.trukPaletes
          : 14,
      lines:
        Array.isArray(parsed.lines) && parsed.lines.length > 0
          ? parsed.lines
          : DEFAULT_LOADS_CONFIG.lines,
      dif: parsed.dif ?? DEFAULT_LOADS_CONFIG.dif,
      cmp: parsed.cmp ?? DEFAULT_LOADS_CONFIG.cmp,
      openSections: parsed.openSections ?? {},
    };
  } catch {
    return DEFAULT_LOADS_CONFIG;
  }
}

export function saveLoadsConfig(config: LoadsConfig): void {
  try {
    localStorage.setItem(LOADS_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadHistory(): LoadHistoryEntry[] {
  try {
    const raw = localStorage.getItem(LOAD_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHistory(entries: LoadHistoryEntry[]): void {
  try {
    localStorage.setItem(LOAD_HISTORY_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadAllPhotos(products: FixedProduct[]): Record<string, string> {
  const photos: Record<string, string> = {};
  for (const product of products) {
    try {
      const stored = localStorage.getItem(`${PHOTO_KEY_PREFIX}${product.codigo}`);
      if (stored) {
        photos[product.codigo] = stored;
      }
    } catch {
      // Ignore storage access errors
    }
  }
  return photos;
}

export function saveProductPhoto(codigo: string, dataUrl: string): void {
  try {
    localStorage.setItem(`${PHOTO_KEY_PREFIX}${codigo}`, dataUrl);
  } catch {
    // Ignore storage quota errors
  }
}

export function removeProductPhoto(codigo: string): void {
  try {
    localStorage.removeItem(`${PHOTO_KEY_PREFIX}${codigo}`);
  } catch {
    // Ignore storage access errors
  }
}

export function resizeImageToJpeg(file: File, maxSize = 600, quality = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        const { naturalWidth, naturalHeight } = img;
        if (!naturalWidth || !naturalHeight) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Dimensões inválidas da imagem.'));
          return;
        }

        const longestSide = Math.max(naturalWidth, naturalHeight);
        const scale = longestSide > maxSize ? maxSize / longestSide : 1;
        const targetWidth = Math.max(1, Math.round(naturalWidth * scale));
        const targetHeight = Math.max(1, Math.round(naturalHeight * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Contexto canvas indisponível.'));
          return;
        }

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetWidth, targetHeight);
        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        URL.revokeObjectURL(objectUrl);
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Falha ao carregar imagem.'));
    };

    img.src = objectUrl;
  });
}
