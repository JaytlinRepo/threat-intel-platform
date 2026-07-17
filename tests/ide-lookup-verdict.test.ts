import { describe, expect, it } from "vitest";
import { buildLookupVerdict } from "@/lib/ide/verdict";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { LookupSessionRecord } from "@/lib/ide/lookup-repository";
import { NOW } from "./fixtures";

function makeStaleNeutralSolcoolSession(): LookupSessionRecord {
  const enrichment: EnrichmentResult = {
    indicatorType: "domain",
    indicatorValue: "solcool.com",
    durationMs: 42,
    filledClaimTypes: ["reputation_assertion", "passive_dns"],
    claims: [
      {
        externalId: "virustotal:domain:solcool.com:1",
        indicatorType: "domain",
        indicatorValue: "solcool.com",
        claimType: "reputation_assertion",
        claimSummary: "VirusTotal: 5 malicious · 1 suspicious · 85 harmless (91 engines)",
        sourceConfidence: 0.35,
        observedAt: NOW.toISOString(),
        assertedAt: NOW.toISOString(),
        signal: "neutral",
      },
    ],
    sources: [
      {
        kind: "virustotal",
        displayName: "VirusTotal",
        vendor: "Google",
        status: "success",
        claims: [
          {
            externalId: "virustotal:domain:solcool.com:1",
            indicatorType: "domain",
            indicatorValue: "solcool.com",
            claimType: "reputation_assertion",
            claimSummary: "VirusTotal: 5 malicious · 1 suspicious · 85 harmless (91 engines)",
            sourceConfidence: 0.35,
            observedAt: NOW.toISOString(),
            assertedAt: NOW.toISOString(),
            signal: "neutral",
          },
        ],
      },
    ],
  };

  return {
    id: "lookup_solcool",
    tenantId: "tenant_test",
    userId: "user_test",
    normalizedValue: "solcool.com",
    indicatorType: "domain",
    createdAt: NOW.toISOString(),
    enrichment,
    mitreTechniqueIds: [],
    inferredActivityClass: "unknown",
    brief: null,
  };
}

describe("buildLookupVerdict", () => {
  it("scores stale neutral VT enrichment using refreshed weak-dissent signal", () => {
    const bundle = buildLookupVerdict(makeStaleNeutralSolcoolSession());
    expect(bundle).not.toBeNull();
    expect(bundle!.verdict.score).toBeGreaterThan(60);
    expect(bundle!.verdict.score).toBeLessThan(250);
    expect(bundle!.verdict.decomposition.length).toBeGreaterThan(0);
  });

  it("scores when VT reputation is supporting but newer passive DNS is neutral", () => {
    const reputationAt = "2026-06-05T11:01:37.000Z";
    const passiveDnsAt = "2026-07-07T18:24:43.000Z";
    const enrichment: EnrichmentResult = {
      indicatorType: "domain",
      indicatorValue: "so1cool.com",
      durationMs: 42,
      filledClaimTypes: ["reputation_assertion", "passive_dns", "network_telemetry"],
      claims: [
        {
          externalId: "virustotal:domain:so1cool.com:2026-06-05T11:01:37.000Z",
          indicatorType: "domain",
          indicatorValue: "so1cool.com",
          claimType: "reputation_assertion",
          claimSummary: "VirusTotal: 5 malicious · 1 suspicious · 53 harmless (91 engines)",
          sourceConfidence: 0.45,
          observedAt: reputationAt,
          assertedAt: reputationAt,
          signal: "supporting",
        },
        {
          externalId: "virustotal:passive_dns:so1cool.com:172.234.24.211:1",
          indicatorType: "domain",
          indicatorValue: "so1cool.com",
          claimType: "passive_dns",
          claimSummary: "VirusTotal resolution: so1cool.com ↔ 172.234.24.211",
          sourceConfidence: 0.65,
          observedAt: passiveDnsAt,
          assertedAt: passiveDnsAt,
          signal: "neutral",
        },
      ],
      sources: [],
    };

    const bundle = buildLookupVerdict({
      id: "lookup_so1cool",
      tenantId: "tenant_test",
      userId: "user_test",
      normalizedValue: "so1cool.com",
      indicatorType: "domain",
      createdAt: reputationAt,
      enrichment,
      mitreTechniqueIds: [],
      inferredActivityClass: "malware_distribution",
      brief: null,
    } as LookupSessionRecord);

    expect(bundle).not.toBeNull();
    expect(bundle!.verdict.score).toBeGreaterThan(60);
  });

  it("labels a clean vendor consensus (score 0) as low, never a separate benign bucket", () => {
    const enrichment: EnrichmentResult = {
      indicatorType: "ip",
      indicatorValue: "61.110.31.24",
      durationMs: 12,
      filledClaimTypes: ["reputation_assertion", "greynoise_classification"],
      claims: [
        {
          externalId: "virustotal:ip:61.110.31.24:1",
          indicatorType: "ip",
          indicatorValue: "61.110.31.24",
          claimType: "reputation_assertion",
          claimSummary: "VirusTotal: 0 malicious · 0 suspicious · 91 harmless (91 engines)",
          sourceConfidence: 0.95,
          observedAt: NOW.toISOString(),
          assertedAt: NOW.toISOString(),
          signal: "contradicting",
        },
        {
          externalId: "greynoise:community:61.110.31.24:1",
          indicatorType: "ip",
          indicatorValue: "61.110.31.24",
          claimType: "greynoise_classification",
          claimSummary: "GreyNoise: unknown · internet noise · last seen 2026-07-07",
          sourceConfidence: 0.5,
          observedAt: NOW.toISOString(),
          assertedAt: NOW.toISOString(),
          signal: "contradicting",
        },
      ],
      sources: [],
    };

    const bundle = buildLookupVerdict({
      id: "lookup_clean_ip",
      normalizedValue: "61.110.31.24",
      indicatorType: "ip",
      value: "61.110.31.24",
      createdAt: NOW.toISOString(),
      enrichment,
      mitreTechniqueIds: [],
      inferredActivityClass: "unknown",
      brief: null,
    } as LookupSessionRecord);

    // Verdict severity is always one of the four score buckets — a clean
    // consensus reads "low" (score 0), never a separate "benign" label.
    expect(bundle?.verdict.score).toBe(0);
    expect(bundle?.chip.severity).toBe("low");
  });
});
