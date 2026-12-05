// Dependency-free PDF writer for indicator reports. Renders a styled CTI layout
// (TLP banner, key-finding callout, profile table, observations grid) and
// downloads directly — no print dialog.

import type { IndicatorReport, IndicatorReportProfileRow, IndicatorReportTableRow } from "@/lib/indicator-report";
import { indicatorReportFilename, reportSensitivityFromReport } from "@/lib/indicator-report";
import { downloadFile } from "@/lib/export";
import { normalizeReportTitle } from "@/lib/report-tlp-styles";
import { formatObservedAt } from "@/lib/utils";
import type { Sensitivity } from "@/lib/types";

const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const MARGIN = 54;
const FOOTER_HEIGHT = 28;
const CONTENT_BOTTOM = MARGIN + FOOTER_HEIGHT;
const USABLE_WIDTH = PAGE_WIDTH - MARGIN * 2;

type FontKind = "regular" | "bold" | "mono";

interface PdfColor {
  r: number;
  g: number;
  b: number;
}

interface DrawCommand {
  kind: "fillRect" | "strokeRect" | "line" | "text";
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  color?: PdfColor;
  text?: string;
  size?: number;
  font?: FontKind;
}

interface MeasuredBlock {
  height: number;
  marginBefore: number;
  draw: (topY: number) => DrawCommand[];
}

function rgb(hex: string): PdfColor {
  const value = hex.replace("#", "");
  return {
    r: parseInt(value.slice(0, 2), 16) / 255,
    g: parseInt(value.slice(2, 4), 16) / 255,
    b: parseInt(value.slice(4, 6), 16) / 255,
  };
}

const COLORS = {
  ink: rgb("#1a1d24"),
  muted: rgb("#5c6478"),
  border: rgb("#d4d8e0"),
  rowBg: rgb("#f8f9fb"),
  rowAlt: rgb("#fafbfc"),
  headerBg: rgb("#f4f5f8"),
  keyFindingBg: rgb("#f5f3ff"),
  keyFindingBorder: rgb("#4f46e5"),
  headerBand: rgb("#1a1d24"),
  headerBandText: rgb("#f8f9fb"),
  white: { r: 1, g: 1, b: 1 },
};

function tlpPalette(tlp: Sensitivity | undefined): { bg: PdfColor; border: PdfColor; text: PdfColor } {
  switch (tlp) {
    case "TLP:RED":
      return { bg: rgb("#fee2e2"), border: rgb("#dc2626"), text: rgb("#7f1d1d") };
    case "TLP:AMBER+STRICT":
      return { bg: rgb("#ffedd5"), border: rgb("#ea580c"), text: rgb("#7c2d12") };
    case "TLP:AMBER":
      return { bg: rgb("#fef3c7"), border: rgb("#f59e0b"), text: rgb("#78350f") };
    case "TLP:GREEN":
      return { bg: rgb("#dcfce7"), border: rgb("#16a34a"), text: rgb("#14532d") };
    case "TLP:CLEAR":
      return { bg: rgb("#f1f5f9"), border: rgb("#64748b"), text: rgb("#334155") };
    default:
      return { bg: rgb("#fef3c7"), border: rgb("#f59e0b"), text: rgb("#78350f") };
  }
}

function charWidth(char: string, size: number, mono: boolean): number {
  if (mono) return size * 0.6;
  const narrow = "ijltI.,:;'|!()[]{} ";
  const wide = "mwMW@";
  const upper = "ABCDEFGHJKLNOPQRSTUVXYZ";
  let factor = 0.5;
  if (narrow.includes(char)) factor = 0.28;
  else if (wide.includes(char)) factor = 0.85;
  else if (upper.includes(char)) factor = 0.68;
  return factor * size;
}

function textWidth(text: string, size: number, mono = false): number {
  let total = 0;
  for (const char of text) total += charWidth(char, size, mono);
  return total;
}

function toAscii(input: string): string {
  return input
    .replace(/[\u2018\u2019\u201B]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u00B7\u2022]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u2022/g, "-")
    .replace(/[^\x20-\x7E]/g, "");
}

