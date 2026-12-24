import type { jsPDF } from 'jspdf';
import {
  AchadosReport,
  ArmariosReport,
  DistributionSlice,
  InspecoesReport,
} from './aggregate';
import { formatMonthLabel } from './period';
import {
  ReportScope,
  getReportFileSlug,
  getReportScopeLabel,
  getReportSubtitle,
  getReportTitle,
  normalizeReportScope,
} from './scope';

export interface ConsolidatedReportData {
  achados?: AchadosReport;
  armarios?: ArmariosReport;
  inspecoes?: InspecoesReport;
}

export interface ReportExportMeta {
  periodStart: string;
  periodEnd: string;
  periodLabel: string;
  campusName: string;
  setorName: string;
  generatedAt: Date;
  generatedBy: string;
  scope?: ReportScope;
  availableModules?: ReportScope;
}

export interface ReportKpiRow {
  module: string;
  indicator: string;
  value: number;
}

export const buildKpiRows = (data: ConsolidatedReportData): ReportKpiRow[] => {
  const rows: ReportKpiRow[] = [];

  if (data.achados) {
    const pending = data.achados.statusDistribution.find(slice => slice.key === 'pending')?.value ?? 0;
    rows.push(
      { module: 'Achados e Perdidos', indicator: 'Itens registrados no período', value: data.achados.totalRegistered },
      { module: 'Achados e Perdidos', indicator: 'Itens entregues/devolvidos no período', value: data.achados.totalReturned },
      { module: 'Achados e Perdidos', indicator: 'Pendentes/Guardados (cadastrados no período)', value: pending },
    );
  }

  if (data.armarios) {
    rows.push(
      { module: 'Armários', indicator: 'Armários ocupados', value: data.armarios.occupied },
      { module: 'Armários', indicator: 'Armários disponíveis', value: data.armarios.available },
      { module: 'Armários', indicator: 'Armários em manutenção', value: data.armarios.maintenance },
      { module: 'Armários', indicator: 'Armários agendados', value: data.armarios.scheduled },
      { module: 'Armários', indicator: 'Empréstimos no período', value: data.armarios.loansInPeriod },
      { module: 'Armários', indicator: 'Devoluções no período', value: data.armarios.returnsInPeriod },
      { module: 'Armários', indicator: 'Movimentações no período', value: data.armarios.totalMovements },
    );
  }

  if (data.inspecoes) {
    rows.push(
      { module: 'Notificação de Alunos', indicator: 'Notificações no período', value: data.inspecoes.totalInspections },
      { module: 'Notificação de Alunos', indicator: 'Alunos distintos', value: data.inspecoes.distinctStudents },
      { module: 'Notificação de Alunos', indicator: 'Tipos de notificação no período', value: data.inspecoes.typeDistribution.length },
    );
  }

  return rows;
};

const buildBaseFileName = (meta: ReportExportMeta): string => {
  const slug = getReportFileSlug(normalizeReportScope(meta.scope), meta.availableModules);
  return `${slug}_${meta.periodStart}_a_${meta.periodEnd}`;
};

const formatGeneratedAt = (meta: ReportExportMeta): string => {
  return meta.generatedAt.toLocaleString('pt-BR');
};

type RGB = [number, number, number];

const IFRN_GREEN: RGB = [48, 155, 65];
const IFRN_DARK_GREEN: RGB = [31, 90, 41];
const TEXT_DARK: RGB = [31, 41, 55];
const TEXT_MUTED: RGB = [100, 116, 139];
const BORDER_LIGHT: RGB = [226, 232, 240];
const SURFACE_LIGHT: RGB = [248, 250, 252];

const clampChannel = (value: number): number => Math.max(0, Math.min(255, Math.round(value)));

const hueToRgb = (p: number, q: number, t: number): number => {
  let value = t;
  if (value < 0) value += 1;
  if (value > 1) value -= 1;
  if (value < 1 / 6) return p + (q - p) * 6 * value;
  if (value < 1 / 2) return q;
  if (value < 2 / 3) return p + (q - p) * (2 / 3 - value) * 6;
  return p;
};

