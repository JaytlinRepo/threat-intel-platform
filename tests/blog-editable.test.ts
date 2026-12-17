import { describe, expect, it } from "vitest";
import {
  editableHtmlToMarkdown,
  markdownToEditableHtml,
} from "@/lib/news/blog-editable";
import { renderBlogMarkdown } from "@/lib/news/render-blog-markdown";

describe("editableHtmlToMarkdown", () => {
  it("turns visual bold and italic tags back into markdown", () => {
    expect(
      editableHtmlToMarkdown("<p>hello <strong>world</strong> and <em>more</em></p>")
    ).toBe("hello **world** and *more*");
    expect(
      editableHtmlToMarkdown("<p>hello <b>world</b> and <i>more</i></p>")
    ).toBe("hello **world** and *more*");
  });

  it("reads Chrome-style font-weight spans as bold", () => {
    expect(
      editableHtmlToMarkdown(
        '<p>say <span style="font-weight: 700">hi</span></p>'
      )
    ).toBe("say **hi**");
  });

  it("round-trips toolbar markdown through the published renderer", () => {
    const source = "hello **world** and *more*";
    const html = markdownToEditableHtml(source);
    expect(html).toContain("<strong>world</strong>");
    expect(html).toContain("<em>more</em>");
    expect(editableHtmlToMarkdown(html)).toBe(source);
    expect(renderBlogMarkdown(editableHtmlToMarkdown(html))).toContain(
      "<strong>world</strong>"
    );
  });

  it("keeps headings, lists, links, and images", () => {
    const source = [
      "## Section",
      "",
      "- one",
      "- two",
      "",
      "See [docs](https://intellescope.io/docs).",
      "",
      "![cover](/api/news/blog/assets/abc_123)",
    ].join("\n");
    expect(editableHtmlToMarkdown(markdownToEditableHtml(source))).toBe(source);
  });

  it("round-trips GitHub-flavored tables through the visual editor", () => {
    const source = [
      "Lead",
      "",
      "| IP | Score | Call |",
      "| --- | ---: | --- |",
      "| 1.2.3.4 | 109 | Ignore |",
      "| 5.6.7.8 | **274** | Investigate |",
      "",
      "Close",
    ].join("\n");
    const html = markdownToEditableHtml(source);
    expect(html).toContain("<table");
    expect(html).toContain("<th");
    expect(editableHtmlToMarkdown(html)).toBe(source);
  });
});
