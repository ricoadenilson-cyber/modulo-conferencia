import ExcelJS from 'exceljs';
import type {
  FixedProduct,
  LoadsConfig,
  MovementType,
  ProductItemState,
} from '../types/inventory';
import {
  calcBales,
  calcPalletBreakdown,
  calculateFleetPlanForLines,
  computeItemTotals,
  type FleetLineInput,
  formatDateBR,
  formatDateTimeBR,
  formatDiffSigned,
  formatFaltaCopyLine,
  formatFaltaPalExpr,
  formatNumberBR,
  formatShortPalExpr,
  formatTimeBR,
  formatVehicleRatioExpr,
  getMovementLabel,
  getTodayKey,
} from './formatters';
import { createEmptyItemState } from './storage';

export function buildCopySummary(
  products: FixedProduct[],
  items: Record<string, ProductItemState>,
  loadsConfig: LoadsConfig,
): string {
  const todayStr = formatDateBR(new Date());
  const lines: string[] = [`Conferência ${todayStr} (em fardos)`];

  let grandTotal = 0;
  let totalSapFardos = 0;
  let totalFaturado = 0;
  let totalDevolucao = 0;
  let totalDiferenca = 0;
  let totalFaltaSap = 0;
  let totalFaltaPalNec = 0;
  let totalFaltaPalCompl = 0;
  let totalFaltaFdSoltos = 0;
  let totalSobraSap = 0;
  let totalSobraCompl = 0;
  let totalSobraSoltos = 0;
  const faltaLines: FleetLineInput[] = [];

  for (const product of products) {
    const state = items[product.codigo];
    if (!state) continue;
    const totals = computeItemTotals(state, loadsConfig);
    const fpp = totals.fardosPorPalete || product.defaultFardosPorPalete || 1;
    const sobraPal = calcPalletBreakdown(totals.excedenteSapFardos, fpp);

    grandTotal += totals.totalFardos;
    totalSapFardos += totals.estoqueSapFardos;
    totalFaturado += totals.faturadoFardos;
    totalDevolucao += totals.devolucaoFardos;
    totalDiferenca += totals.diferencaFisicoSap;
    totalFaltaSap += totals.faltaSapFardos;
    totalFaltaPalNec += totals.faltaPaletes.necessarios;
    totalFaltaPalCompl += totals.faltaPaletes.completos;
    totalFaltaFdSoltos += totals.faltaPaletes.restantes;

    totalSobraSap += totals.excedenteSapFardos;
    totalSobraCompl += sobraPal.completos;
    totalSobraSoltos += sobraPal.restantes;

    const lastStr = state.lastModifiedAt ? formatTimeBR(state.lastModifiedAt) : '--:--';
    const sapMode = state.somarAoSap ? 'Fís+SAP' : 'SAP sep.';
    let sapStatusTxt = '';

    if (!state.somarAoSap && totals.estoqueSapFardos > 0) {
      if (totals.faltaSapFardos > 0) {
        faltaLines.push({
          nome: `${product.codigo} ${product.descricao}`,
          fardos: totals.faltaSapFardos,
          fardosPorPalete: fpp,
        });
        sapStatusTxt = ` | ${formatFaltaCopyLine(totals.faltaSapFardos, totals.faltaPaletes, totals.faltaFrota)}`;
      } else if (totals.excedenteSapFardos > 0) {
        const sobraStr = formatShortPalExpr(sobraPal.completos, sobraPal.restantes);
        sapStatusTxt = ` | Sobra SAP +${formatNumberBR(totals.excedenteSapFardos)} fd (${sobraStr})`;
      } else {
        sapStatusTxt = ' | ✓ Conferido';
      }
    }

    lines.push(
      `${product.codigo} ${product.descricao} | Est.Fís ${formatNumberBR(totals.estoqueFisicoInicialFardos)} | Av.Fís ${formatNumberBR(totals.avariasFisicoFardos)} | E ${formatNumberBR(totals.entradasFardos)} (${totals.entradasCount}) | S ${formatNumberBR(totals.saidasFardos)} (${totals.saidasCount}) | Av.Tot ${formatNumberBR(totals.avariasFardos)} | Fís.Total ${formatNumberBR(totals.estoqueFisicoTotalFardos)} | SAP ${formatNumberBR(totals.estoqueSapFardos)} (${sapMode}) | Fat ${formatNumberBR(totals.faturadoFardos)} | Dev ${formatNumberBR(totals.devolucaoFardos)} | Dif ${formatDiffSigned(totals.diferencaFisicoSap)} | Total ${formatNumberBR(totals.totalFardos)}${sapStatusTxt} | Últ. ${lastStr}`,
    );
  }

  lines.push(
    `TOTAL GERAL: ${formatNumberBR(grandTotal)} | Faturado ${formatNumberBR(totalFaturado)} | Devolução ${formatNumberBR(totalDevolucao)} | Diferença ${formatDiffSigned(totalDiferenca)}`,
  );
  if (totalFaltaSap > 0) {
    const totalFrota = calculateFleetPlanForLines(
      faltaLines,
      loadsConfig.carretaPaletes,
      loadsConfig.trukPaletes,
      loadsConfig.maxCarretas,
      loadsConfig.maxTruks,
    );
    lines.push(
      formatFaltaCopyLine(
        totalFaltaSap,
        { completos: totalFaltaPalCompl, restantes: totalFaltaFdSoltos },
        totalFrota,
      ),
    );
  }
  if (totalSobraSap > 0) {
    const sobraStr = formatShortPalExpr(totalSobraCompl, totalSobraSoltos);
    lines.push(`Sobra SAP +${formatNumberBR(totalSobraSap)} fd (${sobraStr})`);
  }
  if (totalSapFardos > 0 && totalFaltaSap === 0 && totalSobraSap === 0) {
    lines.push('✓ Conferido');
  }
  return lines.join('\n');
}

export function buildFaturadoCopyText(
  products: FixedProduct[],
  items: Record<string, ProductItemState>,
  loadsConfig: LoadsConfig,
): string {
  const lines: string[] = [];
  let sumSap = 0;
  let sumContagem = 0;
  let sumAvaria = 0;
  let sumFaturado = 0;
  let sumDevolucao = 0;
  let sumDiferenca = 0;

  for (const product of products) {
    const state = items[product.codigo] ?? createEmptyItemState(product);
    const t = computeItemTotals(state, loadsConfig);
    sumSap += t.estoqueSapFardos;
    sumContagem += t.estoqueFisicoTotalFardos;
    sumAvaria += t.avariasFardos;
    sumFaturado += t.faturadoFardos;
    sumDevolucao += t.devolucaoFardos;
    sumDiferenca += t.diferencaFisicoSap;

    lines.push(
      `${product.codigo} ${product.descricao} | SAP ${formatNumberBR(t.estoqueSapFardos)} | Contagem ${formatNumberBR(t.estoqueFisicoTotalFardos)} | Avaria ${formatNumberBR(t.avariasFardos)} | Faturado ${formatNumberBR(t.faturadoFardos)} | Devolução ${formatNumberBR(t.devolucaoFardos)} | Diferença ${formatDiffSigned(t.diferencaFisicoSap)}`,
    );
  }

  lines.push(
    `TOTAL | SAP ${formatNumberBR(sumSap)} | Contagem ${formatNumberBR(sumContagem)} | Avaria ${formatNumberBR(sumAvaria)} | Faturado ${formatNumberBR(sumFaturado)} | Devolução ${formatNumberBR(sumDevolucao)} | Diferença ${formatDiffSigned(sumDiferenca)}`,
  );

  return lines.join('\n');
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to textarea fallback
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

const COLOR_NAVY = 'FF1B2A4E';
const COLOR_TEXT = 'FF14213D';
const COLOR_MUTED = 'FF52607A';
const COLOR_BG_SUBHEADER = 'FFF3F5F9';
const COLOR_BG_SECTION = 'FFE7ECF5';
const COLOR_BG_TOTAL = 'FFD8F2E1';
const COLOR_BG_WARN = 'FFFFF0CF';
const COLOR_BG_ERR = 'FFFBDCDC';
const COLOR_BORDER = 'FFC9D2E3';
const COLOR_ENTRADA = 'FF1E8E4E';
const COLOR_SAIDA = 'FFD33F3F';
const COLOR_AVARIA = 'FFE08A00';
const COLOR_WHITE = 'FFFFFFFF';
const COLOR_GREEN_TEXT = 'FF14663A';
const COLOR_RED_TEXT = 'FFA02323';
const COLOR_AMBER_TEXT = 'FF8A5A00';

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: COLOR_BORDER } },
  left: { style: 'thin', color: { argb: COLOR_BORDER } },
  bottom: { style: 'thin', color: { argb: COLOR_BORDER } },
  right: { style: 'thin', color: { argb: COLOR_BORDER } },
};

