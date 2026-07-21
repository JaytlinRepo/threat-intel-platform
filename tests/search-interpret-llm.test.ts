import { describe, expect, it } from "vitest";
import {
  interpretationFromStructuredQuery,
  parseLlmSearchPayload,
} from "@/lib/search-interpret-llm";

describe("parseLlmSearchPayload", () => {
  it("maps a full Azure JSON payload to StructuredQuery", () => {
    const q = parseLlmSearchPayload({
      text: "APT29",
      types: ["ip", "not_a_type"],
      activities: ["c2"],
      sourceCategories: ["internal"],
      internalOnly: true,
      massScanner: false,
      scoreMin: 950.4,
      observedWithinDays: 7,
    });
    expect(q).toMatchObject({
      text: "APT29",
      types: ["ip"],
      activities: ["c2"],
      sourceCategories: ["internal"],
      internalOnly: true,
      massScanner: false,
      scoreMin: 950,
      observedWithinDays: 7,
    });
  });

  it("returns null when no filters are present", () => {
    expect(parseLlmSearchPayload({})).toBeNull();
    expect(parseLlmSearchPayload({ text: "   " })).toBeNull();
  });

  it("parses states and scoreMax from Azure JSON", () => {
    const q = parseLlmSearchPayload({
      states: ["provisional"],
      scoreMax: 350,
      activities: ["c2"],
    });
    expect(q).toMatchObject({
      states: ["provisional"],
      scoreMax: 350,
      activities: ["c2"],
    });
  });
});

describe("interpretationFromStructuredQuery", () => {
  it("builds bindings for chips and headlines", () => {
    const r = interpretationFromStructuredQuery({
      text: "evil",
      types: ["domain"],
      activities: ["c2"],
      sourceCategories: [],
      states: [],
      threatGroupIds: [],
      tags: [],
      internalOnly: true,
      scoreMin: 900,
      observedWithinDays: 7,
      unboundTerms: [],
    });
    expect(r.confidence).toBe("high");
    expect(r.bindings.map((b) => b.boundTo)).toEqual(
      expect.arrayContaining([
        "value:evil",
        "type:domain",
        "activity:c2",
        "internal:true",
        "score:>=900",
        "observed:[now-7d TO now]",
      ])
    );
  });
});
