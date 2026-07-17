import { describe, expect, it } from "vitest";
import {
  oracleAnchoredCasesFrom,
  oracleAnchoredCases,
  evaluateOracleGroundTruth,
  loadOracleAnchoredSnapshot,
  type OracleAnchoredSnapshot,
} from "@/lib/calibration/oracle-anchored-corpus";
import { buildOracleAnchoredSnapshot } from "@/lib/calibration/build-oracle-anchored-snapshot";
import { isOracleSource } from "@/lib/outcome-ledger/ledger";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { CalibrationCase } from "@/lib/calibration/types";
import { makeEvidence, makeIndicator, makeSource, NOW } from "./fixtures";

const NOW_ISO = NOW.toISOString();

const vt = makeSource({ id: "src_vt", name: "VirusTotal", category: "vendor", reliability: 0.7 });
const abuseipdb = makeSource({
  id: "src_abuseipdb",
  name: "AbuseIPDB",
  category: "vendor",
  reliability: 0.78,
});

/** A ready-to-score calibration case (real evidence), tagged with an oracle
 *  direction constraint the way oracleAnchoredCasesFrom would. */
function anchoredCase(
  id: string,
  disposition: "confirmed_malicious" | "confirmed_benign",
  evidence: CalibrationCase["evidence"]
): CalibrationCase {
  const malicious = disposition === "confirmed_malicious";
  return {
    id,
    indicator: makeIndicator({ type: "ip", value: `198.51.100.${id.length}` }),
    evidence,
    sources: { [vt.id]: vt, [abuseipdb.id]: abuseipdb },
    scope: "external",
    expectedBucket: malicious ? "medium" : "low",
    hardConstraints: [malicious ? "must_not_low_external" : "must_low_external"],
    rationale: `oracle ${disposition}`,
  };
}

describe("oracleAnchoredCasesFrom", () => {
  it("maps oracle truth to direction constraints (binary → floor, not exact severity)", () => {
    const snapshot: OracleAnchoredSnapshot = {
      generatedAt: NOW_ISO,
      cases: [
        {
          id: "oracle_ip_a",
          indicator: makeIndicator({ type: "ip", value: "203.0.113.7" }),
          evidence: [],
          sources: {},
          oracleDisposition: "confirmed_malicious",
          revealingSources: ["src_abuse_ch"],
          capturedAt: NOW_ISO,
        },
        {
          id: "oracle_ip_b",
          indicator: makeIndicator({ type: "ip", value: "203.0.113.8" }),
          evidence: [],
          sources: {},
          oracleDisposition: "confirmed_benign",
          revealingSources: ["src_toplist"],
          capturedAt: NOW_ISO,
        },
      ],
    };
    const cases = oracleAnchoredCasesFrom(snapshot);
    expect(cases[0].hardConstraints).toEqual(["must_not_low_external"]);
    expect(cases[0].expectedBucket).toBe("medium");
    expect(cases[0].scope).toBe("external");
    expect(cases[1].hardConstraints).toEqual(["must_low_external"]);
    expect(cases[1].expectedBucket).toBe("low");
  });
});

describe("evaluateOracleGroundTruth", () => {
  it("scores real evidence and grades DIRECTION against oracle truth", () => {
    const cases: CalibrationCase[] = [
      // Confirmed-malicious, strong independent evidence (AbuseIPDB 100%) → flagged.
      anchoredCase("mal_strong", "confirmed_malicious", [
        makeEvidence({
          id: "e1",
          sourceId: "src_abuseipdb",
          claimType: "reputation_assertion",
          signal: "supporting",
          sourceConfidence: 1,
          claimValue: "AbuseIPDB: 100% abuse confidence · 200 reports (90d)",
        }),
      ]),
      // Confirmed-malicious, but only weak minority VT → the model MISSES it (low).
      anchoredCase("mal_weak", "confirmed_malicious", [
        makeEvidence({
          id: "e2",
          sourceId: "src_vt",
          claimType: "reputation_assertion",
          signal: "supporting",
          claimValue: "VirusTotal: 3 malicious · 0 suspicious · 88 harmless (91 engines)",
        }),
      ]),
      // Confirmed-benign, clean VT consensus → stays low (correct).
      anchoredCase("ben_clean", "confirmed_benign", [
        makeEvidence({
          id: "e3",
          sourceId: "src_vt",
          claimType: "reputation_assertion",
          signal: "contradicting",
          sourceConfidence: 0.95,
          claimValue: "VirusTotal: 0 malicious · 0 suspicious · 91 harmless (91 engines)",
        }),
      ]),
    ];

    const metrics = evaluateOracleGroundTruth(cases, NOW_ISO);
    expect(metrics.total).toBe(3);
    expect(metrics.malicious).toBe(2);
    expect(metrics.benign).toBe(1);
    // 1 of 2 malicious flagged; the weak one is a miss.
    expect(metrics.maliciousRecall).toBe(0.5);
    expect(metrics.benignSpecificity).toBe(1);
    const missIds = metrics.misses.map((m) => m.id);
    expect(missIds).toContain("mal_weak");
    expect(missIds).not.toContain("mal_strong");
    expect(missIds).not.toContain("ben_clean");
  });
});

