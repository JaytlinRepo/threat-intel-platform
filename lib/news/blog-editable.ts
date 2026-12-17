/**
 * Visual Write editor ↔ Markdown. Published posts still go through
 * renderBlogMarkdown; this only maps the closed tag set the editor produces.
 */

import {
  serializeMarkdownTable,
  type MarkdownTable,
  type TableAlignment,
} from "@/lib/news/blog-markdown-table";
import { isAllowedBlogUrl, renderBlogMarkdown } from "@/lib/news/render-blog-markdown";

type TagNode = {
  kind: "tag";
  name: string;
  attrs: Record<string, string>;
  children: HtmlNode[];
  selfClosing: boolean;
};

type HtmlNode = { kind: "text"; text: string } | TagNode;

export function markdownToEditableHtml(source: string): string {
  const html = renderBlogMarkdown(source).trim();
  return html ? html : "<p><br></p>";
}

export function editableHtmlToMarkdown(html: string): string {
  const nodes = parseHtml(html);
  return serializeBlocks(nodes).replace(/\n{3,}/g, "\n\n").trim();
}

function parseHtml(html: string): HtmlNode[] {
  const root: HtmlNode[] = [];
  const stack: { name: string; children: HtmlNode[] }[] = [
    { name: "#root", children: root },
  ];
  const token =
    /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9]*)([^>]*?)(\/?)>|([^<]+)/g;
  let match: RegExpExecArray | null;
  while ((match = token.exec(html))) {
    const parent = stack[stack.length - 1];
    if (!parent) break;
    if (match[5] !== undefined) {
      parent.children.push({ kind: "text", text: unescapeHtml(match[5]) });
      continue;
    }
    const name = match[2]!.toLowerCase();
    if (match[1]) {
      while (stack.length > 1 && stack[stack.length - 1]?.name !== name) {
        stack.pop();
      }
      if (stack.length > 1) stack.pop();
      continue;
    }
    const selfClosing = Boolean(match[4]) || name === "br" || name === "img";
    const node: HtmlNode = {
      kind: "tag",
      name,
      attrs: parseAttrs(match[3] ?? ""),
      children: [],
      selfClosing,
    };
    parent.children.push(node);
    if (!selfClosing) stack.push({ name, children: node.children });
  }
  return root;
}

