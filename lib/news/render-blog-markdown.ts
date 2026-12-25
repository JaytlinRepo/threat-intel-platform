import { splitTextAroundImages } from "@/lib/news/format-blog-article";
import {
  readMarkdownTable,
  type MarkdownTable,
  type TableAlignment,
} from "@/lib/news/blog-markdown-table";

/**
 * Sanitize-and-render Markdown for public News blog bodies.
 * Headings, paragraphs, lists, links, images, GitHub-flavored tables.
 * No markdown dependency. HTML is escaped; only http(s) and
 * /api/news/blog/assets/ URLs are allowed.
 */

const ASSET_URL = /^\/api\/news\/blog\/assets\/[A-Za-z0-9_-]+$/;

const H2_CLASS =
  "scroll-mt-6 pt-4 text-[22px] font-medium leading-snug tracking-[-0.02em] text-foreground md:text-[26px]";
const H3_CLASS =
  "scroll-mt-6 pt-2 text-[18px] font-medium leading-snug tracking-[-0.02em] text-foreground";
const PARAGRAPH_CLASS = "text-[15px] leading-relaxed text-foreground/80 break-words";
const LIST_CLASS = "list-disc space-y-1 pl-5 text-[15px] leading-relaxed text-foreground/80";
const ORDERED_LIST_CLASS =
  "list-decimal space-y-1 pl-5 text-[15px] leading-relaxed text-foreground/80";
const LINK_CLASS = "underline decoration-foreground/30 underline-offset-2 hover:text-foreground";
const IMAGE_CLASS = "block h-auto w-full";
const FIGURE_CLASS =
  "block w-full overflow-hidden rounded-2xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent shadow-[0_10px_28px_-22px_hsl(var(--brand-magenta)/0.18)]";
const QUOTE_CLASS =
  "border-l-2 border-foreground/25 pl-4 text-[15px] leading-relaxed text-foreground/80 break-words";
const PRE_CLASS =
  "overflow-x-auto rounded-xl border border-foreground/10 bg-foreground/[0.04] p-4 text-[13px] leading-relaxed text-foreground/80";
const TABLE_FIGURE_CLASS = "my-2";
const TABLE_WRAP_CLASS = "overflow-x-auto rounded-2xl border border-foreground/[0.08]";
const TABLE_CLASS = "w-full border-collapse text-[14px]";
const TABLE_HEAD_ROW_CLASS = "border-b border-foreground/10 bg-foreground/[0.03]";
const TABLE_BODY_ROW_CLASS = "border-b border-foreground/[0.06] last:border-0";
const TABLE_CELL_BASE = "px-4 py-2.5";

export function isAllowedBlogUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed || /[\s<>"']/.test(trimmed)) return false;
  if (ASSET_URL.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export type BlogChapter = {
  id: string;
  text: string;
  level: 2 | 3;
};

export function renderBlogMarkdown(source: string): string {
  const used = new Map<string, number>();
  return splitBlocks(normalizeBlogSource(source))
    .map((block) => renderBlock(block, used))
    .filter(Boolean)
    .join("\n");
}

/** h2/h3 sections, in document order, with the same ids the renderer stamps. */
export function listBlogChapters(source: string): BlogChapter[] {
  const used = new Map<string, number>();
  const chapters: BlogChapter[] = [];
  for (const block of splitBlocks(normalizeBlogSource(source))) {
    if (block.kind !== "heading" || block.level === 1) continue;
    chapters.push({
      id: nextHeadingId(block.text, used),
      text: plainBlogInline(block.text),
      level: block.level,
    });
  }
  return chapters;
}

function normalizeBlogSource(source: string): string {
  return source.replace(/\r\n/g, "\n").replace(/^\uFEFF/, "");
}

const IMAGE_ONLY_LINE = /^!\[([^\]]*)\]\(([^)]+)\)$/;

type MarkdownBlock =
  | { kind: "heading"; level: 1 | 2 | 3; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "image"; alt: string; url: string }
  | { kind: "ul"; items: string[] }
  | { kind: "ol"; items: string[] }
  | { kind: "code"; text: string }
  | { kind: "quote"; text: string }
  | { kind: "table"; table: MarkdownTable };

