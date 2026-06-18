import { describe, expect, it } from "vitest";
import { interpret } from "@/lib/search-query";
import {
  describeStructuredQuery,
  entityMatchCountLine,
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

  it("resolves actor names to threat group filters alongside time filters", () => {
    const r = interpret("APT29 indicators last week");
    expect(r.query.threatGroupIds).toContain("tg_apt29");
    expect(r.query.observedWithinDays).toBe(7);
  });

  it("labels numeric score floors as score thresholds", () => {
    const r = interpret("indicators with scores higher than 900");
    const chips = describeStructuredQuery(r.query);
    expect(chips).toContain("Score ≥ 900");
    expect(chips.every((c) => !c.toLowerCase().includes("confidence"))).toBe(true);
  });

  it("formats entity tab match counts", () => {
    expect(entityMatchCountLine("/workbench/groups", 1)).toBe("1 group match");
    expect(entityMatchCountLine("/workbench/cases", 3)).toBe("3 cases match");
    expect(entityMatchCountLine("/workbench/events", 0)).toBe("No events match yet");
  });
});
