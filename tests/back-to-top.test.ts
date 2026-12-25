import { describe, expect, it } from "vitest";
import { shouldShowBackToTop } from "@/components/shell/back-to-top-button";

describe("shouldShowBackToTop", () => {
  it("hides when the page has no On this page list", () => {
    expect(
      shouldShowBackToTop({
        scrollTop: 800,
        hasHash: true,
        isPastToc: true,
        hasToc: false,
      })
    ).toBe(false);
  });

  it("hides at the top of the page", () => {
    expect(
      shouldShowBackToTop({
        scrollTop: 0,
        hasHash: true,
        isPastToc: true,
        hasToc: true,
      })
    ).toBe(false);
  });

  it("shows after scrolling past the anchor list", () => {
    expect(
      shouldShowBackToTop({
        scrollTop: 400,
        hasHash: false,
        isPastToc: true,
        hasToc: true,
      })
    ).toBe(true);
  });

  it("shows after an anchor link is used", () => {
    expect(
      shouldShowBackToTop({
        scrollTop: 400,
        hasHash: true,
        isPastToc: false,
        hasToc: true,
      })
    ).toBe(true);
  });
});
