import { describe, expect, it } from "vitest";
import {
  activeSuggestPrefix,
  applySuggestionToLookupInput,
  collectLookupSegments,
  hasDuplicateLookupSegments,
  lookupSegmentAlreadyPresent,
  newCompletedSegments,
  pastedLookupValue,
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

describe("pastedLookupValue", () => {
  it("returns null for a clean single indicator (browser pastes it verbatim)", () => {
    expect(pastedLookupValue("1.2.3.4")).toBeNull();
    expect(pastedLookupValue("evil.example")).toBeNull();
    expect(pastedLookupValue("  8.8.8.8  ")).toBeNull();
  });

  it("returns null for empty or whitespace-only paste", () => {
    expect(pastedLookupValue("")).toBeNull();
    expect(pastedLookupValue("   \n ")).toBeNull();
  });

  it("refangs a single defanged token in place", () => {
    expect(pastedLookupValue("1[.]2[.]3[.]4")).toBe("1.2.3.4");
    expect(pastedLookupValue("hxxp://evil[.]com/path")).toBe("http://evil.com/path");
    expect(pastedLookupValue("evil[.]com")).toBe("evil.com");
  });

  it("extracts every IOC from a pasted report paragraph, refanged and comma-joined", () => {
    const report =
      "The C2 was 203.91.75.89 and the loader beaconed to hxxps://bad[.]example/gate " +
      "before resolving evil[.]com.";
    const value = pastedLookupValue(report);
    expect(value).not.toBeNull();
    const parts = value!.split(", ");
    expect(parts).toContain("203.91.75.89");
    expect(parts).toContain("evil.com");
    expect(parts.some((p) => p.includes("bad.example"))).toBe(true);
    // Nothing should still be defanged after extraction.
    expect(value).not.toContain("[.]");
    expect(value).not.toContain("hxxp");
  });

  it("returns null for freeform text with no IOCs (e.g. a malware-family name)", () => {
    expect(pastedLookupValue("Cobalt Strike beacon activity")).toBeNull();
  });
});
