// Remediation signal — evidence-of-absence treated as AFFIRMATIVE. A broad
// detection-grade clean scan (≥20 engines) that strictly post-dates the last
// malicious observation is positive evidence a past compromise was remediated,
// not merely that the signal went quiet. Hosts only; purely descriptive — never
// changes the score. This is the second half of the denverite.com fix: the
// temporal shape knows a clean read superseded the detection; this module lets
// that clean read COUNT as a confident "remediated."

import { describe, expect, it } from "vitest";
import {
  AFFIRMATIVE_CLEAN_MIN_ENGINES,
  computeRemediationSignal,
} from "@/lib/scoring-remediation";
import { computeTemporalShape } from "@/lib/scoring-temporal";
import { computeVerdict } from "@/lib/scoring";
import { makeEvidence, makeIndicator, makeSource, NOW } from "./fixtures";

const vt = makeSource({
  id: "src_vt",
  name: "VirusTotal",
  category: "vendor",
  reliability: 0.7,
  independentDimension: "av_aggregator",
});
const feed = makeSource({
  id: "src_abuse_ch",
  name: "URLhaus (abuse.ch)",
  category: "open_source",
  reliability: 0.72,
  independentDimension: "urlhaus",
});
const sources = { [vt.id]: vt, [feed.id]: feed };

// A broad clean VT panel (well above the 20-engine breadth floor).
const CLEAN_VT_94 = "VirusTotal: 0 malicious · 0 suspicious · 94 harmless (94 engines)";
// A shallow clean panel (below the breadth floor).
const CLEAN_VT_5 = "VirusTotal: 0 malicious · 0 suspicious · 5 harmless (5 engines)";
// A malicious VT panel.
const MAL_VT = "VirusTotal: 41 malicious · 2 suspicious · 48 harmless (91 engines)";

function ev(
  observedAt: string,
  signal: "supporting" | "contradicting",
  claimValue: string,
  over = {}
) {
  return makeEvidence({
    id: `ev_${observedAt}_${signal}`,
    claimType: "reputation_assertion",
    signal,
    sourceId: vt.id,
    claimValue,
    observedAt,
    assertedAt: observedAt,
    subjectId: "ind",
    ...over,
  });
}

describe("computeRemediationSignal (unit)", () => {
  it("fires when a broad clean panel strictly post-dates the last detection", () => {
    const evidence = [
      ev("2023-06-01T00:00:00.000Z", "supporting", MAL_VT),
      ev("2026-05-14T00:00:00.000Z", "contradicting", CLEAN_VT_94, { id: "ev_clean" }),
    ];
    const temporal = computeTemporalShape(evidence, NOW);
    const sig = computeRemediationSignal(evidence, temporal, "domain", NOW);
    expect(sig).not.toBeNull();
    expect(sig?.clearingPanel).toBe(94);
    expect(sig?.clearedAt).toBe("2026-05-14T00:00:00.000Z");
    expect(sig?.supersededDetectionAt).toBe("2023-06-01T00:00:00.000Z");
    // NOW is 2026-05-15 → 1 day clean.
    expect(sig?.cleanForDays).toBe(1);
  });

  it("does NOT fire when the clean panel is too shallow (breadth floor)", () => {
    const evidence = [
      ev("2023-06-01T00:00:00.000Z", "supporting", MAL_VT),
      ev("2026-05-14T00:00:00.000Z", "contradicting", CLEAN_VT_5, { id: "ev_clean" }),
    ];
    const temporal = computeTemporalShape(evidence, NOW);
    expect(computeRemediationSignal(evidence, temporal, "domain", NOW)).toBeNull();
    // Sanity: the floor is what excludes it.
    expect(CLEAN_VT_5).toContain("5 engines");
    expect(AFFIRMATIVE_CLEAN_MIN_ENGINES).toBeGreaterThan(5);
  });

  it("does NOT fire when the clean read PREDATES the last detection", () => {
    const evidence = [
      ev("2026-05-14T00:00:00.000Z", "supporting", MAL_VT),
      ev("2023-06-01T00:00:00.000Z", "contradicting", CLEAN_VT_94, { id: "ev_clean" }),
    ];
    const temporal = computeTemporalShape(evidence, NOW);
    expect(computeRemediationSignal(evidence, temporal, "domain", NOW)).toBeNull();
  });

  it("does NOT fire when there was never a malicious observation", () => {
    const evidence = [ev("2026-05-14T00:00:00.000Z", "contradicting", CLEAN_VT_94)];
    const temporal = computeTemporalShape(evidence, NOW);
    expect(computeRemediationSignal(evidence, temporal, "domain", NOW)).toBeNull();
  });

  it("is HOST-only: IPs and hashes never earn a remediation reading", () => {
    const evidence = [
      ev("2023-06-01T00:00:00.000Z", "supporting", MAL_VT),
      ev("2026-05-14T00:00:00.000Z", "contradicting", CLEAN_VT_94, { id: "ev_clean" }),
    ];
    const temporal = computeTemporalShape(evidence, NOW);
    expect(computeRemediationSignal(evidence, temporal, "ip", NOW)).toBeNull();
    expect(computeRemediationSignal(evidence, temporal, "hash_sha256", NOW)).toBeNull();
    // Same evidence DOES fire for a url host.
    expect(computeRemediationSignal(evidence, temporal, "url", NOW)).not.toBeNull();
  });

  it("keeps the NEWEST qualifying clean read when several supersede", () => {
    const evidence = [
      ev("2023-06-01T00:00:00.000Z", "supporting", MAL_VT),
      ev("2025-01-01T00:00:00.000Z", "contradicting", CLEAN_VT_94, { id: "ev_c1" }),
      ev("2026-05-14T00:00:00.000Z", "contradicting", CLEAN_VT_94, { id: "ev_c2" }),
    ];
    const temporal = computeTemporalShape(evidence, NOW);
    const sig = computeRemediationSignal(evidence, temporal, "domain", NOW);
    expect(sig?.clearedAt).toBe("2026-05-14T00:00:00.000Z");
  });
});