/** Converte cores CSS usadas nos gráficos (hex, rgb/rgba, hsl/hsla) para RGB do PDF. */
export const parseColorToRgb = (input: string | undefined | null, fallback: RGB = IFRN_GREEN): RGB => {
  const raw = (input || '').trim();
  if (!raw) return fallback;

  const hexMatch = /^#([0-9a-f]{3,8})$/i.exec(raw);
  if (hexMatch) {
    let hex = hexMatch[1];
    if (hex.length === 3 || hex.length === 4) {
      hex = hex.slice(0, 3).split('').map(char => char + char).join('');
    } else if (hex.length === 6 || hex.length === 8) {
      hex = hex.slice(0, 6);
    } else {
      return fallback;
    }
    return [
      parseInt(hex.slice(0, 2), 16),
      parseInt(hex.slice(2, 4), 16),
      parseInt(hex.slice(4, 6), 16),
    ];
  }

  const rgbMatch = /^rgba?\(([^)]+)\)$/i.exec(raw);
  if (rgbMatch) {
    const parts = rgbMatch[1].split(/[\s,/]+/).filter(Boolean);
    if (parts.length >= 3) {
      const channels = parts.slice(0, 3).map(part => {
        if (part.endsWith('%')) return (parseFloat(part) / 100) * 255;
        return parseFloat(part);
      });
      if (channels.every(channel => Number.isFinite(channel))) {
        return [clampChannel(channels[0]), clampChannel(channels[1]), clampChannel(channels[2])];
      }
    }
    return fallback;
  }

  const hslMatch = /^hsla?\(([^)]+)\)$/i.exec(raw);
  if (hslMatch) {
    const parts = hslMatch[1].split(/[\s,/]+/).filter(Boolean);
    if (parts.length >= 3) {
      const hueRaw = parseFloat(parts[0]);
      const saturation = parseFloat(parts[1]) / 100;
      const lightness = parseFloat(parts[2]) / 100;
      if (Number.isFinite(hueRaw) && Number.isFinite(saturation) && Number.isFinite(lightness)) {
        const hue = ((hueRaw % 360) + 360) % 360 / 360;
        const sat = Math.max(0, Math.min(1, saturation));
        const light = Math.max(0, Math.min(1, lightness));
        if (sat === 0) {
          const gray = clampChannel(light * 255);
          return [gray, gray, gray];
        }
        const q = light < 0.5 ? light * (1 + sat) : light + sat - light * sat;
        const p = 2 * light - q;
        return [
          clampChannel(hueToRgb(p, q, hue + 1 / 3) * 255),
          clampChannel(hueToRgb(p, q, hue) * 255),
          clampChannel(hueToRgb(p, q, hue - 1 / 3) * 255),
        ];
      }
    }
    return fallback;
  }

  return fallback;
};

const setFillRgb = (doc: jsPDF, rgb: RGB): void => {
  doc.setFillColor(rgb[0], rgb[1], rgb[2]);
};

const setDrawRgb = (doc: jsPDF, rgb: RGB): void => {
  doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
};

const setTextRgb = (doc: jsPDF, rgb: RGB): void => {
  doc.setTextColor(rgb[0], rgb[1], rgb[2]);
};

const truncateText = (doc: jsPDF, text: string | undefined | null, maxWidth: number): string => {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (doc.getTextWidth(clean) <= maxWidth) return clean;
  let reduced = clean;
  while (reduced.length > 1 && doc.getTextWidth(`${reduced}…`) > maxWidth) {
    reduced = reduced.slice(0, -1);
  }
  return `${reduced.trimEnd()}…`;
};

const chooseAxisScale = (maxValue: number): { step: number; top: number } => {
  if (maxValue <= 0) return { step: 1, top: 1 };
  if (maxValue <= 1) return { step: 1, top: 1 };
  const rough = maxValue / 4;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rough || 1)));
  const candidates = [1, 2, 3, 4, 5, 6, 8, 10];
  const rawStep = candidates.map(candidate => candidate * magnitude).find(candidate => candidate >= rough) || 10 * magnitude;
  const step = Math.max(1, Math.ceil(rawStep));
  const top = Math.max(step, Math.ceil(maxValue / step) * step);
  return { step, top };
};

const getStatusSliceValue = (report: AchadosReport, key: string): number => {
  return report.statusDistribution.find(slice => slice.key === key)?.value ?? 0;
};

const categoryColor = (key: string | number | null | undefined): RGB => {
  const raw = String(key ?? '');
  return parseColorToRgb(raw, IFRN_GREEN);
};