describe("buildOracleAnchoredSnapshot", () => {
  function fakeEnrichment(value: string): EnrichmentResult {
    return {
      indicatorType: "ip",
      indicatorValue: value,
      durationMs: 1,
      filledClaimTypes: ["reputation_assertion"],
      claims: [
        // Non-oracle vendor (VirusTotal → src_vt) — kept.
        {
          externalId: `virustotal:ip:${value}:1`,
          indicatorType: "ip",
          indicatorValue: value,
          claimType: "reputation_assertion",
          claimSummary: "VirusTotal: 20 malicious · 1 suspicious · 70 harmless (91 engines)",
          signal: "supporting",
          sourceConfidence: 0.85,
          observedAt: NOW_ISO,
          assertedAt: NOW_ISO,
        },
        // Held-out oracle (abuse.ch → src_abuse_ch) — must be stripped.
        {
          externalId: `abusech:ip:${value}:1`,
          indicatorType: "ip",
          indicatorValue: value,
          claimType: "malware_association",
          claimSummary: "ThreatFox: botnet_cc · Cobalt Strike (confidence 75%)",
          signal: "supporting",
          sourceConfidence: 0.75,
          observedAt: NOW_ISO,
          assertedAt: NOW_ISO,
        },
      ],
      sources: [],
    };
  }

  it("captures independent evidence, strips the held-out oracle source, dedupes", async () => {
    const snapshot = await buildOracleAnchoredSnapshot({
      loadCandidates: async () => [
        { type: "ip", value: "45.9.148.2", disposition: "confirmed_malicious", revealingSources: ["src_abuse_ch"] },
        { type: "ip", value: "45.9.148.2", disposition: "confirmed_malicious", revealingSources: ["src_abuse_ch"] }, // dup
      ],
      enrich: async (_type, value) => fakeEnrichment(value),
      now: () => NOW,
    });

    expect(snapshot.cases).toHaveLength(1); // deduped
    const only = snapshot.cases[0];
    expect(only.oracleDisposition).toBe("confirmed_malicious");
    // Every retained evidence row is from a NON-oracle source (leakage guard).
    expect(only.evidence.length).toBeGreaterThan(0);
    expect(only.evidence.every((e) => !isOracleSource(e.sourceId))).toBe(true);
    expect(only.evidence.some((e) => e.sourceId === "src_abuse_ch")).toBe(false);
  });

  it("skips IOCs whose only evidence is the held-out oracle (nothing to score fairly)", async () => {
    const snapshot = await buildOracleAnchoredSnapshot({
      loadCandidates: async () => [
        { type: "ip", value: "1.2.3.4", disposition: "confirmed_malicious", revealingSources: ["src_abuse_ch"] },
      ],
      enrich: async (_type, value) => ({
        indicatorType: "ip",
        indicatorValue: value,
        durationMs: 1,
        filledClaimTypes: ["malware_association"],
        claims: [
          {
            externalId: `abusech:ip:${value}:1`,
            indicatorType: "ip",
            indicatorValue: value,
            claimType: "malware_association",
            claimSummary: "ThreatFox: botnet_cc",
            signal: "supporting",
            sourceConfidence: 0.75,
            observedAt: NOW_ISO,
            assertedAt: NOW_ISO,
          },
        ],
        sources: [],
      }),
      now: () => NOW,
    });
    expect(snapshot.cases).toHaveLength(0);
  });

  it("committed snapshot loads, honors the leakage guard, and evaluates", () => {
    // Robust to regeneration: asserts invariants, not specific values.
    const snapshot = loadOracleAnchoredSnapshot();
    for (const c of snapshot.cases) {
      // No held-out oracle source may appear in the scoring evidence.
      expect(c.evidence.every((e) => !isOracleSource(e.sourceId))).toBe(true);
      expect(c.evidence.length).toBeGreaterThan(0);
    }
    const metrics = evaluateOracleGroundTruth(oracleAnchoredCases());
    expect(metrics.directionAccuracy).toBeGreaterThanOrEqual(0);
    expect(metrics.directionAccuracy).toBeLessThanOrEqual(1);
    expect(metrics.total).toBe(snapshot.cases.length);
  });

  it("respects maxCases", async () => {
    const snapshot = await buildOracleAnchoredSnapshot({
      loadCandidates: async () =>
        [1, 2, 3, 4, 5].map((n) => ({
          type: "ip" as const,
          value: `45.9.148.${n}`,
          disposition: "confirmed_malicious" as const,
          revealingSources: ["src_abuse_ch"],
        })),
      enrich: async (_type, value) => fakeEnrichment(value),
      now: () => NOW,
      maxCases: 2,
    });
    expect(snapshot.cases).toHaveLength(2);
  });
});
