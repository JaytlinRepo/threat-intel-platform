/**
 * Dependency-free reader extraction for the in-app research browser. Turns a raw
 * HTML document into a small, safe block model the UI renders as React (never as
 * injected HTML). Deliberately regex-based rather than DOM-based so it runs on
 * every deploy target, including the Cloudflare Workers runtime where jsdom is
 * unavailable.
 */

export interface ReaderLink {
  href: string;
  text: string;
}

export type ReaderBlock =
  | { type: "heading"; level: 1 | 2 | 3; text: string }
  | { type: "paragraph"; text: string }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "quote"; text: string }
  | { type: "code"; text: string };

export interface ReaderDocument {
  title: string;
  siteName: string | null;
  blocks: ReaderBlock[];
  links: ReaderLink[];
  truncated: boolean;
}

const MAX_BLOCKS = 400;
const MAX_BLOCK_CHARS = 4000;
const MAX_LINKS = 200;
const MIN_PARAGRAPH_CHARS = 2;

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  mdash: "\u2014",
  ndash: "\u2013",
  hellip: "\u2026",
  copy: "\u00a9",
  reg: "\u00ae",
  trade: "\u2122",
};

function decodeEntities(input: string): string {
  return input.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (match, body: string) => {
    if (body[0] === "#") {
      const isHex = body[1] === "x" || body[1] === "X";
      const codePoint = Number.parseInt(body.slice(isHex ? 2 : 1), isHex ? 16 : 10);
      if (Number.isNaN(codePoint)) return match;
      try {
        return String.fromCodePoint(codePoint);
      } catch {
        return match;
      }
    }
    const named = NAMED_ENTITIES[body.toLowerCase()];
    return named ?? match;
  });
}

function stripTags(html: string): string {
  return html.replace(/<[^>]*>/g, " ");
}

function normalizeWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function toPlainText(inner: string): string {
  const text = normalizeWhitespace(decodeEntities(stripTags(inner)));
  return text.length > MAX_BLOCK_CHARS ? `${text.slice(0, MAX_BLOCK_CHARS)}\u2026` : text;
}

/** Remove elements whose content is noise or unsafe to surface in reader view. */
function removeNoise(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<template\b[\s\S]*?<\/template>/gi, " ")
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, " ")
    .replace(/<iframe\b[\s\S]*?<\/iframe>/gi, " ")
    .replace(/<(nav|footer|header|aside|form)\b[\s\S]*?<\/\1>/gi, " ");
}

function matchFirst(html: string, tag: string): string | null {
  const re = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i");
  return re.exec(html)?.[1] ?? null;
}

function extractMetaContent(html: string, property: string): string | null {
  const re = new RegExp(
    `<meta\\b[^>]*(?:property|name)=["']${property}["'][^>]*content=["']([^"']*)["']`,
    "i"
  );
  const alt = new RegExp(
    `<meta\\b[^>]*content=["']([^"']*)["'][^>]*(?:property|name)=["']${property}["']`,
    "i"
  );
  const value = re.exec(html)?.[1] ?? alt.exec(html)?.[1] ?? null;
  return value ? normalizeWhitespace(decodeEntities(value)) : null;
}

function extractTitle(html: string): string {
  const og = extractMetaContent(html, "og:title");
  if (og) return og;
  const titleTag = matchFirst(html, "title");
  if (titleTag) return normalizeWhitespace(decodeEntities(stripTags(titleTag)));
  return "Untitled page";
}

/** Pick the densest content region, preferring semantic containers. */
function selectContentRegion(html: string): string {
  return matchFirst(html, "article") ?? matchFirst(html, "main") ?? matchFirst(html, "body") ?? html;
}

function resolveUrl(href: string, baseUrl: string): string | null {
  try {
    return new URL(href, baseUrl).href;
  } catch {
    return null;
  }
}

function collectLinks(region: string, baseUrl: string): ReaderLink[] {
  const links: ReaderLink[] = [];
  const seen = new Set<string>();
  const re = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(region)) && links.length < MAX_LINKS) {
    const href = resolveUrl(match[1]!.trim(), baseUrl);
    if (!href || !/^https?:/i.test(href) || seen.has(href)) continue;
    const text = toPlainText(match[2]!);
    if (!text) continue;
    seen.add(href);
    links.push({ href, text });
  }
  return links;
}

function parseListItems(inner: string): string[] {
  const items: string[] = [];
  const re = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(inner))) {
    const text = toPlainText(match[1]!);
    if (text) items.push(text);
  }
  return items;
}

function blockFromMatch(tag: string, inner: string): ReaderBlock | null {
  const name = tag.toLowerCase();
  if (/^h[1-6]$/.test(name)) {
    const text = toPlainText(inner);
    if (!text) return null;
    const rawLevel = Number.parseInt(name.slice(1), 10);
    const level = (rawLevel <= 1 ? 1 : rawLevel === 2 ? 2 : 3) as 1 | 2 | 3;
    return { type: "heading", level, text };
  }
  if (name === "p") {
    const text = toPlainText(inner);
    return text.length >= MIN_PARAGRAPH_CHARS ? { type: "paragraph", text } : null;
  }
  if (name === "blockquote") {
    const text = toPlainText(inner);
    return text ? { type: "quote", text } : null;
  }
  if (name === "pre") {
    const text = normalizeWhitespace(decodeEntities(stripTags(inner)));
    return text ? { type: "code", text } : null;
  }
  if (name === "ul" || name === "ol") {
    const items = parseListItems(inner);
    return items.length ? { type: "list", ordered: name === "ol", items } : null;
  }
  return null;
}

/** Extract a readable document model from raw HTML. */
export function extractReadable(html: string, baseUrl: string): ReaderDocument {
  const title = extractTitle(html);
  const siteName = extractMetaContent(html, "og:site_name");
  const cleaned = removeNoise(html);
  const region = selectContentRegion(cleaned);

  const blocks: ReaderBlock[] = [];
  const blockRe = /<(h[1-6]|p|blockquote|pre|ul|ol)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let match: RegExpExecArray | null;
  let truncated = false;
  while ((match = blockRe.exec(region))) {
    if (blocks.length >= MAX_BLOCKS) {
      truncated = true;
      break;
    }
    const block = blockFromMatch(match[1]!, match[2]!);
    if (block) blocks.push(block);
  }

  if (blocks.length === 0) {
    const fallback = toPlainText(region);
    if (fallback) blocks.push({ type: "paragraph", text: fallback });
  }

  return {
    title,
    siteName,
    blocks,
    links: collectLinks(region, baseUrl),
    truncated,
  };
}
