import { describe, expect, it } from "vitest";
import {
  countMarkdownImages,
  formatBlogArticleMarkdown,
} from "@/lib/news/format-blog-article";
import { renderBlogMarkdown } from "@/lib/news/render-blog-markdown";

const ASSET = "/api/news/blog/assets/cover_1";
const OTHER = "/api/news/blog/assets/inline_2";

describe("formatBlogArticleMarkdown", () => {
  it("does not insert images that were not in the source", () => {
    const source =
      "A known-bad that slipped past your controls is not the same event as one you stopped.\n\nCoverage gaps should be visible, not silent.";
    const formatted = formatBlogArticleMarkdown(source);
    expect(formatted).not.toMatch(/!\[/);
    expect(formatted).not.toMatch(/\/news\//);
    expect(countMarkdownImages(formatted)).toBe(0);
  });

  it("lifts uploaded images out of the sentence so surrounding words wrap as paragraphs", () => {
    const source = `Lead paragraph with ![diagram](${ASSET}) still in the sentence.\n\nClosing thought.`;
    const formatted = formatBlogArticleMarkdown(source);
    expect(formatted).toBe(
      [
        "Lead paragraph with",
        `![diagram](${ASSET})`,
        "still in the sentence.",
        "Closing thought.",
      ].join("\n\n")
    );
    expect(countMarkdownImages(formatted)).toBe(1);
  });

  it("does not add, drop, or rewrite uploaded image urls", () => {
    const source = `Intro\n\n![first](${ASSET})\n\nMiddle\n![second](${OTHER})\n\nOutro`;
    const formatted = formatBlogArticleMarkdown(source);
    expect(countMarkdownImages(formatted)).toBe(2);
    expect(formatted).toContain(`![first](${ASSET})`);
    expect(formatted).toContain(`![second](${OTHER})`);
    expect(formatted).not.toContain("/news/proof.svg");
    expect(formatted).not.toContain("/news/see-why.svg");
  });

  it("unwraps hard-wrapped lines into News-style paragraphs", () => {
    const formatted = formatBlogArticleMarkdown(
      "Picture two indicators with the same reputation.\nOne hit your defenses and was blocked.\nThe other walked straight through."
    );
    expect(formatted).toBe(
      "Picture two indicators with the same reputation. One hit your defenses and was blocked. The other walked straight through."
    );
  });

  it("demotes body H1 to a section heading and drops a duplicate title", () => {
    const formatted = formatBlogArticleMarkdown(
      "# The miss matters more than the block\n\n# Why it rises\n\nBody copy.",
      { title: "The miss matters more than the block" }
    );
    expect(formatted).toBe("## Why it rises\n\nBody copy.");
  });

  it("is idempotent", () => {
    const source = `A paragraph.\n\n![shot](${ASSET})\n\n## Heading\n\nAnother paragraph.`;
    const once = formatBlogArticleMarkdown(source);
    expect(formatBlogArticleMarkdown(once)).toBe(once);
  });

  it("keeps GitHub-flavored tables instead of unwrapping them into a paragraph", () => {
    const source = [
      "The split",
      "",
      "| IP | Score |",
      "| --- | ---: |",
      "| 1.2.3.4 | 109 |",
      "| 5.6.7.8 | 274 |",
      "",
      "n = 2 of 102.",
    ].join("\n");
    const formatted = formatBlogArticleMarkdown(source);
    expect(formatted).toContain("| IP | Score |");
    expect(formatted).toContain("| --- | ---: |");
    expect(formatted).toContain("| 1.2.3.4 | 109 |");
    expect(formatted).toContain("| 5.6.7.8 | 274 |");
    expect(formatted).not.toMatch(/\| IP \| Score \| \| ---/);
    expect(formatBlogArticleMarkdown(formatted)).toBe(formatted);
  });
});

describe("renderBlogMarkdown image figures", () => {
  it("renders a standalone uploaded image as an article figure, not inside a paragraph", () => {
    const html = renderBlogMarkdown(
      `Opening paragraph.\n\n![bypass map](${ASSET})\n\nClosing paragraph.`
    );
    expect(html).toContain("<figure");
    expect(html).toContain(`src="${ASSET}"`);
    expect(html).toContain('alt="bypass map"');
    expect(html).toContain("h-auto w-full");
    expect(html).not.toContain("object-cover");
    expect(html).not.toMatch(/<p[^>]*>\s*<figure/);
  });

  it("breaks an inline image out of a sentence so the words wrap in their own paragraphs", () => {
    const html = renderBlogMarkdown(
      `Lead paragraph with ![diagram](${ASSET}) still in the sentence.`
    );
    expect(html).toMatch(/<p[^>]*>Lead paragraph with<\/p>/);
    expect(html).toContain("<figure");
    expect(html).toContain(`src="${ASSET}"`);
    expect(html).toMatch(/<p[^>]*>still in the sentence\.<\/p>/);
    expect(html).not.toMatch(/<p[^>]*>[^<]*<figure/);
  });
});
