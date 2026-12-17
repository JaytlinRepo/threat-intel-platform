/**
 * GitHub-flavored Markdown tables for the News blog writer.
 * Shared by the public renderer, Auto format, and the visual editor round-trip.
 */

export type TableAlignment = "left" | "center" | "right" | "none";

export type MarkdownTable = {
  headers: string[];
  alignments: TableAlignment[];
  rows: string[][];
};

export function markdownContainsTable(source: string): boolean {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  for (let index = 0; index < lines.length; index += 1) {
    if (isMarkdownTableStart(lines, index)) return true;
  }
  return false;
}

export function isMarkdownTableStart(lines: string[], index: number): boolean {
  const header = lines[index] ?? "";
  const delimiter = lines[index + 1] ?? "";
  if (!looksLikeTableRow(header) || isTableDelimiterRow(header)) return false;
  return isTableDelimiterRow(delimiter);
}

export function readMarkdownTable(
  lines: string[],
  index: number
): { table: MarkdownTable; end: number } | null {
  if (!isMarkdownTableStart(lines, index)) return null;
  const headers = splitTableRow(lines[index] ?? "");
  if (headers.length === 0) return null;
  const alignments = padAlignments(
    splitTableRow(lines[index + 1] ?? "").map(parseAlignment),
    headers.length
  );
  const rows: string[][] = [];
  let cursor = index + 2;
  while (cursor < lines.length) {
    const line = lines[cursor] ?? "";
    if (!line.trim()) break;
    if (!looksLikeTableRow(line) || isTableDelimiterRow(line)) break;
    if (isOtherBlockLine(line)) break;
    rows.push(padRow(splitTableRow(line), headers.length));
    cursor += 1;
  }
  return {
    table: {
      headers: padRow(headers, headers.length),
      alignments,
      rows,
    },
    end: cursor,
  };
}

export function serializeMarkdownTable(table: MarkdownTable): string {
  const width = Math.max(
    table.headers.length,
    table.alignments.length,
    ...table.rows.map((row) => row.length)
  );
  if (width === 0) return "";
  const headers = padRow(table.headers, width).map(escapeTableCell);
  const alignments = padAlignments(table.alignments, width);
  const header = `| ${headers.join(" | ")} |`;
  const delimiter = `| ${alignments.map(serializeAlignment).join(" | ")} |`;
  const body = table.rows
    .map((row) => `| ${padRow(row, width).map(escapeTableCell).join(" | ")} |`)
    .join("\n");
  return body ? `${header}\n${delimiter}\n${body}` : `${header}\n${delimiter}`;
}

export function splitTableRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
  if (trimmed.endsWith("|") && !trimmed.endsWith("\\|")) {
    trimmed = trimmed.slice(0, -1);
  }
  const cells: string[] = [];
  let current = "";
  for (let index = 0; index < trimmed.length; index += 1) {
    const char = trimmed[index];
    if (char === "\\" && trimmed[index + 1] === "|") {
      current += "|";
      index += 1;
      continue;
    }
    if (char === "|") {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }
  cells.push(current.trim());
  return cells;
}

function looksLikeTableRow(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|")) return false;
  if (isOtherBlockLine(trimmed)) return false;
  return splitTableRow(trimmed).length > 0;
}

export function isTableDelimiterRow(line: string): boolean {
  const cells = splitTableRow(line);
  if (cells.length === 0) return false;
  return cells.every((cell) => /^:?-{3,}:?$/.test(cell.replace(/\s+/g, "")));
}

function isOtherBlockLine(line: string): boolean {
  const trimmed = line.trim();
  if (/^(#{1,3})\s+/.test(trimmed)) return true;
  if (/^[-*]\s+/.test(trimmed)) return true;
  if (/^\d+\.\s+/.test(trimmed)) return true;
  if (/^(```|>\s?)/.test(trimmed)) return true;
  return false;
}

function parseAlignment(cell: string): TableAlignment {
  const compact = cell.replace(/\s+/g, "");
  const left = compact.startsWith(":");
  const right = compact.endsWith(":");
  if (left && right) return "center";
  if (right) return "right";
  if (left) return "left";
  return "none";
}

function serializeAlignment(align: TableAlignment): string {
  if (align === "left") return ":---";
  if (align === "right") return "---:";
  if (align === "center") return ":---:";
  return "---";
}

function padAlignments(
  alignments: TableAlignment[],
  width: number
): TableAlignment[] {
  const next = alignments.slice(0, width);
  while (next.length < width) next.push("none");
  return next;
}

function padRow(cells: string[], width: number): string[] {
  const next = cells.slice(0, width);
  while (next.length < width) next.push("");
  return next;
}

function escapeTableCell(text: string): string {
  return text.replace(/\|/g, "\\|");
}
