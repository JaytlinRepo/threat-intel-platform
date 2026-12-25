import { describe, expect, it } from "vitest";
import {
  canonicalShareUrl,
  facebookShareUrl,
  isPublicShareImagePath,
  linkedInShareUrl,
  shareOgImagePath,
  twitterShareUrl,
} from "@/lib/share/share-urls";

describe("public share URLs", () => {
  it("builds canonical and OG image paths from a public path", () => {
    expect(canonicalShareUrl("/news/the-clock-is-an-input/")).toMatch(
      /\/news\/the-clock-is-an-input$/
    );
    expect(shareOgImagePath("/docs/releases")).toBe(
      "/api/share/og?path=%2Fdocs%2Freleases"
    );
  });

  it("builds social intent URLs for anyone to open", () => {
    const url = "https://intellescope.io/news/example";
    expect(twitterShareUrl(url, "A title")).toContain("twitter.com/intent/tweet");
    expect(twitterShareUrl(url, "A title")).toContain(encodeURIComponent(url));
    expect(linkedInShareUrl(url)).toContain("linkedin.com/sharing/share-offsite");
    expect(linkedInShareUrl(url)).toContain(encodeURIComponent(url));
    expect(facebookShareUrl(url)).toContain("facebook.com/sharer/sharer.php");
    expect(facebookShareUrl(url)).toContain(encodeURIComponent(url));
  });

  it("treats OG cards and blog assets as public share images", () => {
    expect(isPublicShareImagePath("/api/share/og")).toBe(true);
    expect(isPublicShareImagePath("/api/news/blog/assets/cmxrqxyef0002py018526h3l2")).toBe(
      true
    );
    expect(isPublicShareImagePath("/api/persistence/indicators")).toBe(false);
    expect(isPublicShareImagePath("/news")).toBe(false);
  });
});
