import { describe, expect, it } from "vitest";
import {
  activeSuggestPrefix,
  applySuggestionToLookupInput,
  collectLookupSegments,
  hasDuplicateLookupSegments,
  lookupSegmentAlreadyPresent,
  newCompletedSegments,
  splitLookupSearchInput,
} from "@/lib/ide/lookup-search-input";

describe("lookup search input", () => {
  it("splits completed and active segments around commas", () => {
    expect(splitLookupSearchInput("1.2.3.4, evil.example")).toEqual({
      completedSegments: ["1.2.3.4"],
      activeSegment: " evil.example",
    });
  });

  it("collects every segment for submit on Enter", () => {
    expect(collectLookupSegments("1.2.3.4, evil.example, ")).toEqual([
      "1.2.3.4",
      "evil.example",
    ]);
    expect(collectLookupSegments("1.2.3.4, evil.example")).toEqual([
      "1.2.3.4",
      "evil.example",
    ]);
  });

  it("detects newly completed segments after a comma", () => {
    expect(newCompletedSegments("1.2.3.4", "1.2.3.4, ")).toEqual(["1.2.3.4"]);
    expect(newCompletedSegments("1.2.3.4, ", "1.2.3.4, 8.8.8.8,")).toEqual(["8.8.8.8"]);
  });

  it("uses only the active segment for typeahead", () => {
    expect(activeSuggestPrefix("203.0.113.1, 203")).toBe(" 203");
  });

  it("applies a suggestion after a comma prefix", () => {
    expect(applySuggestionToLookupInput("1.2.3.4, ev", "evil.example")).toBe(
      "1.2.3.4,evil.example"
    );
  });

  it("detects duplicate segments after normalization", () => {
    expect(hasDuplicateLookupSegments(["203.0.113.1", "203.0.113.1"])).toBe(true);
    expect(hasDuplicateLookupSegments(["evil.example", "EVIL.EXAMPLE"])).toBe(true);
    expect(hasDuplicateLookupSegments(["203.0.113.1", "evil.example"])).toBe(false);
  });

  it("checks whether a segment is already present", () => {
    expect(lookupSegmentAlreadyPresent("203.0.113.1", ["203.0.113.1"])).toBe(true);
    expect(lookupSegmentAlreadyPresent("evil.example", ["203.0.113.1"])).toBe(false);
  });
});
