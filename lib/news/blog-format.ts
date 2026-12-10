/**
 * Insert or wrap Markdown around a textarea selection. The renderer in
 * render-blog-markdown.ts is the allowlist — only markers it already paints.
 */

export type BlogFormatCommand =
  | "bold"
  | "italic"
  | "heading"
  | "ul"
  | "ol"
  | "quote"
  | "link"
  | "code";

export type BlogFormatResult = {
  text: string;
  start: number;
  end: number;
};

const INLINE: Record<
  "bold" | "italic" | "code",
  { marker: string; emptyLabel: string }
> = {
  bold: { marker: "**", emptyLabel: "bold text" },
  italic: { marker: "*", emptyLabel: "italic text" },
  code: { marker: "`", emptyLabel: "code" },
};

export function applyBlogFormat(
  source: string,
  start: number,
  end: number,
  command: BlogFormatCommand
): BlogFormatResult {
  const from = clampIndex(source, Math.min(start, end));
  const to = clampIndex(source, Math.max(start, end));
  if (command === "bold" || command === "italic" || command === "code") {
    return wrapInline(source, from, to, INLINE[command]);
  }
  if (command === "link") {
    return wrapLink(source, from, to);
  }
  if (command === "heading") {
    return prefixLines(source, from, to, {
      match: /^(#{1,3})\s+/,
      apply: (line) =>
        /^(#{1,3})\s+/.test(line) ? line.replace(/^(#{1,3})\s+/, "") : `## ${line}`,
    });
  }
  if (command === "ul") {
    return prefixLines(source, from, to, {
      match: /^[-*]\s+/,
      apply: (line) =>
        /^[-*]\s+/.test(line) ? line.replace(/^[-*]\s+/, "") : `- ${line}`,
    });
  }
  if (command === "ol") {
    return prefixOrderedLines(source, from, to);
  }
  return prefixLines(source, from, to, {
    match: /^>\s?/,
    apply: (line) => (/^>\s?/.test(line) ? line.replace(/^>\s?/, "") : `> ${line}`),
  });
}

function wrapInline(
  source: string,
  start: number,
  end: number,
  spec: { marker: string; emptyLabel: string }
): BlogFormatResult {
  const { marker, emptyLabel } = spec;
  const before = source.slice(0, start);
  const selected = source.slice(start, end);
  const after = source.slice(end);

  if (
    before.endsWith(marker) &&
    after.startsWith(marker) &&
    selected.length > 0
  ) {
    return {
      text: `${before.slice(0, -marker.length)}${selected}${after.slice(marker.length)}`,
      start: start - marker.length,
      end: end - marker.length,
    };
  }

  if (
    selected.startsWith(marker) &&
    selected.endsWith(marker) &&
    selected.length > marker.length * 2
  ) {
    const inner = selected.slice(marker.length, -marker.length);
    return {
      text: `${before}${inner}${after}`,
      start,
      end: start + inner.length,
    };
  }

  const inner = selected.length > 0 ? selected : emptyLabel;
  const wrapped = `${marker}${inner}${marker}`;
  return {
    text: `${before}${wrapped}${after}`,
    start: start + marker.length,
    end: start + marker.length + inner.length,
  };
}

function wrapLink(source: string, start: number, end: number): BlogFormatResult {
  const before = source.slice(0, start);
  const selected = source.slice(start, end);
  const after = source.slice(end);
  const label = selected.length > 0 ? selected : "link text";
  const href = "https://";
  const snippet = `[${label}](${href})`;
  const hrefStart = start + label.length + 3;
  return {
    text: `${before}${snippet}${after}`,
    start: hrefStart,
    end: hrefStart + href.length,
  };
}

function prefixLines(
  source: string,
  start: number,
  end: number,
  rule: { match: RegExp; apply: (line: string) => string }
): BlogFormatResult {
  const lineStart = source.lastIndexOf("\n", Math.max(0, start - 1)) + 1;
  const lineEndSearch = source.indexOf("\n", end);
  const lineEnd = lineEndSearch === -1 ? source.length : lineEndSearch;
  const block = source.slice(lineStart, lineEnd);
  const lines = block.split("\n");
  const allMarked = lines.every((line) => rule.match.test(line));
  const nextLines = allMarked
    ? lines.map((line) => line.replace(rule.match, ""))
    : lines.map((line) => rule.apply(line));
  const nextBlock = nextLines.join("\n");
  return {
    text: `${source.slice(0, lineStart)}${nextBlock}${source.slice(lineEnd)}`,
    start: lineStart,
    end: lineStart + nextBlock.length,
  };
}

function prefixOrderedLines(
  source: string,
  start: number,
  end: number
): BlogFormatResult {
  const lineStart = source.lastIndexOf("\n", Math.max(0, start - 1)) + 1;
  const lineEndSearch = source.indexOf("\n", end);
  const lineEnd = lineEndSearch === -1 ? source.length : lineEndSearch;
  const block = source.slice(lineStart, lineEnd);
  const lines = block.split("\n");
  const allNumbered = lines.every((line) => /^\d+\.\s+/.test(line));
  const nextLines = allNumbered
    ? lines.map((line) => line.replace(/^\d+\.\s+/, ""))
    : lines.map((line, index) =>
        /^\d+\.\s+/.test(line) ? line : `${index + 1}. ${line}`
      );
  const nextBlock = nextLines.join("\n");
  return {
    text: `${source.slice(0, lineStart)}${nextBlock}${source.slice(lineEnd)}`,
    start: lineStart,
    end: lineStart + nextBlock.length,
  };
}

function clampIndex(source: string, index: number): number {
  if (index < 0) return 0;
  if (index > source.length) return source.length;
  return index;
}