export const exportReportPdf = async (
  data: ConsolidatedReportData,
  meta: ReportExportMeta,
): Promise<void> => {
  const { jsPDF: JsPDF } = await import('jspdf');
  const doc = new JsPDF('p', 'mm', 'a4');

  const scope = normalizeReportScope(meta.scope);
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageW - marginX * 2;
  const bottomMargin = 20;
  const pageBottomLimit = pageH - bottomMargin;

  // ── Cabeçalho principal ────────────────────────────────────────────────────
  const logoX = marginX;
  const logoY = 10.5;
  const sq = 3.5;
  const gap = 4.2;
  doc.setFillColor(203, 22, 29);
  doc.circle(logoX + 1.75, logoY + 1.75, 1.75, 'F');
  doc.setFillColor(120, 190, 32);
  doc.roundedRect(logoX + gap, logoY, sq, sq, 0.7, 0.7, 'F');
  doc.roundedRect(logoX + gap * 2, logoY, sq, sq, 0.7, 0.7, 'F');
  doc.roundedRect(logoX, logoY + gap, sq, sq, 0.7, 0.7, 'F');
  doc.roundedRect(logoX + gap, logoY + gap, sq, sq, 0.7, 0.7, 'F');
  doc.roundedRect(logoX, logoY + gap * 2, sq, sq, 0.7, 0.7, 'F');
  doc.roundedRect(logoX + gap, logoY + gap * 2, sq, sq, 0.7, 0.7, 'F');
  doc.roundedRect(logoX + gap * 2, logoY + gap * 2, sq, sq, 0.7, 0.7, 'F');
  doc.roundedRect(logoX, logoY + gap * 3, sq, sq, 0.7, 0.7, 'F');
  doc.roundedRect(logoX + gap, logoY + gap * 3, sq, sq, 0.7, 0.7, 'F');

  const textX = logoX + gap * 2 + sq + 5;
  const maxHeaderTextWidth = pageW - marginX - textX;
  const reportTitle = getReportTitle(scope, meta.availableModules, true);
  let titleFontSize = 15;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(titleFontSize);
  while (doc.getTextWidth(reportTitle) > maxHeaderTextWidth && titleFontSize > 9.5) {
    titleFontSize -= 0.5;
    doc.setFontSize(titleFontSize);
  }
  setTextRgb(doc, IFRN_DARK_GREEN);
  doc.text(reportTitle, textX, 16.5);
  setTextRgb(doc, TEXT_MUTED);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.text('SIGAE • Instituto Federal de Educação, Ciência e Tecnologia do Rio Grande do Norte', textX, 22);
  doc.setFontSize(7.4);
  doc.text(getReportSubtitle(scope), textX, 26.5);

  setDrawRgb(doc, IFRN_GREEN);
  doc.setLineWidth(0.8);
  doc.line(marginX, 32, pageW - marginX, 32);

  // ── Bloco de metadados ─────────────────────────────────────────────────────
  const metaBoxY = 36;
  const metaBoxH = 20;
  setFillRgb(doc, [246, 250, 247]);
  setDrawRgb(doc, [220, 239, 225]);
  doc.setLineWidth(0.25);
  doc.roundedRect(marginX, metaBoxY, contentWidth, metaBoxH, 2, 2, 'FD');

  const metaCells = [
    { label: 'Período', value: meta.periodLabel },
    { label: 'Câmpus', value: meta.campusName },
    { label: 'Setor', value: meta.setorName },
    { label: 'Gerado em', value: formatGeneratedAt(meta) },
    { label: 'Gerado por', value: meta.generatedBy },
    { label: 'Escopo', value: getReportScopeLabel(scope, meta.availableModules) },
  ];
  const metaPadX = 4;
  const metaCellW = (contentWidth - metaPadX * 2) / 3;
  const metaRowH = 9.5;
  metaCells.forEach((cell, index) => {
    const col = index % 3;
    const row = Math.floor(index / 3);
    const cellX = marginX + metaPadX + col * metaCellW;
    const cellY = metaBoxY + 3.2 + row * metaRowH;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.3);
    setTextRgb(doc, TEXT_MUTED);
    doc.text(cell.label.toUpperCase(), cellX, cellY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.3);
    setTextRgb(doc, [31, 41, 55]);
    doc.text(truncateText(doc, cell.value, metaCellW - 3), cellX, cellY + 3.8);
  });

  // ── Controle de páginas / cabeçalho interno ────────────────────────────────
  let cursorY = metaBoxY + metaBoxH + 7;
  const innerHeaderPages = new Set<number>();

  const drawInnerHeader = (): void => {
    const pageNumber = doc.getNumberOfPages();
    if (pageNumber <= 1 || innerHeaderPages.has(pageNumber)) return;
    innerHeaderPages.add(pageNumber);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    setTextRgb(doc, IFRN_DARK_GREEN);
    doc.text(reportTitle, marginX, 10.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    setTextRgb(doc, TEXT_MUTED);
    doc.text(`Período: ${meta.periodLabel}`, pageW - marginX, 10.5, { align: 'right' });

    setDrawRgb(doc, [220, 231, 223]);
    doc.setLineWidth(0.25);
    doc.line(marginX, 13.2, pageW - marginX, 13.2);
  };

  const addContentPage = (): void => {
    doc.addPage();
    drawInnerHeader();
    cursorY = 20;
  };

  const ensureSpace = (needed: number): void => {
    if (cursorY + needed > pageBottomLimit) addContentPage();
  };

  // ── Blocos visuais auxiliares ──────────────────────────────────────────────
  const addNotes = (notes: string[]): void => {
    if (notes.length === 0) return;
    ensureSpace(8 + notes.length * 6);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(6.6);
    setTextRgb(doc, [100, 116, 139]);
    notes.forEach(note => {
      const lines = doc.splitTextToSize(note, contentWidth);
      lines.forEach((line: string) => {
        doc.text(line, marginX, cursorY + 2.4);
        cursorY += 3.3;
      });
      cursorY += 0.6;
    });
    cursorY += 3;
  };

  const drawEmptyState = (x: number, y: number, w: number, h: number, message: string): void => {
    setFillRgb(doc, SURFACE_LIGHT);
    setDrawRgb(doc, BORDER_LIGHT);
    doc.setLineWidth(0.2);
    doc.roundedRect(x, y, w, h, 1.8, 1.8, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    setTextRgb(doc, TEXT_MUTED);
    doc.text(message, x + w / 2, y + h / 2 + 2.2, { align: 'center' });
  };

  interface PanelFrame {
    x: number;
    y: number;
    w: number;
    h: number;
    contentTop: number;
  }

  const drawPanel = (title: string, subtitle: string, height: number): PanelFrame => {
    ensureSpace(height + 2);
    const x = marginX;
    const y = cursorY;
    const w = contentWidth;
    setDrawRgb(doc, BORDER_LIGHT);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, y, w, height, 2.4, 2.4, 'S');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.4);
    setTextRgb(doc, TEXT_DARK);
    doc.text(title, x + 4.5, y + 5.8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.4);
    setTextRgb(doc, TEXT_MUTED);
    doc.text(subtitle, x + 4.5, y + 9.4);
    setDrawRgb(doc, [241, 245, 249]);
    doc.setLineWidth(0.2);
    doc.line(x + 4.5, y + 11.4, x + w - 4.5, y + 11.4);
    return { x, y, w, h: height, contentTop: y + 13.6 };
  };

  const drawModuleHeader = (title: string, subtitle: string, accent: RGB): void => {
    ensureSpace(19);
    const y = cursorY;
    setFillRgb(doc, accent);
    doc.roundedRect(marginX, y + 0.8, 2.6, 9.4, 1.1, 1.1, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    setTextRgb(doc, TEXT_DARK);
    doc.text(title, marginX + 6, y + 5.8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    setTextRgb(doc, TEXT_MUTED);
    doc.text(subtitle, marginX + 6, y + 10.5);
    setDrawRgb(doc, BORDER_LIGHT);
    doc.setLineWidth(0.25);
    doc.line(marginX, y + 13.4, marginX + contentWidth, y + 13.4);
    cursorY += 17;
  };

  interface PdfKpiCard {
    label: string;
    value: number | string;
    accent: RGB;
  }

  const drawKpiCards = (cards: PdfKpiCard[]): void => {
    if (cards.length === 0) return;
    const gap = 3.5;
    const cardH = 18.5;
    const cols = 3;
    const cardW = (contentWidth - gap * (cols - 1)) / cols;

    for (let start = 0; start < cards.length; start += cols) {
      ensureSpace(cardH + 3.5);
      const rowCards = cards.slice(start, start + cols);
      rowCards.forEach((card, index) => {
        const x = marginX + index * (cardW + gap);
        const y = cursorY;
        setFillRgb(doc, [249, 251, 250]);
        setDrawRgb(doc, BORDER_LIGHT);
        doc.setLineWidth(0.25);
        doc.roundedRect(x, y, cardW, cardH, 2, 2, 'FD');

        setFillRgb(doc, card.accent);
        doc.roundedRect(x + 1.2, y + 2.6, 1.6, cardH - 5.2, 0.8, 0.8, 'F');

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.2);
        setTextRgb(doc, [71, 85, 105]);
        const labelLines = doc.splitTextToSize(card.label, cardW - 11).slice(0, 2) as string[];
        labelLines.forEach((line, lineIndex) => {
          doc.text(line, x + 5.3, y + 4.8 + lineIndex * 2.7);
        });

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(16);
        setTextRgb(doc, card.accent);
        doc.text(String(card.value), x + 5.3, y + 15.2);
      });
      cursorY += cardH + 3.5;
    }
  };

  const drawDonutPanel = (
    title: string,
    subtitle: string,
    slices: DistributionSlice[],
    total: number,
    centerLabel: string,
    emptyMessage: string,
  ): void => {
    const isEmpty = total <= 0;
    const panelH = isEmpty ? 38 : 64;
    const frame = drawPanel(title, subtitle, panelH);
    const contentHeight = panelH - 13.6 - 3;

    if (isEmpty) {
      drawEmptyState(frame.x + 5, frame.contentTop + 1, frame.w - 10, panelH - 13.6 - 4, emptyMessage);
      cursorY += panelH + 5;
      return;
    }

    const activeSlices = slices.filter(slice => slice.value > 0);
    const sum = activeSlices.reduce((acc, slice) => acc + slice.value, 0);
    const cx = frame.x + 30;
    const cy = frame.contentTop + contentHeight / 2 + 0.5;
    const outerRadius = 19.5;
    const innerRadius = 12;

    if (sum > 0) {
      if (activeSlices.length === 1) {
        setFillRgb(doc, parseColorToRgb(activeSlices[0].color));
        doc.circle(cx, cy, outerRadius, 'F');
      } else {
        let angleCursor = -Math.PI / 2;
        activeSlices.forEach(slice => {
          const sweep = (slice.value / sum) * Math.PI * 2;
          const gapAngle = Math.min(0.035, sweep * 0.12);
          const start = angleCursor + gapAngle / 2;
          const end = angleCursor + sweep - gapAngle / 2;
          if (end > start) {
            const rgb = parseColorToRgb(slice.color);
            setFillRgb(doc, rgb);
            setDrawRgb(doc, rgb);
            doc.setLineWidth(0.25);
            const steps = Math.max(2, Math.ceil((end - start) / (Math.PI / 36)));
            for (let step = 0; step < steps; step += 1) {
              const t0 = start + ((end - start) * step) / steps;
              const t1 = start + ((end - start) * (step + 1)) / steps;
              doc.triangle(
                cx,
                cy,
                cx + outerRadius * Math.cos(t0),
                cy + outerRadius * Math.sin(t0),
                cx + outerRadius * Math.cos(t1),
                cy + outerRadius * Math.sin(t1),
                'FD',
              );
            }
          }
          angleCursor += sweep;
        });
      }
    }

    setFillRgb(doc, [255, 255, 255]);
    doc.circle(cx, cy, innerRadius, 'F');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.2);
    setTextRgb(doc, TEXT_MUTED);
    const centerLabelLines = doc.splitTextToSize(centerLabel.toUpperCase(), innerRadius * 2 - 2) as string[];
    centerLabelLines.forEach((line, index) => {
      doc.text(line, cx, cy - 2.2 - (centerLabelLines.length - 1 - index) * 2.3, { align: 'center' });
    });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    setTextRgb(doc, TEXT_DARK);
    doc.text(String(total), cx, cy + 5.1, { align: 'center' });

    const legendX = frame.x + 60;
    const legendW = frame.w - 60 - 5;
    const visibleLegend = slices.length > 0 ? slices : activeSlices;
    const rowH = 7.2;
    const legendTotal = visibleLegend.reduce((acc, slice) => acc + slice.value, 0);
    let legendTop = frame.contentTop + (contentHeight - visibleLegend.length * rowH) / 2 + 0.5;

    visibleLegend.forEach((slice, index) => {
      const baseline = legendTop + 3.2;
      setFillRgb(doc, parseColorToRgb(slice.color));
      doc.circle(legendX + 1.4, legendTop + 2.1, 1.35, 'F');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      setTextRgb(doc, [51, 65, 85]);
      doc.text(truncateText(doc, slice.name, legendW - 35), legendX + 4.7, baseline);

      const pct = legendTotal > 0 ? Math.round((slice.value / legendTotal) * 100) : 0;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.4);
      setTextRgb(doc, TEXT_DARK);
      doc.text(String(slice.value), legendX + legendW - 16, baseline, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      setTextRgb(doc, TEXT_MUTED);
      doc.text(`${pct}%`, legendX + legendW, baseline, { align: 'right' });

      if (index < visibleLegend.length - 1) {
        setDrawRgb(doc, [241, 245, 249]);
        doc.setLineWidth(0.15);
        doc.line(legendX, legendTop + rowH - 0.7, legendX + legendW, legendTop + rowH - 0.7);
      }
      legendTop += rowH;
    });

    cursorY += panelH + 5;
  };

  interface BarSeries {
    name: string;
    color: string;
    values: number[];
  }

  const drawMonthlyBarsPanel = (
    title: string,
    subtitle: string,
    labels: string[],
    series: BarSeries[],
    emptyMessage: string,
  ): void => {
    let maxValue = 0;
    series.forEach(entry => {
      entry.values.forEach(value => {
        if (value > maxValue) maxValue = value;
      });
    });

    const isEmpty = labels.length === 0 || maxValue <= 0;
    const panelH = isEmpty ? 38 : 64;
    const frame = drawPanel(title, subtitle, panelH);
    const contentX = frame.x + 5;
    const contentW = frame.w - 10;

    if (isEmpty) {
      drawEmptyState(contentX, frame.contentTop + 1, contentW, panelH - 13.6 - 4, emptyMessage);
      cursorY += panelH + 5;
      return;
    }

    // Legenda
    let legendX = contentX;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.6);
    series.forEach(entry => {
      setFillRgb(doc, parseColorToRgb(entry.color));
      doc.circle(legendX + 1.1, frame.contentTop + 2.1, 1.1, 'F');
      setTextRgb(doc, [71, 85, 105]);
      doc.text(entry.name, legendX + 3.6, frame.contentTop + 3.2);
      legendX += 3.6 + doc.getTextWidth(entry.name) + 6;
    });

    const { step, top } = chooseAxisScale(maxValue);
    const plotLeft = contentX + 8;
    const plotRight = frame.x + frame.w - 5;
    const plotTop = frame.contentTop + 7;
    const plotBottom = frame.y + frame.h - 8.5;
    const plotW = plotRight - plotLeft;
    const plotH = plotBottom - plotTop;
    const tickCount = Math.round(top / step);

    // Grade e eixo Y
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.6);
    setTextRgb(doc, TEXT_MUTED);
    for (let tick = 0; tick <= tickCount; tick += 1) {
      const value = tick * step;
      const y = plotBottom - (value / top) * plotH;
      setDrawRgb(doc, tick === 0 ? [203, 213, 225] : [226, 232, 240]);
      doc.setLineWidth(0.15);
      doc.line(plotLeft, y, plotRight, y);
      doc.text(String(value), plotLeft - 1.8, y + 1.1, { align: 'right' });
    }

    const groups = labels.length;
    const groupW = plotW / groups;

    // Labels do eixo X (com espaçamento automático quando há muitos meses)
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.5);
    setTextRgb(doc, TEXT_MUTED);
    let maxLabelWidth = 0;
    labels.forEach(label => {
      maxLabelWidth = Math.max(maxLabelWidth, doc.getTextWidth(label));
    });
    const labelStep = Math.max(1, Math.ceil((maxLabelWidth + 1.5) / groupW));
    let lastDrawnIndex = -999;
    for (let index = 0; index < groups; index += 1) {
      if (index % labelStep !== 0) continue;
      const centerX = plotLeft + groupW * (index + 0.5);
      doc.text(labels[index], centerX, plotBottom + 4.2, { align: 'center' });
      lastDrawnIndex = index;
    }
    if (groups > 1 && lastDrawnIndex !== groups - 1 && lastDrawnIndex !== -999) {
      const lastCenter = plotLeft + groupW * (groups - 0.5);
      const previousCenter = plotLeft + groupW * (lastDrawnIndex + 0.5);
      if (lastCenter - previousCenter >= maxLabelWidth + 2.5) {
        doc.text(labels[groups - 1], lastCenter, plotBottom + 4.2, { align: 'center' });
      }
    }

    // Barras agrupadas
    const maxGroupWidth = Math.min(groupW * 0.72, 28);
    const seriesCount = Math.max(1, series.length);
    const innerGap = seriesCount > 1 ? Math.min(1, maxGroupWidth * 0.06) : 0;
    const barW = Math.max(0.8, (maxGroupWidth - innerGap * (seriesCount - 1)) / seriesCount);
    const showValues = groups <= 6 && seriesCount <= 2;

    series.forEach((entry, seriesIndex) => {
      const seriesRgb = parseColorToRgb(entry.color);
      labels.forEach((_, index) => {
        const value = entry.values[index] ?? 0;
        if (value <= 0) return;
        const groupStart = plotLeft + groupW * index + (groupW - maxGroupWidth) / 2;
        const barX = groupStart + seriesIndex * (barW + innerGap);
        const barH = (value / top) * plotH;
        const barY = plotBottom - barH;
        // Reaplica a cor da série a cada barra: o texto do valor anterior altera
        // a cor de preenchimento ativa do PDF e deixaria as próximas barras cinzas.
        setFillRgb(doc, seriesRgb);
        doc.rect(barX, barY, barW, barH, 'F');
        if (showValues) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(5.2);
          setTextRgb(doc, [71, 85, 105]);
          doc.text(String(value), barX + barW / 2, barY - 1.1, { align: 'center' });
        }
      });
    });

    cursorY += panelH + 5;
  };

  const drawHorizontalBarsPanel = (
    title: string,
    subtitle: string,
    slices: DistributionSlice[],
    emptyMessage: string,
  ): void => {
    const active = slices.filter(slice => slice.value > 0);
    if (active.length === 0) {
      const panelH = 40;
      const frame = drawPanel(title, subtitle, panelH);
      drawEmptyState(frame.x + 5, frame.contentTop + 2, frame.w - 10, panelH - 13.6 - 5, emptyMessage);
      cursorY += panelH + 5;
      return;
    }

    const maxValue = Math.max(...active.map(slice => slice.value));
    const sum = active.reduce((acc, slice) => acc + slice.value, 0);
    const rowH = 6.2;
    const bottomPad = 2.5;
    const overhead = 13.6 + 1.2 + bottomPad;
    let index = 0;
    let isFirstChunk = true;

    while (index < active.length) {
      const availableHeight = pageBottomLimit - cursorY;
      const rowsPerPage = Math.floor((availableHeight - overhead) / rowH);
      if (rowsPerPage < 1) {
        addContentPage();
        continue;
      }
      const chunk = active.slice(index, index + rowsPerPage);
      const panelH = overhead + chunk.length * rowH;
      const frame = drawPanel(isFirstChunk ? title : `${title} (continuação)`, subtitle, panelH);
      const px = frame.x + 5;
      const contentW = frame.w - 10;
      let rowTop = frame.contentTop + 1.2;

      chunk.forEach(slice => {
        const baseline = rowTop + 4.1;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.9);
        setTextRgb(doc, [51, 65, 85]);
        doc.text(truncateText(doc, slice.name, 48), px, baseline);

        const trackX = px + 52;
        const valueAreaW = 27;
        const trackW = contentW - 52 - valueAreaW;
        const trackH = 2.5;
        const trackY = rowTop + 1.6;

        setFillRgb(doc, [241, 245, 249]);
        doc.roundedRect(trackX, trackY, trackW, trackH, 1.1, 1.1, 'F');

        const barW = Math.max(0.6, (slice.value / maxValue) * trackW);
        setFillRgb(doc, parseColorToRgb(slice.color));
        doc.roundedRect(trackX, trackY, barW, trackH, 1.1, 1.1, 'F');

        const pct = sum > 0 ? Math.round((slice.value / sum) * 100) : 0;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.8);
        setTextRgb(doc, TEXT_DARK);
        doc.text(String(slice.value), px + contentW - 10, baseline, { align: 'right' });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.5);
        setTextRgb(doc, TEXT_MUTED);
        doc.text(`${pct}%`, px + contentW, baseline, { align: 'right' });

        rowTop += rowH;
      });

      cursorY += panelH + 4;
      index += chunk.length;
      isFirstChunk = false;
      if (index < active.length) addContentPage();
    }
  };

  // ── Seções por módulo ───────────────────────────────────────────────────────
  // Mantém cabeçalho, KPIs e primeiros painéis juntos, evitando painéis órfãos em relatórios vazios.
  const MODULE_INTRO_HEIGHT = 141;

  if (data.achados) {
    ensureSpace(MODULE_INTRO_HEIGHT);
    const accent = categoryColor('#309B41');
    drawModuleHeader(
      'Achados e Perdidos',
      'Itens cadastrados e devoluções registradas no período selecionado.',
      accent,
    );
    drawKpiCards([
      { label: 'Itens registrados no período', value: data.achados.totalRegistered, accent },
      { label: 'Itens entregues/devolvidos no período', value: data.achados.totalReturned, accent },
      {
        label: 'Pendentes/Guardados (cadastrados no período)',
        value: getStatusSliceValue(data.achados, 'pending'),
        accent,
      },
    ]);

    drawMonthlyBarsPanel(
      'Achados e Perdidos — Evolução mensal',
      'Itens registrados x itens devolvidos em cada mês do período.',
      data.achados.monthly.map(point => point.label),
      [
        { name: 'Registrados', color: '#3B82F6', values: data.achados.monthly.map(point => point.registered) },
        { name: 'Devolvidos', color: '#309B41', values: data.achados.monthly.map(point => point.returned) },
      ],
      'Nenhum item registrado ou devolvido no período selecionado.',
    );

    drawDonutPanel(
      'Achados e Perdidos — Distribuição por situação',
      'Situação atual dos itens cadastrados dentro do período.',
      data.achados.statusDistribution,
      data.achados.totalRegistered,
      'Cadastrados',
      'Nenhum item cadastrado no período selecionado.',
    );

    addNotes([
      'Critério de apuração: os itens registrados são contabilizados pela data de cadastro (ou pela data do achado quando o cadastro não está disponível).',
      'Os itens devolvidos são contabilizados pela data de devolução dentro do período, incluindo itens cadastrados em períodos anteriores. Itens descartados/doados não são considerados devoluções.',
    ]);
  }

  if (data.armarios) {
    ensureSpace(MODULE_INTRO_HEIGHT);
    const accent = categoryColor('#059669');
    drawModuleHeader(
      'Armários',
      'Retrato atual da ocupação e movimentações registradas no período.',
      accent,
    );
    drawKpiCards([
      { label: 'Armários ocupados', value: data.armarios.occupied, accent },
      { label: 'Armários disponíveis', value: data.armarios.available, accent },
      { label: 'Movimentações no período', value: data.armarios.totalMovements, accent },
    ]);

    drawMonthlyBarsPanel(
      'Armários — Evolução mensal das movimentações',
      'Empréstimos e devoluções registrados em cada mês do período.',
      data.armarios.monthly.map(point => point.label),
      [
        { name: 'Empréstimos', color: '#F59E0B', values: data.armarios.monthly.map(point => point.loans) },
        { name: 'Devoluções', color: '#309B41', values: data.armarios.monthly.map(point => point.returns) },
      ],
      'Nenhuma movimentação registrada no período selecionado.',
    );

    drawDonutPanel(
      'Armários — Distribuição atual por status',
      'Situação atual dos armários no escopo selecionado (independe do período).',
      data.armarios.statusDistribution,
      data.armarios.totalLockers,
      'Armários',
      'Nenhum armário cadastrado no escopo selecionado.',
    );

    addNotes([
      'Critério de apuração: a distribuição por status representa o retrato dos armários no momento da geração do relatório e não varia com o período selecionado.',
      'As movimentações consideram empréstimos e devoluções com data dentro do período, sem duplicar registros entre o empréstimo atual e o histórico. Chaves reservas são contabilizadas quando registradas.',
    ]);
  }

  if (data.inspecoes) {
    ensureSpace(MODULE_INTRO_HEIGHT);
    const accent = categoryColor('#DC2626');
    drawModuleHeader(
      'Notificação de Alunos',
      'Notificações de alunos ativas registradas no período.',
      accent,
    );
    drawKpiCards([
      { label: 'Notificações no período', value: data.inspecoes.totalInspections, accent },
      { label: 'Alunos distintos', value: data.inspecoes.distinctStudents, accent },
      { label: 'Tipos de notificação no período', value: data.inspecoes.typeDistribution.length, accent },
    ]);

    drawMonthlyBarsPanel(
      'Notificação de Alunos — Evolução mensal',
      'Notificações de alunos registradas em cada mês do período.',
      data.inspecoes.monthly.map(point => point.label),
      [
        { name: 'Notificações registradas', color: '#EF4444', values: data.inspecoes.monthly.map(point => point.inspections) },
      ],
      'Nenhuma notificação registrada no período selecionado.',
    );

    drawHorizontalBarsPanel(
      'Notificação de Alunos — Notificações por tipo',
      'Distribuição das notificações ativas do período por tipo de ocorrência.',
      data.inspecoes.typeDistribution,
      'Nenhuma notificação registrada no período selecionado.',
    );

    const sumTypes = data.inspecoes.typeDistribution.reduce((sum, slice) => sum + slice.value, 0);
    const notes: string[] = [];
    if (sumTypes > data.inspecoes.totalInspections) {
      notes.push('Uma notificação pode estar associada a mais de um tipo; por isso a soma por tipo pode superar o total de notificações.');
    }
    if (data.inspecoes.excludedDeletedCount > 0) {
      notes.push(`${data.inspecoes.excludedDeletedCount} registro(s) excluído(s) não foram contabilizados no período.`);
    }
    notes.push('Critério de apuração: notificações ativas (não excluídas) com data dentro do período. Os alunos distintos são contados pela matrícula.');
    addNotes(notes);
  }

  // ── Rodapé em todas as páginas ─────────────────────────────────────────────
  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    setDrawRgb(doc, [220, 224, 230]);
    doc.setLineWidth(0.2);
    doc.line(marginX, pageH - 14, pageW - marginX, pageH - 14);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    setTextRgb(doc, [120, 130, 140]);
    doc.text(`${getReportTitle(scope, meta.availableModules, true)} • SIGAE`, marginX, pageH - 9);
    doc.text(`Página ${page} de ${totalPages}`, pageW - marginX, pageH - 9, { align: 'right' });
  }

  doc.save(`${buildBaseFileName(meta)}.pdf`);
};