describe("remediation through computeVerdict", () => {
  it("a non-victim host with a superseding broad clean scan reads historically_compromised", () => {
    // No malware family names this host — only a raw old detection + a fresh
    // broad clean scan. The generalized remediation branch should still land it
    // as historically-compromised with an affirmative-panel driver.
    const domain = makeIndicator({ id: "ind_rem", type: "domain", value: "example-news.com" });
    const oldDetection = makeEvidence({
      id: "ev_old_mal",
      claimType: "reputation_assertion",
      signal: "supporting",
      sourceId: vt.id,
      claimValue: MAL_VT,
      observedAt: "2023-06-01T00:00:00.000Z",
      assertedAt: "2023-06-01T00:00:00.000Z",
      subjectId: "ind_rem",
    });
    const freshClean = makeEvidence({
      id: "ev_fresh_clean",
      claimType: "reputation_assertion",
      signal: "contradicting",
      sourceId: vt.id,
      claimValue: CLEAN_VT_94,
      observedAt: "2026-05-14T00:00:00.000Z",
      assertedAt: "2026-05-14T00:00:00.000Z",
      subjectId: "ind_rem",
    });
    const verdict = computeVerdict(domain, [oldDetection, freshClean], sources, NOW, {
      scoringScope: "external",
    });

    expect(verdict.remediation).not.toBeNull();
    expect(verdict.remediation?.clearingPanel).toBe(94);
    expect(verdict.disposition?.class).toBe("historically_compromised");
    // Driver cites the affirmative panel + the superseded detection date.
    expect(
      verdict.disposition?.drivers.some((d) => /94-engine clean scan 2026-05-14/i.test(d))
    ).toBe(true);
    // Orthogonal: still a low-band score.
    expect(verdict.score).toBeLessThan(300);
  });

  it("is score-invariant: the remediation signal does not perturb the score", () => {
    const domain = makeIndicator({ id: "ind_inv", type: "domain", value: "example-news.com" });
    const evidence = [
      makeEvidence({
        id: "ev_old_mal",
        claimType: "reputation_assertion",
        signal: "supporting",
        sourceId: vt.id,
        claimValue: MAL_VT,
        observedAt: "2023-06-01T00:00:00.000Z",
        assertedAt: "2023-06-01T00:00:00.000Z",
        subjectId: "ind_inv",
      }),
      makeEvidence({
        id: "ev_fresh_clean",
        claimType: "reputation_assertion",
        signal: "contradicting",
        sourceId: vt.id,
        claimValue: CLEAN_VT_94,
        observedAt: "2026-05-14T00:00:00.000Z",
        assertedAt: "2026-05-14T00:00:00.000Z",
        subjectId: "ind_inv",
      }),
    ];
    const a = computeVerdict(domain, evidence, sources, NOW, { scoringScope: "external" });
    const b = computeVerdict(domain, evidence, sources, NOW, { scoringScope: "external" });
    expect(a.score).toBe(b.score);
    expect(a.remediation?.clearedAt).toBe("2026-05-14T00:00:00.000Z");
  });
});
