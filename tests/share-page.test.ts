import { describe, expect, it } from "vitest";
import { blogShareImagePath } from "@/lib/news/blog";
import { listNewsPosts } from "@/lib/news/posts";
import { publicPageShareMetadata } from "@/lib/share/metadata";
import { getDocsSharePage } from "@/lib/share/docs-pages";
import { isShareablePublicPath, resolveSharePage } from "@/lib/share/resolve-page";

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

  it("prefers the cover asset, then the first in-body image, for blog unfurls", () => {
    expect(
      blogShareImagePath({
        coverAssetId: "cover_1",
        body: "![alt](/api/news/blog/assets/body_1)",
      })
    ).toBe("/api/news/blog/assets/cover_1");
    expect(
      blogShareImagePath({
        coverAssetId: null,
        body: "Lead.\n\n![alt](/api/news/blog/assets/body_1)\n",
      })
    ).toBe("/api/news/blog/assets/body_1");
    expect(blogShareImagePath({ coverAssetId: null, body: "No images." })).toBeNull();
  });

  it("lists the article photo first in share metadata so unfurls prefer it", () => {
    const photo = "/api/news/blog/assets/cover_1";
    const meta = publicPageShareMetadata("/news/example", {
      title: "Example",
      description: "Dek",
      imagePath: photo,
    });
    const images = meta.openGraph?.images;
    expect(Array.isArray(images) && images[0] && "url" in images[0] ? images[0].url : null).toBe(
      photo
    );
    expect(meta.twitter?.images?.[0]).toBe(photo);
  });

  it("uses the branded Intellescope card when a blog has no photo", () => {
    const meta = publicPageShareMetadata("/news/example", {
      title: "Example",
      description: "Dek",
    });
    const images = meta.openGraph?.images;
    const firstUrl =
      Array.isArray(images) && images[0] && "url" in images[0] ? images[0].url : null;
    expect(firstUrl).toContain("/api/share/og");
    expect(firstUrl).toContain("path=%2Fnews%2Fexample");
    expect(meta.twitter?.images?.[0]).toContain("/api/share/og");
  });
});
