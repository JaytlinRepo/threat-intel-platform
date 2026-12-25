import { describe, expect, it } from "vitest";
import {
  escapeHtml,
  isAllowedBlogUrl,
  listBlogChapters,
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

  it("stamps matching ids on chapter headings and skips the title and code fences", () => {
    const source = [
      "# Title",
      "",
      "## What happened",
      "",
      "Body.",
      "",
      "### What IT and security professionals should take from this",
      "",
      "## What happened",
      "",
      "```",
      "## Not a chapter",
      "```",
      "",
      "## What was taken — and what wasn't",
    ].join("\n");

    const chapters = listBlogChapters(source);
    expect(chapters.map((chapter) => chapter.text)).toEqual([
      "What happened",
      "What IT and security professionals should take from this",
      "What happened",
      "What was taken — and what wasn't",
    ]);
    expect(chapters.map((chapter) => chapter.id)).toEqual([
      "what-happened",
      "what-it-and-security-professionals-should-take-from-this",
      "what-happened-2",
      "what-was-taken-and-what-wasn-t",
    ]);
    expect(chapters[1]?.level).toBe(3);

    const html = renderBlogMarkdown(source);
    expect(html).toContain('id="what-happened"');
    expect(html).toContain('id="what-happened-2"');
    expect(html).toContain('id="what-was-taken-and-what-wasn-t"');
    expect(html).not.toContain('id="not-a-chapter"');
    expect(html).not.toContain('id="title"');
  });

  it("keeps chapter links in article order when sections move", () => {
    expect(
      listBlogChapters("## FAQ\n\n## What happened\n\n### Detail").map(
        (chapter) => chapter.text
      )
    ).toEqual(["FAQ", "What happened", "Detail"]);
    expect(
      listBlogChapters("## What happened\n\n### Detail\n\n## FAQ").map(
        (chapter) => chapter.text
      )
    ).toEqual(["What happened", "Detail", "FAQ"]);
  });

  it("strips inline markdown from chapter labels", () => {
    const chapters = listBlogChapters("## Read the **FAQ** in [docs](https://intellescope.io)");
    expect(chapters).toEqual([
      { id: "read-the-faq-in-docs", text: "Read the FAQ in docs", level: 2 },
    ]);
  });

  it("does not treat a pipe in a sentence as a table", () => {
    const html = renderBlogMarkdown("Use a | b as a choice, not a grid.");
    expect(html).not.toContain("<table");
    expect(html).toContain("Use a | b as a choice, not a grid.");
  });
});
