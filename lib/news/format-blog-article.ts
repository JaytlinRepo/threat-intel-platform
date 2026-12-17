import {
  readMarkdownTable,
  serializeMarkdownTable,
  type MarkdownTable,
} from "@/lib/news/blog-markdown-table";

/**
 * Normalize blog Markdown to the article shape used by operator News posts:
 * blank-line paragraphs, section headings, standalone image figures, tables.
 * Never inserts images — only reformats ones already in the source.
 */

const IMAGE_TOKEN_PATTERN = /!\[([^\]]*)\]\(([^)]+)\)/;
const IMAGE_ONLY_LINE = /^!\[([^\]]*)\]\(([^)]+)\)$/;

export type FormatBlogArticleOptions = {
  /** Drop a leading H1 that repeats the post title. */
  title?: string;
};

type FormatBlock =
  | { kind: "heading"; level: 2 | 3; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "image"; alt: string; url: string }
  | { kind: "ul"; items: string[] }
  | { kind: "ol"; items: string[] }
  | { kind: "code"; text: string }
  | { kind: "quote"; text: string }
  | { kind: "table"; table: MarkdownTable };

export function formatBlogArticleMarkdown(
  source: string,
  options: FormatBlogArticleOptions = {}
): string {
  const normalized = source.replace(/\r\n/g, "\n").replace(/^\uFEFF/, "").trim();
  if (!normalized) return "";
  return serializeBlocks(parseFormatBlocks(normalized, options.title)).trim();
}

export function countMarkdownImages(source: string): number {
  return [...source.matchAll(new RegExp(IMAGE_TOKEN_PATTERN, "g"))].length;
}

function parseFormatBlocks(source: string, title?: string): FormatBlock[] {
  const lines = source.split("\n");
  const blocks: FormatBlock[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index] ?? "";
    if (!line.trim()) {
      index += 1;
      continue;
    }
    const next = takeFormatBlock(lines, index, title);
    blocks.push(...next.blocks);
    index = next.index;
  }

  return blocks;
}

function takeFormatBlock(
  lines: string[],
  index: number,
  title?: string
): { blocks: FormatBlock[]; index: number } {
  const line = lines[index] ?? "";

  if (line.startsWith("```")) {
    const collected: string[] = [];
    let cursor = index + 1;
    while (cursor < lines.length && !(lines[cursor] ?? "").startsWith("```")) {
      collected.push(lines[cursor] ?? "");
      cursor += 1;
    }
    if (cursor < lines.length) cursor += 1;
    return { blocks: [{ kind: "code", text: collected.join("\n") }], index: cursor };
  }

  const heading = /^(#{1,3})\s+(.+)$/.exec(line);
  if (heading) {
    const headingText = heading[2]!.trim();
    if (heading[1]!.length === 1 && titlesMatch(headingText, title)) {
      return { blocks: [], index: index + 1 };
    }
    const level = heading[1]!.length === 3 ? 3 : 2;
    return { blocks: [{ kind: "heading", level, text: headingText }], index: index + 1 };
  }

  const imageOnly = IMAGE_ONLY_LINE.exec(line.trim());
  if (imageOnly) {
    return {
      blocks: [{ kind: "image", alt: imageOnly[1]!, url: imageOnly[2]! }],
      index: index + 1,
    };
  }

  if (/^[-*]\s+/.test(line)) {
    const taken = takeMatching(lines, index, /^[-*]\s+/, (value) =>
      unwrapInline(value.replace(/^[-*]\s+/, ""))
    );
    return { blocks: [{ kind: "ul", items: taken.items }], index: taken.index };
  }

  if (/^\d+\.\s+/.test(line)) {
    const taken = takeMatching(lines, index, /^\d+\.\s+/, (value) =>
      unwrapInline(value.replace(/^\d+\.\s+/, ""))
    );
    return { blocks: [{ kind: "ol", items: taken.items }], index: taken.index };
  }

  if (/^>\s?/.test(line)) {
    const taken = takeMatching(lines, index, /^>\s?/, (value) =>
      value.replace(/^>\s?/, "")
    );
    return {
      blocks: [{ kind: "quote", text: unwrapInline(taken.items.join(" ")) }],
      index: taken.index,
    };
  }

  const table = readMarkdownTable(lines, index);
  if (table) {
    return { blocks: [{ kind: "table", table: table.table }], index: table.end };
  }

  const paragraph: string[] = [];
  let cursor = index;
  while (cursor < lines.length && isParagraphContinuation(lines, cursor)) {
    paragraph.push(lines[cursor] ?? "");
    cursor += 1;
  }
  return {
    blocks: splitParagraphWithImages(paragraph.join("\n")),
    index: cursor,
  };
}

function takeMatching(
  lines: string[],
  start: number,
  matches: RegExp | ((line: string) => boolean),
  map: (line: string) => string
): { items: string[]; index: number } {
  const items: string[] = [];
  let index = start;
  while (index < lines.length) {
    const line = lines[index] ?? "";
    const isMatch =
      typeof matches === "function" ? matches(line) : matches.test(line);
    if (!isMatch) break;
    items.push(map(line));
    index += 1;
  }
  return { items, index };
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

export type TextOrImage =
  | { kind: "text"; text: string }
  | { kind: "image"; alt: string; url: string };

/** Pull images out of a text run so they are blocks; remaining words wrap as paragraphs. */
export function splitTextAroundImages(text: string): TextOrImage[] {
  const parts: TextOrImage[] = [];
  const token = new RegExp(IMAGE_TOKEN_PATTERN.source, "g");
  let lastIndex = 0;
  for (const match of text.matchAll(token)) {
    const index = match.index ?? 0;
    const before = unwrapInline(text.slice(lastIndex, index));
    if (before) parts.push({ kind: "text", text: before });
    parts.push({ kind: "image", alt: match[1]!, url: match[2]! });
    lastIndex = index + match[0].length;
  }
  const after = unwrapInline(text.slice(lastIndex));
  if (after) parts.push({ kind: "text", text: after });
  return parts;
}

function splitParagraphWithImages(text: string): FormatBlock[] {
  return splitTextAroundImages(text).map((part) =>
    part.kind === "image"
      ? { kind: "image", alt: part.alt, url: part.url }
      : { kind: "paragraph", text: part.text }
  );
}

function unwrapInline(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function titlesMatch(heading: string, title?: string): boolean {
  if (!title) return false;
  return unwrapInline(heading).toLowerCase() === unwrapInline(title).toLowerCase();
}

function serializeBlocks(blocks: FormatBlock[]): string {
  return blocks
    .map((block) => {
      if (block.kind === "heading") return `${"#".repeat(block.level)} ${block.text}`;
      if (block.kind === "image") return `![${block.alt}](${block.url})`;
      if (block.kind === "ul") return block.items.map((item) => `- ${item}`).join("\n");
      if (block.kind === "ol") {
        return block.items
          .map((item, itemIndex) => `${itemIndex + 1}. ${item}`)
          .join("\n");
      }
      if (block.kind === "code") return `\`\`\`\n${block.text}\n\`\`\``;
      if (block.kind === "quote") return `> ${block.text}`;
      if (block.kind === "table") return serializeMarkdownTable(block.table);
      return block.text;
    })
    .join("\n\n");
}