function getMovementArgb(tipo: MovementType): string {
  if (tipo === 'entrada') return COLOR_ENTRADA;
  if (tipo === 'saida') return COLOR_SAIDA;
  return COLOR_AVARIA;
}

function applyCellStyle(
  cell: ExcelJS.Cell,
  options: {
    fill?: string;
    fontColor?: string;
    bold?: boolean;
    size?: number;
    horizontal?: 'left' | 'center' | 'right';
    border?: boolean;
    numFmt?: string;
    wrapText?: boolean;
  } = {},
) {
  cell.alignment = {
    horizontal: options.horizontal ?? 'center',
    vertical: 'middle',
    wrapText: options.wrapText ?? false,
  };
  cell.font = {
    name: 'Calibri',
    size: options.size ?? 11,
    bold: options.bold ?? false,
    color: { argb: options.fontColor ?? COLOR_TEXT },
  };
  if (options.fill) {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: options.fill },
    };
  }
  if (options.border !== false) {
    cell.border = THIN_BORDER;
  }
  if (options.numFmt) {
    cell.numFmt = options.numFmt;
  }
}

function styleRange(
  ws: ExcelJS.Worksheet,
  row: number,
  colStart: number,
  colEnd: number,
  options: Parameters<typeof applyCellStyle>[1],
) {
  for (let c = colStart; c <= colEnd; c++) {
    applyCellStyle(ws.getCell(row, c), options);
  }
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportFallbackCsv(
  products: FixedProduct[],
  items: Record<string, ProductItemState>,
  loadsConfig: LoadsConfig,
  todayKey: string,
) {
  const now = new Date();
  const todayStr = formatDateBR(now);
  const exportedAtStr = formatDateTimeBR(now.getTime());

  let totalFisicoInicial = 0;
  let totalSap = 0;
  let totalEntradas = 0;
  let totalSaidas = 0;
  let totalAvarias = 0;
  let totalFaturado = 0;
  let totalDevolucao = 0;
  let totalDiferenca = 0;
  let grandTotal = 0;

  for (const p of products) {
    const state = items[p.codigo];
    if (!state) continue;
    const t = computeItemTotals(state, loadsConfig);
    totalFisicoInicial += t.estoqueFisicoInicialFardos;
    totalSap += t.estoqueSapFardos;
    totalEntradas += t.entradasFardos;
    totalSaidas += t.saidasFardos;
    totalAvarias += t.avariasFardos;
    totalFaturado += t.faturadoFardos;
    totalDevolucao += t.devolucaoFardos;
    totalDiferenca += t.diferencaFisicoSap;
    grandTotal += t.totalFardos;
  }

  const rows: string[][] = [
    ['CONFERÊNCIA DE ESTOQUE'],
    [`Data: ${todayStr} • Exportado em: ${exportedAtStr} • Unidade: fardos`],
    [],
    ['RESUMO GERAL'],
    ['Estoque físico (bons)', String(totalFisicoInicial)],
    ['+ Entradas', String(totalEntradas)],
    ['− Saídas', String(totalSaidas)],
    ['Avarias identificadas', String(totalAvarias)],
    ['Estoque SAP (informado)', String(totalSap)],
    ['Faturado (informado)', String(totalFaturado)],
    ['Devolução (informada)', String(totalDevolucao)],
    ['Diferença (Cont. + Av. − SAP − Fat. − Dev.)', formatDiffSigned(totalDiferenca)],
    ['TOTAL GERAL', String(grandTotal)],
  ];

  for (const product of products) {
    const state = items[product.codigo];
    if (!state) continue;
    const totals = computeItemTotals(state, loadsConfig);
    const orderedMovements = [...state.movimentos].sort((a, b) => a.timestamp - b.timestamp);

    rows.push([]);
    rows.push([
      `${product.codigo} — ${product.descricao}`,
      '',
      '',
      `Fardos/palete: ${totals.fardosPorPalete}`,
      state.somarAoSap ? 'Somar ao SAP: Sim' : 'Somar ao SAP: Não',
    ]);
    rows.push(['', 'Paletes', 'Fardos', '= Fardos', 'Data / hora']);
    rows.push([
      'Estoque físico',
      String(state.estoqueFisico.paletes ?? 0),
      String(state.estoqueFisico.fardos ?? 0),
      String(totals.estoqueFisicoInicialFardos),
      state.estoqueFisico.updatedAt ? formatDateTimeBR(state.estoqueFisico.updatedAt) : '—',
    ]);
    rows.push([
      'Avarias (est. físico)',
      String(state.avariasFisico?.paletes ?? 0),
      String(state.avariasFisico?.fardos ?? 0),
      String(totals.avariasFisicoFardos),
      state.avariasFisico?.updatedAt ? formatDateTimeBR(state.avariasFisico.updatedAt) : '—',
    ]);
    rows.push([
      'Estoque SAP',
      String(state.estoqueSap.paletes ?? 0),
      String(state.estoqueSap.fardos ?? 0),
      String(totals.estoqueSapFardos),
      state.estoqueSap.updatedAt ? formatDateTimeBR(state.estoqueSap.updatedAt) : '—',
    ]);
    rows.push([
      'Faturado',
      String(state.faturado?.paletes ?? 0),
      String(state.faturado?.fardos ?? 0),
      String(totals.faturadoFardos),
      state.faturado?.updatedAt ? formatDateTimeBR(state.faturado.updatedAt) : '—',
    ]);
    rows.push([
      'Devolução',
      String(state.devolucao?.paletes ?? 0),
      String(state.devolucao?.fardos ?? 0),
      String(totals.devolucaoFardos),
      state.devolucao?.updatedAt ? formatDateTimeBR(state.devolucao.updatedAt) : '—',
    ]);
    rows.push([
      'Diferença (Cont. + Av. − SAP − Fat. − Dev.)',
      '',
      '',
      formatDiffSigned(totals.diferencaFisicoSap),
      '',
    ]);
    rows.push(['MOVIMENTOS DO DIA']);

    if (orderedMovements.length === 0) {
      rows.push(['Nenhum movimento lançado']);
    } else {
      for (const mov of orderedMovements) {
        const movBales = calcBales(mov.paletes, mov.fardos, totals.fardosPorPalete);
        rows.push([
          getMovementLabel(mov.tipo),
          String(mov.paletes),
          String(mov.fardos),
          String(movBales),
          formatDateTimeBR(mov.timestamp),
        ]);
      }
    }

    rows.push([
      'Total Entradas',
      '',
      '',
      String(totals.entradasFardos),
      `${totals.entradasCount} lançamento(s)`,
    ]);
    rows.push([
      'Total Saídas',
      '',
      '',
      String(totals.saidasFardos),
      `${totals.saidasCount} lançamento(s)`,
    ]);
    rows.push([
      'Total Avarias',
      '',
      '',
      String(totals.avariasFardos),
      `${totals.avariasCount} lançamento(s)`,
    ]);
    if (!state.somarAoSap && totals.estoqueSapFardos > 0) {
      if (totals.faltaSapFardos > 0) {
        const palStr = formatFaltaPalExpr(
          totals.faltaPaletes.completos,
          totals.faltaPaletes.restantes,
          totals.faltaPaletes.necessarios,
        );
        const ratioStr = formatVehicleRatioExpr(totals.faltaFrota);
        const warnStr =
          totals.faltaFrota.semVeiculo > 0
            ? `⚠ ${formatNumberBR(totals.faltaFrota.semVeiculo)} pal sem veículo`
            : '';
        rows.push([
          'Falta p/ completar SAP',
          palStr,
          ratioStr,
          `-${totals.faltaSapFardos}`,
          warnStr,
        ]);
      } else if (totals.excedenteSapFardos > 0) {
        const fpp = totals.fardosPorPalete || product.defaultFardosPorPalete || 1;
        const sobraPal = calcPalletBreakdown(totals.excedenteSapFardos, fpp);
        rows.push([
          'Sobra vs SAP',
          `${formatNumberBR(sobraPal.completos)} pal + ${formatNumberBR(sobraPal.restantes)} fd`,
          '',
          `+${totals.excedenteSapFardos}`,
          '',
        ]);
      } else {
        rows.push(['✓ Conferido', '', '', '0', '']);
      }
    }
    rows.push([
      'TOTAL (fardos)',
      '',
      '',
      String(totals.totalFardos),
      state.lastModifiedAt ? formatDateTimeBR(state.lastModifiedAt) : 'Sem lançamentos',
    ]);
  }

  const csvContent =
    '\uFEFF' +
    rows
      .map((line) =>
        line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(';'),
      )
      .join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `conferencia_${todayKey}.csv`);
}

