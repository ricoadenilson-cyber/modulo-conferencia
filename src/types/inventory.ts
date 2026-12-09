export type MovementType = 'entrada' | 'saida' | 'avaria';

export type AppTab = 'conferencia' | 'atualizado' | 'cargas';

export type AutoLoadBase = 'falta_sap' | 'sap' | 'tot' | 'cnt';

export interface FixedProduct {
  codigo: string;
  descricao: string;
  unidade?: string;
  defaultFardosPorPalete: number;
  isCustom?: boolean;
}

export interface ProductCatalogConfig {
  custom: Array<{
    codigo: string;
    descricao: string;
    unidade?: string;
    fardosPorPalete: number;
  }>;
  order: string[];
  removed: string[];
}

export interface Movement {
  id: string;
  tipo: MovementType;
  paletes: number;
  fardos: number;
  timestamp: number;
}

export interface StockEntry {
  paletes: number | null;
  fardos: number | null;
  updatedAt: number | null;
}

export interface ProductItemState {
  codigo: string;
  fardosPorPalete: number | null;
  somarAoSap: boolean;
  estoqueFisico: StockEntry;
  avariasFisico: StockEntry;
  estoqueSap: StockEntry;
  movimentos: Movement[];
  lastModifiedAt: number | null;
}

export interface DailyInventoryStorage {
  date: string;
  items: Record<string, ProductItemState>;
}

export interface MovementDraft {
  tipo: MovementType;
  paletes: string;
  fardos: string;
  editingId: string | null;
}

export interface FleetVehicleAllocation {
  tipo: 'Carreta' | 'TRUK';
  capacidade: number;
  carga: number;
}

export interface FleetPlan {
  carretas: number;
  truks: number;
  capacidadeTotal: number;
  utilizada: number;
  restante: number;
  semVeiculo: number;
  veiculos: FleetVehicleAllocation[];
  carretaCap: number;
  trukCap: number;
}

export interface PalletBreakdown {
  fardos: number;
  fardosPorPalete: number;
  completos: number;
  restantes: number;
  necessarios: number;
  equivalentes: number;
}

export interface ItemTotals {
  fardosPorPalete: number;
  estoqueFisicoInicialFardos: number;
  estoqueSapFardos: number;
  entradasFardos: number;
  saidasFardos: number;
  avariasFisicoFardos: number;
  avariasMovFardos: number;
  avariasFardos: number;
  entradasCount: number;
  saidasCount: number;
  avariasCount: number;
  estoqueFisicoTotalFardos: number;
  fisicoComAvariasFardos: number;
  totalFardos: number;
  saldoComAvarias: number;
  diferencaInicialFardos: number;
  faltaInicialFardos: number;
  diferencaFisicoSap: number;
  faltaSapFardos: number;
  excedenteSapFardos: number;
  faltaPaletes: PalletBreakdown;
  faltaFrota: FleetPlan;
}

export interface LoadLineInput {
  codigo: string;
  fardosPorPalete: number;
  fardos: string;
}

export interface LoadsConfig {
  version: number;
  carretaPaletes: number;
  trukPaletes: number;
  maxCarretas: string;
  maxTruks: string;
  base: AutoLoadBase;
  openSections: Record<string, boolean>;
  lines: LoadLineInput[];
  dif: LoadLineInput;
  cmp: {
    codigo: string;
    fardosPorPalete: number;
    sistema: string;
    conferido: string;
  };
}

export interface LoadHistoryEntry {
  id: string;
  timestamp: number;
  tipo: string;
  texto: string;
}
