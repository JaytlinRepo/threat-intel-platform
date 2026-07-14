import { describe, expect, it } from "vitest";
import {
  buildWebArticleSynthesizeUserPrompt,
  isExcerptQualityQuestion,
  isFeedFocusedQuestion,
  WEB_ARTICLE_SYNTHESIZE_SYSTEM_PROMPT,
} from "@/lib/ai/prompts/web-article-synthesize";

describe("isExcerptQualityQuestion", () => {
  it("detects when the analyst asks about snippet sufficiency", () => {
    expect(
      isExcerptQualityQuestion("did the NJCCIC excerpt yield enough detail on APT29 TTPs?")
    ).toBe(true);
    expect(isExcerptQualityQuestion("tell me about APT29")).toBe(false);
    expect(isExcerptQualityQuestion("are there articles on this IP?")).toBe(false);
  });
});

describe("isFeedFocusedQuestion", () => {
  it("detects feed / RSS asks", () => {
    expect(isFeedFocusedQuestion("what does record future feed have on this")).toBe(true);
    expect(isFeedFocusedQuestion("pull the latest from my feeds")).toBe(true);
    expect(isFeedFocusedQuestion("is this IP malicious")).toBe(false);
  });
});

describe("web article synthesize prompts — feed asks stay off enrichment", () => {
  it("bans enrichment language for feed questions", () => {
    expect(WEB_ARTICLE_SYNTHESIZE_SYSTEM_PROMPT).toMatch(/Never.*mention enrichment/i);
    const user = buildWebArticleSynthesizeUserPrompt({
      question: "what does recorded future feed have on this",
      indicatorValue: "69.5.169.131",
      articlesJson: "[]",
    });
    expect(user).toMatch(/FEED-FOCUSED QUESTION/);
    expect(user).toMatch(/Do not mention enrichment/);
  });
});