export async function exportToExcel(
  products: FixedProduct[],
  items: Record<string, ProductItemState>,
  loadsConfig: LoadsConfig,
): Promise<'xlsx' | 'csv'> {
  const now = new Date();
  const todayKey = getTodayKey(now);
  const todayStr = formatDateBR(now);
  const exportedAtStr = formatDateTimeBR(now.getTime());

  try {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Módulo de Conferência';
    workbook.created = now;

    // ===== ABA 1: CONFERÊNCIA =====
    const ws = workbook.addWorksheet('Conferência', {
      views: [{ showGridLines: false }],
      pageSetup: {
        orientation: 'portrait',
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
      },
    });

    ws.columns = [
      { width: 22 },
      { width: 12 },
      { width: 12 },
      { width: 14 },
      { width: 24 },
    ];

    let rowIdx = 1;

    ws.mergeCells(rowIdx, 1, rowIdx, 5);
    ws.getCell(rowIdx, 1).value = 'CONFERÊNCIA DE ESTOQUE';
    ws.getRow(rowIdx).height = 28;
    styleRange(ws, rowIdx, 1, 5, {
      fill: COLOR_NAVY,
      fontColor: COLOR_WHITE,
      bold: true,
      size: 14,
      horizontal: 'center',
    });
    rowIdx++;

    ws.mergeCells(rowIdx, 1, rowIdx, 5);
    ws.getCell(rowIdx, 1).value =
      `Data: ${todayStr} • Exportado em: ${exportedAtStr} • Unidade: fardos`;
    ws.getRow(rowIdx).height = 22;
    styleRange(ws, rowIdx, 1, 5, {
      fill: COLOR_BG_SUBHEADER,
      fontColor: COLOR_TEXT,
      size: 10,
      horizontal: 'center',
    });
    rowIdx++;

    ws.getRow(rowIdx).height = 12;
    rowIdx++;

    let totalFisicoInicial = 0;
    let totalSap = 0;
    let totalEntradas = 0;
    let totalSaidas = 0;
    let totalAvarias = 0;
    let totalFaturado = 0;
    let totalDevolucao = 0;
    let totalDiferenca = 0;
    let grandTotal = 0;

    for (const p of products) {
      const state = items[p.codigo];
      if (!state) continue;
      const t = computeItemTotals(state, loadsConfig);
      totalFisicoInicial += t.estoqueFisicoInicialFardos;
      totalSap += t.estoqueSapFardos;
      totalEntradas += t.entradasFardos;
      totalSaidas += t.saidasFardos;
      totalAvarias += t.avariasFardos;
      totalFaturado += t.faturadoFardos;
      totalDevolucao += t.devolucaoFardos;
      totalDiferenca += t.diferencaFisicoSap;
      grandTotal += t.totalFardos;
    }

    ws.mergeCells(rowIdx, 1, rowIdx, 5);
    ws.getCell(rowIdx, 1).value = 'RESUMO GERAL';
    ws.getRow(rowIdx).height = 24;
    styleRange(ws, rowIdx, 1, 5, {
      fill: COLOR_NAVY,
      fontColor: COLOR_WHITE,
      bold: true,
      size: 11,
      horizontal: 'center',
    });
    rowIdx++;

    const summaryRows: Array<{
      label: string;
      value: number;
      fontColor?: string;
      valueFontColor?: string;
      fill?: string;
      bold?: boolean;
      numFmt?: string;
    }> = [
      { label: 'Estoque físico (bons)', value: totalFisicoInicial },
      { label: '+ Entradas', value: totalEntradas, fontColor: COLOR_ENTRADA, bold: true },
      { label: '− Saídas', value: totalSaidas, fontColor: COLOR_SAIDA, bold: true },
      { label: 'Avarias identificadas', value: totalAvarias, fontColor: COLOR_AVARIA, bold: true },
      { label: 'Estoque SAP (informado)', value: totalSap },
      { label: 'Faturado (informado)', value: totalFaturado },
      { label: 'Devolução (informada)', value: totalDevolucao },
      {
        label: 'Diferença (Cont. + Av. − SAP − Fat. − Dev.)',
        value: totalDiferenca,
        fill:
          totalDiferenca === 0
            ? COLOR_BG_TOTAL
            : totalDiferenca < 0
              ? COLOR_BG_ERR
              : COLOR_BG_WARN,
        fontColor:
          totalDiferenca === 0
            ? COLOR_GREEN_TEXT
            : totalDiferenca < 0
              ? COLOR_RED_TEXT
              : COLOR_AMBER_TEXT,
        valueFontColor:
          totalDiferenca === 0
            ? COLOR_GREEN_TEXT
            : totalDiferenca < 0
              ? COLOR_RED_TEXT
              : COLOR_AMBER_TEXT,
        bold: true,
        numFmt: '+#,##0;-#,##0;0',
      },
      {
        label: 'TOTAL GERAL',
        value: grandTotal,
        fill: COLOR_BG_TOTAL,
        bold: true,
      },
    ];

    for (const sRow of summaryRows) {
      ws.mergeCells(rowIdx, 1, rowIdx, 3);
      ws.mergeCells(rowIdx, 4, rowIdx, 5);
      ws.getCell(rowIdx, 1).value = sRow.label;
      ws.getCell(rowIdx, 4).value = sRow.value;
      ws.getRow(rowIdx).height = 21;

      styleRange(ws, rowIdx, 1, 3, {
        fill: sRow.fill,
        fontColor: sRow.fontColor ?? COLOR_TEXT,
        bold: sRow.bold ?? false,
        horizontal: 'center',
      });
      styleRange(ws, rowIdx, 4, 5, {
        fill: sRow.fill,
        fontColor: sRow.valueFontColor ?? COLOR_TEXT,
        bold: sRow.bold ?? false,
        horizontal: 'center',
        numFmt: sRow.numFmt ?? '#,##0',
      });
      rowIdx++;
    }

    for (const product of products) {
      const state = items[product.codigo];
      if (!state) continue;
      const totals = computeItemTotals(state, loadsConfig);
      const orderedMovements = [...state.movimentos].sort(
        (a, b) => a.timestamp - b.timestamp,
      );

      ws.getRow(rowIdx).height = 12;
      rowIdx++;

      ws.mergeCells(rowIdx, 1, rowIdx, 3);
      ws.mergeCells(rowIdx, 4, rowIdx, 5);
      ws.getCell(rowIdx, 1).value = `${product.codigo} — ${product.descricao}`;
      ws.getCell(rowIdx, 4).value =
        `Fardos/pal: ${totals.fardosPorPalete} • ${state.somarAoSap ? 'Somar ao SAP: Sim' : 'Somar ao SAP: Não'}`;
      ws.getRow(rowIdx).height = 24;
      styleRange(ws, rowIdx, 1, 5, {
        fill: COLOR_NAVY,
        fontColor: COLOR_WHITE,
        bold: true,
        size: 10,
        horizontal: 'center',
      });
      rowIdx++;

      ws.getCell(rowIdx, 1).value = '';
      ws.getCell(rowIdx, 2).value = 'Paletes';
      ws.getCell(rowIdx, 3).value = 'Fardos';
      ws.getCell(rowIdx, 4).value = '= Fardos';
      ws.getCell(rowIdx, 5).value = 'Data / hora';
      ws.getRow(rowIdx).height = 20;
      styleRange(ws, rowIdx, 1, 5, {
        fill: COLOR_BG_SECTION,
        bold: true,
        size: 10,
        horizontal: 'center',
      });
      rowIdx++;

      ws.getCell(rowIdx, 1).value = 'Estoque físico';
      ws.getCell(rowIdx, 2).value = state.estoqueFisico.paletes ?? 0;
      ws.getCell(rowIdx, 3).value = state.estoqueFisico.fardos ?? 0;
      ws.getCell(rowIdx, 4).value = totals.estoqueFisicoInicialFardos;
      ws.getCell(rowIdx, 5).value = state.estoqueFisico.updatedAt
        ? formatDateTimeBR(state.estoqueFisico.updatedAt)
        : '—';
      ws.getRow(rowIdx).height = 20;
      applyCellStyle(ws.getCell(rowIdx, 1), { horizontal: 'center', size: 10 });
      applyCellStyle(ws.getCell(rowIdx, 2), { numFmt: '#,##0' });
      applyCellStyle(ws.getCell(rowIdx, 3), { numFmt: '#,##0' });
      applyCellStyle(ws.getCell(rowIdx, 4), { bold: true, numFmt: '#,##0' });
      applyCellStyle(ws.getCell(rowIdx, 5), {
        fontColor: state.estoqueFisico.updatedAt ? COLOR_TEXT : COLOR_MUTED,
        size: 10,
      });
      rowIdx++;

      ws.getCell(rowIdx, 1).value = 'Avarias (est. físico)';
      ws.getCell(rowIdx, 2).value = state.avariasFisico?.paletes ?? 0;
      ws.getCell(rowIdx, 3).value = state.avariasFisico?.fardos ?? 0;
      ws.getCell(rowIdx, 4).value = totals.avariasFisicoFardos;
      ws.getCell(rowIdx, 5).value = state.avariasFisico?.updatedAt
        ? formatDateTimeBR(state.avariasFisico.updatedAt)
        : '—';
      ws.getRow(rowIdx).height = 20;
      applyCellStyle(ws.getCell(rowIdx, 1), {
        horizontal: 'center',
        size: 10,
        fontColor: COLOR_AVARIA,
        bold: true,
      });
      applyCellStyle(ws.getCell(rowIdx, 2), { numFmt: '#,##0' });
      applyCellStyle(ws.getCell(rowIdx, 3), { numFmt: '#,##0' });
      applyCellStyle(ws.getCell(rowIdx, 4), {
        bold: true,
        fontColor: COLOR_AVARIA,
        numFmt: '#,##0',
      });
      applyCellStyle(ws.getCell(rowIdx, 5), {
        fontColor: state.avariasFisico?.updatedAt ? COLOR_TEXT : COLOR_MUTED,
        size: 10,
      });
      rowIdx++;

      ws.getCell(rowIdx, 1).value = state.somarAoSap
        ? 'Estoque SAP (somado)'
        : 'Estoque SAP (base)';
      ws.getCell(rowIdx, 2).value = state.estoqueSap.paletes ?? 0;
      ws.getCell(rowIdx, 3).value = state.estoqueSap.fardos ?? 0;
      ws.getCell(rowIdx, 4).value = totals.estoqueSapFardos;
      ws.getCell(rowIdx, 5).value = state.estoqueSap.updatedAt
        ? formatDateTimeBR(state.estoqueSap.updatedAt)
        : '—';
      ws.getRow(rowIdx).height = 20;
      applyCellStyle(ws.getCell(rowIdx, 1), { horizontal: 'center', size: 10 });
      applyCellStyle(ws.getCell(rowIdx, 2), { numFmt: '#,##0' });
      applyCellStyle(ws.getCell(rowIdx, 3), { numFmt: '#,##0' });
      applyCellStyle(ws.getCell(rowIdx, 4), { bold: true, numFmt: '#,##0' });
      applyCellStyle(ws.getCell(rowIdx, 5), {
        fontColor: state.estoqueSap.updatedAt ? COLOR_TEXT : COLOR_MUTED,
        size: 10,
      });
      rowIdx++;

      ws.getCell(rowIdx, 1).value = 'Faturado';
      ws.getCell(rowIdx, 2).value = state.faturado?.paletes ?? 0;
      ws.getCell(rowIdx, 3).value = state.faturado?.fardos ?? 0;
      ws.getCell(rowIdx, 4).value = totals.faturadoFardos;
      ws.getCell(rowIdx, 5).value = state.faturado?.updatedAt
        ? formatDateTimeBR(state.faturado.updatedAt)
        : '—';
      ws.getRow(rowIdx).height = 20;
      applyCellStyle(ws.getCell(rowIdx, 1), { horizontal: 'center', size: 10 });
      applyCellStyle(ws.getCell(rowIdx, 2), { numFmt: '#,##0' });
      applyCellStyle(ws.getCell(rowIdx, 3), { numFmt: '#,##0' });
      applyCellStyle(ws.getCell(rowIdx, 4), { bold: true, numFmt: '#,##0' });
      applyCellStyle(ws.getCell(rowIdx, 5), {
        fontColor: state.faturado?.updatedAt ? COLOR_TEXT : COLOR_MUTED,
        size: 10,
      });
      rowIdx++;

      ws.getCell(rowIdx, 1).value = 'Devolução';
      ws.getCell(rowIdx, 2).value = state.devolucao?.paletes ?? 0;
      ws.getCell(rowIdx, 3).value = state.devolucao?.fardos ?? 0;
      ws.getCell(rowIdx, 4).value = totals.devolucaoFardos;
      ws.getCell(rowIdx, 5).value = state.devolucao?.updatedAt
        ? formatDateTimeBR(state.devolucao.updatedAt)
        : '—';
      ws.getRow(rowIdx).height = 20;
      applyCellStyle(ws.getCell(rowIdx, 1), { horizontal: 'center', size: 10 });
      applyCellStyle(ws.getCell(rowIdx, 2), { numFmt: '#,##0' });
      applyCellStyle(ws.getCell(rowIdx, 3), { numFmt: '#,##0' });
      applyCellStyle(ws.getCell(rowIdx, 4), { bold: true, numFmt: '#,##0' });
      applyCellStyle(ws.getCell(rowIdx, 5), {
        fontColor: state.devolucao?.updatedAt ? COLOR_TEXT : COLOR_MUTED,
        size: 10,
      });
      rowIdx++;

      const prodDifFill =
        totals.diferencaFisicoSap === 0
          ? COLOR_BG_TOTAL
          : totals.diferencaFisicoSap < 0
            ? COLOR_BG_ERR
            : COLOR_BG_WARN;
      const prodDifColor =
        totals.diferencaFisicoSap === 0
          ? COLOR_GREEN_TEXT
          : totals.diferencaFisicoSap < 0
            ? COLOR_RED_TEXT
            : COLOR_AMBER_TEXT;

      ws.mergeCells(rowIdx, 1, rowIdx, 3);
      ws.getCell(rowIdx, 1).value = 'Diferença (Cont. + Av. − SAP − Fat. − Dev.)';
      ws.getCell(rowIdx, 4).value = totals.diferencaFisicoSap;
      ws.getCell(rowIdx, 5).value =
        totals.diferencaFisicoSap === 0
          ? '✓ Conferido'
          : totals.diferencaFisicoSap < 0
            ? 'Falta'
            : 'Sobra';
      ws.getRow(rowIdx).height = 20;
      styleRange(ws, rowIdx, 1, 3, {
        fill: prodDifFill,
        fontColor: prodDifColor,
        bold: true,
        size: 10,
        horizontal: 'center',
      });
      applyCellStyle(ws.getCell(rowIdx, 4), {
        fill: prodDifFill,
        fontColor: prodDifColor,
        bold: true,
        numFmt: '+#,##0;-#,##0;0',
      });
      applyCellStyle(ws.getCell(rowIdx, 5), {
        fill: prodDifFill,
        fontColor: prodDifColor,
        bold: true,
        size: 10,
      });
      rowIdx++;

      ws.mergeCells(rowIdx, 1, rowIdx, 5);
      ws.getCell(rowIdx, 1).value = 'MOVIMENTOS DO DIA';
      ws.getRow(rowIdx).height = 20;
      styleRange(ws, rowIdx, 1, 5, {
        fill: COLOR_BG_SECTION,
        bold: true,
        size: 10,
        horizontal: 'left',
      });
      rowIdx++;

      if (orderedMovements.length === 0) {
        ws.mergeCells(rowIdx, 1, rowIdx, 5);
        ws.getCell(rowIdx, 1).value = 'Nenhum movimento lançado';
        ws.getRow(rowIdx).height = 20;
        styleRange(ws, rowIdx, 1, 5, {
          fontColor: COLOR_MUTED,
          size: 10,
          horizontal: 'center',
        });
        rowIdx++;
      } else {
        for (const mov of orderedMovements) {
          const movBales = calcBales(mov.paletes, mov.fardos, totals.fardosPorPalete);
          ws.getCell(rowIdx, 1).value = getMovementLabel(mov.tipo);
          ws.getCell(rowIdx, 2).value = mov.paletes;
          ws.getCell(rowIdx, 3).value = mov.fardos;
          ws.getCell(rowIdx, 4).value = movBales;
          ws.getCell(rowIdx, 5).value = formatDateTimeBR(mov.timestamp);
          ws.getRow(rowIdx).height = 20;

          applyCellStyle(ws.getCell(rowIdx, 1), {
            bold: true,
            fontColor: getMovementArgb(mov.tipo),
            horizontal: 'left',
          });
          applyCellStyle(ws.getCell(rowIdx, 2), { numFmt: '#,##0' });
          applyCellStyle(ws.getCell(rowIdx, 3), { numFmt: '#,##0' });
          applyCellStyle(ws.getCell(rowIdx, 4), { bold: true, numFmt: '#,##0' });
          applyCellStyle(ws.getCell(rowIdx, 5), { size: 10 });
          rowIdx++;
        }
      }

      const typeTotals: Array<{
        label: string;
        value: number;
        count: number;
        color: string;
      }> = [
        {
          label: 'Total Entradas',
          value: totals.entradasFardos,
          count: totals.entradasCount,
          color: COLOR_ENTRADA,
        },
        {
          label: 'Total Saídas',
          value: totals.saidasFardos,
          count: totals.saidasCount,
          color: COLOR_SAIDA,
        },
        {
          label: 'Total Avarias',
          value: totals.avariasFardos,
          count: totals.avariasCount,
          color: COLOR_AVARIA,
        },
      ];

      for (const tt of typeTotals) {
        ws.mergeCells(rowIdx, 1, rowIdx, 3);
        ws.getCell(rowIdx, 1).value = tt.label;
        ws.getCell(rowIdx, 4).value = tt.value;
        ws.getCell(rowIdx, 5).value =
          tt.label === 'Total Avarias' && totals.avariasFisicoFardos > 0
            ? `${tt.count} lançamento(s) + est. físico`
            : `${tt.count} lançamento(s)`;
        ws.getRow(rowIdx).height = 20;

        styleRange(ws, rowIdx, 1, 3, {
          fill: COLOR_BG_SECTION,
          fontColor: tt.color,
          bold: true,
          horizontal: 'center',
        });
        applyCellStyle(ws.getCell(rowIdx, 4), {
          fill: COLOR_BG_SECTION,
          bold: true,
          numFmt: '#,##0',
        });
        applyCellStyle(ws.getCell(rowIdx, 5), {
          fill: COLOR_BG_SECTION,
          fontColor: COLOR_MUTED,
          size: 10,
        });
        rowIdx++;
      }

      if (!state.somarAoSap && totals.estoqueSapFardos > 0) {
        if (totals.faltaSapFardos > 0) {
          const palStr = formatFaltaPalExpr(
            totals.faltaPaletes.completos,
            totals.faltaPaletes.restantes,
            totals.faltaPaletes.necessarios,
          );
          const ratioStr = formatVehicleRatioExpr(totals.faltaFrota);
          const warnStr =
            totals.faltaFrota.semVeiculo > 0
              ? `⚠ ${formatNumberBR(totals.faltaFrota.semVeiculo)} pal sem veículo`
              : '';

          ws.getCell(rowIdx, 1).value = 'Falta p/ completar SAP';
          ws.getCell(rowIdx, 2).value = palStr;
          ws.getCell(rowIdx, 3).value = ratioStr;
          ws.getCell(rowIdx, 4).value = -totals.faltaSapFardos;
          ws.getCell(rowIdx, 5).value = warnStr;
          ws.getRow(rowIdx).height = ratioStr.length > 42 ? 32 : 24;

          applyCellStyle(ws.getCell(rowIdx, 1), {
            fill: COLOR_BG_WARN,
            fontColor: COLOR_AMBER_TEXT,
            bold: true,
            size: 10,
            wrapText: true,
          });
          applyCellStyle(ws.getCell(rowIdx, 2), {
            fill: COLOR_BG_WARN,
            fontColor: COLOR_AMBER_TEXT,
            bold: true,
            size: 10,
            wrapText: true,
          });
          applyCellStyle(ws.getCell(rowIdx, 3), {
            fill: COLOR_BG_WARN,
            fontColor: COLOR_AMBER_TEXT,
            bold: true,
            size: 10,
            wrapText: true,
          });
          applyCellStyle(ws.getCell(rowIdx, 4), {
            fill: COLOR_BG_WARN,
            fontColor: COLOR_RED_TEXT,
            bold: true,
            numFmt: '+#,##0;-#,##0;0',
          });
          applyCellStyle(ws.getCell(rowIdx, 5), {
            fill: COLOR_BG_WARN,
            fontColor: totals.faltaFrota.semVeiculo > 0 ? COLOR_RED_TEXT : COLOR_AMBER_TEXT,
            bold: totals.faltaFrota.semVeiculo > 0,
            size: 9,
            wrapText: true,
          });
          rowIdx++;
        } else if (totals.excedenteSapFardos > 0) {
          const fpp = totals.fardosPorPalete || product.defaultFardosPorPalete || 1;
          const sobraPal = calcPalletBreakdown(totals.excedenteSapFardos, fpp);

          ws.getCell(rowIdx, 1).value = 'Sobra vs SAP';
          ws.getCell(rowIdx, 2).value = `${formatNumberBR(sobraPal.completos)} pal + ${formatNumberBR(sobraPal.restantes)} fd`;
          ws.getCell(rowIdx, 3).value = '—';
          ws.getCell(rowIdx, 4).value = totals.excedenteSapFardos;
          ws.getCell(rowIdx, 5).value = '';
          ws.getRow(rowIdx).height = 22;

          applyCellStyle(ws.getCell(rowIdx, 1), {
            fill: COLOR_BG_WARN,
            fontColor: COLOR_AMBER_TEXT,
            bold: true,
            size: 10,
          });
          applyCellStyle(ws.getCell(rowIdx, 2), {
            fill: COLOR_BG_WARN,
            fontColor: COLOR_AMBER_TEXT,
            bold: true,
            size: 10,
          });
          applyCellStyle(ws.getCell(rowIdx, 3), {
            fill: COLOR_BG_WARN,
            fontColor: COLOR_MUTED,
            size: 10,
          });
          applyCellStyle(ws.getCell(rowIdx, 4), {
            fill: COLOR_BG_WARN,
            fontColor: COLOR_AMBER_TEXT,
            bold: true,
            numFmt: '+#,##0;-#,##0;0',
          });
          applyCellStyle(ws.getCell(rowIdx, 5), {
            fill: COLOR_BG_WARN,
            fontColor: COLOR_AMBER_TEXT,
            size: 9,
          });
          rowIdx++;
        } else {
          ws.mergeCells(rowIdx, 1, rowIdx, 5);
          ws.getCell(rowIdx, 1).value = '✓ Conferido';
          ws.getRow(rowIdx).height = 20;
          styleRange(ws, rowIdx, 1, 5, {
            fill: COLOR_BG_TOTAL,
            fontColor: COLOR_GREEN_TEXT,
            bold: true,
            size: 10,
            horizontal: 'center',
          });
          rowIdx++;
        }
      }

      ws.mergeCells(rowIdx, 1, rowIdx, 3);
      ws.getCell(rowIdx, 1).value = state.somarAoSap ? 'TOTAL (Físico + SAP)' : 'ESTOQUE FÍSICO TOTAL';
      ws.getCell(rowIdx, 4).value = totals.totalFardos;
      ws.getCell(rowIdx, 5).value = state.lastModifiedAt
        ? formatDateTimeBR(state.lastModifiedAt)
        : 'Sem lançamentos';
      ws.getRow(rowIdx).height = 24;

      styleRange(ws, rowIdx, 1, 3, {
        fill: COLOR_BG_TOTAL,
        bold: true,
        horizontal: 'center',
      });
      applyCellStyle(ws.getCell(rowIdx, 4), {
        fill: COLOR_BG_TOTAL,
        bold: true,
        size: 13,
        numFmt: '#,##0',
      });
      applyCellStyle(ws.getCell(rowIdx, 5), {
        fill: COLOR_BG_TOTAL,
        fontColor: state.lastModifiedAt ? COLOR_TEXT : COLOR_MUTED,
        size: 10,
      });
      rowIdx++;
    }

    // ===== ABA 2: CONCILIAÇÃO =====
    const ws2 = workbook.addWorksheet('Conciliação', {
      views: [{ showGridLines: false, state: 'frozen', ySplit: 1 }],
      pageSetup: {
        orientation: 'landscape',
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
      },
    });

    ws2.columns = [
      { width: 10 },
      { width: 28 },
      { width: 7 },
      { width: 12 },
      { width: 13 },
      { width: 11 },
      { width: 11 },
      { width: 13 },
      { width: 10 },
      { width: 13 },
      { width: 12 },
      { width: 12 },
      { width: 11 },
      { width: 14 },
      { width: 13 },
      { width: 17 },
      { width: 10 },
      { width: 10 },
      { width: 17 },
      { width: 15 },
      { width: 17 },
    ];

    const headers2 = [
      'CÓDIGO',
      'DESC ITEM',
      'UN',
      'PALETIZAÇÃO',
      'EST. FÍSICO',
      'ENTRADAS',
      'SAÍDAS',
      'CONTAGEM',
      'AVARIA',
      'ESTOQUE SAP',
      'FATURADO',
      'DEVOLUÇÃO',
      'SOMAR SAP',
      'DIFERENÇA',
      'FALTA (FD)',
      'PALETES',
      'CARRETAS',
      'TRUKS',
      'SOBRA',
      'SOBRA SAP (FD)',
      'SOBRA SAP (PAL)',
    ];

    ws2.getRow(1).height = 28;
    headers2.forEach((h, idx) => {
      applyCellStyle(ws2.getCell(1, idx + 1), {
        fill: COLOR_NAVY,
        fontColor: COLOR_WHITE,
        bold: true,
        size: 9,
        wrapText: true,
      });
      ws2.getCell(1, idx + 1).value = h;
    });

    let r2 = 2;
    let sumFisIni2 = 0;
    let sumEnt2 = 0;
    let sumSai2 = 0;
    let sumFisTot2 = 0;
    let sumAv2 = 0;
    let sumSap2 = 0;
    let sumFat2 = 0;
    let sumDev2 = 0;
    let sumDif2 = 0;
    let sumFaltaFd2 = 0;
    let sumFaltaPal2 = 0;
    let sumCarretas2 = 0;
    let sumTruks2 = 0;
    let sumSobraFd2 = 0;

    for (const product of products) {
      const state = items[product.codigo];
      if (!state) continue;
      const t = computeItemTotals(state, loadsConfig);
      const fpp = t.fardosPorPalete || product.defaultFardosPorPalete || 1;
      const sobraPal = calcPalletBreakdown(t.excedenteSapFardos, fpp);
      const difVal = t.diferencaFisicoSap;
      const hasFleetSobra =
        t.faltaSapFardos > 0 &&
        (t.faltaFrota.sobraPaletes > 0 || t.faltaFrota.sobraFardosSoltos > 0);
      const fleetSobraText = hasFleetSobra
        ? formatShortPalExpr(t.faltaFrota.sobraPaletes, t.faltaFrota.sobraFardosSoltos)
        : '—';

      ws2.getRow(r2).height = 22;
      ws2.getCell(r2, 1).value = product.codigo;
      ws2.getCell(r2, 2).value = product.descricao;
      ws2.getCell(r2, 3).value = product.unidade ?? '';
      ws2.getCell(r2, 4).value = t.fardosPorPalete;
      ws2.getCell(r2, 5).value = t.estoqueFisicoInicialFardos;
      ws2.getCell(r2, 6).value = t.entradasFardos;
      ws2.getCell(r2, 7).value = t.saidasFardos;
      ws2.getCell(r2, 8).value = t.estoqueFisicoTotalFardos;
      ws2.getCell(r2, 9).value = t.avariasFardos;
      ws2.getCell(r2, 10).value = t.estoqueSapFardos;
      ws2.getCell(r2, 11).value = t.faturadoFardos;
      ws2.getCell(r2, 12).value = t.devolucaoFardos;
      ws2.getCell(r2, 13).value = state.somarAoSap ? 'Sim' : 'Não';
      ws2.getCell(r2, 14).value = difVal;
      ws2.getCell(r2, 15).value = t.faltaSapFardos;
      ws2.getCell(r2, 16).value =
        t.faltaSapFardos > 0
          ? formatShortPalExpr(t.faltaPaletes.completos, t.faltaPaletes.restantes)
          : '—';
      ws2.getCell(r2, 17).value = t.faltaSapFardos > 0 ? t.faltaFrota.carretas : 0;
      ws2.getCell(r2, 18).value = t.faltaSapFardos > 0 ? t.faltaFrota.truks : 0;
      ws2.getCell(r2, 19).value = fleetSobraText;
      ws2.getCell(r2, 20).value = t.excedenteSapFardos;
      ws2.getCell(r2, 21).value =
        t.excedenteSapFardos > 0
          ? formatShortPalExpr(sobraPal.completos, sobraPal.restantes)
          : '—';

      applyCellStyle(ws2.getCell(r2, 1), { bold: true, size: 10 });
      applyCellStyle(ws2.getCell(r2, 2), { horizontal: 'left', size: 10 });
      applyCellStyle(ws2.getCell(r2, 3), { size: 10 });
      applyCellStyle(ws2.getCell(r2, 4), { size: 10, numFmt: '#,##0' });
      applyCellStyle(ws2.getCell(r2, 5), { size: 10, numFmt: '#,##0' });
      applyCellStyle(ws2.getCell(r2, 6), { size: 10, numFmt: '#,##0' });
      applyCellStyle(ws2.getCell(r2, 7), { size: 10, numFmt: '#,##0' });
      applyCellStyle(ws2.getCell(r2, 8), {
        fill: COLOR_BG_SECTION,
        bold: true,
        size: 10,
        numFmt: '#,##0',
      });
      applyCellStyle(ws2.getCell(r2, 9), { size: 10, numFmt: '#,##0' });
      applyCellStyle(ws2.getCell(r2, 10), {
        fill: COLOR_BG_SECTION,
        bold: true,
        size: 10,
        numFmt: '#,##0',
      });
      applyCellStyle(ws2.getCell(r2, 11), { size: 10, numFmt: '#,##0' });
      applyCellStyle(ws2.getCell(r2, 12), { size: 10, numFmt: '#,##0' });
      applyCellStyle(ws2.getCell(r2, 13), { size: 10 });

      const difFill =
        difVal === 0 ? COLOR_BG_TOTAL : difVal < 0 ? COLOR_BG_ERR : COLOR_BG_WARN;
      const difColor =
        difVal === 0 ? COLOR_GREEN_TEXT : difVal < 0 ? COLOR_RED_TEXT : COLOR_AMBER_TEXT;

      applyCellStyle(ws2.getCell(r2, 14), {
        fill: difFill,
        fontColor: difColor,
        bold: true,
        size: 10,
        numFmt: '+#,##0;-#,##0;0',
      });

      const faltaFill = t.faltaSapFardos > 0 ? COLOR_BG_WARN : undefined;
      const faltaColor = t.faltaSapFardos > 0 ? COLOR_AMBER_TEXT : COLOR_MUTED;
      applyCellStyle(ws2.getCell(r2, 15), {
        fill: faltaFill,
        fontColor: faltaColor,
        bold: t.faltaSapFardos > 0,
        size: 10,
        numFmt: '#,##0',
      });
      applyCellStyle(ws2.getCell(r2, 16), {
        fill: faltaFill,
        fontColor: faltaColor,
        bold: t.faltaSapFardos > 0,
        size: 10,
      });
      applyCellStyle(ws2.getCell(r2, 17), {
        fill: t.faltaFrota.carretas > 0 ? COLOR_BG_WARN : undefined,
        fontColor: t.faltaFrota.carretas > 0 ? COLOR_AMBER_TEXT : COLOR_MUTED,
        bold: t.faltaFrota.carretas > 0,
        size: 10,
        numFmt: '#,##0',
      });
      applyCellStyle(ws2.getCell(r2, 18), {
        fill: t.faltaFrota.truks > 0 ? COLOR_BG_WARN : undefined,
        fontColor: t.faltaFrota.truks > 0 ? COLOR_AMBER_TEXT : COLOR_MUTED,
        bold: t.faltaFrota.truks > 0,
        size: 10,
        numFmt: '#,##0',
      });
      applyCellStyle(ws2.getCell(r2, 19), {
        fill: hasFleetSobra ? COLOR_BG_WARN : undefined,
        fontColor: hasFleetSobra ? COLOR_AMBER_TEXT : COLOR_MUTED,
        bold: hasFleetSobra,
        size: 10,
      });

      const sobraFill = t.excedenteSapFardos > 0 ? COLOR_BG_WARN : undefined;
      const sobraColor = t.excedenteSapFardos > 0 ? COLOR_AMBER_TEXT : COLOR_MUTED;
      applyCellStyle(ws2.getCell(r2, 20), {
        fill: sobraFill,
        fontColor: sobraColor,
        bold: t.excedenteSapFardos > 0,
        size: 10,
        numFmt: '+#,##0;-#,##0;0',
      });
      applyCellStyle(ws2.getCell(r2, 21), {
        fill: sobraFill,
        fontColor: sobraColor,
        bold: t.excedenteSapFardos > 0,
        size: 10,
      });

      sumFisIni2 += t.estoqueFisicoInicialFardos;
      sumEnt2 += t.entradasFardos;
      sumSai2 += t.saidasFardos;
      sumFisTot2 += t.estoqueFisicoTotalFardos;
      sumAv2 += t.avariasFardos;
      sumSap2 += t.estoqueSapFardos;
      sumFat2 += t.faturadoFardos;
      sumDev2 += t.devolucaoFardos;
      sumDif2 += difVal;
      sumFaltaFd2 += t.faltaSapFardos;
      sumFaltaPal2 += t.faltaPaletes.necessarios;
      sumCarretas2 += t.faltaSapFardos > 0 ? t.faltaFrota.carretas : 0;
      sumTruks2 += t.faltaSapFardos > 0 ? t.faltaFrota.truks : 0;
      sumSobraFd2 += t.excedenteSapFardos;

      r2++;
    }

    ws2.mergeCells(r2, 1, r2, 4);
    ws2.getCell(r2, 1).value = 'TOTAL';
    ws2.getRow(r2).height = 22;
    styleRange(ws2, r2, 1, 4, { fill: COLOR_BG_TOTAL, bold: true, size: 10 });

    const sumDifFill2 =
      sumDif2 === 0 ? COLOR_BG_TOTAL : sumDif2 < 0 ? COLOR_BG_ERR : COLOR_BG_WARN;
    const sumDifColor2 =
      sumDif2 === 0 ? COLOR_GREEN_TEXT : sumDif2 < 0 ? COLOR_RED_TEXT : COLOR_AMBER_TEXT;

    const totals2: Array<{
      col: number;
      val: number | string;
      numFmt?: string;
      fill?: string;
      fontColor?: string;
    }> = [
      { col: 5, val: sumFisIni2, numFmt: '#,##0' },
      { col: 6, val: sumEnt2, numFmt: '#,##0' },
      { col: 7, val: sumSai2, numFmt: '#,##0' },
      { col: 8, val: sumFisTot2, numFmt: '#,##0' },
      { col: 9, val: sumAv2, numFmt: '#,##0' },
      { col: 10, val: sumSap2, numFmt: '#,##0' },
      { col: 11, val: sumFat2, numFmt: '#,##0' },
      { col: 12, val: sumDev2, numFmt: '#,##0' },
      { col: 13, val: '' },
      {
        col: 14,
        val: sumDif2,
        numFmt: '+#,##0;-#,##0;0',
        fill: sumDifFill2,
        fontColor: sumDifColor2,
      },
      {
        col: 15,
        val: sumFaltaFd2,
        numFmt: '#,##0',
        fill: sumFaltaFd2 > 0 ? COLOR_BG_WARN : COLOR_BG_TOTAL,
        fontColor: sumFaltaFd2 > 0 ? COLOR_AMBER_TEXT : COLOR_TEXT,
      },
      {
        col: 16,
        val: sumFaltaPal2,
        numFmt: '#,##0" pal"',
        fill: sumFaltaFd2 > 0 ? COLOR_BG_WARN : COLOR_BG_TOTAL,
        fontColor: sumFaltaFd2 > 0 ? COLOR_AMBER_TEXT : COLOR_TEXT,
      },
      {
        col: 17,
        val: sumCarretas2,
        numFmt: '#,##0',
        fill: sumCarretas2 > 0 ? COLOR_BG_WARN : COLOR_BG_TOTAL,
        fontColor: sumCarretas2 > 0 ? COLOR_AMBER_TEXT : COLOR_TEXT,
      },
      {
        col: 18,
        val: sumTruks2,
        numFmt: '#,##0',
        fill: sumTruks2 > 0 ? COLOR_BG_WARN : COLOR_BG_TOTAL,
        fontColor: sumTruks2 > 0 ? COLOR_AMBER_TEXT : COLOR_TEXT,
      },
      { col: 19, val: '—' },
      {
        col: 20,
        val: sumSobraFd2,
        numFmt: '+#,##0;-#,##0;0',
        fill: sumSobraFd2 > 0 ? COLOR_BG_WARN : COLOR_BG_TOTAL,
        fontColor: sumSobraFd2 > 0 ? COLOR_AMBER_TEXT : COLOR_TEXT,
      },
      { col: 21, val: '' },
    ];
    for (const cellDef of totals2) {
      ws2.getCell(r2, cellDef.col).value = cellDef.val;
      applyCellStyle(ws2.getCell(r2, cellDef.col), {
        fill: cellDef.fill ?? COLOR_BG_TOTAL,
        fontColor: cellDef.fontColor ?? COLOR_TEXT,
        bold: true,
        size: 10,
        numFmt: cellDef.numFmt,
      });
    }
    r2 += 2;

    ws2.mergeCells(r2, 1, r2, 21);
    ws2.getCell(r2, 1).value =
      `Carreta: cap. ${loadsConfig.carretaPaletes} pal · TRUK: cap. ${loadsConfig.trukPaletes} pal`;
    applyCellStyle(ws2.getCell(r2, 1), {
      horizontal: 'left',
      fontColor: COLOR_MUTED,
      size: 9,
      border: false,
    });

    // ===== ABA 3: FATURADO =====
    addFaturadoWorksheet(workbook, products, items, loadsConfig);

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    triggerDownload(blob, `conferencia_${todayKey}.xlsx`);
    return 'xlsx';
  } catch {
    exportFallbackCsv(products, items, loadsConfig, todayKey);
    return 'csv';
  }
}

