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
});
