import { describe, expect, it } from "vitest";
import { extractReadable } from "@/lib/ide/reader";

const BASE = "https://example.com/report/";

describe("extractReadable", () => {
  it("prefers the Open Graph title over the document title", () => {
    const doc = extractReadable(
      `<html><head><title>Fallback</title><meta property="og:title" content="Real Title"></head><body><p>Body</p></body></html>`,
      BASE
    );
    expect(doc.title).toBe("Real Title");
  });

  it("extracts headings, paragraphs, and lists in document order", () => {
    const html = `
      <article>
        <h1>Threat report</h1>
        <p>The actor used a phishing lure.</p>
        <ul><li>First</li><li>Second</li></ul>
      </article>`;
    const doc = extractReadable(html, BASE);
    expect(doc.blocks).toEqual([
      { type: "heading", level: 1, text: "Threat report" },
      { type: "paragraph", text: "The actor used a phishing lure." },
      { type: "list", ordered: false, items: ["First", "Second"] },
    ]);
  });

  it("drops script and style content", () => {
    const html = `<body><script>alert('x')</script><style>.a{}</style><p>Only this.</p></body>`;
    const doc = extractReadable(html, BASE);
    expect(doc.blocks).toEqual([{ type: "paragraph", text: "Only this." }]);
  });

  it("decodes HTML entities in text", () => {
    const doc = extractReadable(`<body><p>Fish &amp; Chips &#8212; tasty</p></body>`, BASE);
    expect(doc.blocks[0]).toEqual({
      type: "paragraph",
      text: "Fish & Chips \u2014 tasty",
    });
  });

  it("resolves relative links against the base URL and dedupes them", () => {
    const html = `<article><a href="/a">One</a><a href="/a">Dup</a><a href="https://x.io/b">Two</a></article>`;
    const doc = extractReadable(html, BASE);
    expect(doc.links).toEqual([
      { href: "https://example.com/a", text: "One" },
      { href: "https://x.io/b", text: "Two" },
    ]);
  });

  it("ignores non-http links", () => {
    const html = `<article><a href="javascript:alert(1)">bad</a><a href="mailto:a@b.c">mail</a><p>x</p></article>`;
    const doc = extractReadable(html, BASE);
    expect(doc.links).toEqual([]);
  });

  it("marks the document truncated when block limits are exceeded", () => {
    const paragraphs = Array.from({ length: 450 }, (_, index) => `<p>Line ${index}</p>`).join("");
    const doc = extractReadable(`<article>${paragraphs}</article>`, BASE);
    expect(doc.truncated).toBe(true);
    expect(doc.blocks.length).toBeLessThanOrEqual(400);
  });

  it("falls back to flattened text when no block elements are present", () => {
    const doc = extractReadable(`<body><div>Loose text with no blocks</div></body>`, BASE);
    expect(doc.blocks).toEqual([
      { type: "paragraph", text: "Loose text with no blocks" },
    ]);
  });
});
