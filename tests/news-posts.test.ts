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
  it("exposes the news path and an empty catalog until posts ship", () => {
    expect(NEWS_PATH).toBe("/news");
    const posts = listNewsPosts();
    expect(posts).toEqual([]);
  });

  it("looks up by slug and filters by category", () => {
    expect(getNewsPost("does-not-exist")).toBeUndefined();
    for (const category of NEWS_CATEGORIES) {
      expect(listNewsByCategory(category)).toEqual([]);
    }
    expect(isNewsCategory("walkthrough")).toBe(true);
    expect(isNewsCategory("changelog")).toBe(false);
  });

  it("formats dates in UTC and category labels", () => {
    expect(formatNewsDate("2026-07-14")).toMatch(/Jul/);
    expect(formatNewsDate("2026-07-14")).toMatch(/14/);
    expect(formatNewsDate("2026-07-14")).toMatch(/2026/);
    expect(formatNewsCategory("feature")).toBe("Feature");
    expect(formatNewsCategory("walkthrough")).toBe("Walkthrough");
  });
});