function splitBlocks(source: string): MarkdownBlock[] {
  const lines = source.split("\n");
  const blocks: MarkdownBlock[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index] ?? "";
    if (!line.trim()) {
      index += 1;
      continue;
    }

    if (line.startsWith("```")) {
      const collected: string[] = [];
      index += 1;
      while (index < lines.length && !(lines[index] ?? "").startsWith("```")) {
        collected.push(lines[index] ?? "");
        index += 1;
      }
      if (index < lines.length) index += 1;
      blocks.push({ kind: "code", text: collected.join("\n") });
      continue;
    }

    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    if (heading) {
      const level = heading[1]!.length as 1 | 2 | 3;
      blocks.push({ kind: "heading", level, text: heading[2]!.trim() });
      index += 1;
      continue;
    }

    if (/^[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^[-*]\s+/.test(lines[index] ?? "")) {
        items.push((lines[index] ?? "").replace(/^[-*]\s+/, ""));
        index += 1;
      }
      blocks.push({ kind: "ul", items });
      continue;
    }

    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\d+\.\s+/.test(lines[index] ?? "")) {
        items.push((lines[index] ?? "").replace(/^\d+\.\s+/, ""));
        index += 1;
      }
      blocks.push({ kind: "ol", items });
      continue;
    }

    if (/^>\s?/.test(line)) {
      const quoted: string[] = [];
      while (index < lines.length && /^>\s?/.test(lines[index] ?? "")) {
        quoted.push((lines[index] ?? "").replace(/^>\s?/, ""));
        index += 1;
      }
      blocks.push({ kind: "quote", text: quoted.join("\n") });
      continue;
    }

    const imageOnly = IMAGE_ONLY_LINE.exec(line.trim());
    if (imageOnly) {
      blocks.push({ kind: "image", alt: imageOnly[1]!, url: imageOnly[2]! });
      index += 1;
      continue;
    }

    const table = readMarkdownTable(lines, index);
    if (table) {
      blocks.push({ kind: "table", table: table.table });
      index = table.end;
      continue;
    }

    const paragraph: string[] = [line];
    index += 1;
    while (index < lines.length && isParagraphContinuation(lines, index)) {
      paragraph.push(lines[index] ?? "");
      index += 1;
    }
    blocks.push({ kind: "paragraph", text: paragraph.join("\n") });
  }

  return blocks;
}

