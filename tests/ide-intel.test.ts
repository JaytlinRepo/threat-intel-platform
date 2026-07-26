import { describe, expect, it } from "vitest";
import { buildLookupIntel } from "@/lib/ide/intel";
import type { LookupSessionRecord } from "@/lib/ide/lookup-repository";
import type { EnrichmentResult } from "@/lib/enrichment/types";

function makeSession(
  enrichment: EnrichmentResult | null,
  overrides: Partial<LookupSessionRecord> = {}
): LookupSessionRecord {
  return {
    id: "sess_test",
    indicatorType: "ip",
    value: "203.0.113.10",
    normalizedValue: "203.0.113.10",
    enrichment,
    brief: null,
    mitreTechniqueIds: [],
    inferredActivityClass: "scanning",
    notes: null,
      analystOutcome: null,
    createdAt: "2026-07-01T00:00:00.000Z",
    lastViewedAt: "2026-07-01T00:00:00.000Z",
    lastManualEnrichmentAt: null,
    ...overrides,
  };
}

describe("buildLookupIntel", () => {
  it("collects deduped vendor tags for lookup header attributes", () => {
    const enrichment: EnrichmentResult = {
      indicatorType: "ip",
      indicatorValue: "203.0.113.10",
      durationMs: 12,
      filledClaimTypes: ["reputation_assertion"],
      claims: [
        {
          externalId: "virustotal:203.0.113.10:2026-07-01T00:00:00.000Z",
          indicatorType: "ip",
          indicatorValue: "203.0.113.10",
          claimType: "reputation_assertion",
          claimSummary: "VirusTotal: 12/70 malicious",
          sourceConfidence: 0.7,
          observedAt: "2026-07-01T00:00:00.000Z",
          assertedAt: "2026-07-01T00:00:00.000Z",
          signal: "supporting",
          hints: { tags: ["c2", "botnet"] },
        },
        {
          externalId: "greynoise:203.0.113.10:2026-07-01T00:00:00.000Z",
          indicatorType: "ip",
          indicatorValue: "203.0.113.10",
          claimType: "greynoise_classification",
          claimSummary: "GreyNoise: malicious",
          sourceConfidence: 0.8,
          observedAt: "2026-07-01T00:00:00.000Z",
          assertedAt: "2026-07-01T00:00:00.000Z",
          signal: "supporting",
          hints: { tags: ["botnet", "scanning"] },
        },
      ],
      sources: [],
    };

    const intel = buildLookupIntel(makeSession(enrichment));

    expect(intel.tags).toEqual(["c2", "botnet", "scanning"]);
    expect(intel.traits.length).toBeGreaterThanOrEqual(0);
    expect(intel.intelProfile).not.toBeNull();
  });

  it("returns empty tags when enrichment is missing", () => {
    expect(buildLookupIntel(makeSession(null)).tags).toEqual([]);
  });
});
