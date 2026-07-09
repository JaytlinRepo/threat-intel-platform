import { describe, expect, it } from "vitest";
import { isExcerptQualityQuestion } from "@/lib/ai/prompts/web-article-synthesize";

describe("isExcerptQualityQuestion", () => {
  it("detects when the analyst asks about snippet sufficiency", () => {
    expect(
      isExcerptQualityQuestion("did the NJCCIC excerpt yield enough detail on APT29 TTPs?")
    ).toBe(true);
    expect(isExcerptQualityQuestion("tell me about APT29")).toBe(false);
    expect(isExcerptQualityQuestion("are there articles on this IP?")).toBe(false);
  });
});
