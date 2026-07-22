import { describe, expect, it } from "vitest";
import { applyEnrichmentToIndicator, mergeEnrichmentHints } from "@/lib/enrichment/apply";
import { enrichmentTagsFromResult } from "@/lib/enrichment/format";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { Evidence, Indicator } from "@/lib/types";
import { useStore } from "@/lib/store";

const baseIndicator: Indicator = {
  id: "ind_test",
  type: "ip",
  value: "203.0.113.50",
  state: "published",
  createdAt: "2026-01-01T00:00:00.000Z",
  submittedBy: "u_priya",
  sensitivity: "TLP:AMBER",
  activityClass: "c2",
  tags: ["existing-tag"],
  threatGroupIds: [],
  campaignIds: [],
  internalObservation: false,
  isMassScanner: false,
};

const enrichmentResult: EnrichmentResult = {
  indicatorType: "ip",
  indicatorValue: "203.0.113.50",
  durationMs: 42,
  filledClaimTypes: ["greynoise_classification", "reputation_assertion"],
  claims: [
    {
      externalId: "greynoise:203.0.113.50:2026-06-01T12:00:00.000Z",
      indicatorType: "ip",
      indicatorValue: "203.0.113.50",
      claimType: "greynoise_classification",
      claimSummary: "GreyNoise: malicious (Gafgyt)",
      sourceConfidence: 0.85,
      observedAt: "2026-06-01T12:00:00.000Z",
      assertedAt: "2026-06-01T12:00:00.000Z",
      signal: "supporting",
      hints: { tags: ["botnet"], isMassScanner: false },
    },
    {
      externalId: "virustotal:ip_address:203.0.113.50:2026-06-01T12:00:00.000Z",
      indicatorType: "ip",
      indicatorValue: "203.0.113.50",
      claimType: "reputation_assertion",
      claimSummary: "VirusTotal: 12 malicious · 3 suspicious · 45 harmless (74 engines)",
      sourceConfidence: 0.35,
      observedAt: "2026-06-01T12:00:00.000Z",
      assertedAt: "2026-06-01T12:00:00.000Z",
      signal: "supporting",
      hints: { tags: ["c2"] },
    },
  ],
  sources: [],
};

describe("mergeEnrichmentHints", () => {
  it("unions tags and promotes mass scanner flag", () => {
    const merged = mergeEnrichmentHints(baseIndicator, enrichmentResult.claims);
    expect(merged.tags).toEqual(expect.arrayContaining(["existing-tag", "botnet", "c2"]));
    expect(merged.isMassScanner).toBe(false);
  });
});

describe("enrichmentTagsFromResult", () => {
  it("dedupes vendor tag hints from enrichment claims", () => {
    expect(enrichmentTagsFromResult(enrichmentResult)).toEqual(["botnet", "c2"]);
  });
});

describe("applyEnrichmentToIndicator", () => {
  it("appends new vendor evidence idempotently", () => {
    const first = applyEnrichmentToIndicator(baseIndicator, [], enrichmentResult);
    expect(first.evidenceCreated).toBe(2);
    expect(first.newEvidence).toHaveLength(2);
    expect(first.newEvidence[0].id).toMatch(/^ev_ext_/);

    const existing: Evidence[] = [first.newEvidence[0]];
    const second = applyEnrichmentToIndicator(first.indicator, existing, enrichmentResult);
    expect(second.evidenceCreated).toBe(1);
    expect(second.newEvidence).toHaveLength(1);
  });

  it("supersedes same-day evidence when the claim signal changes", () => {
    const priorResult: EnrichmentResult = {
      ...enrichmentResult,
      claims: [
        {
          externalId: "abuseipdb:203.0.113.50:reputation:2026-07-22",
          indicatorType: "ip",
          indicatorValue: "203.0.113.50",
          claimType: "reputation_assertion",
          claimSummary: "AbuseIPDB: 0% abuse confidence · no reports",
          sourceConfidence: 0.82,
          observedAt: "2026-07-22T00:00:00.000Z",
          assertedAt: "2026-07-22T12:00:00.000Z",
          signal: "contradicting",
        },
      ],
      sources: [],
    };
    const first = applyEnrichmentToIndicator(baseIndicator, [], priorResult);
    expect(first.newEvidence).toHaveLength(1);
    expect(first.newEvidence[0]?.signal).toBe("contradicting");

    const refreshed: EnrichmentResult = {
      ...priorResult,
      claims: [
        {
          ...priorResult.claims[0]!,
          signal: "neutral",
        },
      ],
    };
    const second = applyEnrichmentToIndicator(baseIndicator, first.newEvidence, refreshed);
    expect(second.evidenceCreated).toBe(1);
    expect(second.newEvidence[0]?.signal).toBe("neutral");
    expect(second.newEvidence[0]?.supersedes).toBe(first.newEvidence[0]?.id);
  });
});

describe("applyIndicatorEnrichment store", () => {
  it("emits indicator.enriched with claims attached count", () => {
    const before = useStore.getState().events.length;
    const indicator = useStore.getState().indicators[0];

    const { evidenceCreated } =     useStore
      .getState()
      .applyIndicatorEnrichment(indicator.id, enrichmentResult, { manual: true });

    expect(evidenceCreated).toBeGreaterThanOrEqual(0);

    const events = useStore.getState().events;
    expect(events.length).toBeGreaterThan(before);
    const enriched = events.find((e) => e.kind === "indicator.enriched");
    expect(enriched).toBeTruthy();
    if (enriched?.kind === "indicator.enriched") {
      expect(enriched.payload.indicatorId).toBe(indicator.id);
      expect(enriched.payload.claimsAttached).toBe(evidenceCreated);
    }
  });
});
