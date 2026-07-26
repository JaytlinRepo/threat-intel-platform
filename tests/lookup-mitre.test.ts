import { describe, expect, it } from "vitest";
import { resolveLookupSessionMitre } from "@/lib/ide/lookup-mitre";
import type { LookupSessionRecord } from "@/lib/ide/lookup-repository";
import type { EnrichmentResult } from "@/lib/enrichment/types";

function makeSession(
  overrides: Partial<LookupSessionRecord> & Pick<LookupSessionRecord, "enrichment">
): LookupSessionRecord {
  return {
    id: "sess-1",
    indicatorType: "ip",
    value: "203.0.113.1",
    normalizedValue: "203.0.113.1",
    enrichment: overrides.enrichment,
    brief: null,
    mitreTechniqueIds: overrides.mitreTechniqueIds ?? [],
    inferredActivityClass: overrides.inferredActivityClass ?? null,
    notes: null,
      analystOutcome: null,
    createdAt: "2026-07-01T00:00:00Z",
    lastViewedAt: "2026-07-01T00:00:00Z",
    lastManualEnrichmentAt: null,
  };
}

const scanningEnrichment: EnrichmentResult = {
  indicatorType: "ip",
  indicatorValue: "203.0.113.1",
  sources: [
    {
      kind: "greynoise",
      displayName: "GreyNoise",
      vendor: "GreyNoise",
      status: "success",
      claims: [
        {
          externalId: "gn-1",
          indicatorType: "ip",
          indicatorValue: "203.0.113.1",
          claimType: "reputation_assertion",
          claimSummary: "classified as scanner and port scan activity",
          sourceConfidence: 0.8,
          observedAt: "2026-01-01T00:00:00Z",
          assertedAt: "2026-01-01T00:00:00Z",
          signal: "supporting",
          hints: { tags: ["scanner", "port scan"] },
        },
      ],
    },
  ],
  claims: [],
  filledClaimTypes: [],
  durationMs: 1,
};

describe("resolveLookupSessionMitre", () => {
  it("backfills techniques from enrichment when the session row is missing them", () => {
    const resolved = resolveLookupSessionMitre(
      makeSession({ enrichment: scanningEnrichment, mitreTechniqueIds: [] })
    );
    expect(resolved.inferredActivityClass).toBe("scanning");
    expect(resolved.mitreTechniqueIds).toContain("T1595.001");
  });

  it("re-derives from enrichment instead of trusting stale stored techniques", () => {
    const resolved = resolveLookupSessionMitre(
      makeSession({
        enrichment: scanningEnrichment,
        mitreTechniqueIds: ["T1071.001", "T1071.004", "T1573.002"],
        inferredActivityClass: "c2",
      })
    );
    expect(resolved.inferredActivityClass).toBe("scanning");
    expect(resolved.mitreTechniqueIds).toContain("T1595.001");
    expect(resolved.mitreTechniqueIds).not.toContain("T1071.001");
  });

  it("falls back to stored values when a session has no enrichment", () => {
    const resolved = resolveLookupSessionMitre(
      makeSession({
        enrichment: null,
        mitreTechniqueIds: ["T1071.001"],
        inferredActivityClass: "c2",
      })
    );
    expect(resolved.mitreTechniqueIds).toEqual(["T1071.001"]);
    expect(resolved.inferredActivityClass).toBe("c2");
  });
});
