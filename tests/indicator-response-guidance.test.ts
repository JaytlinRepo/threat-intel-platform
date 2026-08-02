// Composer for the "what does this mean / what do I do" analyst layer. Verifies
// it surfaces captured-but-dropped signal as labeled, score-neutral context on a
// 176.123.5.126-shaped case (IP reputation floor fired; AbuseIPDB failed/blocked
// multi-country reporters; OTX Cleo/LexiCom attribution; VT passive DNS + ASN/CIDR)
// AND that a thin/benign indicator yields empty/null fields (conditional discipline).

import { describe, expect, it } from "vitest";
import {
  buildIndicatorResponseGuidance,
  responseGuidanceToLines,
  RESPONSE_GUIDANCE_VERSION,
} from "@/lib/lookup/indicator-response-guidance";
import type { AbuseIPDBIndicatorContext } from "@/lib/connectors/abuseipdb-types";
import type { NormalizedClaim } from "@/lib/connectors/types";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { Verdict } from "@/lib/types";
import { makeVerdict } from "./fixtures";

function makeClaim(over: Partial<NormalizedClaim>): NormalizedClaim {
  return {
    externalId: "ext_1",
    indicatorType: "ip",
    indicatorValue: "176.123.5.126",
    claimType: "reputation_assertion",
    claimSummary: "",
    sourceConfidence: 0.8,
    observedAt: "2026-05-01T00:00:00.000Z",
    assertedAt: "2026-05-01T00:00:00.000Z",
    signal: "supporting",
    ...over,
  };
}

const abuseCtx: AbuseIPDBIndicatorContext = {
  abuseConfidenceScore: 100,
  totalReports: 210000,
  numDistinctUsers: 40,
  categorySummary: [{ id: 18, name: "Brute-Force", count: 210000 }],
  reports: [
    { reportedAt: "2026-05-01T00:00:00.000Z", comment: "blocked ssh brute-force", categoryIds: [18], categoryNames: ["Brute-Force"], reporterCountryCode: "US" },
    { reportedAt: "2026-05-01T00:00:00.000Z", comment: "blocked ssh brute-force", categoryIds: [18], categoryNames: ["Brute-Force"], reporterCountryCode: "DE" },
    { reportedAt: "2026-05-01T00:00:00.000Z", comment: "blocked ssh brute-force", categoryIds: [18], categoryNames: ["Brute-Force"], reporterCountryCode: "FR" },
  ],
  activityProfile: {
    activities: [
      { type: "credential_bruteforce", label: "credential brute-force", hits: 200 },
      { type: "port_scan", label: "port/host scanning", hits: 50 },
    ],
    disposition: "failed",
    failedCount: 200,
    succeededCount: 0,
    commentSampleCount: 250,
    summary: "blocked credential brute-force",
  },
};

function makeRichEnrichment(): EnrichmentResult {
  const claims: NormalizedClaim[] = [
    makeClaim({
      externalId: "abuse_1",
      claimType: "reputation_assertion",
      claimSummary: "AbuseIPDB: 100% abuse confidence",
      hints: { abuseipdb: abuseCtx },
    }),
    makeClaim({
      externalId: "vt_net",
      claimType: "network_telemetry",
      claimSummary: "VT network entity",
      signal: "neutral",
      hints: { vtMetadata: { entityType: "ip_address", asn: 12345, asOwner: "EvilHost LLC", network: "176.123.4.0/22" } },
    }),
    makeClaim({
      externalId: "vt_pdns",
      claimType: "network_telemetry",
      claimSummary: "VT passive DNS",
      signal: "neutral",
      hints: {
        associatedIndicators: [
          { type: "domain", value: "malbeacon.example", relation: "passive_dns", observedAt: "2026-04-20T00:00:00.000Z" },
          { type: "domain", value: "second.example", relation: "passive_dns", observedAt: "2026-04-22T00:00:00.000Z" },
        ],
      },
    }),
    makeClaim({
      externalId: "otx_1",
      claimType: "ttp_observation",
      claimSummary: "OTX: malware: Cleo, LexiCom · ATT&CK: T1190",
      signal: "neutral",
      sourceConfidence: 0.3,
    }),
  ];
  return {
    indicatorType: "ip",
    indicatorValue: "176.123.5.126",
    sources: [],
    claims,
    filledClaimTypes: [],
    durationMs: 1,
  };
}

function makeRichVerdict(): Verdict {
  const base = makeVerdict({ score: 750, indicatorId: "ind_176" });
  return {
    ...base,
    assembly: { ...base.assembly, ipReputationFloor: 750, ipReputationFloorDimensions: 3 },
    temporal: {
      firstSeen: "2026-01-10T00:00:00.000Z",
      lastSeen: "2026-05-01T00:00:00.000Z",
      firstMaliciousAt: "2026-01-10T00:00:00.000Z",
      lastMaliciousAt: "2026-05-01T00:00:00.000Z",
      lastCleanAt: null,
      asOf: "2026-05-15T00:00:00.000Z",
      maliciousAgeDays: 14,
      cleanSupersedesMalicious: false,
    },
    disposition: {
      class: "compromised_legitimate_host",
      headline: "Exploited host — attacker-operated on shared infra",
      drivers: ["210k abuse reports, all blocked brute-force", "shared hosting ASN"],
    },
  };
}

