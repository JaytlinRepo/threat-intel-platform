import { describe, expect, it } from "vitest";
import {
  NEWS_CATEGORIES,
  NEWS_PATH,
  formatNewsCategory,
  formatNewsDate,
  getNewsPost,
  isNewsCategory,
  listNewsByCategory,
  listNewsPosts,
} from "@/lib/news/posts";

describe("news posts catalog", () => {
  const posts = listNewsPosts();

  it("exposes the news path and a well-formed catalog", () => {
    expect(NEWS_PATH).toBe("/news");
    expect(posts.length).toBeGreaterThan(0);

    const slugs = new Set<string>();
    for (const post of posts) {
      expect(post.slug).toMatch(/^[a-z0-9-]+$/);
      expect(slugs.has(post.slug)).toBe(false);
      slugs.add(post.slug);
      expect(post.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(isNewsCategory(post.category)).toBe(true);
      expect(post.title.trim().length).toBeGreaterThan(0);
      expect(post.dek.trim().length).toBeGreaterThan(0);
      const hasBody = (post.body?.length ?? 0) > 0;
      const hasSections = (post.sections?.length ?? 0) > 0;
      expect(hasBody || hasSections).toBe(true);
      if (post.body) {
        expect(post.body.every((paragraph) => paragraph.trim().length > 0)).toBe(true);
      }
      if (post.sections) {
        for (const block of post.sections) {
          if (block.kind === "heading" || block.kind === "paragraph") {
            expect(block.text.trim().length).toBeGreaterThan(0);
          }
          if (block.kind === "table") {
            expect(block.columns.length).toBeGreaterThan(0);
            expect(block.rows.length).toBeGreaterThan(0);
          }
        }
      }

      for (const image of [post.heroImage, post.inlineImage]) {
        if (!image) continue;
        expect(image.src.startsWith("/")).toBe(true); // self-hosted only, no external URLs
        expect(image.src).not.toMatch(/^https?:/i);
        expect(image.alt.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it("looks up by slug and filters by category", () => {
    expect(getNewsPost("does-not-exist")).toBeUndefined();
    const first = posts[0]!;
    expect(getNewsPost(first.slug)?.slug).toBe(first.slug);

    let covered = 0;
    for (const category of NEWS_CATEGORIES) {
      const inCategory = listNewsByCategory(category);
      expect(inCategory.every((post) => post.category === category)).toBe(true);
      covered += inCategory.length;
    }
    expect(covered).toBe(posts.length); // every post falls under exactly one known category

    expect(isNewsCategory("walkthrough")).toBe(true);
    expect(isNewsCategory("changelog")).toBe(false);
    expect(isNewsCategory("blog")).toBe(false);
  });

  it("formats dates in UTC and category labels", () => {
    expect(formatNewsDate("2026-07-14")).toMatch(/Jul/);
    expect(formatNewsDate("2026-07-14")).toMatch(/14/);
    expect(formatNewsDate("2026-07-14")).toMatch(/2026/);
    expect(formatNewsCategory("feature")).toBe("Feature");
    expect(formatNewsCategory("walkthrough")).toBe("Walkthrough");
    expect(formatNewsCategory("blog")).toBe("Blog");
  });
});
