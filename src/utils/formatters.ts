import type {
  FleetPlan,
  FleetVehicleAllocation,
  ItemTotals,
  LoadsConfig,
  MovementType,
  PalletBreakdown,
  ProductItemState,
} from '../types/inventory';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getTodayKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());
  return `${year}-${month}-${day}`;
}

export function formatDateBR(dateOrTs: Date | number = new Date()): string {
  const d = typeof dateOrTs === 'number' ? new Date(dateOrTs) : dateOrTs;
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export function formatTimeBR(timestamp: number): string {
  const d = new Date(timestamp);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function formatDateTimeBR(timestamp: number): string {
  return `${formatDateBR(timestamp)} ${formatTimeBR(timestamp)}`;
}

export function formatNumberBR(value: number): string {
  return value.toLocaleString('pt-BR');
}

export function formatDecimalBR(value: number, digits = 2): string {
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function calcBales(
  paletes: number | null | undefined,
  fardos: number | null | undefined,
  fardosPorPalete: number | null | undefined,
): number {
  const p = paletes ?? 0;
  const f = fardos ?? 0;
  const fpp = fardosPorPalete ?? 0;
  return p * fpp + f;
}

export function calcPalletBreakdown(
  fardosInput: number,
  fardosPorPaleteInput: number,
): PalletBreakdown {
  const fardos = Math.max(0, Math.round(fardosInput));
  const fardosPorPalete = Math.max(1, Math.round(fardosPorPaleteInput || 1));
  const completos = Math.floor(fardos / fardosPorPalete);
  const restantes = fardos % fardosPorPalete;
  const necessarios = completos + (restantes > 0 ? 1 : 0);
  const equivalentes = fardos / fardosPorPalete;

  return {
    fardos,
    fardosPorPalete,
    completos,
    restantes,
    necessarios,
    equivalentes,
  };
}

export function calculateFleetPlan(
  paletesNecessarios: number,
  carretaCapInput: number,
  trukCapInput: number,
  maxCarretasInput?: string | number | null,
  maxTruksInput?: string | number | null,
): FleetPlan {
  const P = Math.max(0, Math.round(paletesNecessarios));
  const C = Math.max(1, Math.round(carretaCapInput || 26));
  const T = Math.max(1, Math.round(trukCapInput || 14));

  const parseLimit = (v: string | number | null | undefined): number => {
    if (v === '' || v === null || v === undefined) return Number.POSITIVE_INFINITY;
    const num = typeof v === 'number' ? v : Number.parseInt(String(v), 10);
    if (Number.isNaN(num) || num < 0) return Number.POSITIVE_INFINITY;
    return Math.floor(num);
  };

  const mC = parseLimit(maxCarretasInput);
  const mT = parseLimit(maxTruksInput);

  if (P === 0) {
    return {
      carretas: 0,
      truks: 0,
      capacidadeTotal: 0,
      utilizada: 0,
      restante: 0,
      semVeiculo: 0,
      veiculos: [],
      carretaCap: C,
      trukCap: T,
    };
  }

  let best: { a: number; b: number; cap: number; key: [number, number, number, number] } | null =
    null;
  const maxA = Math.min(mC, Math.ceil(P / C));

  for (let a = 0; a <= maxA; a++) {
    const rem = Math.max(0, P - a * C);
    const b = Math.min(mT, Math.ceil(rem / T));
    const cap = a * C + b * T;
    const key: [number, number, number, number] = [
      Math.max(0, P - cap),
      a + b,
      Math.abs(a - Math.floor(P / C)),
      Math.max(0, cap - P),
    ];

    let isBetter = !best;
    if (best) {
      for (let j = 0; j < 4; j++) {
        if (key[j] !== best.key[j]) {
          isBetter = key[j] < best.key[j];
          break;
        }
      }
    }

    if (isBetter) {
      best = { a, b, cap, key };
    }
  }

  const chosen = best ?? { a: 0, b: 0, cap: 0 };
  const veiculos: FleetVehicleAllocation[] = [];
  let left = P;

  for (let i = 0; i < chosen.a; i++) {
    const load = Math.min(C, left);
    veiculos.push({ tipo: 'Carreta', capacidade: C, carga: load });
    left -= load;
  }

  for (let i = 0; i < chosen.b; i++) {
    const load = Math.min(T, left);
    veiculos.push({ tipo: 'TRUK', capacidade: T, carga: load });
    left -= load;
  }

  const utilizada = P - left;
  return {
    carretas: chosen.a,
    truks: chosen.b,
    capacidadeTotal: chosen.cap,
    utilizada,
    restante: Math.max(0, chosen.cap - utilizada),
    semVeiculo: Math.max(0, left),
    veiculos,
    carretaCap: C,
    trukCap: T,
  };
}

export function computeItemTotals(
  state: ProductItemState,
  fleetCfg?: Pick<LoadsConfig, 'carretaPaletes' | 'trukPaletes' | 'maxCarretas' | 'maxTruks'>,
): ItemTotals {
  const fpp = state.fardosPorPalete ?? 0;
  const estoqueFisicoInicialFardos = calcBales(
    state.estoqueFisico.paletes,
    state.estoqueFisico.fardos,
    fpp,
  );
  const avariasFisicoFardos = calcBales(
    state.avariasFisico?.paletes,
    state.avariasFisico?.fardos,
    fpp,
  );
  const estoqueSapFardos = calcBales(
    state.estoqueSap.paletes,
    state.estoqueSap.fardos,
    fpp,
  );

  let entradasFardos = 0;
  let saidasFardos = 0;
  let avariasMovFardos = 0;
  let entradasCount = 0;
  let saidasCount = 0;
  let avariasCount = 0;

  for (const mov of state.movimentos) {
    const qty = calcBales(mov.paletes, mov.fardos, fpp);
    if (mov.tipo === 'entrada') {
      entradasFardos += qty;
      entradasCount += 1;
    } else if (mov.tipo === 'saida') {
      saidasFardos += qty;
      saidasCount += 1;
    } else {
      avariasMovFardos += qty;
      avariasCount += 1;
    }
  }

  const avariasFardos = avariasFisicoFardos + avariasMovFardos;

  // Contagem inicial + entradas - saídas - avarias (físico + lançamentos) representam o estoque físico real no depósito
  const estoqueFisicoTotalFardos =
    estoqueFisicoInicialFardos + entradasFardos - saidasFardos - avariasFardos;
  const fisicoComAvariasFardos =
    estoqueFisicoInicialFardos + entradasFardos - saidasFardos;

  // Estoque SAP só é somado ao estoque físico + movimentações se o usuário apontar que SIM
  const totalFardos = state.somarAoSap
    ? estoqueSapFardos + estoqueFisicoTotalFardos
    : estoqueFisicoTotalFardos;

  const saldoComAvarias = state.somarAoSap
    ? estoqueSapFardos + fisicoComAvariasFardos
    : fisicoComAvariasFardos;

  const sapEfetivoFardos =
    estoqueSapFardos > 0 ? Math.max(0, estoqueSapFardos - avariasFardos) : 0;

  const diferencaFisicoSap =
    estoqueSapFardos > 0
      ? fisicoComAvariasFardos - sapEfetivoFardos
      : estoqueFisicoTotalFardos;

  // Todas as avarias diminuem também a quantidade de fardos faltantes para completar o Estoque SAP
  const faltaSapFardos =
    !state.somarAoSap && estoqueSapFardos > 0 && sapEfetivoFardos > fisicoComAvariasFardos
      ? sapEfetivoFardos - fisicoComAvariasFardos
      : 0;

  const excedenteSapFardos =
    !state.somarAoSap && estoqueSapFardos > 0 && fisicoComAvariasFardos > sapEfetivoFardos
      ? fisicoComAvariasFardos - sapEfetivoFardos
      : 0;

  const faltaPaletes = calcPalletBreakdown(faltaSapFardos, fpp || 1);
  const faltaFrota = calculateFleetPlan(
    faltaPaletes.necessarios,
    fleetCfg?.carretaPaletes ?? 26,
    fleetCfg?.trukPaletes ?? 14,
    fleetCfg?.maxCarretas,
    fleetCfg?.maxTruks,
  );

  return {
    fardosPorPalete: fpp,
    estoqueFisicoInicialFardos,
    estoqueSapFardos,
    entradasFardos,
    saidasFardos,
    avariasFisicoFardos,
    avariasMovFardos,
    avariasFardos,
    entradasCount,
    saidasCount,
    avariasCount,
    estoqueFisicoTotalFardos,
    fisicoComAvariasFardos,
    totalFardos,
    saldoComAvarias,
    diferencaFisicoSap,
    faltaSapFardos,
    excedenteSapFardos,
    faltaPaletes,
    faltaFrota,
  };
}

export function getMovementLabel(tipo: MovementType): string {
  if (tipo === 'entrada') return 'Entrada';
  if (tipo === 'saida') return 'Saída';
  return 'Avaria';
}

export function sanitizeIntegerInput(raw: string): string {
  return raw.replace(/\D/g, '');
}

export function parseOptionalInt(raw: string): number | null {
  const cleaned = sanitizeIntegerInput(raw);
  if (cleaned === '') return null;
  const num = Number.parseInt(cleaned, 10);
  return Number.isNaN(num) ? null : Math.max(0, num);
}