describe("buildIndicatorResponseGuidance — rich 176.123.5.126-shaped case", () => {
  const guidance = buildIndicatorResponseGuidance({
    verdict: makeRichVerdict(),
    enrichment: makeRichEnrichment(),
    indicatorType: "ip",
    indicatorValue: "176.123.5.126",
    glanceWhy: null,
    analystOutcome: null,
  });

  it("stamps the composer version so guidance text is a live interpretation, not the verdict artifact", () => {
    expect(guidance.guidanceVersion).toBe(RESPONSE_GUIDANCE_VERSION);
    expect(RESPONSE_GUIDANCE_VERSION).toMatch(/^rg-\d+\.\d+\.\d+$/);
  });

  it("reframes severity: malicious actor, but blocked / opportunistic / no-compromise", () => {
    expect(guidance.severityReframe).not.toBeNull();
    expect(guidance.severityReframe!.actor).toBe("malicious");
    const q = guidance.severityReframe!.operationalSeverity.join(" | ");
    expect(q).toMatch(/blocked or failed/);
    expect(q).toMatch(/opportunistic/);
    expect(q).toMatch(/no source placed C2/);
  });

  it("computes targeting breadth from reporter + distinct-country tally", () => {
    expect(guidance.severityReframe!.targetingBreadth).toMatch(/40 reporters across 3 countries/);
  });

  it("admits the band was pinned by the IP reputation floor, not composed", () => {
    expect(guidance.floorHonesty).not.toBeNull();
    expect(guidance.floorHonesty!.floor).toBe("ip_reputation_high");
    expect(guidance.floorHonesty!.bucketLabel).toBe("High");
    expect(guidance.floorHonesty!.line).toMatch(/pinned at High by rule/);
    expect(guidance.floorHonesty!.line).toMatch(/not composed from evidence/);
  });

  it("surfaces OTX Cleo/LexiCom as a score-neutral decisive thread", () => {
    expect(guidance.decisiveThread).not.toBeNull();
    expect(guidance.decisiveThread!.attribution).toEqual(
      expect.arrayContaining(["Cleo", "LexiCom", "ATT&CK T1190"])
    );
    expect(guidance.decisiveThread!.line).toMatch(/OTX community pulses/);
    expect(guidance.decisiveThread!.line).toMatch(/contributed nothing to the score/);
  });

  it("emits passive-DNS and infrastructure pivots", () => {
    const kinds = guidance.pivots.map((p) => p.kind);
    expect(kinds).toContain("passive_dns");
    expect(kinds).toContain("infrastructure");
    const infra = guidance.pivots.find((p) => p.kind === "infrastructure")!;
    expect(infra.detail).toMatch(/collateral/);
  });

  it("exposes temporal lifecycle and compromise disposition", () => {
    expect(guidance.temporal).not.toBeNull();
    expect(guidance.temporal!.firstSeen).toBe("2026-01-10T00:00:00.000Z");
    expect(guidance.disposition!.class).toBe("compromised_legitimate_host");
  });

  it("ranks next steps: perimeter, enforce, correlate, validate, record — capped at 6", () => {
    const ids = guidance.nextSteps.map((s) => s.id);
    expect(ids).toContain("investigate-perimeter");
    expect(ids).toContain("enforce-recommendation");
    expect(ids).toContain("correlate-attribution");
    expect(ids).toContain("validate-detection");
    expect(ids).toContain("govern-record-outcome");
    expect(guidance.nextSteps.length).toBeLessThanOrEqual(6);
  });

  it("leads with the perimeter decision question on a blocked case, and sinks the record affordance to last", () => {
    const ids = guidance.nextSteps.map((s) => s.id);
    // AbuseIPDB disposition is "failed" (blocked) here → perimeter must outrank enforce,
    // and the govern bookkeeping step must never float above the investigation.
    expect(ids.indexOf("investigate-perimeter")).toBeLessThan(ids.indexOf("enforce-recommendation"));
    expect(ids.indexOf("govern-record-outcome")).toBe(ids.length - 1);
  });

  it("blocks to the single IP given shared hosting, not the CIDR", () => {
    const enforce = guidance.nextSteps.find((s) => s.id === "enforce-recommendation")!;
    expect(enforce.detail).toMatch(/176\.123\.4\.0\/22 is shared hosting/);
  });

  it("flattens to non-empty ranked prose lines", () => {
    const lines = responseGuidanceToLines(guidance);
    expect(lines.length).toBeGreaterThan(4);
  });
});

describe("buildIndicatorResponseGuidance — disposition affordance", () => {
  it("labels the record step with a recorded outcome when present", () => {
    const guidance = buildIndicatorResponseGuidance({
      verdict: makeRichVerdict(),
      enrichment: makeRichEnrichment(),
      indicatorType: "ip",
      indicatorValue: "176.123.5.126",
      analystOutcome: "false_positive",
    });
    const record = guidance.nextSteps.find((s) => s.id === "govern-record-outcome")!;
    expect(record.title).toBe("Disposition recorded: false positive");
  });
});

describe("buildIndicatorResponseGuidance — thin/benign indicator (conditional discipline)", () => {
  const guidance = buildIndicatorResponseGuidance({
    verdict: makeVerdict({ score: 0 }),
    enrichment: {
      indicatorType: "ip",
      indicatorValue: "203.0.113.10",
      sources: [],
      claims: [],
      filledClaimTypes: [],
      durationMs: 1,
    },
    indicatorType: "ip",
    indicatorValue: "203.0.113.10",
  });

  it("leaves severityReframe / floorHonesty / decisiveThread / temporal / disposition empty", () => {
    expect(guidance.severityReframe).toBeNull();
    expect(guidance.floorHonesty).toBeNull();
    expect(guidance.decisiveThread).toBeNull();
    expect(guidance.temporal).toBeNull();
    expect(guidance.disposition).toBeNull();
    expect(guidance.pivots).toEqual([]);
  });

  it("still offers a minimal allow + record path without throwing", () => {
    const ids = guidance.nextSteps.map((s) => s.id);
    expect(ids).toContain("enforce-recommendation");
    expect(ids).toContain("govern-record-outcome");
  });
});
