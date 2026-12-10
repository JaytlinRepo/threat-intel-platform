import { describe, expect, it } from "vitest";
import { applyBlogFormat } from "@/lib/news/blog-format";
import { renderBlogMarkdown } from "@/lib/news/render-blog-markdown";

describe("applyBlogFormat", () => {
  it("wraps a selection in bold markers", () => {
    const result = applyBlogFormat("hello world", 6, 11, "bold");
    expect(result.text).toBe("hello **world**");
    expect(result.start).toBe(8);
    expect(result.end).toBe(13);
  });

  it("inserts a bold placeholder when nothing is selected", () => {
    const result = applyBlogFormat("ab", 1, 1, "bold");
    expect(result.text).toBe("a**bold text**b");
    expect(result.start).toBe(3);
    expect(result.end).toBe(12);
  });

  it("unwraps bold when the selection already includes the markers", () => {
    const result = applyBlogFormat("**world**", 0, 9, "bold");
    expect(result.text).toBe("world");
  });

  it("unwraps bold when the markers sit just outside the selection", () => {
    const result = applyBlogFormat("say **hi** now", 6, 8, "bold");
    expect(result.text).toBe("say hi now");
  });

  it("wraps italic and inline code", () => {
    expect(applyBlogFormat("note", 0, 4, "italic").text).toBe("*note*");
    expect(applyBlogFormat("id", 0, 2, "code").text).toBe("`id`");
  });

  it("turns the current line into a heading and toggles it off", () => {
    const headed = applyBlogFormat("Section one\nNext", 3, 3, "heading");
    expect(headed.text).toBe("## Section one\nNext");
    const cleared = applyBlogFormat(headed.text, 3, 3, "heading");
    expect(cleared.text).toBe("Section one\nNext");
  });

  it("toggles a bullet list on the selected lines", () => {
    const listed = applyBlogFormat("one\ntwo", 0, 7, "ul");
    expect(listed.text).toBe("- one\n- two");
    const cleared = applyBlogFormat(listed.text, 0, listed.text.length, "ul");
    expect(cleared.text).toBe("one\ntwo");
  });

  it("numbers selected lines and strips the numbers on a second pass", () => {
    const numbered = applyBlogFormat("one\ntwo", 0, 7, "ol");
    expect(numbered.text).toBe("1. one\n2. two");
    const cleared = applyBlogFormat(numbered.text, 0, numbered.text.length, "ol");
    expect(cleared.text).toBe("one\ntwo");
  });

  it("quotes the current line", () => {
    const quoted = applyBlogFormat("said this", 0, 9, "quote");
    expect(quoted.text).toBe("> said this");
  });

  it("wraps a selection as a link and leaves the href selected", () => {
    const result = applyBlogFormat("read this later", 5, 9, "link");
    expect(result.text).toBe("read [this](https://) later");
    expect(result.text.slice(result.start, result.end)).toBe("https://");
  });
});

describe("formatted markdown still renders", () => {
  it("paints bold and italic from toolbar output", () => {
    const html = renderBlogMarkdown("hello **world** and *more*");
    expect(html).toContain("<strong>world</strong>");
    expect(html).toContain("<em>more</em>");
  });
});