function isParagraphContinuation(lines: string[], index: number): boolean {
  const trimmed = (lines[index] ?? "").trim();
  if (!trimmed) return false;
  if (/^(#{1,3})\s+/.test(trimmed)) return false;
  if (/^[-*]\s+/.test(trimmed)) return false;
  if (/^\d+\.\s+/.test(trimmed)) return false;
  if (/^(```|>\s?)/.test(trimmed)) return false;
  if (IMAGE_ONLY_LINE.test(trimmed)) return false;
  if (readMarkdownTable(lines, index)) return false;
  return true;
}

function renderBlock(block: MarkdownBlock, used: Map<string, number>): string {
  if (block.kind === "image") {
    return renderImage(block.alt, block.url);
  }
  if (block.kind === "heading") {
    const tag = block.level === 1 ? "h1" : block.level === 2 ? "h2" : "h3";
    const headingClass = block.level === 3 ? H3_CLASS : H2_CLASS;
    const id = block.level === 1 ? null : nextHeadingId(block.text, used);
    const idAttr = id ? ` id="${id}"` : "";
    return `<${tag} class="${headingClass}"${idAttr}>${renderInline(block.text)}</${tag}>`;
  }
  if (block.kind === "ul") {
    const items = block.items
      .map((item) => `<li>${renderInline(item)}</li>`)
      .join("");
    return `<ul class="${LIST_CLASS}">${items}</ul>`;
  }
  if (block.kind === "ol") {
    const items = block.items
      .map((item) => `<li>${renderInline(item)}</li>`)
      .join("");
    return `<ol class="${ORDERED_LIST_CLASS}">${items}</ol>`;
  }
  if (block.kind === "code") {
    return `<pre class="${PRE_CLASS}"><code>${escapeHtml(block.text)}</code></pre>`;
  }
  if (block.kind === "quote") {
    return `<blockquote class="${QUOTE_CLASS}">${renderInline(block.text)}</blockquote>`;
  }
  if (block.kind === "table") {
    return renderTable(block.table);
  }
  return renderParagraph(block.text);
}

function renderTable(table: MarkdownTable): string {
  const headers = table.headers
    .map(
      (cell, index) =>
        `<th class="${tableCellClass(table.alignments[index] ?? "none", true, index === 0)}">${renderInline(cell)}</th>`
    )
    .join("");
  const body = table.rows
    .map((row) => {
      const cells = row
        .map(
          (cell, index) =>
            `<td class="${tableCellClass(table.alignments[index] ?? "none", false, index === 0)}">${renderInline(cell)}</td>`
        )
        .join("");
      return `<tr class="${TABLE_BODY_ROW_CLASS}">${cells}</tr>`;
    })
    .join("");
  return [
    `<figure class="${TABLE_FIGURE_CLASS}">`,
    `<div class="${TABLE_WRAP_CLASS}">`,
    `<table class="${TABLE_CLASS}">`,
    `<thead><tr class="${TABLE_HEAD_ROW_CLASS}">${headers}</tr></thead>`,
    `<tbody>${body}</tbody>`,
    `</table></div></figure>`,
  ].join("");
}

function tableCellClass(
  align: TableAlignment,
  isHeader: boolean,
  isFirst: boolean
): string {
  const alignment =
    align === "right"
      ? "text-right tabular-nums"
      : align === "center"
        ? "text-center"
        : align === "left"
          ? "text-left"
          : "";
  const tone = isHeader
    ? "font-medium text-foreground/70"
    : isFirst
      ? "font-medium text-foreground/80"
      : "text-foreground/70";
  return [TABLE_CELL_BASE, tone, alignment].filter(Boolean).join(" ");
}

function renderParagraph(text: string): string {
  const parts = splitTextAroundImages(text);
  if (parts.length === 0) return "";
  return parts
    .map((part) =>
      part.kind === "image"
        ? renderImage(part.alt, part.url)
        : `<p class="${PARAGRAPH_CLASS}">${renderInline(part.text)}</p>`
    )
    .join("\n");
}

const INLINE_TOKEN =
  /\[([^\]]+)\]\(([^)]+)\)|`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*/g;

function nextHeadingId(raw: string, used: Map<string, number>): string {
  const stem = headingStem(plainBlogInline(raw));
  const count = (used.get(stem) ?? 0) + 1;
  used.set(stem, count);
  return count === 1 ? stem : `${stem}-${count}`;
}

function headingStem(plain: string): string {
  const slug = plain
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return slug || "section";
}

function plainBlogInline(raw: string): string {
  return raw
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function renderInline(raw: string): string {
  let output = "";
  let lastIndex = 0;
  const matches = raw.matchAll(INLINE_TOKEN);
  for (const match of matches) {
    const index = match.index ?? 0;
    output += escapeHtml(raw.slice(lastIndex, index));
    if (match[1] !== undefined && match[2] !== undefined) {
      output += renderLink(match[1], match[2]);
    } else if (match[3] !== undefined) {
      output += `<code>${escapeHtml(match[3])}</code>`;
    } else if (match[4] !== undefined) {
      output += `<strong>${escapeHtml(match[4])}</strong>`;
    } else if (match[5] !== undefined) {
      output += `<em>${escapeHtml(match[5])}</em>`;
    }
    lastIndex = index + match[0].length;
  }
  output += escapeHtml(raw.slice(lastIndex));
  return output.replace(/\n/g, "<br />");
}

function renderLink(label: string, url: string): string {
  if (!isAllowedBlogUrl(url)) return escapeHtml(label);
  const href = escapeHtml(url.trim());
  const isExternal = /^https?:/i.test(url.trim());
  const extra = isExternal ? ' target="_blank" rel="noopener noreferrer"' : "";
  return `<a class="${LINK_CLASS}" href="${href}"${extra}>${escapeHtml(label)}</a>`;
}

function renderImage(alt: string, url: string): string {
  if (!isAllowedBlogUrl(url)) return escapeHtml(alt);
  const src = escapeHtml(url.trim());
  const altText = escapeHtml(alt);
  return `<figure class="${FIGURE_CLASS}"><img src="${src}" alt="${altText}" class="${IMAGE_CLASS}" loading="lazy" /></figure>`;
}
