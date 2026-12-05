import { describe, expect, it } from "vitest";
import { getDocsSharePage } from "@/lib/share/docs-pages";
import { isShareablePublicPath, resolveSharePage } from "@/lib/share/resolve-page";
import { listNewsPosts } from "@/lib/news/posts";

describe("shareable public pages", () => {
  it("allows news and docs paths and rejects other surfaces", () => {
    expect(isShareablePublicPath("/news")).toBe(true);
    expect(isShareablePublicPath("/news/a-slug")).toBe(true);
    expect(isShareablePublicPath("/docs/releases")).toBe(true);
    expect(isShareablePublicPath("/login")).toBe(false);
    expect(isShareablePublicPath("//evil.example")).toBe(false);
    expect(isShareablePublicPath("https://intellescope.io/news")).toBe(false);
  });

  it("resolves code-authored news and documentation for watermarked cards", async () => {
    const first = listNewsPosts()[0]!;
    const news = await resolveSharePage(`/news/${first.slug}`);
    expect(news?.title).toBe(first.title);
    expect(news?.surface).toBe("news");

    const docs = await resolveSharePage("/docs/releases");
    expect(docs?.surface).toBe("docs");
    expect(docs?.eyebrow).toBe("Documentation");
    expect(getDocsSharePage("/docs/releases/")?.path).toBe("/docs/releases");
  });

  it("does not treat composer routes as public articles", async () => {
    expect(await resolveSharePage("/news/blog/new")).toBeNull();
    expect(await resolveSharePage("/news/blog/some-slug/edit")).toBeNull();
  });
});
