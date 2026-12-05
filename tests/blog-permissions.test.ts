import { describe, expect, it } from "vitest";
import { canPublishBlog } from "@/lib/news/blog-permissions";
import {
  isCodeOrReservedNewsSlug,
  slugifyBlogTitle,
} from "@/lib/news/blog-slug";
import { listNewsPosts } from "@/lib/news/posts";

describe("blog publish permission", () => {
  it("flag off cannot publish", () => {
    expect(canPublishBlog({ canPublishBlog: false })).toBe(false);
    expect(canPublishBlog({})).toBe(false);
  });

  it("flag on can publish", () => {
    expect(canPublishBlog({ canPublishBlog: true })).toBe(true);
  });

  it("tenant admin without the flag cannot publish", () => {
    expect(
      canPublishBlog({
        canPublishBlog: false,
      })
    ).toBe(false);
  });
});

describe("blog slugs", () => {
  it("reserves path segments and code-authored news slugs", () => {
    expect(isCodeOrReservedNewsSlug("blog")).toBe(true);
    expect(isCodeOrReservedNewsSlug("new")).toBe(true);
    expect(isCodeOrReservedNewsSlug(listNewsPosts()[0]!.slug)).toBe(true);
    expect(isCodeOrReservedNewsSlug("a-brand-new-blog-post")).toBe(false);
  });

  it("slugifies titles", () => {
    expect(slugifyBlogTitle("Hello, World!")).toBe("hello-world");
    expect(slugifyBlogTitle("   ")).toBe("post");
  });
});
