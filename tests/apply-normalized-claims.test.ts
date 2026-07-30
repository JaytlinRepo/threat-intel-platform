import { describe, expect, it } from "vitest";
import { applyNormalizedClaims } from "@/lib/connectors/apply-normalized-claims";
import type { Integration, Indicator } from "@/lib/types";

const baseIntegration: Integration = {
  id: "int_test",
  kind: "greynoise",
  category: "threat_intel",
  displayName: "GreyNoise",
  vendor: "GreyNoise",
  status: "healthy",
  authConfigured: true,
  pushCount24h: 0,
  pullCount24h: 10,
  errorCount24h: 0,
  createdAt: "2026-06-01T12:00:00.000Z",
  updatedAt: "2026-06-01T12:00:00.000Z",
  createdBy: "u_priya",
};

describe("applyNormalizedClaims", () => {
  it("creates indicator and evidence for a new claim", () => {
    const result = applyNormalizedClaims(
      { indicators: [], evidence: [], integration: baseIntegration },
      {
        integrationId: "int_test",
        sourceId: "src_greynoise",
        actorId: "u_priya",
        claims: [
          {
            externalId: "gn-1",
            indicatorType: "ip",
            indicatorValue: "198.51.100.10",
            claimType: "greynoise_classification",
            claimSummary: "Malicious scanner",
            sourceConfidence: 0.8,
            observedAt: "2026-06-01T12:00:00.000Z",
            assertedAt: "2026-06-01T12:00:00.000Z",
            signal: "supporting",
          },
        ],
        outcome: "success",
        durationMs: 120,
      }
    );

    expect(result.indicatorsCreated).toBe(1);
    expect(result.evidenceCreated).toBe(1);
    expect(result.indicatorsToCreate[0]?.value).toBe("198.51.100.10");
    expect(result.evidenceToCreate[0]?.id).toMatch(/^ev_ext_gn_1_[0-9a-f]{8}$/);
    expect(result.integration.pullCount24h).toBe(11);
  });

  it("merges claims that differ only by indicator value casing", () => {
    const existing: Indicator = {
      id: "ind_existing",
      type: "domain",
      value: "evil.example",
      state: "provisional",
      createdAt: "2026-06-01T10:00:00.000Z",
      submittedBy: "src_greynoise",
      sensitivity: "TLP:AMBER",
      activityClass: "unknown",
      tags: [],
      threatGroupIds: [],
      campaignIds: [],
      internalObservation: false,
      isMassScanner: false,
    };

    const result = applyNormalizedClaims(
      { indicators: [existing], evidence: [], integration: baseIntegration },
      {
        integrationId: "int_test",
        sourceId: "src_greynoise",
        actorId: "u_priya",
        claims: [
          {
            externalId: "gn-case",
            indicatorType: "domain",
            indicatorValue: "Evil.Example",
            claimType: "greynoise_classification",
            claimSummary: "Same host, different casing",
            sourceConfidence: 0.8,
            observedAt: "2026-06-01T12:00:00.000Z",
            assertedAt: "2026-06-01T12:00:00.000Z",
            signal: "supporting",
          },
        ],
        outcome: "success",
        durationMs: 50,
      }
    );

    expect(result.indicatorsCreated).toBe(0);
    expect(result.indicatorsUpdated).toBe(1);
    expect(result.indicatorsToUpdate[0]?.value).toBe("evil.example");
    expect(result.evidenceCreated).toBe(1);
  });

  it("deduplicates evidence on repeated external ids", () => {
    const existing: Indicator = {
      id: "ind_existing",
      type: "ip",
      value: "198.51.100.10",
      state: "provisional",
      createdAt: "2026-06-01T10:00:00.000Z",
      submittedBy: "src_greynoise",
      sensitivity: "TLP:AMBER",
      activityClass: "unknown",
      tags: [],
      threatGroupIds: [],
      campaignIds: [],
      internalObservation: false,
      isMassScanner: false,
    };

    const first = applyNormalizedClaims(
      { indicators: [existing], evidence: [], integration: baseIntegration },
      {
        integrationId: "int_test",
        sourceId: "src_greynoise",
        actorId: "u_priya",
        claims: [
          {
            externalId: "gn-dup",
            indicatorType: "ip",
            indicatorValue: "198.51.100.10",
            claimType: "greynoise_classification",
            claimSummary: "First pull",
            sourceConfidence: 0.8,
            observedAt: "2026-06-01T12:00:00.000Z",
            assertedAt: "2026-06-01T12:00:00.000Z",
            signal: "supporting",
          },
        ],
        outcome: "success",
        durationMs: 50,
      }
    );

    const second = applyNormalizedClaims(
      {
        indicators: [existing],
        evidence: first.evidenceToCreate,
        integration: first.integration,
      },
      {
        integrationId: "int_test",
        sourceId: "src_greynoise",
        actorId: "u_priya",
        claims: [
          {
            externalId: "gn-dup",
            indicatorType: "ip",
            indicatorValue: "198.51.100.10",
            claimType: "greynoise_classification",
            claimSummary: "Second pull",
            sourceConfidence: 0.8,
            observedAt: "2026-06-01T13:00:00.000Z",
            assertedAt: "2026-06-01T13:00:00.000Z",
            signal: "supporting",
          },
        ],
        outcome: "success",
        durationMs: 50,
      }
    );

    expect(second.indicatorsUpdated).toBe(1);
    expect(second.indicatorsCreated).toBe(0);
    expect(second.evidenceCreated).toBe(0);
  });

  it("keeps evidence for distinct indicators whose external ids differ only in punctuation", () => {
    const result = applyNormalizedClaims(
      { indicators: [], evidence: [], integration: baseIntegration },
      {
        integrationId: "int_test",
        sourceId: "src_greynoise",
        actorId: "u_priya",
        claims: [
          {
            externalId: "rdap:foo.bar.com:registration",
            indicatorType: "domain",
            indicatorValue: "foo.bar.com",
            claimType: "whois_record",
            claimSummary: "Registered 2026-06-01",
            sourceConfidence: 0.8,
            observedAt: "2026-06-01T12:00:00.000Z",
            assertedAt: "2026-06-01T12:00:00.000Z",
            signal: "supporting",
          },
          {
            externalId: "rdap:foo-bar.com:registration",
            indicatorType: "domain",
            indicatorValue: "foo-bar.com",
            claimType: "whois_record",
            claimSummary: "Registered 2026-06-02",
            sourceConfidence: 0.8,
            observedAt: "2026-06-02T12:00:00.000Z",
            assertedAt: "2026-06-02T12:00:00.000Z",
            signal: "supporting",
          },
        ],
        outcome: "success",
        durationMs: 50,
      }
    );

    expect(result.indicatorsCreated).toBe(2);
    // Both domains keep their own evidence — the two external ids collapse to the
    // same readable slug, so a lossy id would drop the second claim here.
    expect(result.evidenceCreated).toBe(2);
    const evidenceIds = new Set(result.evidenceToCreate.map((e) => e.id));
    expect(evidenceIds.size).toBe(2);
  });
});
