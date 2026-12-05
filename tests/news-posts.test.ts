import { describe, expect, it } from "vitest";
import {
  NEWS_ALL_INTRO,
  NEWS_CATEGORIES,
  NEWS_PATH,
  NEWS_TAB_INTROS,
  NEWS_TABS,
  formatNewsCategory,
  formatNewsDate,
  getNewsPost,
  isNewsCategory,
  listNewsByCategory,
  listNewsPosts,
  newsIndexHeading,
  newsTabIntro,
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
    expect(formatNewsCategory("feature")).toBe("Features");
    expect(formatNewsCategory("capability")).toBe("Capabilities");
    expect(formatNewsCategory("walkthrough")).toBe("Walkthroughs");
    expect(formatNewsCategory("direction")).toBe("Directions");
    expect(formatNewsCategory("blog")).toBe("Blog");
  });

  it("gives each tab its own intro, distinct from All", () => {
    const intros = NEWS_TABS.map((tab) => newsTabIntro(tab));
    expect(new Set(intros).size).toBe(NEWS_TABS.length);
    expect(NEWS_ALL_INTRO).toMatch(/Features, capabilities, walkthroughs, and directions/);
    for (const tab of NEWS_TABS) {
      expect(NEWS_TAB_INTROS[tab].trim().length).toBeGreaterThan(20);
      expect(NEWS_TAB_INTROS[tab]).not.toBe(NEWS_ALL_INTRO);
    }
  });

  it("uses News as the All heading and the tab name on every other tab", () => {
    expect(newsIndexHeading(null)).toBe("News");
    expect(newsIndexHeading("blog")).toBe("Blog");
    expect(newsIndexHeading("feature")).toBe("Features");
    expect(newsIndexHeading("capability")).toBe("Capabilities");
    expect(newsIndexHeading("walkthrough")).toBe("Walkthroughs");
    expect(newsIndexHeading("direction")).toBe("Directions");
  });
});