function parseAttrs(raw: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const token =
    /([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match: RegExpExecArray | null;
  while ((match = token.exec(raw))) {
    const key = match[1]!.toLowerCase();
    const value = match[2] ?? match[3] ?? match[4] ?? "";
    attrs[key] = unescapeHtml(value);
  }
  return attrs;
}

function unescapeHtml(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function serializeBlocks(nodes: HtmlNode[]): string {
  return nodes.map(serializeBlock).filter(Boolean).join("\n\n");
}

function serializeBlock(node: HtmlNode): string {
  if (node.kind === "text") return node.text.trim() ? node.text.trim() : "";
  if (node.name === "h1") return `# ${serializeInline(node.children)}`;
  if (node.name === "h2") return `## ${serializeInline(node.children)}`;
  if (node.name === "h3") return `### ${serializeInline(node.children)}`;
  if (node.name === "ul") return serializeList(node.children, "ul");
  if (node.name === "ol") return serializeList(node.children, "ol");
  if (node.name === "blockquote") {
    return serializeInline(node.children)
      .split("\n")
      .map((line) => `> ${line}`)
      .join("\n");
  }
  if (node.name === "pre") {
    return `\`\`\`\n${collectText(node.children)}\n\`\`\``;
  }
  if (node.name === "table") {
    return serializeTable(node);
  }
  if (node.name === "figure" || node.name === "div") {
    const table = tableOnlyContainer(node);
    if (table) return serializeTable(table);
    if (node.name === "figure") {
      const image = findImage(node);
      return image ?? serializeInline(node.children);
    }
    return serializeBlocks(node.children).trim();
  }
  if (node.name === "img") return serializeImage(node) ?? "";
  if (node.name === "br") return "";
  const inline = serializeInline(node.children);
  return inline.trim();
}

function serializeList(items: HtmlNode[], kind: "ul" | "ol"): string {
  const lines: string[] = [];
  let index = 1;
  for (const item of items) {
    if (item.kind !== "tag" || item.name !== "li") continue;
    const prefix = kind === "ol" ? `${index}. ` : "- ";
    lines.push(`${prefix}${serializeInline(item.children)}`);
    index += 1;
  }
  return lines.join("\n");
}

function serializeInline(nodes: HtmlNode[]): string {
  return nodes.map(serializeInlineNode).join("").replace(/[ \t]+\n/g, "\n").trim();
}

function serializeInlineNode(node: HtmlNode): string {
  if (node.kind === "text") return escapeMarkdown(node.text.replace(/\u00a0/g, " "));
  if (node.name === "br") return "\n";
  if (node.name === "img") return serializeImage(node) ?? "";
  if (node.name === "strong" || node.name === "b" || isBoldSpan(node)) {
    return `**${serializeInline(node.children)}**`;
  }
  if (node.name === "em" || node.name === "i" || isItalicSpan(node)) {
    return `*${serializeInline(node.children)}*`;
  }
  if (node.name === "code") {
    return `\`${collectText(node.children)}\``;
  }
  if (node.name === "a") {
    const href = node.attrs.href?.trim() ?? "";
    const label = serializeInline(node.children) || href;
    if (!href || !isAllowedBlogUrl(href)) return label;
    return `[${label}](${href})`;
  }
  return serializeInline(node.children);
}

function serializeImage(node: TagNode): string | null {
  const src = node.attrs.src?.trim() ?? "";
  if (!src || !isAllowedBlogUrl(src)) return null;
  const alt = node.attrs.alt?.trim() ?? "";
  return `![${alt}](${src})`;
}

function serializeTable(node: TagNode): string {
  const rows = collectTableRows(node);
  if (rows.length === 0) return "";
  const [headerRow, ...bodyRows] = rows;
  if (!headerRow) return "";
  const table: MarkdownTable = {
    headers: headerRow.cells,
    alignments: headerRow.alignments,
    rows: bodyRows.map((row) => padSerializedRow(row.cells, headerRow.cells.length)),
  };
  return serializeMarkdownTable(table);
}

function collectTableRows(
  node: HtmlNode
): { cells: string[]; alignments: TableAlignment[] }[] {
  const rows: { cells: string[]; alignments: TableAlignment[] }[] = [];
  visitTableRows(node, rows);
  return rows;
}

function visitTableRows(
  node: HtmlNode,
  rows: { cells: string[]; alignments: TableAlignment[] }[]
) {
  if (node.kind !== "tag") return;
  if (node.name === "tr") {
    const cells: string[] = [];
    const alignments: TableAlignment[] = [];
    for (const child of node.children) {
      if (child.kind !== "tag") continue;
      if (child.name !== "th" && child.name !== "td") continue;
      cells.push(serializeInline(child.children).replace(/\n/g, " ").trim());
      alignments.push(readCellAlignment(child));
    }
    if (cells.length > 0) rows.push({ cells, alignments });
    return;
  }
  for (const child of node.children) visitTableRows(child, rows);
}

function readCellAlignment(node: TagNode): TableAlignment {
  const style = node.attrs.style ?? "";
  const className = node.attrs.class ?? "";
  const align = node.attrs.align ?? "";
  if (
    /text-align\s*:\s*right/i.test(style) ||
    /\btext-right\b/.test(className) ||
    /^right$/i.test(align)
  ) {
    return "right";
  }
  if (
    /text-align\s*:\s*center/i.test(style) ||
    /\btext-center\b/.test(className) ||
    /^center$/i.test(align)
  ) {
    return "center";
  }
  if (
    /text-align\s*:\s*left/i.test(style) ||
    /\btext-left\b/.test(className) ||
    /^left$/i.test(align)
  ) {
    return "left";
  }
  return "none";
}

function padSerializedRow(cells: string[], width: number): string[] {
  const next = cells.slice(0, width);
  while (next.length < width) next.push("");
  return next;
}

function tableOnlyContainer(node: TagNode): TagNode | null {
  const table = findTable(node);
  if (!table) return null;
  return hasNonTableContent(node) ? null : table;
}

function findTable(node: HtmlNode): TagNode | null {
  if (node.kind === "tag" && node.name === "table") return node;
  if (node.kind !== "tag") return null;
  for (const child of node.children) {
    const found = findTable(child);
    if (found) return found;
  }
  return null;
}

function hasNonTableContent(node: HtmlNode): boolean {
  if (node.kind === "text") return Boolean(node.text.trim());
  if (
    node.name === "table" ||
    node.name === "thead" ||
    node.name === "tbody" ||
    node.name === "tfoot" ||
    node.name === "tr" ||
    node.name === "th" ||
    node.name === "td" ||
    node.name === "colgroup" ||
    node.name === "col" ||
    node.name === "br"
  ) {
    return false;
  }
  if (node.name === "div" || node.name === "figure") {
    return node.children.some(hasNonTableContent);
  }
  return true;
}

function findImage(node: HtmlNode): string | null {
  if (node.kind === "tag" && node.name === "img") return serializeImage(node);
  if (node.kind !== "tag") return null;
  for (const child of node.children) {
    const found = findImage(child);
    if (found) return found;
  }
  return null;
}

function collectText(nodes: HtmlNode[]): string {
  return nodes
    .map((node) => {
      if (node.kind === "text") return node.text;
      if (node.name === "br") return "\n";
      return collectText(node.children);
    })
    .join("");
}

function isBoldSpan(node: TagNode): boolean {
  if (node.name !== "span") return false;
  const style = node.attrs.style ?? "";
  return /font-weight\s*:\s*(bold|[6-9]00)/i.test(style);
}

function isItalicSpan(node: TagNode): boolean {
  if (node.name !== "span") return false;
  const style = node.attrs.style ?? "";
  return /font-style\s*:\s*italic/i.test(style);
}

function escapeMarkdown(text: string): string {
  return text.replace(/[\\`*[\]]/g, "\\$&");
}
