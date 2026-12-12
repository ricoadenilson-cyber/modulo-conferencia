import type {
  FleetLeftoverItem,
  FleetPlan,
  FleetVehicleAllocation,
  ItemTotals,
  LoadsConfig,
  Movement,
  MovementType,
  PalletBreakdown,
  ProductItemState,
  StockEntry,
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

export function formatDiffSigned(value: number): string {
  if (value < 0) return `−${formatNumberBR(Math.abs(value))}`;
  if (value > 0) return `+${formatNumberBR(value)}`;
  return '0';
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

export interface FleetLineInput {
  nome?: string;
  fardos: number;
  fardosPorPalete: number;
}

interface WholeSegment {
  fpp: number;
  count: number;
}

interface LooseItem {
  nome?: string;
  fardos: number;
  fpp: number;
}

interface CoreSolveResult {
  exact: boolean;
  a: number;
  b: number;
  E_pal: number;
  sobraWhole: number;
  putAllLooseOnCarretas: boolean;
  putLooseOnLastTruk: boolean;
}

function solveCoreFleet(
  P_int: number,
  looseItems: LooseItem[],
  trukCap: number,
  mC: number,
  mT: number,
): CoreSolveResult {
  const C_MIN = 26;
  const C_MAX = 27;
  const looseCount = looseItems.length;

  // 1) Tentar fechamento exato (sobra zero)
  const maxA = Math.min(mC, Math.floor(P_int / C_MIN));
  for (let a = maxA; a >= 0; a--) {
    const bMin = Math.max(0, Math.ceil((P_int + looseCount - a * C_MAX) / trukCap));
    const bMax = Math.min(mT, Math.floor((P_int - a * C_MIN) / trukCap));
    if (bMin <= bMax) {
      const b = bMin;
      const E_pal = P_int - (a * C_MIN + b * trukCap);
      return {
        exact: true,
        a,
        b,
        E_pal,
        sobraWhole: 0,
        putAllLooseOnCarretas: looseCount > 0,
        putLooseOnLastTruk: false,
      };
    }
  }

  // 2) Sem fechamento exato: carretas = floor(P / 26), depois TRUKs = floor(resto / 14)
  const a = Math.min(mC, Math.floor(P_int / C_MIN));
  const remAfterC = P_int - a * C_MIN;
  const b = Math.min(mT, Math.floor(remAfterC / trukCap));
  const sobraWhole = remAfterC - b * trukCap;

  // Exceção rara: sem carreta, com TRUK, sobra menor que 1 palete (só fardos soltos)
  let putLooseOnLastTruk = false;
  if (a === 0 && b > 0 && sobraWhole === 0 && looseCount > 0) {
    const equivLoose = looseItems.reduce((acc, item) => acc + item.fardos / item.fpp, 0);
    if (looseCount === 1 || equivLoose < 1) {
      putLooseOnLastTruk = true;
    }
  }

  return {
    exact: false,
    a,
    b,
    E_pal: 0,
    sobraWhole,
    putAllLooseOnCarretas: false,
    putLooseOnLastTruk,
  };
}

export function calculateFleetPlanForLines(
  lines: FleetLineInput[],
  _carretaCapInput = 26,
  trukCapInput = 14,
  maxCarretasInput?: string | number | null,
  maxTruksInput?: string | number | null,
): FleetPlan {
  const C_MIN = 26;
  const C_MAX = 27;
  const T = Math.max(1, Math.round(trukCapInput || 14));

  const parseLimit = (v: string | number | null | undefined): number => {
    if (v === '' || v === null || v === undefined) return Number.POSITIVE_INFINITY;
    const num = typeof v === 'number' ? v : Number.parseInt(String(v), 10);
    if (Number.isNaN(num) || num < 0) return Number.POSITIVE_INFINITY;
    return Math.floor(num);
  };

  const mC = parseLimit(maxCarretasInput);
  const mT = parseLimit(maxTruksInput);

  const wholeSegments: WholeSegment[] = [];
  const looseItems: LooseItem[] = [];
  let P_int = 0;
  let totalFardos = 0;

  for (const line of lines) {
    const fardos = Math.max(0, Math.round(line.fardos || 0));
    if (fardos === 0) continue;
    const fpp = Math.max(1, Math.round(line.fardosPorPalete || 1));
    const completos = Math.floor(fardos / fpp);
    const restantes = fardos % fpp;

    if (completos > 0) {
      wholeSegments.push({ fpp, count: completos });
      P_int += completos;
    }
    if (restantes > 0) {
      looseItems.push({ nome: line.nome, fardos: restantes, fpp });
    }
    totalFardos += fardos;
  }

  if (totalFardos === 0) {
    return {
      carretas: 0,
      truks: 0,
      capacidadeTotal: 0,
      utilizada: 0,
      utilizadaFardos: 0,
      sobraPaletes: 0,
      sobraFardosSoltos: 0,
      sobraTotalFardos: 0,
      restante: 0,
      semVeiculo: 0,
      semVeiculoFardos: 0,
      veiculos: [],
      carretaCap: C_MIN,
      trukCap: T,
    };
  }

  // Cursor para consumir exatamente os fardos dos paletes inteiros alocados
  let segIdx = 0;
  let segUsed = 0;
  const consumeWholeFardos = (palCount: number): number => {
    let rem = palCount;
    let sumFd = 0;
    while (rem > 0 && segIdx < wholeSegments.length) {
      const seg = wholeSegments[segIdx];
      const avail = seg.count - segUsed;
      const take = Math.min(rem, avail);
      sumFd += take * seg.fpp;
      rem -= take;
      segUsed += take;
      if (segUsed >= seg.count) {
        segIdx += 1;
        segUsed = 0;
      }
    }
    return sumFd;
  };

  const res = solveCoreFleet(P_int, looseItems, T, mC, mT);

  const veiculos: FleetVehicleAllocation[] = [];
  let utilizada = 0;
  let utilizadaFardos = 0;
  let capacidadeTotal = 0;

  // Carretas: primeiras E_pal levam 27; restantes levam 26; últimas looseItems.length recebem frações em fardos
  for (let i = 0; i < res.a; i++) {
    const isMax = i < res.E_pal;
    const carga = isMax ? C_MAX : C_MIN;
    const capacidade = carga;
    const wholeFd = consumeWholeFardos(carga);

    let fardosSoltos = 0;
    let looseLabel: string | undefined;
    if (res.putAllLooseOnCarretas && i >= res.a - looseItems.length) {
      const loose = looseItems[i - (res.a - looseItems.length)];
      fardosSoltos = loose.fardos;
      if (loose.nome) {
        looseLabel = `${formatNumberBR(loose.fardos)} fd (${loose.nome})`;
      }
    }

    const vTotalFd = wholeFd + fardosSoltos;
    veiculos.push({
      tipo: 'Carreta',
      capacidade,
      carga,
      fardosSoltos,
      totalFardos: vTotalFd,
      looseLabel,
    });
    utilizada += carga;
    utilizadaFardos += vTotalFd;
    capacidadeTotal += capacidade;
  }

  // TRUKs: sempre T (14) paletes
  for (let j = 0; j < res.b; j++) {
    const carga = T;
    const wholeFd = consumeWholeFardos(carga);

    let fardosSoltos = 0;
    let looseLabel: string | undefined;
    if (res.putLooseOnLastTruk && j === res.b - 1) {
      fardosSoltos = looseItems.reduce((acc, item) => acc + item.fardos, 0);
      const named = looseItems.filter((x) => x.nome);
      if (named.length > 0) {
        looseLabel = named
          .map((x) => `${formatNumberBR(x.fardos)} fd (${x.nome})`)
          .join(' + ');
      }
    }

    const vTotalFd = wholeFd + fardosSoltos;
    veiculos.push({
      tipo: 'TRUK',
      capacidade: T,
      carga,
      fardosSoltos,
      totalFardos: vTotalFd,
      looseLabel,
    });
    utilizada += carga;
    utilizadaFardos += vTotalFd;
    capacidadeTotal += T;
  }

  const remainingLoose: LooseItem[] =
    res.putAllLooseOnCarretas || res.putLooseOnLastTruk ? [] : looseItems;

  // 3) Separar o que não coube por limite máximo (semVeiculo) da sobra natural
  let semVeiculo = 0;
  let semVeiculoFardos = 0;
  let sobraPaletes = res.sobraWhole;
  let sobraLooseItems: LooseItem[] = remainingLoose;

  if (mC < Number.POSITIVE_INFINITY || mT < Number.POSITIVE_INFINITY) {
    const extra = solveCoreFleet(
      res.sobraWhole,
      remainingLoose,
      T,
      Number.POSITIVE_INFINITY,
      Number.POSITIVE_INFINITY,
    );
    const extraLoadedWhole = extra.a * C_MIN + extra.E_pal + extra.b * T;
    const extraLoadedLoose =
      extra.putAllLooseOnCarretas || extra.putLooseOnLastTruk
        ? remainingLoose.reduce((acc, x) => acc + x.fardos, 0)
        : 0;

    if (extraLoadedWhole > 0 || extraLoadedLoose > 0) {
      semVeiculo = extraLoadedWhole;
      semVeiculoFardos = consumeWholeFardos(extraLoadedWhole) + extraLoadedLoose;
      sobraPaletes = extra.sobraWhole;
      sobraLooseItems =
        extra.putAllLooseOnCarretas || extra.putLooseOnLastTruk ? [] : remainingLoose;
    }
  }

  const sobraWholeFardos = consumeWholeFardos(sobraPaletes);
  const sobraFardosSoltos = sobraLooseItems.reduce((acc, x) => acc + x.fardos, 0);
  const sobraTotalFardos = sobraWholeFardos + sobraFardosSoltos;

  const sobraPorProduto: FleetLeftoverItem[] = [];
  if (sobraLooseItems.some((x) => x.nome)) {
    for (const item of sobraLooseItems) {
      sobraPorProduto.push({
        nome: item.nome,
        paletes: 0,
        fardosSoltos: item.fardos,
        totalFardos: item.fardos,
      });
    }
  }

  return {
    carretas: res.a,
    truks: res.b,
    capacidadeTotal,
    utilizada,
    utilizadaFardos,
    sobraPaletes,
    sobraFardosSoltos,
    sobraTotalFardos,
    sobraPorProduto: sobraPorProduto.length > 0 ? sobraPorProduto : undefined,
    restante: 0,
    semVeiculo,
    semVeiculoFardos,
    veiculos,
    carretaCap: C_MIN,
    trukCap: T,
  };
}

export function calculateFleetPlan(
  paletesInteirosOuFardos: number,
  carretaCapInput = 26,
  trukCapInput = 14,
  maxCarretasInput?: string | number | null,
  maxTruksInput?: string | number | null,
): FleetPlan {
  return calculateFleetPlanForLines(
    [{ fardos: Math.max(0, Math.round(paletesInteirosOuFardos)), fardosPorPalete: 1 }],
    carretaCapInput,
    trukCapInput,
    maxCarretasInput,
    maxTruksInput,
  );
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
  let unappliedNetFardos = 0;
  let entradasCount = 0;
  let saidasCount = 0;
  let avariasCount = 0;

  for (const mov of state.movimentos) {
    const qty = calcBales(mov.paletes, mov.fardos, fpp);
    if (mov.tipo === 'entrada') {
      entradasFardos += qty;
      entradasCount += 1;
      if (mov.appliedToFisico) {
        const appliedBales = calcBales(
          mov.fisicoDeltaPaletes ?? 0,
          mov.fisicoDeltaFardos ?? 0,
          fpp,
        );
        unappliedNetFardos += qty - appliedBales;
      } else {
        unappliedNetFardos += qty;
      }
    } else if (mov.tipo === 'saida') {
      saidasFardos += qty;
      saidasCount += 1;
      if (mov.appliedToFisico) {
        const appliedBales = calcBales(
          mov.fisicoDeltaPaletes ?? 0,
          mov.fisicoDeltaFardos ?? 0,
          fpp,
        );
        unappliedNetFardos += -qty - appliedBales;
      } else {
        unappliedNetFardos -= qty;
      }
    } else {
      avariasMovFardos += qty;
      avariasCount += 1;
    }
  }

  const avariasFardos = avariasFisicoFardos + avariasMovFardos;

  // A avaria NÃO é entrada e NÃO aumenta o físico contado:
  // Físico contado = Estoque físico (já atualizado pelos lançamentos aplicados) + eventuais lançamentos legados/pendentes
  const estoqueFisicoTotalFardos = estoqueFisicoInicialFardos + unappliedNetFardos;

  const fisicoComAvariasFardos = estoqueFisicoTotalFardos;

  // Estoque SAP só é somado ao físico quando o usuário apontar que SIM
  const totalFardos = state.somarAoSap
    ? estoqueSapFardos + estoqueFisicoTotalFardos
    : estoqueFisicoTotalFardos;

  const saldoComAvarias = totalFardos;

  const faturadoFardos = calcBales(
    state.faturado?.paletes,
    state.faturado?.fardos,
    fpp,
  );
  const devolucaoFardos = calcBales(
    state.devolucao?.paletes,
    state.devolucao?.fardos,
    fpp,
  );

  // Fórmula da planilha de conferência:
  // DIFERENÇA = CONTAGEM + AVARIA − SAP − FATURADO − DEVOLUÇÃO
  const diferencaInicialFardos = estoqueFisicoTotalFardos - estoqueSapFardos;
  const faltaInicialFardos = Math.max(0, -diferencaInicialFardos);

  const diferencaFisicoSap =
    estoqueFisicoTotalFardos +
    avariasFardos -
    estoqueSapFardos -
    faturadoFardos -
    devolucaoFardos;

  const faltaCalculada = Math.max(0, -diferencaFisicoSap);
  const sobraCalculada = Math.max(0, diferencaFisicoSap);

  const faltaSapFardos =
    !state.somarAoSap && estoqueSapFardos > 0 ? faltaCalculada : 0;

  const excedenteSapFardos =
    !state.somarAoSap && estoqueSapFardos > 0 ? sobraCalculada : 0;

  const faltaPaletes = calcPalletBreakdown(faltaSapFardos, fpp || 1);
  const faltaFrota = calculateFleetPlanForLines(
    [{ fardos: faltaSapFardos, fardosPorPalete: fpp || 1 }],
    fleetCfg?.carretaPaletes ?? 26,
    fleetCfg?.trukPaletes ?? 14,
    fleetCfg?.maxCarretas,
    fleetCfg?.maxTruks,
  );

  return {
    fardosPorPalete: fpp,
    estoqueFisicoInicialFardos,
    estoqueSapFardos,
    faturadoFardos,
    devolucaoFardos,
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
    diferencaInicialFardos,
    faltaInicialFardos,
    diferencaFisicoSap,
    faltaSapFardos,
    excedenteSapFardos,
    faltaPaletes,
    faltaFrota,
  };
}

export function applyMovementToStockEntry(
  entry: StockEntry,
  tipo: MovementType,
  paletes: number,
  fardos: number,
  fardosPorPalete: number,
  now: number,
): {
  nextEntry: StockEntry;
  appliedToFisico: boolean;
  deltaPaletes: number;
  deltaFardos: number;
} {
  if (tipo === 'avaria') {
    return {
      nextEntry: entry,
      appliedToFisico: false,
      deltaPaletes: 0,
      deltaFardos: 0,
    };
  }

  const prevPal = entry.paletes;
  const prevFd = entry.fardos;
  let nextPal = prevPal;
  let nextFd = prevFd;

  if (tipo === 'entrada') {
    if (paletes > 0) {
      nextPal = (prevPal ?? 0) + paletes;
    }
    if (fardos > 0) {
      nextFd = (prevFd ?? 0) + fardos;
    }
  } else {
    if (paletes > 0) {
      const subPal = (prevPal ?? 0) - paletes;
      nextPal = subPal > 0 ? subPal : prevPal === null ? null : 0;
    }
    if (fardos > 0) {
      let remainingFd = (prevFd ?? 0) - fardos;
      let curPal = nextPal ?? 0;
      const fpp = Math.max(0, Math.round(fardosPorPalete));
      while (remainingFd < 0 && curPal > 0 && fpp > 0) {
        curPal -= 1;
        remainingFd += fpp;
      }
      if (curPal !== (nextPal ?? 0)) {
        nextPal = curPal;
      }
      if (remainingFd >= 0) {
        nextFd =
          remainingFd === 0 && prevFd === null && curPal === (prevPal ?? 0)
            ? null
            : remainingFd;
      } else {
        nextFd = prevFd === null ? null : 0;
      }
    }
  }

  const deltaPaletes = (nextPal ?? 0) - (prevPal ?? 0);
  const deltaFardos = (nextFd ?? 0) - (prevFd ?? 0);
  const changed = nextPal !== prevPal || nextFd !== prevFd;

  return {
    nextEntry: changed
      ? {
          paletes: nextPal,
          fardos: nextFd,
          updatedAt: now,
        }
      : entry,
    appliedToFisico: true,
    deltaPaletes,
    deltaFardos,
  };
}

export function revertMovementFromStockEntry(
  entry: StockEntry,
  mov: Pick<Movement, 'appliedToFisico' | 'fisicoDeltaPaletes' | 'fisicoDeltaFardos'>,
  fardosPorPalete: number,
  now: number,
): StockEntry {
  if (!mov.appliedToFisico) {
    return entry;
  }

  const dPal = mov.fisicoDeltaPaletes ?? 0;
  const dFd = mov.fisicoDeltaFardos ?? 0;
  if (dPal === 0 && dFd === 0) {
    return entry;
  }

  let nextPal = entry.paletes;
  let nextFd = entry.fardos;

  if (dPal !== 0) {
    nextPal = Math.max(0, (entry.paletes ?? 0) - dPal);
  }
  if (dFd !== 0) {
    let revertedFd = (entry.fardos ?? 0) - dFd;
    const fpp = Math.max(0, Math.round(fardosPorPalete));
    let curPal = nextPal ?? 0;
    while (revertedFd < 0 && curPal > 0 && fpp > 0) {
      curPal -= 1;
      revertedFd += fpp;
    }
    if (curPal !== (nextPal ?? 0)) {
      nextPal = curPal;
    }
    nextFd = Math.max(0, revertedFd);
  }

  return {
    paletes: nextPal,
    fardos: nextFd,
    updatedAt: now,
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

export function validateFleetPlan(
  expectedTotalFardosOrPaletes: number,
  fl: FleetPlan,
  hasMaxLimit = false,
  isFardosInput = false,
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const sumVehicleLoads = fl.veiculos.reduce((acc, v) => acc + v.carga, 0);
  const sumVehicleFardos = fl.veiculos.reduce((acc, v) => acc + v.totalFardos, 0);

  if (sumVehicleLoads !== fl.utilizada) {
    errors.push(
      `Soma das cargas dos veículos (${sumVehicleLoads}) difere de utilizada (${fl.utilizada}).`,
    );
  }
  if (sumVehicleFardos !== fl.utilizadaFardos) {
    errors.push(
      `Soma dos fardos dos veículos (${sumVehicleFardos}) difere de utilizadaFardos (${fl.utilizadaFardos}).`,
    );
  }
  if (isFardosInput) {
    const expected = Math.max(0, Math.round(expectedTotalFardosOrPaletes));
    if (fl.utilizadaFardos + fl.sobraTotalFardos + fl.semVeiculoFardos !== expected) {
      errors.push(
        `Carregado (${fl.utilizadaFardos}) + sobra (${fl.sobraTotalFardos}) + semVeiculo (${fl.semVeiculoFardos}) difere do total (${expected}).`,
      );
    }
  }
  if (!hasMaxLimit && (fl.semVeiculo !== 0 || fl.semVeiculoFardos !== 0)) {
    errors.push(`Há ${fl.semVeiculo} palete(s) sem veículo mesmo sem limite máximo.`);
  }

  return { valid: errors.length === 0, errors };
}

export function formatVehicleAllocations(fl: FleetPlan): string[] {
  let carretaIdx = 0;
  let trukIdx = 0;

  return fl.veiculos.map((v) => {
    if (v.tipo === 'Carreta') {
      carretaIdx += 1;
      return `Carreta ${carretaIdx}: ${formatNumberBR(v.carga)}/${formatNumberBR(v.capacidade)}`;
    }
    trukIdx += 1;
    return `TRUK ${trukIdx}: ${formatNumberBR(v.carga)}/${formatNumberBR(v.capacidade)}`;
  });
}

export function formatVehicleLoadBreakdown(fl: FleetPlan): string {
  if (fl.veiculos.length === 0) return '0 veículos';

  const groups: Array<{ tipo: 'Carreta' | 'TRUK'; count: number; carga: number }> = [];
  for (const v of fl.veiculos) {
    const last = groups[groups.length - 1];
    if (last && last.tipo === v.tipo && last.carga === v.carga) {
      last.count += 1;
    } else {
      groups.push({ tipo: v.tipo, count: 1, carga: v.carga });
    }
  }

  const parts: string[] = [];
  if (fl.carretas > 0) parts.push(pluralize(fl.carretas, 'carreta', 'carretas'));
  if (fl.truks > 0) parts.push(pluralize(fl.truks, 'TRUK', 'TRUKs'));

  const expr = groups.map((g) => `${g.count} × ${formatNumberBR(g.carga)}`).join(' + ');
  return `${parts.join(' + ')}: ${expr} pal`;
}

export interface FleetClosingSummary {
  closingText: string;
  palletText: string;
  capacityText: string;
  vehicleItems: string[];
  semVeiculoWarning: string | null;
  noVehicleNotice: string | null;
}

export function buildFleetClosingSummary(options: {
  fardos: number;
  completos: number;
  restantes: number;
  necessarios: number;
  frota: FleetPlan;
  mode?: 'falta' | 'carga';
  incompletePalletsCount?: number;
  hasMaxLimit?: boolean;
}): FleetClosingSummary {
  const {
    fardos,
    completos,
    restantes,
    necessarios,
    frota,
    mode = 'falta',
    incompletePalletsCount = restantes > 0 ? 1 : 0,
    hasMaxLimit = false,
  } = options;

  const validation = validateFleetPlan(necessarios, frota, hasMaxLimit);
  if (!validation.valid) {
    console.warn('Inconsistência no plano de frota:', validation.errors.join(' '));
  }

  const completosTxt = `${formatNumberBR(completos)} ${completos === 1 ? 'palete completo' : 'paletes completos'}`;
  const palletText =
    restantes > 0
      ? `${completosTxt} + ${formatNumberBR(restantes)} ${restantes === 1 ? 'fardo solto' : 'fardos soltos'}${
          incompletePalletsCount > 1 ? ` (${incompletePalletsCount} pal. incompletos)` : ''
        }`
      : completosTxt;

  const vehicleItems = formatVehicleAllocations(frota);
  const semVeiculoWarning =
    frota.semVeiculo > 0
      ? `${formatNumberBR(frota.semVeiculo)} ${
          frota.semVeiculo === 1 ? 'palete sem veículo' : 'paletes sem veículo'
        } (limite de carretas/TRUKs atingido)`
      : null;

  const prefix =
    mode === 'falta'
      ? `Faltam ${formatNumberBR(necessarios)} ${necessarios === 1 ? 'palete' : 'paletes'} (${formatNumberBR(fardos)} fd)`
      : `${formatNumberBR(necessarios)} ${necessarios === 1 ? 'palete necessário' : 'paletes necessários'} (${formatNumberBR(fardos)} fd)`;

  if (necessarios === 0) {
    return {
      closingText: 'Nenhum veículo necessário (0 paletes).',
      palletText,
      capacityText: 'Capacidade 0 pal',
      vehicleItems,
      semVeiculoWarning,
      noVehicleNotice: 'Nenhum veículo necessário.',
    };
  }

  if (frota.veiculos.length === 0) {
    return {
      closingText: `${prefix} → nenhum veículo alocado.`,
      palletText,
      capacityText: 'Capacidade 0 pal',
      vehicleItems,
      semVeiculoWarning,
      noVehicleNotice: 'Nenhum veículo disponível para alocar os paletes.',
    };
  }

  const vehicleSummary = formatVehicleLoadBreakdown(frota);
  const spaceText =
    frota.restante > 0
      ? `sobra ${formatNumberBR(frota.restante)} pal de espaço`
      : 'sem sobra de espaço';
  const capacityText = `Capacidade ${formatNumberBR(frota.capacidadeTotal)} pal, ${spaceText}`;

  return {
    closingText: `${prefix} → ${vehicleSummary}. ${capacityText}.`,
    palletText,
    capacityText,
    vehicleItems,
    semVeiculoWarning,
    noVehicleNotice: null,
  };
}

export interface FleetVehicleGroup {
  tipo: 'Carreta' | 'TRUK';
  count: number;
  carga: number;
  fardosSoltos: number;
  capacidade: number;
  looseLabel?: string;
}

export function groupFleetVehicles(fl: FleetPlan): FleetVehicleGroup[] {
  const groups: FleetVehicleGroup[] = [];
  for (const v of fl.veiculos) {
    const last = groups[groups.length - 1];
    if (
      last &&
      last.tipo === v.tipo &&
      last.carga === v.carga &&
      last.fardosSoltos === v.fardosSoltos &&
      last.capacidade === v.capacidade &&
      last.looseLabel === v.looseLabel
    ) {
      last.count += 1;
    } else {
      groups.push({
        tipo: v.tipo,
        count: 1,
        carga: v.carga,
        fardosSoltos: v.fardosSoltos,
        capacidade: v.capacidade,
        looseLabel: v.looseLabel,
      });
    }
  }
  return groups;
}

export interface FleetDisplayRow {
  tipo: 'Carreta' | 'TRUK';
  label: string;
  count: number;
  carga: number;
  fardosSoltos: number;
  capacidade: number;
  isMax27: boolean;
  palText: string;
  statusText: string;
  looseLabel?: string;
  isGrouped: boolean;
}

export function buildFleetDisplayRows(fl: FleetPlan): FleetDisplayRow[] {
  if (fl.veiculos.length === 0) return [];

  if (fl.veiculos.length <= 4) {
    let carretaIdx = 0;
    let trukIdx = 0;
    return fl.veiculos.map((v) => {
      const idx = v.tipo === 'Carreta' ? ++carretaIdx : ++trukIdx;
      const palText =
        v.fardosSoltos > 0
          ? `${formatNumberBR(v.carga)} pal + ${formatNumberBR(v.fardosSoltos)} fd`
          : `${formatNumberBR(v.carga)} pal`;
      const statusText = v.tipo === 'Carreta' ? 'cheia' : 'cheio';

      return {
        tipo: v.tipo,
        label: `${v.tipo} ${idx}`,
        count: 1,
        carga: v.carga,
        fardosSoltos: v.fardosSoltos,
        capacidade: v.capacidade,
        isMax27: v.tipo === 'Carreta' && v.carga === 27,
        palText,
        statusText,
        looseLabel: v.looseLabel,
        isGrouped: false,
      };
    });
  }

  const groups = groupFleetVehicles(fl);
  let carretaIdx = 0;
  let trukIdx = 0;

  return groups.map((g) => {
    const start = (g.tipo === 'Carreta' ? carretaIdx : trukIdx) + 1;
    const end = start + g.count - 1;
    if (g.tipo === 'Carreta') carretaIdx = end;
    else trukIdx = end;

    if (g.count > 1) {
      const tipoPlural = g.tipo === 'Carreta' ? 'Carretas' : 'TRUKs';
      const rangeStr = g.count === 2 ? `${start} e ${end}` : `${start} a ${end}`;
      const palText =
        g.fardosSoltos > 0
          ? `${formatNumberBR(g.carga)} pal + ${formatNumberBR(g.fardosSoltos)} fd cada`
          : `${formatNumberBR(g.carga)} pal cada`;
      const statusText = g.tipo === 'Carreta' ? 'cheias' : 'cheios';

      return {
        tipo: g.tipo,
        label: `${tipoPlural} ${rangeStr}`,
        count: g.count,
        carga: g.carga,
        fardosSoltos: g.fardosSoltos,
        capacidade: g.capacidade,
        isMax27: g.tipo === 'Carreta' && g.carga === 27,
        palText,
        statusText,
        looseLabel: g.looseLabel,
        isGrouped: true,
      };
    }

    const palText =
      g.fardosSoltos > 0
        ? `${formatNumberBR(g.carga)} pal + ${formatNumberBR(g.fardosSoltos)} fd`
        : `${formatNumberBR(g.carga)} pal`;
    const statusText = g.tipo === 'Carreta' ? 'cheia' : 'cheio';

    return {
      tipo: g.tipo,
      label: `${g.tipo} ${start}`,
      count: 1,
      carga: g.carga,
      fardosSoltos: g.fardosSoltos,
      capacidade: g.capacidade,
      isMax27: g.tipo === 'Carreta' && g.carga === 27,
      palText,
      statusText,
      looseLabel: g.looseLabel,
      isGrouped: false,
    };
  });
}

export function formatFleetSobraText(fl: FleetPlan): string | null {
  if (fl.sobraPaletes === 0 && fl.sobraFardosSoltos === 0) return null;
  if (fl.sobraPaletes > 0 && fl.sobraFardosSoltos > 0) {
    return `Sobra (sem veículo completo): ${formatNumberBR(fl.sobraPaletes)} pal + ${formatNumberBR(fl.sobraFardosSoltos)} fd`;
  }
  if (fl.sobraPaletes > 0) {
    return `Sobra (sem veículo completo): ${formatNumberBR(fl.sobraPaletes)} pal`;
  }
  return `Sobra: ${formatNumberBR(fl.sobraFardosSoltos)} fd`;
}

export function formatFleetMathLine(fl: FleetPlan): string {
  const totalLooseLoaded = fl.veiculos.reduce((acc, v) => acc + v.fardosSoltos, 0);
  const hasSobra = fl.sobraPaletes > 0 || fl.sobraFardosSoltos > 0;
  const hasSemVeic = fl.semVeiculo > 0;

  if (fl.veiculos.length === 0) {
    return '';
  }

  let leftExpr = '';
  if (fl.veiculos.length === 1) {
    const v = fl.veiculos[0];
    const tipoStr = v.tipo === 'Carreta' ? 'carreta' : 'TRUK';
    const cargaStr =
      v.fardosSoltos > 0
        ? `${formatNumberBR(v.carga)} pal + ${formatNumberBR(v.fardosSoltos)} fd`
        : `${formatNumberBR(v.carga)} pal`;
    leftExpr = `1 ${tipoStr} (${cargaStr})`;
  } else if (fl.veiculos.length <= 4) {
    leftExpr = fl.veiculos
      .map((v) =>
        v.fardosSoltos > 0
          ? `${formatNumberBR(v.carga)} (+ ${formatNumberBR(v.fardosSoltos)} fd)`
          : `${formatNumberBR(v.carga)}`,
      )
      .join(' + ');
  } else {
    const rows = buildFleetDisplayRows(fl);
    leftExpr = rows
      .map((row) => {
        if (row.count === 1) {
          const tipoStr = row.tipo === 'Carreta' ? 'carreta' : 'TRUK';
          return row.fardosSoltos > 0
            ? `1 ${tipoStr} (${formatNumberBR(row.carga)} pal + ${formatNumberBR(row.fardosSoltos)} fd)`
            : `${formatNumberBR(row.carga)}`;
        }
        const tipoPlural = row.tipo === 'Carreta' ? 'carretas' : 'TRUKs';
        return `${formatNumberBR(row.count)} ${tipoPlural} (${formatNumberBR(row.carga)} pal)`;
      })
      .join(' + ');
  }

  const totalWhole = fl.utilizada + fl.sobraPaletes + fl.semVeiculo;
  const totalLoose = totalLooseLoaded + fl.sobraFardosSoltos;
  const totalStr =
    totalLoose > 0
      ? `${formatNumberBR(totalWhole)} pal + ${formatNumberBR(totalLoose)} fd`
      : `${formatNumberBR(totalWhole)} pal`;

  if (!hasSobra && !hasSemVeic) {
    return `${leftExpr} = ${totalStr}`;
  }

  const loadedStr =
    totalLooseLoaded > 0
      ? `${formatNumberBR(fl.utilizada)} pal + ${formatNumberBR(totalLooseLoaded)} fd carregados`
      : `${formatNumberBR(fl.utilizada)} pal carregados`;

  const extraParts: string[] = [];
  if (fl.sobraPaletes > 0 && fl.sobraFardosSoltos > 0) {
    extraParts.push(
      `${formatNumberBR(fl.sobraPaletes)} pal + ${formatNumberBR(fl.sobraFardosSoltos)} fd sobra`,
    );
  } else if (fl.sobraPaletes > 0) {
    extraParts.push(`${formatNumberBR(fl.sobraPaletes)} sobra`);
  } else if (fl.sobraFardosSoltos > 0) {
    extraParts.push(`${formatNumberBR(fl.sobraFardosSoltos)} fd sobra`);
  }

  if (fl.semVeiculo > 0) {
    extraParts.push(`${formatNumberBR(fl.semVeiculo)} sem veículo`);
  }

  return `${leftExpr} = ${loadedStr} + ${extraParts.join(' + ')} = ${totalStr}`;
}

export function formatShortPalExpr(completos: number, restantes: number): string {
  if (completos > 0 && restantes > 0) {
    return `${formatNumberBR(completos)} pal + ${formatNumberBR(restantes)} fd`;
  }
  if (completos > 0) {
    return `${formatNumberBR(completos)} pal`;
  }
  if (restantes > 0) {
    return `${formatNumberBR(restantes)} fd`;
  }
  return '0 pal';
}

export function formatFaltaPalExpr(
  completos: number,
  restantes: number,
  _necessarios?: number,
): string {
  return formatShortPalExpr(completos, restantes);
}

export function formatCarretasDetail(fl: FleetPlan): string {
  const carretas = fl.veiculos.filter((v) => v.tipo === 'Carreta');
  if (carretas.length === 0) return '';

  if (carretas.length === 1) {
    const v = carretas[0];
    return v.fardosSoltos > 0
      ? `${formatNumberBR(v.carga)} pal + ${formatNumberBR(v.fardosSoltos)} fd`
      : `${formatNumberBR(v.carga)} pal`;
  }

  const all27 = carretas.every((v) => v.carga === 27 && v.fardosSoltos === 0);
  if (all27) return '27 pal cada';

  const count27 = carretas.filter((v) => v.carga === 27 && v.fardosSoltos === 0).length;
  const looseList = carretas.filter((v) => v.fardosSoltos > 0);

  const parts: string[] = ['26 pal cada'];
  if (count27 > 0) {
    parts.push(`${formatNumberBR(count27)} com 27`);
  }
  if (looseList.length > 0) {
    const looseGroups = new Map<string, number>();
    for (const v of looseList) {
      const key = `${formatNumberBR(v.carga)} pal + ${formatNumberBR(v.fardosSoltos)} fd`;
      looseGroups.set(key, (looseGroups.get(key) ?? 0) + 1);
    }
    for (const [desc, cnt] of looseGroups.entries()) {
      parts.push(`${formatNumberBR(cnt)} com ${desc}`);
    }
  }
  return parts.join(' · ');
}

export function formatTruksDetail(fl: FleetPlan): string {
  const truks = fl.veiculos.filter((v) => v.tipo === 'TRUK');
  if (truks.length === 0) return '';

  if (truks.length === 1) {
    const v = truks[0];
    return v.fardosSoltos > 0
      ? `${formatNumberBR(v.carga)} pal + ${formatNumberBR(v.fardosSoltos)} fd`
      : `${formatNumberBR(v.carga)} pal`;
  }

  const looseList = truks.filter((v) => v.fardosSoltos > 0);
  const parts: string[] = [`${formatNumberBR(fl.trukCap)} pal cada`];
  if (looseList.length > 0) {
    for (const v of looseList) {
      parts.push(
        `1 com ${formatNumberBR(v.carga)} pal + ${formatNumberBR(v.fardosSoltos)} fd`,
      );
    }
  }
  return parts.join(' · ');
}

export function formatVehicleVariationLine(fl: FleetPlan): string | null {
  const carretas = fl.veiculos.filter((v) => v.tipo === 'Carreta');
  const truks = fl.veiculos.filter((v) => v.tipo === 'TRUK');

  const hasCarretaVariation =
    carretas.some((v) => v.carga !== 26 || v.fardosSoltos > 0) &&
    !(carretas.length === 1 && carretas[0].fardosSoltos === 0);
  const hasTrukVariation = truks.some((v) => v.carga !== fl.trukCap || v.fardosSoltos > 0);

  if (!hasCarretaVariation && !hasTrukVariation) {
    return null;
  }

  const formatVehicleLoad = (v: FleetVehicleAllocation) =>
    v.fardosSoltos > 0
      ? `${formatNumberBR(v.carga)} (+${formatNumberBR(v.fardosSoltos)} fd)`
      : `${formatNumberBR(v.carga)}`;

  const parts: string[] = [];
  if (carretas.length > 0) {
    const label = carretas.length === 1 ? 'Carreta' : 'Carretas';
    parts.push(`${label}: ${carretas.map(formatVehicleLoad).join(', ')}`);
  }
  if (truks.length > 0) {
    const label = truks.length === 1 ? 'TRUK' : 'TRUKs';
    parts.push(`${label}: ${truks.map(formatVehicleLoad).join(', ')}`);
  }
  return parts.join(' · ');
}

export function formatVehicleCountsShort(fl: FleetPlan): string {
  const parts: string[] = [];
  if (fl.carretas > 0) parts.push(pluralize(fl.carretas, 'carreta', 'carretas'));
  if (fl.truks > 0) parts.push(pluralize(fl.truks, 'TRUK', 'TRUKs'));
  return parts.length > 0 ? parts.join(' + ') : '0 veículos';
}

export function formatVehicleRatioExpr(fl: FleetPlan): string {
  const parts: string[] = [];
  if (fl.carretas > 0 || fl.truks > 0) {
    parts.push(formatVehicleCountsShort(fl));
  }
  if (fl.sobraPaletes > 0 || fl.sobraFardosSoltos > 0) {
    parts.push(`Sobra ${formatShortPalExpr(fl.sobraPaletes, fl.sobraFardosSoltos)}`);
  }
  if (parts.length === 0) return '0 veículos';
  return parts.join(' | ');
}

export function formatCompactFleetText(fl: FleetPlan): string {
  return formatVehicleRatioExpr(fl);
}

export function formatFaltaCopyLine(
  faltaFd: number,
  pal: Pick<PalletBreakdown, 'completos' | 'restantes'>,
  fl: FleetPlan,
): string {
  const palExpr = formatShortPalExpr(pal.completos, pal.restantes);
  const fleetExpr = formatCompactFleetText(fl);
  const warnStr =
    fl.semVeiculo > 0 ? ` | ⚠ ${formatNumberBR(fl.semVeiculo)} pal sem veículo` : '';
  return `Falta SAP ${formatNumberBR(faltaFd)} fd (${palExpr}) | ${fleetExpr}${warnStr}`;
}
