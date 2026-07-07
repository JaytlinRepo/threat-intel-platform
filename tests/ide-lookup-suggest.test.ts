import { describe, expect, it } from "vitest";
import {
  canSuggestLookupPrefix,
  enrichmentCacheSuggestions,
  excludeSelectedLookupSuggestions,
  filterHistoryForSuggest,
  mergeLookupSuggestions,
} from "@/lib/ide/lookup-suggest";
import type { IndicatorType } from "@/lib/types";

describe("lookup suggest", () => {
  const history = [
    {
      normalizedValue: "203.0.113.50",
      indicatorType: "ip" as IndicatorType,
      value: "203.0.113.50",
    },
    {
      normalizedValue: "evil.example.com",
      indicatorType: "domain" as IndicatorType,
      value: "evil.example.com",
    },
  ];

  it("requires a non-empty active segment and allows commas in the full query", () => {
    expect(canSuggestLookupPrefix("")).toBe(false);
    expect(canSuggestLookupPrefix("2")).toBe(true);
    expect(canSuggestLookupPrefix("203")).toBe(true);
    expect(canSuggestLookupPrefix("1.1.1.1,8.8.8.8")).toBe(true);
    expect(canSuggestLookupPrefix("1.1.1.1,")).toBe(false);
  });

  it("filters user history from the first character", () => {
    expect(filterHistoryForSuggest(history, "2", 5)).toEqual([
      { value: "203.0.113.50", indicatorType: "ip" },
    ]);
  });

  it("filters user history by substring", () => {
    expect(filterHistoryForSuggest(history, "203", 5)).toEqual([
      { value: "203.0.113.50", indicatorType: "ip" },
    ]);
  });

  it("prefers history over enrichment cache when merging", () => {
    const merged = mergeLookupSuggestions({
      history: [{ value: "203.0.113.50", indicatorType: "ip" }],
      enrichmentCache: [
        { value: "203.0.113.50", indicatorType: "ip" },
        { value: "8.8.8.8", indicatorType: "ip" },
      ],
      limit: 5,
    });

    expect(merged).toHaveLength(2);
    expect(merged[0]?.value).toBe("203.0.113.50");
    expect(merged[1]?.value).toBe("8.8.8.8");
  });

  it("dedupes enrichment cache rows into suggestions", () => {
    expect(
      enrichmentCacheSuggestions(
        [
          { indicatorType: "ip", indicatorValue: "203.0.113.50" },
          { indicatorType: "ip", indicatorValue: "203.0.113.50" },
          { indicatorType: "ip", indicatorValue: "8.8.8.8" },
        ],
        5
      )
    ).toEqual([
      { value: "203.0.113.50", indicatorType: "ip" },
      { value: "8.8.8.8", indicatorType: "ip" },
    ]);
  });

  it("excludes suggestions already present in completed bulk segments", () => {
    expect(
      excludeSelectedLookupSuggestions(
        [
          { value: "203.0.113.50", indicatorType: "ip" },
          { value: "8.8.8.8", indicatorType: "ip" },
        ],
        ["203.0.113.50"]
      )
    ).toEqual([{ value: "8.8.8.8", indicatorType: "ip" }]);
  });
});