function addFaturadoWorksheet(
  workbook: ExcelJS.Workbook,
  products: FixedProduct[],
  items: Record<string, ProductItemState>,
  loadsConfig: LoadsConfig,
) {
  const ws = workbook.addWorksheet('Faturado', {
    views: [{ showGridLines: false, state: 'frozen', ySplit: 1 }],
    pageSetup: {
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  ws.columns = [
    { width: 11 },
    { width: 30 },
    { width: 8 },
    { width: 13 },
    { width: 14 },
    { width: 14 },
    { width: 12 },
    { width: 14 },
    { width: 14 },
    { width: 15 },
  ];

  const headers = [
    'Código',
    'Descrição',
    'Un',
    'Paletização',
    'Estoque SAP',
    'Contagem',
    'Avaria',
    'Faturado',
    'Devolução',
    'Diferença',
  ];

  ws.getRow(1).height = 26;
  headers.forEach((h, idx) => {
    applyCellStyle(ws.getCell(1, idx + 1), {
      fill: COLOR_NAVY,
      fontColor: COLOR_WHITE,
      bold: true,
      size: 10,
    });
    ws.getCell(1, idx + 1).value = h;
  });

  let rowIdx = 2;
  let sumSap = 0;
  let sumContagem = 0;
  let sumAvaria = 0;
  let sumFaturado = 0;
  let sumDevolucao = 0;
  let sumDiferenca = 0;

  for (const product of products) {
    const state = items[product.codigo] ?? createEmptyItemState(product);
    const t = computeItemTotals(state, loadsConfig);
    const dif = t.diferencaFisicoSap;

    sumSap += t.estoqueSapFardos;
    sumContagem += t.estoqueFisicoTotalFardos;
    sumAvaria += t.avariasFardos;
    sumFaturado += t.faturadoFardos;
    sumDevolucao += t.devolucaoFardos;
    sumDiferenca += dif;

    ws.getRow(rowIdx).height = 21;
    ws.getCell(rowIdx, 1).value = product.codigo;
    ws.getCell(rowIdx, 2).value = product.descricao;
    ws.getCell(rowIdx, 3).value = product.unidade ?? '';
    ws.getCell(rowIdx, 4).value = t.fardosPorPalete;
    ws.getCell(rowIdx, 5).value = t.estoqueSapFardos;
    ws.getCell(rowIdx, 6).value = t.estoqueFisicoTotalFardos;
    ws.getCell(rowIdx, 7).value = t.avariasFardos;
    ws.getCell(rowIdx, 8).value = t.faturadoFardos;
    ws.getCell(rowIdx, 9).value = t.devolucaoFardos;
    ws.getCell(rowIdx, 10).value = dif;

    applyCellStyle(ws.getCell(rowIdx, 1), { bold: true, size: 10 });
    applyCellStyle(ws.getCell(rowIdx, 2), { horizontal: 'left', size: 10 });
    applyCellStyle(ws.getCell(rowIdx, 3), { size: 10 });
    applyCellStyle(ws.getCell(rowIdx, 4), { size: 10, numFmt: '#,##0' });
    applyCellStyle(ws.getCell(rowIdx, 5), { bold: true, size: 10, numFmt: '#,##0' });
    applyCellStyle(ws.getCell(rowIdx, 6), { bold: true, size: 10, numFmt: '#,##0' });
    applyCellStyle(ws.getCell(rowIdx, 7), {
      fontColor: COLOR_AVARIA,
      bold: true,
      size: 10,
      numFmt: '#,##0',
    });
    applyCellStyle(ws.getCell(rowIdx, 8), { size: 10, numFmt: '#,##0' });
    applyCellStyle(ws.getCell(rowIdx, 9), { size: 10, numFmt: '#,##0' });

    const difFill = dif === 0 ? COLOR_BG_TOTAL : dif < 0 ? COLOR_BG_ERR : COLOR_BG_WARN;
    const difColor =
      dif === 0 ? COLOR_GREEN_TEXT : dif < 0 ? COLOR_RED_TEXT : COLOR_AMBER_TEXT;
    applyCellStyle(ws.getCell(rowIdx, 10), {
      fill: difFill,
      fontColor: difColor,
      bold: true,
      size: 10,
      numFmt: '+#,##0;-#,##0;0',
    });

    rowIdx++;
  }

  ws.mergeCells(rowIdx, 1, rowIdx, 4);
  ws.getCell(rowIdx, 1).value = 'TOTAL';
  ws.getRow(rowIdx).height = 23;
  styleRange(ws, rowIdx, 1, 4, { fill: COLOR_BG_SECTION, bold: true, size: 10 });

  const sumDifFill =
    sumDiferenca === 0 ? COLOR_BG_TOTAL : sumDiferenca < 0 ? COLOR_BG_ERR : COLOR_BG_WARN;
  const sumDifColor =
    sumDiferenca === 0
      ? COLOR_GREEN_TEXT
      : sumDiferenca < 0
        ? COLOR_RED_TEXT
        : COLOR_AMBER_TEXT;

  const totalCells: Array<{
    col: number;
    val: number;
    fill?: string;
    fontColor?: string;
    numFmt?: string;
  }> = [
    { col: 5, val: sumSap },
    { col: 6, val: sumContagem },
    { col: 7, val: sumAvaria, fontColor: COLOR_AVARIA },
    { col: 8, val: sumFaturado },
    { col: 9, val: sumDevolucao },
    {
      col: 10,
      val: sumDiferenca,
      fill: sumDifFill,
      fontColor: sumDifColor,
      numFmt: '+#,##0;-#,##0;0',
    },
  ];
  for (const c of totalCells) {
    ws.getCell(rowIdx, c.col).value = c.val;
    applyCellStyle(ws.getCell(rowIdx, c.col), {
      fill: c.fill ?? COLOR_BG_SECTION,
      fontColor: c.fontColor ?? COLOR_TEXT,
      bold: true,
      size: 10,
      numFmt: c.numFmt ?? '#,##0',
    });
  }
}

export async function exportFaturadoToExcel(
  products: FixedProduct[],
  items: Record<string, ProductItemState>,
  loadsConfig: LoadsConfig,
): Promise<'xlsx' | 'csv'> {
  const now = new Date();
  const todayKey = getTodayKey(now);

  try {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Módulo de Conferência';
    workbook.created = now;

    addFaturadoWorksheet(workbook, products, items, loadsConfig);

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    triggerDownload(blob, `faturado_${todayKey}.xlsx`);
    return 'xlsx';
  } catch {
    const csvRows: string[][] = [
      [
        'Código',
        'Descrição',
        'Un',
        'Paletização',
        'Estoque SAP',
        'Contagem',
        'Avaria',
        'Faturado',
        'Devolução',
        'Diferença',
      ],
    ];
    let sumSap = 0;
    let sumContagem = 0;
    let sumAvaria = 0;
    let sumFaturado = 0;
    let sumDevolucao = 0;
    let sumDiferenca = 0;

    for (const product of products) {
      const state = items[product.codigo] ?? createEmptyItemState(product);
      const t = computeItemTotals(state, loadsConfig);
      sumSap += t.estoqueSapFardos;
      sumContagem += t.estoqueFisicoTotalFardos;
      sumAvaria += t.avariasFardos;
      sumFaturado += t.faturadoFardos;
      sumDevolucao += t.devolucaoFardos;
      sumDiferenca += t.diferencaFisicoSap;
      csvRows.push([
        product.codigo,
        product.descricao,
        product.unidade ?? '',
        String(t.fardosPorPalete),
        String(t.estoqueSapFardos),
        String(t.estoqueFisicoTotalFardos),
        String(t.avariasFardos),
        String(t.faturadoFardos),
        String(t.devolucaoFardos),
        formatDiffSigned(t.diferencaFisicoSap),
      ]);
    }
    csvRows.push([
      'TOTAL',
      '',
      '',
      '',
      String(sumSap),
      String(sumContagem),
      String(sumAvaria),
      String(sumFaturado),
      String(sumDevolucao),
      formatDiffSigned(sumDiferenca),
    ]);

    const csvContent =
      '\uFEFF' +
      csvRows
        .map((line) =>
          line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(';'),
        )
        .join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    triggerDownload(blob, `faturado_${todayKey}.csv`);
    return 'csv';
  }
}
