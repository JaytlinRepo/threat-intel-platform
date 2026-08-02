// Composer for the "what does this mean / what do I do" analyst layer. Verifies
// it surfaces captured-but-dropped signal as labeled, score-neutral context on a
// 176.123.5.126-shaped case (IP reputation floor fired; AbuseIPDB failed/blocked
// multi-country reporters; OTX Cleo/LexiCom attribution; VT passive DNS + ASN/CIDR)
// AND that a thin/benign indicator yields empty/null fields (conditional discipline).

import { describe, expect, it } from "vitest";
import {
  assertReframeThreadCoherence,
  buildIndicatorResponseGuidance,
  responseGuidanceToLines,
  RESPONSE_GUIDANCE_VERSION,
} from "@/lib/lookup/indicator-response-guidance";
import type { DecisiveThread, SeverityReframe } from "@/lib/lookup/indicator-response-guidance";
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

  it("states the band basis as policy: which dimensions agreed, the floor they set, and its limitation", () => {
    expect(guidance.bandBasis).not.toBeNull();
    expect(guidance.bandBasis!.floor).toBe("ip_reputation_high");
    expect(guidance.bandBasis!.bucketLabel).toBe("High");
    // Reads as stated intent, not confession — names the agreeing dimensions and
    // the floor they set, with NO "overridden / not composed / bypassed" language.
    expect(guidance.bandBasis!.line).toMatch(/independent reputation dimensions agree/);
    expect(guidance.bandBasis!.line).toMatch(/sets a High floor/);
    expect(guidance.bandBasis!.line).not.toMatch(/not composed|pinned by rule|override/i);
    // The limitation is the whole value: agreement about noise is still not impact.
    expect(guidance.bandBasis!.line).toMatch(/reputation and noise, not targeting or impact/);
    expect(guidance.bandBasis!.line).toMatch(/reaching Critical requires evidence of impact/);
  });

  it("surfaces OTX Cleo/LexiCom as a score-neutral decisive thread and NAMES them in the prompt", () => {
    expect(guidance.decisiveThread).not.toBeNull();
    expect(guidance.decisiveThread!.attribution).toEqual(
      expect.arrayContaining(["Cleo", "LexiCom", "ATT&CK T1190"])
    );
    expect(guidance.decisiveThread!.line).toMatch(/OTX community pulses/);
    expect(guidance.decisiveThread!.line).toMatch(/contributed nothing to the score/);
    // The prompt must name the actual software, not just list generic technique IDs.
    expect(guidance.decisiveThread!.line).toMatch(/Cleo/);
    expect(guidance.decisiveThread!.line).toMatch(/LexiCom/);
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

describe("buildIndicatorResponseGuidance — OTX names sourced from freeform tags", () => {
  // Faithful to the real 176.123.5.126 record: the OTX reputation claim does NOT
  // stamp hints.malwareFamilies and has no `malware:` summary segment — the named
  // campaign arrives as LOWERCASE freeform pulse tags (cleo, lexicom) mixed with
  // generic category descriptors (file transfer software, vulnerability).
  function taggedEnrichment(): EnrichmentResult {
    const claims: NormalizedClaim[] = [
      makeClaim({
        externalId: "abuse_1",
        claimType: "reputation_assertion",
        claimSummary: "AbuseIPDB: 100% abuse confidence",
        hints: { abuseipdb: abuseCtx },
      }),
      makeClaim({
        externalId: "otx_tagged",
        claimType: "ttp_observation",
        claimSummary: "OTX: 3 community pulses · ATT&CK: T1190",
        signal: "neutral",
        sourceConfidence: 0.3,
        hints: {
          tags: ["cleo", "lexicom", "file transfer software", "vulnerability"],
        },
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

  const guidance = buildIndicatorResponseGuidance({
    verdict: makeRichVerdict(),
    enrichment: taggedEnrichment(),
    indicatorType: "ip",
    indicatorValue: "176.123.5.126",
    analystOutcome: null,
  });

  it("keeps descriptors as context chips but names only software/campaign in the prompt", () => {
    expect(guidance.decisiveThread).not.toBeNull();
    const attribution = guidance.decisiveThread!.attribution;
    // Full chip list keeps descriptors + the ATT&CK ID as context.
    expect(attribution).toEqual(
      expect.arrayContaining([
        "cleo",
        "lexicom",
        "file transfer software",
        "vulnerability",
        "ATT&CK T1190",
      ])
    );
    // The PROSE prompt names the candidate software, sourced from lowercase tags…
    expect(guidance.decisiveThread!.line).toMatch(/cleo/);
    expect(guidance.decisiveThread!.line).toMatch(/lexicom/);
    // …but excludes generic category descriptors that would dilute "do you run X?".
    expect(guidance.decisiveThread!.line).not.toMatch(/file transfer software/);
    expect(guidance.decisiveThread!.line).not.toMatch(/vulnerability/);
  });
});

describe("buildIndicatorResponseGuidance — brute-force honeypot pulse suppresses the thread", () => {
  // Faithful to the live 45.148.10.141 record: a generic SSH-brute-force honeypot pulse
  // whose only tags are a vendor detection label (#LowFi:BRUTE:Win32/Iminent), an
  // activity phrase (SSH Brute-Force), defensive sensors (honeypot, cowrie, opencanary)
  // and a bare protocol (ssh). NONE is software an analyst "runs" in the sense the
  // prompt means — so no genuine named anchor survives and the decisive thread must
  // abstain rather than dress sensor names as targeted exploitation. Reading it beside
  // severityReframe ("opportunistic scanning, not targeted at you") is the whole point:
  // individually defensible fields that would contradict each other in one payload.
  function honeypotEnrichment(): EnrichmentResult {
    const claims: NormalizedClaim[] = [
      makeClaim({
        externalId: "abuse_1",
        claimType: "reputation_assertion",
        claimSummary: "AbuseIPDB: 100% abuse confidence",
        hints: { abuseipdb: abuseCtx },
      }),
      makeClaim({
        externalId: "otx_honeypot",
        claimType: "ttp_observation",
        claimSummary: "OTX: malware: #LowFi:BRUTE:Win32/Iminent · ATT&CK: T1110",
        signal: "neutral",
        sourceConfidence: 0.3,
        hints: {
          tags: ["#LowFi:BRUTE:Win32/Iminent", "SSH Brute-Force", "honeypot", "ssh", "cowrie", "opencanary"],
        },
      }),
    ];
    return {
      indicatorType: "ip",
      indicatorValue: "45.148.10.141",
      sources: [],
      claims,
      filledClaimTypes: [],
      durationMs: 1,
    };
  }

  const guidance = buildIndicatorResponseGuidance({
    verdict: makeRichVerdict(),
    enrichment: honeypotEnrichment(),
    indicatorType: "ip",
    indicatorValue: "45.148.10.141",
    analystOutcome: null,
  });

  it("asserts untargeted scanning in the reframe", () => {
    expect(guidance.severityReframe).not.toBeNull();
    expect(guidance.severityReframe!.assertsUntargeted).toBe(true);
    expect(guidance.severityReframe!.line).toMatch(/not targeted at you/);
  });

  it("suppresses the decisive thread — no genuine campaign anchor survives", () => {
    // Empty means empty: sensor names / protocols / detection labels are not a thread.
    expect(guidance.decisiveThread).toBeNull();
  });

  it("does not emit a self-contradicting payload (composed without throwing)", () => {
    // The composer's coherence invariant would throw if a targeted thread rode along the
    // untargeted reframe; getting here proves both axes agree.
    expect(guidance.severityReframe!.assertsUntargeted).toBe(true);
    expect(guidance.decisiveThread).toBeNull();
  });
});

describe("assertReframeThreadCoherence (coherence invariant)", () => {
  const untargetedReframe: SeverityReframe = {
    actor: "malicious",
    operationalSeverity: ["activity is opportunistic scanning / brute-force, not targeted at you"],
    targetingBreadth: "1379 reporters across 7 countries — reported broadly, not just by you",
    assertsUntargeted: true,
    line: "Malicious actor, low operational severity to you: … not targeted at you.",
  };

  it("throws when an untargeted reframe rides with a thread that has no genuine anchor", () => {
    const unanchoredThread: DecisiveThread = {
      attribution: ["honeypot", "ssh", "cowrie"],
      named: [],
      line: "… treat this as potential targeted exploitation …",
    };
    expect(() => assertReframeThreadCoherence(untargetedReframe, unanchoredThread)).toThrow(
      /coherence violation/i
    );
  });

  it("does NOT throw on the coherent Cleo shape: untargeted reframe + a genuinely anchored thread", () => {
    const anchoredThread: DecisiveThread = {
      attribution: ["cleo", "lexicom", "file transfer software"],
      named: ["cleo", "lexicom"],
      line: "… if any of these — cleo, lexicom — matches your stack …",
    };
    // The conditional "IF you run Cleo" exception coexists with the default untargeted read.
    expect(() => assertReframeThreadCoherence(untargetedReframe, anchoredThread)).not.toThrow();
  });

  it("does NOT throw when the reframe makes no untargeted claim", () => {
    const neutralReframe: SeverityReframe = { ...untargetedReframe, assertsUntargeted: false };
    const unanchoredThread: DecisiveThread = { attribution: ["x"], named: [], line: "…" };
    expect(() => assertReframeThreadCoherence(neutralReframe, unanchoredThread)).not.toThrow();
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

  it("leaves severityReframe / bandBasis / decisiveThread / temporal / disposition empty", () => {
    expect(guidance.severityReframe).toBeNull();
    expect(guidance.bandBasis).toBeNull();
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