function wrapText(text: string, size: number, maxWidth: number, mono = false): string[] {
  const words = toAscii(text).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (textWidth(candidate, size, mono) > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function lineBlockHeight(lineCount: number, size: number, padding = 0): number {
  return lineCount * size * 1.35 + padding;
}

function textLines(
  text: string,
  x: number,
  topY: number,
  size: number,
  font: FontKind,
  maxWidth: number,
  color = COLORS.ink
): { commands: DrawCommand[]; height: number } {
  const mono = font === "mono";
  const lines = wrapText(text, size, maxWidth, mono);
  const lineHeight = size * 1.35;
  const commands: DrawCommand[] = [];
  lines.forEach((line, index) => {
    commands.push({
      kind: "text",
      x,
      y: topY - index * lineHeight - size,
      text: line,
      size,
      font,
      color,
    });
  });
  return { commands, height: lineBlockHeight(lines.length, size) };
}

function sectionTitleBlock(title: string, marginBefore: number): MeasuredBlock {
  const size = 9;
  const ruleGap = 6;
  const height = size * 1.35 + ruleGap + 1;
  return {
    height,
    marginBefore,
    draw: (topY) => {
      const cmds = textLines(title.toUpperCase(), MARGIN, topY, size, "bold", USABLE_WIDTH, COLORS.muted)
        .commands;
      cmds.push({
        kind: "line",
        x1: MARGIN,
        y1: topY - size * 1.35 - ruleGap,
        x2: PAGE_WIDTH - MARGIN,
        y2: topY - size * 1.35 - ruleGap,
        color: COLORS.border,
      });
      return cmds;
    },
  };
}

function documentHeaderBlock(): MeasuredBlock {
  const bandH = 36;
  return {
    height: bandH,
    marginBefore: 0,
    draw: (topY) => {
      const y = topY - bandH;
      return [
        { kind: "fillRect", x: 0, y, w: PAGE_WIDTH, h: bandH, color: COLORS.headerBand },
        {
          kind: "text",
          x: MARGIN,
          y: y + 14,
          text: "INTELLESCOPE",
          size: 9,
          font: "bold",
          color: COLORS.headerBandText,
        },
        {
          kind: "text",
          x: MARGIN,
          y: y + 26,
          text: "Indicator assessment report",
          size: 8,
          font: "regular",
          color: COLORS.muted,
        },
        {
          kind: "text",
          x: PAGE_WIDTH - MARGIN - textWidth("Lookup", 8),
          y: y + 20,
          text: "Lookup",
          size: 8,
          font: "regular",
          color: COLORS.headerBandText,
        },
      ];
    },
  };
}

function buildBlocks(report: IndicatorReport): MeasuredBlock[] {
  const blocks: MeasuredBlock[] = [];
  const tlp = reportSensitivityFromReport(report);
  let generatedLabel = report.generatedAt;
  try {
    generatedLabel = formatObservedAt(report.generatedAt);
  } catch {
    // keep raw iso
  }

  const titleText = normalizeReportTitle(report.title);

  blocks.push(documentHeaderBlock());

  if (tlp) {
    const palette = tlpPalette(tlp);
    const bannerText = tlp;
    const bannerW = textWidth(bannerText, 10) + 24;
    const bannerH = 22;
    blocks.push({
      height: bannerH,
      marginBefore: 20,
      draw: (topY) => [
        { kind: "fillRect", x: MARGIN, y: topY - bannerH, w: bannerW, h: bannerH, color: palette.bg },
        { kind: "strokeRect", x: MARGIN, y: topY - bannerH, w: bannerW, h: bannerH, color: palette.border },
        {
          kind: "text",
          x: MARGIN + 12,
          y: topY - bannerH + 7,
          text: bannerText,
          size: 10,
          font: "bold",
          color: palette.text,
        },
      ],
    });
  }

  blocks.push({
    height: lineBlockHeight(1, 22),
    marginBefore: tlp ? 16 : 20,
    draw: (topY) => textLines(titleText, MARGIN, topY, 22, "mono", USABLE_WIDTH, COLORS.ink).commands,
  });

  blocks.push({
    height: lineBlockHeight(1, 9),
    marginBefore: 6,
    draw: (topY) =>
      textLines(`Generated ${generatedLabel}`, MARGIN, topY, 9, "regular", USABLE_WIDTH, COLORS.muted)
        .commands,
  });

  blocks.push({
    height: 2,
    marginBefore: 14,
    draw: (topY) => [
      {
        kind: "line",
        x1: MARGIN,
        y1: topY - 1,
        x2: PAGE_WIDTH - MARGIN,
        y2: topY - 1,
        color: COLORS.border,
      },
    ],
  });

  if (report.headline?.trim()) {
    const headline = report.headline.trim();
    const bodyLines = wrapText(headline, 12, USABLE_WIDTH - 28);
    const boxH = 28 + lineBlockHeight(bodyLines.length, 12);
    blocks.push({
      height: boxH,
      marginBefore: 16,
      draw: (topY) => {
        const cmds: DrawCommand[] = [
          { kind: "fillRect", x: MARGIN, y: topY - boxH, w: USABLE_WIDTH, h: boxH, color: COLORS.keyFindingBg },
          {
            kind: "fillRect",
            x: MARGIN,
            y: topY - boxH,
            w: 4,
            h: boxH,
            color: COLORS.keyFindingBorder,
          },
        ];
        cmds.push(
          ...textLines("Key finding", MARGIN + 16, topY - 8, 8, "bold", USABLE_WIDTH - 28, COLORS.muted)
            .commands
        );
        cmds.push(
          ...textLines(headline, MARGIN + 16, topY - 22, 12, "bold", USABLE_WIDTH - 28, COLORS.ink).commands
        );
        return cmds;
      },
    });
  }

  if (report.briefSummary?.trim() || (report.briefBullets?.length ?? 0) > 0) {
    blocks.push(sectionTitleBlock("Intel brief", 18));
    if (report.briefSummary?.trim()) {
      const para = report.briefSummary.trim();
      blocks.push({
        height: lineBlockHeight(wrapText(para, 11, USABLE_WIDTH).length, 11),
        marginBefore: 8,
        draw: (topY) => textLines(para, MARGIN, topY, 11, "regular", USABLE_WIDTH).commands,
      });
    }
    for (const bullet of report.briefBullets ?? []) {
      const text = `- ${bullet}`;
      blocks.push({
        height: lineBlockHeight(wrapText(text, 11, USABLE_WIDTH - 16).length, 11),
        marginBefore: 5,
        draw: (topY) =>
          textLines(text, MARGIN + 10, topY, 11, "regular", USABLE_WIDTH - 16, rgb("#334155")).commands,
      });
    }
  }

  if (report.profileRows.length > 0) {
    blocks.push(sectionTitleBlock("Indicator profile", 18));
    blocks.push(profileTableBlock(report.profileRows));
  }

  if (report.maliciousnessParagraph?.trim() || (report.assessmentBullets?.length ?? 0) > 0) {
    blocks.push(sectionTitleBlock("Maliciousness assessment", 18));
    if (report.maliciousnessParagraph?.trim()) {
      const para = report.maliciousnessParagraph.trim();
      const lines = wrapText(para, 11, USABLE_WIDTH);
      blocks.push({
        height: lineBlockHeight(lines.length, 11),
        marginBefore: 8,
        draw: (topY) => textLines(para, MARGIN, topY, 11, "regular", USABLE_WIDTH).commands,
      });
    }
    for (const bullet of report.assessmentBullets ?? []) {
      const text = `- ${bullet}`;
      const lines = wrapText(text, 11, USABLE_WIDTH - 16);
      blocks.push({
        height: lineBlockHeight(lines.length, 11),
        marginBefore: 5,
        draw: (topY) =>
          textLines(text, MARGIN + 10, topY, 11, "regular", USABLE_WIDTH - 16, rgb("#334155")).commands,
      });
    }
  }

  if ((report.rationaleLines?.length ?? 0) > 0) {
    blocks.push(sectionTitleBlock("Per-evidence rationale", 18));
    for (const line of report.rationaleLines ?? []) {
      const text = `- ${line}`;
      blocks.push({
        height: lineBlockHeight(wrapText(text, 10, USABLE_WIDTH - 16).length, 10),
        marginBefore: 4,
        draw: (topY) =>
          textLines(text, MARGIN + 10, topY, 10, "mono", USABLE_WIDTH - 16, rgb("#334155")).commands,
      });
    }
  }

  if (report.environmentParagraph?.trim()) {
    blocks.push(sectionTitleBlock("Environment relationship", 18));
    const para = report.environmentParagraph.trim();
    blocks.push({
      height: lineBlockHeight(wrapText(para, 11, USABLE_WIDTH).length, 11),
      marginBefore: 8,
      draw: (topY) => textLines(para, MARGIN, topY, 11, "regular", USABLE_WIDTH).commands,
    });
  }

  if (report.tableRows.length > 0) {
    blocks.push(sectionTitleBlock("Vendor observations", 18));
    blocks.push(observationsTableBlock(report.tableRows));
  }

  blocks.push({
    height: lineBlockHeight(2, 9),
    marginBefore: 24,
    draw: (topY) => [
      {
        kind: "line",
        x1: MARGIN,
        y1: topY - 8,
        x2: PAGE_WIDTH - MARGIN,
        y2: topY - 8,
        color: COLORS.border,
      },
      ...textLines(
        "Intellescope Lookup - External vendor enrichment only - Not for automated blocking",
        MARGIN,
        topY - 20,
        8,
        "regular",
        USABLE_WIDTH,
        COLORS.muted
      ).commands,
    ],
  });

  return blocks;
}

function profileTableBlock(rows: IndicatorReportProfileRow[]): MeasuredBlock {
  const labelW = USABLE_WIDTH * 0.34;
  const valueW = USABLE_WIDTH - labelW;
  const padY = 8;
  const rowHeights = rows.map((row) => {
    const labelLines = wrapText(row.label, 10, labelW - 16);
    const valueLines = wrapText(row.value, 10, valueW - 16, row.label === "Indicator");
    return Math.max(labelLines.length, valueLines.length) * 10 * 1.35 + padY * 2;
  });
  const totalH = rowHeights.reduce((sum, h) => sum + h, 0);

  return {
    height: totalH,
    marginBefore: 8,
    draw: (topY) => {
      const cmds: DrawCommand[] = [];
      let y = topY;
      rows.forEach((row, index) => {
        const rowH = rowHeights[index]!;
        y -= rowH;
        const isMono = row.label === "Indicator";
        cmds.push({ kind: "strokeRect", x: MARGIN, y, w: USABLE_WIDTH, h: rowH, color: COLORS.border });
        cmds.push({
          kind: "fillRect",
          x: MARGIN,
          y,
          w: labelW,
          h: rowH,
          color: COLORS.rowBg,
        });
        cmds.push({
          kind: "line",
          x1: MARGIN + labelW,
          y1: y,
          x2: MARGIN + labelW,
          y2: y + rowH,
          color: COLORS.border,
        });
        cmds.push(
          ...textLines(row.label, MARGIN + 10, y + rowH - padY, 10, "bold", labelW - 16, COLORS.muted).commands
        );
        cmds.push(
          ...textLines(row.value, MARGIN + labelW + 10, y + rowH - padY, 10, isMono ? "mono" : "regular", valueW - 16)
            .commands
        );
      });
      return cmds;
    },
  };
}

function observationsTableBlock(rows: IndicatorReportTableRow[]): MeasuredBlock {
  const cols = [
    { key: "indicator" as const, label: "Indicator", width: 0.28, mono: true },
    { key: "type" as const, label: "Type", width: 0.1, mono: false },
    { key: "source" as const, label: "Source / finding", width: 0.42, mono: false },
    { key: "lastObserved" as const, label: "Last seen", width: 0.2, mono: false },
  ];
  const colWidths = cols.map((c) => USABLE_WIDTH * c.width);
  const headerH = 26;
  const padY = 7;

  const bodyRowHeights = rows.map((row) => {
    let maxLines = 1;
    cols.forEach((col, i) => {
      const value = String(row[col.key] ?? "");
      const lines = wrapText(value, 9, colWidths[i]! - 10, col.mono);
      maxLines = Math.max(maxLines, lines.length);
    });
    return maxLines * 9 * 1.35 + padY * 2;
  });
  const totalH = headerH + bodyRowHeights.reduce((sum, h) => sum + h, 0);

  return {
    height: totalH,
    marginBefore: 8,
    draw: (topY) => {
      const cmds: DrawCommand[] = [];
      let y = topY;

      y -= headerH;
      cmds.push({ kind: "fillRect", x: MARGIN, y, w: USABLE_WIDTH, h: headerH, color: COLORS.headerBg });
      cmds.push({ kind: "strokeRect", x: MARGIN, y, w: USABLE_WIDTH, h: headerH, color: COLORS.border });
      let x = MARGIN;
      cols.forEach((col, i) => {
        cmds.push(
          ...textLines(col.label.toUpperCase(), x + 8, y + headerH - 9, 8, "bold", colWidths[i]! - 10, COLORS.muted)
            .commands
        );
        if (i > 0) {
          cmds.push({ kind: "line", x1: x, y1: y, x2: x, y2: y + headerH, color: COLORS.border });
        }
        x += colWidths[i]!;
      });

      rows.forEach((row, rowIndex) => {
        const rowH = bodyRowHeights[rowIndex]!;
        y -= rowH;
        const rowFill = rowIndex % 2 === 1 ? COLORS.rowAlt : COLORS.white;
        cmds.push({ kind: "fillRect", x: MARGIN, y, w: USABLE_WIDTH, h: rowH, color: rowFill });
        cmds.push({ kind: "strokeRect", x: MARGIN, y, w: USABLE_WIDTH, h: rowH, color: COLORS.border });
        x = MARGIN;
        cols.forEach((col, i) => {
          if (i > 0) {
            cmds.push({ kind: "line", x1: x, y1: y, x2: x, y2: y + rowH, color: COLORS.border });
          }
          const value = String(row[col.key] ?? "");
          cmds.push(
            ...textLines(value, x + 8, y + rowH - padY, 9, col.mono ? "mono" : "regular", colWidths[i]! - 10).commands
          );
          x += colWidths[i]!;
        });
      });

      return cmds;
    },
  };
}

function paginate(blocks: MeasuredBlock[]): { pages: DrawCommand[][]; pageCount: number } {
  const pages: DrawCommand[][] = [[]];
  let pageIndex = 0;
  let y = PAGE_HEIGHT;

  const newPage = () => {
    pageIndex += 1;
    pages[pageIndex] = [];
    y = PAGE_HEIGHT - MARGIN;
  };

  for (const block of blocks) {
    y -= block.marginBefore;
    if (y - block.height < CONTENT_BOTTOM) newPage();
    const cmds = block.draw(y);
    pages[pageIndex]!.push(...cmds);
    y -= block.height;
  }

  return { pages, pageCount: pages.length };
}

function fontRef(font: FontKind): string {
  switch (font) {
    case "bold":
      return "/F2";
    case "mono":
      return "/F3";
    default:
      return "/F1";
  }
}

function commandsToStream(commands: DrawCommand[]): string {
  const parts: string[] = [];
  for (const cmd of commands) {
    if (cmd.kind === "fillRect" && cmd.color) {
      const c = cmd.color;
      parts.push(
        `q ${c.r.toFixed(3)} ${c.g.toFixed(3)} ${c.b.toFixed(3)} rg ${cmd.x!.toFixed(2)} ${cmd.y!.toFixed(2)} ${cmd.w!.toFixed(2)} ${cmd.h!.toFixed(2)} re f Q`
      );
    } else if (cmd.kind === "strokeRect" && cmd.color) {
      const c = cmd.color;
      parts.push(
        `q ${c.r.toFixed(3)} ${c.g.toFixed(3)} ${c.b.toFixed(3)} RG 0.5 w ${cmd.x!.toFixed(2)} ${cmd.y!.toFixed(2)} ${cmd.w!.toFixed(2)} ${cmd.h!.toFixed(2)} re S Q`
      );
    } else if (cmd.kind === "line" && cmd.color) {
      const c = cmd.color;
      parts.push(
        `q ${c.r.toFixed(3)} ${c.g.toFixed(3)} ${c.b.toFixed(3)} RG 0.5 w ${cmd.x1!.toFixed(2)} ${cmd.y1!.toFixed(2)} m ${cmd.x2!.toFixed(2)} ${cmd.y2!.toFixed(2)} l S Q`
      );
    } else if (cmd.kind === "text" && cmd.text && cmd.color) {
      const c = cmd.color;
      const escaped = cmd.text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
      parts.push(
        `q ${c.r.toFixed(3)} ${c.g.toFixed(3)} ${c.b.toFixed(3)} rg BT ${fontRef(cmd.font ?? "regular")} ${cmd.size} Tf 1 0 0 1 ${cmd.x!.toFixed(2)} ${cmd.y!.toFixed(2)} Tm (${escaped}) Tj ET Q`
      );
    }
  }
  return parts.join("\n");
}

function footerCommands(pageNumber: number, pageCount: number): DrawCommand[] {
  const left = "INTELLESCOPE Lookup";
  const right = `Page ${pageNumber} of ${pageCount}`;
  const y = MARGIN - 10;
  return [
    {
      kind: "line",
      x1: MARGIN,
      y1: MARGIN + 6,
      x2: PAGE_WIDTH - MARGIN,
      y2: MARGIN + 6,
      color: COLORS.border,
    },
    { kind: "text", x: MARGIN, y, text: left, size: 8, font: "regular", color: COLORS.muted },
    {
      kind: "text",
      x: PAGE_WIDTH - MARGIN - textWidth(right, 8),
      y,
      text: right,
      size: 8,
      font: "regular",
      color: COLORS.muted,
    },
  ];
}

function buildPdf(report: IndicatorReport): string {
  const { pages, pageCount } = paginate(buildBlocks(report));
  const objects: string[] = [];

  const pageObjectIds: number[] = [];
  const contentObjectIds: number[] = [];
  let nextId = 6; // 1 catalog, 2 pages, 3-5 fonts
  for (let i = 0; i < pages.length; i += 1) {
    pageObjectIds.push(nextId++);
    contentObjectIds.push(nextId++);
  }

  objects[1] = `<< /Type /Catalog /Pages 2 0 R >>`;
  objects[2] = `<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`;
  objects[3] = `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>`;
  objects[4] = `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>`;
  objects[5] = `<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>`;

  pages.forEach((pageCommands, index) => {
    const pageId = pageObjectIds[index]!;
    const contentId = contentObjectIds[index]!;
    const stream = commandsToStream([...pageCommands, ...footerCommands(index + 1, pageCount)]);
    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${contentId} 0 R >>`;
    objects[contentId] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  });

  const totalObjects = nextId - 1;
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (let id = 1; id <= totalObjects; id += 1) {
    offsets[id] = pdf.length;
    pdf += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${totalObjects + 1}\n`;
  pdf += `0000000000 65535 f \n`;
  for (let id = 1; id <= totalObjects; id += 1) {
    pdf += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\n`;
  pdf += `startxref\n${xrefOffset}\n%%EOF`;
  return pdf;
}

export function buildIndicatorReportPdf(report: IndicatorReport): string {
  return buildPdf(report);
}

/** Build and download the report as a styled PDF file (no print dialog). */
export function downloadIndicatorReportPdf(report: IndicatorReport): void {
  const filename = indicatorReportFilename(report, "pdf");
  downloadFile(filename, buildIndicatorReportPdf(report), "application/pdf");
}

/** @internal Test hook */
export const buildPdfForTest = buildIndicatorReportPdf;
