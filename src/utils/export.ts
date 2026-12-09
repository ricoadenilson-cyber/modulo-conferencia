import ExcelJS from 'exceljs';
import type {
  FixedProduct,
  LoadsConfig,
  MovementType,
  ProductItemState,
} from '../types/inventory';
import {
  calcBales,
  computeItemTotals,
  formatDateBR,
  formatDateTimeBR,
  formatNumberBR,
  formatTimeBR,
  getMovementLabel,
  getTodayKey,
} from './formatters';

export function buildCopySummary(
  products: FixedProduct[],
  items: Record<string, ProductItemState>,
  loadsConfig: LoadsConfig,
): string {
  const todayStr = formatDateBR(new Date());
  const lines: string[] = [`Conferência ${todayStr} (em fardos)`];

  let grandTotal = 0;
  let totalFaltaSap = 0;

  for (const product of products) {
    const state = items[product.codigo];
    if (!state) continue;
    const totals = computeItemTotals(state, loadsConfig);
    grandTotal += totals.totalFardos;
    totalFaltaSap += totals.faltaSapFardos;

    const lastStr = state.lastModifiedAt ? formatTimeBR(state.lastModifiedAt) : '--:--';
    const sapMode = state.somarAoSap ? 'Fís+SAP' : 'SAP sep.';
    const faltaTxt =
      !state.somarAoSap && totals.faltaSapFardos > 0
        ? ` | Falta SAP ${formatNumberBR(totals.faltaSapFardos)} fd (${totals.faltaPaletes.necessarios} pal: ${totals.faltaFrota.carretas} carr, ${totals.faltaFrota.truks} TRUK)`
        : '';

    lines.push(
      `${product.codigo} ${product.descricao} | Est.Fís ${formatNumberBR(totals.estoqueFisicoInicialFardos)} | Av.Fís ${formatNumberBR(totals.avariasFisicoFardos)} | E ${formatNumberBR(totals.entradasFardos)} (${totals.entradasCount}) | S ${formatNumberBR(totals.saidasFardos)} (${totals.saidasCount}) | Av.Tot ${formatNumberBR(totals.avariasFardos)} | Fís.Total ${formatNumberBR(totals.estoqueFisicoTotalFardos)} | SAP ${formatNumberBR(totals.estoqueSapFardos)} (${sapMode}) | Total ${formatNumberBR(totals.totalFardos)}${faltaTxt} | Últ. ${lastStr}`,
    );
  }

  lines.push(`TOTAL GERAL: ${formatNumberBR(grandTotal)}`);
  if (totalFaltaSap > 0) {
    lines.push(`FALTA P/ COMPLETAR SAP: ${formatNumberBR(totalFaltaSap)} fardos`);
  }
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
  } = {},
) {
  cell.alignment = {
    horizontal: options.horizontal ?? 'center',
    vertical: 'middle',
    wrapText: false,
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
    ['Avarias identificadas (abatem falta)', String(totalAvarias)],
    ['Estoque SAP (informado)', String(totalSap)],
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
    if (!state.somarAoSap && totals.faltaSapFardos > 0) {
      rows.push([
        'Falta p/ Estoque SAP',
        `${totals.faltaPaletes.completos} (+${totals.faltaPaletes.restantes} fd)`,
        `${totals.faltaPaletes.necessarios} pal`,
        String(totals.faltaSapFardos),
        `${totals.faltaFrota.carretas} carreta(s) + ${totals.faltaFrota.truks} TRUK(s)`,
      ]);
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
      fill?: string;
      bold?: boolean;
    }> = [
      { label: 'Estoque físico (bons)', value: totalFisicoInicial },
      { label: '+ Entradas', value: totalEntradas, fontColor: COLOR_ENTRADA, bold: true },
      { label: '− Saídas', value: totalSaidas, fontColor: COLOR_SAIDA, bold: true },
      { label: 'Avarias identificadas (abatem falta)', value: totalAvarias, fontColor: COLOR_AVARIA, bold: true },
      { label: 'Estoque SAP (informado)', value: totalSap },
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
        fontColor: COLOR_TEXT,
        bold: sRow.bold ?? false,
        horizontal: 'center',
        numFmt: '#,##0',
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

      if (!state.somarAoSap && totals.faltaSapFardos > 0) {
        ws.getCell(rowIdx, 1).value = 'Falta p/ Estoque SAP';
        ws.getCell(rowIdx, 2).value =
          `${totals.faltaPaletes.completos} pal + ${totals.faltaPaletes.restantes} fd`;
        ws.getCell(rowIdx, 3).value = `${totals.faltaPaletes.necessarios} pal`;
        ws.getCell(rowIdx, 4).value = totals.faltaSapFardos;
        ws.getCell(rowIdx, 5).value =
          `${totals.faltaFrota.carretas} carr. + ${totals.faltaFrota.truks} TRUK`;
        ws.getRow(rowIdx).height = 21;

        applyCellStyle(ws.getCell(rowIdx, 1), {
          fill: COLOR_BG_WARN,
          fontColor: COLOR_AMBER_TEXT,
          bold: true,
          size: 10,
        });
        applyCellStyle(ws.getCell(rowIdx, 2), {
          fill: COLOR_BG_WARN,
          fontColor: COLOR_AMBER_TEXT,
          size: 10,
        });
        applyCellStyle(ws.getCell(rowIdx, 3), {
          fill: COLOR_BG_WARN,
          fontColor: COLOR_AMBER_TEXT,
          bold: true,
          size: 10,
        });
        applyCellStyle(ws.getCell(rowIdx, 4), {
          fill: COLOR_BG_WARN,
          fontColor: COLOR_AMBER_TEXT,
          bold: true,
          numFmt: '#,##0',
        });
        applyCellStyle(ws.getCell(rowIdx, 5), {
          fill: COLOR_BG_WARN,
          fontColor: COLOR_AMBER_TEXT,
          bold: true,
          size: 10,
        });
        rowIdx++;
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
      { width: 12 },
      { width: 11 },
      { width: 10 },
      { width: 13 },
      { width: 13 },
      { width: 11 },
      { width: 13 },
      { width: 13 },
      { width: 12 },
      { width: 18 },
    ];

    const headers2 = [
      'CÓDIGO',
      'DESC ITEM',
      'UN',
      'PALETIZAÇÃO',
      'EST. FÍSICO',
      'DEVOLUÇÃO',
      'FATURADO',
      'AVARIA',
      'FÍSICO CONTADO',
      'ESTOQUE SAP',
      'SOMAR SAP',
      'DIF. PENDENTE',
      'FALTA NÃO EXPL.',
      'FALTA (PAL)',
      'CARRETA / TRUK',
    ];

    ws2.getRow(1).height = 24;
    headers2.forEach((h, idx) => {
      applyCellStyle(ws2.getCell(1, idx + 1), {
        fill: COLOR_NAVY,
        fontColor: COLOR_WHITE,
        bold: true,
        size: 10,
      });
      ws2.getCell(1, idx + 1).value = h;
    });

    let r2 = 2;
    let sumFisIni2 = 0;
    let sumDev2 = 0;
    let sumFat2 = 0;
    let sumAv2 = 0;
    let sumFisTot2 = 0;
    let sumSap2 = 0;
    let sumDif2 = 0;
    let sumFaltaFd2 = 0;
    let sumFaltaPal2 = 0;

    for (const product of products) {
      const state = items[product.codigo];
      if (!state) continue;
      const t = computeItemTotals(state, loadsConfig);
      const hasComparable = t.estoqueSapFardos > 0 || t.estoqueFisicoTotalFardos !== 0;
      const difVal = hasComparable ? t.diferencaFisicoSap : null;

      ws2.getRow(r2).height = 20;
      ws2.getCell(r2, 1).value = product.codigo;
      ws2.getCell(r2, 2).value = product.descricao;
      ws2.getCell(r2, 3).value = product.unidade ?? '';
      ws2.getCell(r2, 4).value = t.fardosPorPalete;
      ws2.getCell(r2, 5).value = t.estoqueFisicoInicialFardos;
      ws2.getCell(r2, 6).value = t.entradasFardos;
      ws2.getCell(r2, 7).value = t.saidasFardos;
      ws2.getCell(r2, 8).value = t.avariasFardos;
      ws2.getCell(r2, 9).value = t.estoqueFisicoTotalFardos;
      ws2.getCell(r2, 10).value = t.estoqueSapFardos;
      ws2.getCell(r2, 11).value = state.somarAoSap ? 'Sim' : 'Não';
      ws2.getCell(r2, 12).value = difVal === null ? '' : difVal;
      ws2.getCell(r2, 13).value = t.faltaSapFardos;
      ws2.getCell(r2, 14).value = t.faltaPaletes.necessarios;
      ws2.getCell(r2, 15).value =
        t.faltaSapFardos > 0
          ? `${t.faltaFrota.carretas} carr + ${t.faltaFrota.truks} TRUK`
          : '—';

      applyCellStyle(ws2.getCell(r2, 1), { bold: true, size: 10 });
      applyCellStyle(ws2.getCell(r2, 2), { horizontal: 'left', size: 10 });
      applyCellStyle(ws2.getCell(r2, 3), { size: 10 });
      applyCellStyle(ws2.getCell(r2, 4), { size: 10, numFmt: '#,##0' });
      applyCellStyle(ws2.getCell(r2, 5), { size: 10, numFmt: '#,##0' });
      applyCellStyle(ws2.getCell(r2, 6), { size: 10, numFmt: '#,##0' });
      applyCellStyle(ws2.getCell(r2, 7), { size: 10, numFmt: '#,##0' });
      applyCellStyle(ws2.getCell(r2, 8), { size: 10, numFmt: '#,##0' });
      applyCellStyle(ws2.getCell(r2, 9), {
        fill: COLOR_BG_SECTION,
        bold: true,
        size: 10,
        numFmt: '#,##0',
      });
      applyCellStyle(ws2.getCell(r2, 10), {
        fill: COLOR_BG_SECTION,
        bold: true,
        size: 10,
        numFmt: '#,##0',
      });
      applyCellStyle(ws2.getCell(r2, 11), { size: 10 });

      const difFill =
        difVal === null
          ? undefined
          : difVal === 0
            ? COLOR_BG_TOTAL
            : difVal < 0
              ? COLOR_BG_ERR
              : COLOR_BG_WARN;
      const difColor =
        difVal === null
          ? COLOR_TEXT
          : difVal === 0
            ? COLOR_GREEN_TEXT
            : difVal < 0
              ? COLOR_RED_TEXT
              : COLOR_AMBER_TEXT;

      applyCellStyle(ws2.getCell(r2, 12), {
        fill: difFill,
        fontColor: difColor,
        bold: true,
        size: 10,
        numFmt: '#,##0',
      });

      const faltaFill = t.faltaSapFardos > 0 ? COLOR_BG_WARN : undefined;
      const faltaColor = t.faltaSapFardos > 0 ? COLOR_AMBER_TEXT : COLOR_MUTED;
      applyCellStyle(ws2.getCell(r2, 13), {
        fill: faltaFill,
        fontColor: faltaColor,
        bold: t.faltaSapFardos > 0,
        size: 10,
        numFmt: '#,##0',
      });
      applyCellStyle(ws2.getCell(r2, 14), {
        fill: faltaFill,
        fontColor: faltaColor,
        bold: t.faltaSapFardos > 0,
        size: 10,
        numFmt: '#,##0',
      });
      applyCellStyle(ws2.getCell(r2, 15), {
        fill: faltaFill,
        fontColor: faltaColor,
        bold: t.faltaSapFardos > 0,
        size: 10,
      });

      sumFisIni2 += t.estoqueFisicoInicialFardos;
      sumDev2 += t.entradasFardos;
      sumFat2 += t.saidasFardos;
      sumAv2 += t.avariasFardos;
      sumFisTot2 += t.estoqueFisicoTotalFardos;
      sumSap2 += t.estoqueSapFardos;
      if (difVal !== null) {
        sumDif2 += difVal;
      }
      sumFaltaFd2 += t.faltaSapFardos;
      sumFaltaPal2 += t.faltaPaletes.necessarios;

      r2++;
    }

    ws2.mergeCells(r2, 1, r2, 4);
    ws2.getCell(r2, 1).value = 'TOTAL';
    ws2.getRow(r2).height = 22;
    styleRange(ws2, r2, 1, 4, { fill: COLOR_BG_TOTAL, bold: true, size: 10 });

    const totals2: Array<{ col: number; val: number | string; numFmt?: string }> = [
      { col: 5, val: sumFisIni2, numFmt: '#,##0' },
      { col: 6, val: sumDev2, numFmt: '#,##0' },
      { col: 7, val: sumFat2, numFmt: '#,##0' },
      { col: 8, val: sumAv2, numFmt: '#,##0' },
      { col: 9, val: sumFisTot2, numFmt: '#,##0' },
      { col: 10, val: sumSap2, numFmt: '#,##0' },
      { col: 11, val: '' },
      { col: 12, val: sumDif2, numFmt: '#,##0' },
      { col: 13, val: sumFaltaFd2, numFmt: '#,##0' },
      { col: 14, val: sumFaltaPal2, numFmt: '#,##0' },
      { col: 15, val: '' },
    ];
    for (const cellDef of totals2) {
      ws2.getCell(r2, cellDef.col).value = cellDef.val;
      applyCellStyle(ws2.getCell(r2, cellDef.col), {
        fill: COLOR_BG_TOTAL,
        bold: true,
        size: 10,
        numFmt: cellDef.numFmt,
      });
    }
    r2 += 2;

    ws2.mergeCells(r2, 1, r2, 15);
    ws2.getCell(r2, 1).value =
      `Est. Físico (bons) + Devolução − Faturado = Físico Contado • Diferença inicial = Físico Contado − Estoque SAP • Falta não explicada = máx(0, Falta inicial − Avarias), sem somar avarias ao físico • Carreta ${loadsConfig.carretaPaletes} pal / TRUK ${loadsConfig.trukPaletes} pal.`;
    applyCellStyle(ws2.getCell(r2, 1), {
      horizontal: 'left',
      fontColor: COLOR_MUTED,
      size: 9,
      border: false,
    });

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