const computeColumnWidths = (headers: (string | number)[], rows: (string | number)[][]): { wch: number }[] => {
  return headers.map((header, index) => {
    const headerLength = String(header ?? '').length;
    let maxLength = headerLength;
    const limit = Math.min(rows.length, 400);
    for (let i = 0; i < limit; i += 1) {
      const length = String(rows[i]?.[index] ?? '').length;
      if (length > maxLength) maxLength = length;
    }
    return { wch: Math.min(Math.max(maxLength + 2, 10), 50) };
  });
};

export const exportReportXlsx = async (
  data: ConsolidatedReportData,
  meta: ReportExportMeta,
): Promise<void> => {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const scope = normalizeReportScope(meta.scope);

  // Resumo geral (apenas dados consolidados, sem registros individuais)
  const summaryRows: (string | number)[][] = [
    [getReportTitle(scope, meta.availableModules) + ' — SIGAE'],
    ['Período', meta.periodLabel],
    ['Câmpus', meta.campusName],
    ['Setor', meta.setorName],
    ['Escopo', getReportScopeLabel(scope, meta.availableModules)],
    ['Gerado em', formatGeneratedAt(meta)],
    ['Gerado por', meta.generatedBy],
    [],
    ['Módulo', 'Indicador', 'Valor'],
    ...buildKpiRows(data).map(row => [row.module, row.indicator, row.value] as (string | number)[]),
  ];

  const pushDistribution = (
    title: string,
    header: string,
    slices: DistributionSlice[],
    total: number,
  ): void => {
    summaryRows.push([], [title], [header, 'Quantidade', 'Percentual']);
    slices.forEach(slice => {
      const percent = total > 0 ? Math.round((slice.value / total) * 100) : 0;
      summaryRows.push([slice.name, slice.value, `${percent}%`]);
    });
  };

  if (data.achados) {
    pushDistribution(
      'Achados e Perdidos — Situação dos itens cadastrados no período',
      'Situação',
      data.achados.statusDistribution,
      data.achados.totalRegistered,
    );
  }

  if (data.armarios) {
    pushDistribution(
      'Armários — Distribuição atual por status',
      'Status',
      data.armarios.statusDistribution,
      data.armarios.totalLockers,
    );
  }

  if (data.inspecoes) {
    const typesTotal = data.inspecoes.typeDistribution.reduce((sum, slice) => sum + slice.value, 0);
    pushDistribution(
      'Notificação de Alunos — Notificações por tipo',
      'Tipo',
      data.inspecoes.typeDistribution,
      typesTotal,
    );
  }

  summaryRows.push([], ['Critérios de apuração']);
  if (data.achados) {
    summaryRows.push([
      'Achados e Perdidos: itens registrados pela data de cadastro (ou pela data do achado, quando indisponível); devoluções pela data de devolução dentro do período. Itens descartados/doados não são considerados devoluções.',
    ]);
  }
  if (data.armarios) {
    summaryRows.push([
      'Armários: a distribuição por status é o retrato do momento da geração e independe do período. As movimentações consideram empréstimos e devoluções com data no período, sem duplicar registros.',
    ]);
  }
  if (data.inspecoes) {
    summaryRows.push([
      'Notificação de Alunos: notificações ativas (não excluídas) com data dentro do período. Alunos distintos são contados pela matrícula. Uma notificação pode estar associada a mais de um tipo.',
    ]);
    if (data.inspecoes.excludedDeletedCount > 0) {
      summaryRows.push([
        `${data.inspecoes.excludedDeletedCount} registro(s) excluído(s) não foram contabilizados no período.`,
      ]);
    }
  }

  const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);
  summarySheet['!cols'] = [{ wch: 58 }, { wch: 46 }, { wch: 16 }];
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Resumo');

  // Evolução Mensal consolidada
  const monthSet = new Set<string>();
  data.achados?.monthly.forEach(point => monthSet.add(point.month));
  data.armarios?.monthly.forEach(point => monthSet.add(point.month));
  data.inspecoes?.monthly.forEach(point => monthSet.add(point.month));
  const months = Array.from(monthSet).sort();

  const monthlyHeaders: (string | number)[] = ['Mês'];
  if (data.achados) monthlyHeaders.push('Achados: registrados', 'Achados: devolvidos');
  if (data.armarios) monthlyHeaders.push('Armários: empréstimos', 'Armários: devoluções');
  if (data.inspecoes) monthlyHeaders.push('Notificações registradas');

  const monthlyRows: (string | number)[][] = months.map(month => {
    const row: (string | number)[] = [formatMonthLabel(month)];
    if (data.achados) {
      const point = data.achados.monthly.find(item => item.month === month);
      row.push(point?.registered ?? 0, point?.returned ?? 0);
    }
    if (data.armarios) {
      const point = data.armarios.monthly.find(item => item.month === month);
      row.push(point?.loans ?? 0, point?.returns ?? 0);
    }
    if (data.inspecoes) {
      const point = data.inspecoes.monthly.find(item => item.month === month);
      row.push(point?.inspections ?? 0);
    }
    return row;
  });

  const monthlySheet = XLSX.utils.aoa_to_sheet([monthlyHeaders, ...monthlyRows]);
  monthlySheet['!cols'] = computeColumnWidths(monthlyHeaders, monthlyRows);
  XLSX.utils.book_append_sheet(wb, monthlySheet, 'Evolução Mensal');

  XLSX.writeFile(wb, `${buildBaseFileName(meta)}.xlsx`);
};

export const formatMonthAxisLabel = formatMonthLabel;
