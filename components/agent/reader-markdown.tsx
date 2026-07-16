"use client";

// Minimal, dependency-free Markdown renderer for the in-app article reader.
// Renders the real structure (headings, images, links, lists, blockquotes,
// code) so an extracted article reads like the article, not a text dump.
// XSS-safe: elements are constructed by React (no dangerouslySetInnerHTML) and
// link/image URLs are restricted to http(s).

import type { ReactNode } from "react";

const SAFE_URL = /^https?:\/\//i;

/** Inline: images, links, `code`, **bold**, *italic*. */
function renderInline(text: string, keyBase: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const re =
    /(!\[[^\]]*\]\([^)\s]+\))|(\[[^\]]+\]\([^)\s]+\))|(`[^`]+`)|(\*\*[^*]+\*\*|__[^_]+__)|(\*[^*\s][^*]*\*|_[^_\s][^_]*_)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = re.exec(text)) !== null) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const tok = match[0];
    const key = `${keyBase}-${i++}`;
    if (match[1]) {
      const m = /!\[([^\]]*)\]\(([^)\s]+)\)/.exec(tok);
      const src = m?.[2] ?? "";
      if (m && SAFE_URL.test(src)) {
        nodes.push(
          <img
            key={key}
            src={src}
            alt={m[1] || ""}
            loading="lazy"
            className="my-3 max-w-full rounded-lg border border-foreground/10"
          />
        );
      } else if (m) {
        nodes.push(m[1]);
      }
    } else if (match[2]) {
      const m = /\[([^\]]+)\]\(([^)\s]+)\)/.exec(tok);
      const href = m?.[2] ?? "";
      if (m && SAFE_URL.test(href)) {
        nodes.push(
          <a
            key={key}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sky-300 underline underline-offset-2 hover:text-sky-200"
          >
            {m[1]}
          </a>
        );
      } else if (m) {
        nodes.push(m[1]);
      }
    } else if (match[3]) {
      nodes.push(
        <code key={key} className="rounded bg-foreground/[0.07] px-1 py-0.5 font-mono text-[13px]">
          {tok.slice(1, -1)}
        </code>
      );
    } else if (match[4]) {
      nodes.push(<strong key={key}>{tok.replace(/^\*\*|\*\*$|^__|__$/g, "")}</strong>);
    } else if (match[5]) {
      nodes.push(<em key={key}>{tok.replace(/^[*_]|[*_]$/g, "")}</em>);
    }
    last = re.lastIndex;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

const LIST_RE = /^\s*([-*+]|\d+\.)\s+(.*)$/;
const HEADING_CLASS: Record<number, string> = {
  2: "mt-5 mb-2 text-[20px] font-semibold text-foreground",
  3: "mt-4 mb-1.5 text-[17px] font-semibold text-foreground",
  4: "mt-3 mb-1 text-[15px] font-semibold text-foreground/90",
};

export function ReaderMarkdown({ markdown }: { markdown: string }) {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed === "") {
      i++;
      continue;
    }

    // Fenced code block
    if (/^```/.test(trimmed)) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i].trim())) buf.push(lines[i++]);
      i++; // closing fence
      blocks.push(
        <pre
          key={key++}
          className="my-3 overflow-auto rounded-lg border border-foreground/10 bg-foreground/[0.05] dark:bg-black/30 p-3 font-mono text-[13px] text-foreground/85"
        >
          <code>{buf.join("\n")}</code>
        </pre>
      );
      continue;
    }

    // Horizontal rule
    if (/^([-*_])\1{2,}$/.test(trimmed)) {
      blocks.push(<hr key={key++} className="my-5 border-foreground/10" />);
      i++;
      continue;
    }

    // Heading
    const h = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (h) {
      const level = Math.min(h[1].length + 1, 4); // # -> h2 (modal owns h1)
      const Tag = `h${level}` as "h2" | "h3" | "h4";
      blocks.push(
        <Tag key={key++} className={HEADING_CLASS[level]}>
          {renderInline(h[2], `h${key}`)}
        </Tag>
      );
      i++;
      continue;
    }

    // Blockquote
    if (/^>\s?/.test(trimmed)) {
      const buf: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        buf.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push(
        <blockquote
          key={key++}
          className="my-3 border-l-2 border-sky-400/30 pl-3 text-foreground/75"
        >
          {renderInline(buf.join(" "), `q${key}`)}
        </blockquote>
      );
      continue;
    }

    // List (grouped)
    if (LIST_RE.test(line)) {
      const items: string[] = [];
      const ordered = /^\s*\d+\./.test(line);
      while (i < lines.length && LIST_RE.test(lines[i])) {
        items.push(lines[i].replace(LIST_RE, "$2"));
        i++;
      }
      const ListTag = ordered ? "ol" : "ul";
      blocks.push(
        <ListTag
          key={key++}
          className={`my-2 space-y-1 pl-5 text-foreground/85 ${ordered ? "list-decimal" : "list-disc"}`}
        >
          {items.map((it, idx) => (
            <li key={idx}>{renderInline(it, `li${key}-${idx}`)}</li>
          ))}
        </ListTag>
      );
      continue;
    }

    // Paragraph (join consecutive plain lines)
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !/^```/.test(lines[i].trim()) &&
      !/^(#{1,6})\s+/.test(lines[i].trim()) &&
      !/^>\s?/.test(lines[i].trim()) &&
      !LIST_RE.test(lines[i]) &&
      !/^([-*_])\1{2,}$/.test(lines[i].trim())
    ) {
      para.push(lines[i]);
      i++;
    }
    blocks.push(
      <p key={key++} className="my-2 text-[15px] leading-relaxed text-foreground/85">
        {renderInline(para.join(" "), `p${key}`)}
      </p>
    );
  }

  return <div className="reader-markdown">{blocks}</div>;
}
