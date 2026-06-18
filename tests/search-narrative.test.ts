import { describe, expect, it } from "vitest";
import { interpret } from "@/lib/search-query";
import {
  describeStructuredQuery,
  interpretationHeadline,
} from "@/lib/search-narrative";

describe("search narrative", () => {
  it("describes NL filters in plain language", () => {
    const r = interpret("high confidence C2 we saw in our network last week");
    const chips = describeStructuredQuery(r.query);
    expect(chips.some((c) => c.includes("C2"))).toBe(true);
    expect(chips.some((c) => c.includes("environment"))).toBe(true);
    expect(chips.some((c) => c.includes("week"))).toBe(true);
    expect(chips.some((c) => c.includes("High severity"))).toBe(true);
    expect(chips.every((c) => !c.includes("type:"))).toBe(true);
  });

  it("headline reads like a sentence not a query", () => {
    const r = interpret("phishing domains");
    const headline = interpretationHeadline("phishing domains", r);
    expect(headline).toBeTruthy();
    expect(headline).not.toContain("activity:");
  });

  it("folds actor names into text search alongside time filters", () => {
    const r = interpret("APT29 indicators last week");
    expect(r.query.text?.toLowerCase()).toContain("apt29");
    expect(r.query.observedWithinDays).toBe(7);
  });

  it("labels numeric score floors as score thresholds", () => {
    const r = interpret("indicators with scores higher than 900");
    const chips = describeStructuredQuery(r.query);
    expect(chips).toContain("Score ≥ 900");
    expect(chips.every((c) => !c.toLowerCase().includes("confidence"))).toBe(true);
  });
});
