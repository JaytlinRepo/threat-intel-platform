import { describe, expect, it } from "vitest";
import { computeAnchorScrollTop } from "@/components/shell/anchor-scroll";

describe("computeAnchorScrollTop", () => {
  it("scrolls the inner article root so the heading sits below the offset", () => {
    expect(
      computeAnchorScrollTop({
        targetTop: 800,
        rootTop: 120,
        rootScrollTop: 0,
        offset: 80,
      })
    ).toBe(600);
  });

  it("accounts for how far the article has already scrolled", () => {
    expect(
      computeAnchorScrollTop({
        targetTop: 400,
        rootTop: 120,
        rootScrollTop: 200,
        offset: 80,
      })
    ).toBe(400);
  });

  it("scrolls the window when the article card is not the overflow root", () => {
    expect(
      computeAnchorScrollTop({
        targetTop: 7550,
        rootTop: 0,
        rootScrollTop: 178,
        offset: 80,
      })
    ).toBe(7648);
  });

  it("does not scroll above the top of the article", () => {
    expect(
      computeAnchorScrollTop({
        targetTop: 100,
        rootTop: 120,
        rootScrollTop: 0,
        offset: 24,
      })
    ).toBe(0);
  });
});
