import { describe, expect, it } from "vitest";
import {
  escapeHtml,
  isAllowedBlogUrl,
  renderBlogMarkdown,
} from "@/lib/news/render-blog-markdown";

describe("blog markdown", () => {
  it("escapes HTML in headings and paragraphs", () => {
    const html = renderBlogMarkdown(
      `# Hello <script>alert(1)</script>\n\nParagraph with <img src=x onerror=alert(1)>`
    );
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;img");
    expect(html).not.toMatch(/<img\s/i);
  });

  it("drops javascript: links", () => {
    const html = renderBlogMarkdown(
      `[click me](javascript:alert(1))\n\n[ok](https://intellescope.io)`
    );
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain('href="javascript');
    expect(html).toContain("click me");
    expect(html).toContain('href="https://intellescope.io"');
  });

  it("drops javascript: images and keeps asset URLs", () => {
    const html = renderBlogMarkdown(
      `![x](javascript:alert(1))\n\n![cover](/api/news/blog/assets/abc_123)`
    );
    expect(html).not.toContain("javascript:");
    expect(html).toContain('src="/api/news/blog/assets/abc_123"');
    expect(html).toContain('alt="cover"');
    expect(html).toContain("<figure");
  });

  it("rejects data: and relative non-asset URLs", () => {
    expect(isAllowedBlogUrl("data:text/html,hi")).toBe(false);
    expect(isAllowedBlogUrl("/login")).toBe(false);
    expect(isAllowedBlogUrl("https://example.com/a")).toBe(true);
    expect(isAllowedBlogUrl("/api/news/blog/assets/cuid")).toBe(true);
  });

  it("escapes raw HTML helper", () => {
    expect(escapeHtml(`<a href="x">`)).toBe("&lt;a href=&quot;x&quot;&gt;");
  });

  it("renders GitHub-flavored tables instead of folding them into a paragraph", () => {
    const html = renderBlogMarkdown(
      [
        "Lead sentence.",
        "",
        "| IP | Score | Call |",
        "| --- | ---: | --- |",
        "| 1.2.3.4 | 109 | Ignore |",
        "| 5.6.7.8 | **274** | [Investigate](https://intellescope.io) |",
        "",
        "Closing sentence.",
      ].join("\n")
    );
    expect(html).toContain("<table");
    expect(html).toContain("<th");
    expect(html).toContain("1.2.3.4");
    expect(html).toContain("<strong>274</strong>");
    expect(html).toContain('href="https://intellescope.io"');
    expect(html).toContain("text-right");
    expect(html).not.toMatch(/<p[^>]*>\| IP \|/);
    expect(html).toMatch(/<p[^>]*>Lead sentence\.<\/p>/);
    expect(html).toMatch(/<p[^>]*>Closing sentence\.<\/p>/);
  });

  it("escapes HTML inside table cells and drops javascript links", () => {
    const html = renderBlogMarkdown(
      "| Col |\n| --- |\n| <script>alert(1)</script> [x](javascript:alert(1)) |"
    );
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("javascript:");
    expect(html).toContain("x");
  });

  it("does not treat a pipe in a sentence as a table", () => {
    const html = renderBlogMarkdown("Use a | b as a choice, not a grid.");
    expect(html).not.toContain("<table");
    expect(html).toContain("Use a | b as a choice, not a grid.");
  });
});
