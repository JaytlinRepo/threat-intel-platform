import { describe, it, expect } from "vitest";
import {
  parseVtDetectionFromClaim,
  meaningfulHashDetection,
  hashReputationWeightMultiplier,
} from "@/lib/scoring-hash";
import { computeCompleteness, computeVerdict, bucketFromScore } from "@/lib/scoring";
import { makeEvidence, makeIndicator, makeSource, NOW } from "./fixtures";

const vtSource = makeSource({
  id: "src_vt",
  name: "VirusTotal",
  category: "vendor",
  reliability: 0.7,
  independentDimension: "av_aggregator",
});

describe("parseVtDetectionFromClaim", () => {
  it("parses engine breakdown summaries", () => {
    expect(
      parseVtDetectionFromClaim(
        "VirusTotal: 45 malicious · 0 suspicious · 18 harmless (63 engines)"
      )
    ).toEqual({ malicious: 45, suspicious: 0, total: 63 });
  });

  it("parses slash-format summaries", () => {
    expect(parseVtDetectionFromClaim("VirusTotal: 47/72 malicious · 4 suspicious")).toEqual({
      malicious: 47,
      suspicious: 0,
      total: 72,
    });
  });
});

describe("hash external scoring", () => {
  it("treats reputation + detonation as the external completeness schema for hashes", () => {
    const indicator = makeIndicator({
      type: "hash_sha256",
      value: "8cbd47119356081e70fc023d3ac78af560651e7932636adeca7bec96b09e0e95",
    });
    const evidence = [
      makeEvidence({
        subjectId: indicator.id,
        sourceId: "src_vt",
        claimType: "reputation_assertion",
        claimValue: "VirusTotal: 45 malicious · 0 suspicious · 18 harmless (63 engines)",
        sourceConfidence: 0.95,
        signal: "supporting",
      }),
    ];
    // Reputation is present but sandbox_detonation is not — 1 of 2 expected → 0.5.
    // A hash the engine hasn't seen detonated is no longer treated as complete.
    expect(computeCompleteness(indicator, evidence, "external")).toBe(0.5);
  });

  it("floors a strong lone VirusTotal hash consensus to HIGH (one independent dimension, parity)", () => {
    const indicator = makeIndicator({
      type: "hash_sha256",
      value: "8cbd47119356081e70fc023d3ac78af560651e7932636adeca7bec96b09e0e95",
    });
    const evidence = [
      makeEvidence({
        subjectId: indicator.id,
        sourceId: "src_vt",
        claimType: "reputation_assertion",
        claimValue: "VirusTotal: 45 malicious · 0 suspicious · 18 harmless (63 engines)",
        sourceConfidence: 0.95,
        signal: "supporting",
      }),
    ];
    const verdict = computeVerdict(
      indicator,
      evidence,
      { src_vt: vtSource },
      NOW,
      { scoringScope: "external" }
    );
    // Single malicious dimension (AV consensus, no detonation) → HIGH, not critical.
    // Reaching critical now requires a SECOND independent dimension to corroborate.
    expect(verdict.score).toBeGreaterThanOrEqual(500);
    expect(verdict.score).toBeLessThan(800);
    expect(bucketFromScore(verdict.score)).toBe("high");
    expect(verdict.assembly.maliciousEvidenceFloor).not.toBeNull();
    expect(verdict.assembly.maliciousFloorCorroborators).toBe(1);
  });

  it("does not apply the malicious-evidence floor to IPs with lone VirusTotal reputation", () => {
    const indicator = makeIndicator({ type: "ip" });
    const evidence = [
      makeEvidence({
        subjectId: indicator.id,
        sourceId: "src_vt",
        claimType: "reputation_assertion",
        claimValue: "VirusTotal: 45 malicious · 0 suspicious · 18 harmless (63 engines)",
        sourceConfidence: 0.95,
        signal: "supporting",
      }),
    ];
    const verdict = computeVerdict(
      indicator,
      evidence,
      { src_vt: vtSource },
      NOW,
      { scoringScope: "external" }
    );
    expect(verdict.assembly.maliciousEvidenceFloor).toBeNull();
    expect(verdict.score).toBeLessThan(700);
  });

  it("doubles supporting hash reputation weight in external scope only", () => {
    const ev = makeEvidence({
      claimType: "reputation_assertion",
      signal: "supporting",
    });
    expect(hashReputationWeightMultiplier("hash_sha256", ev, "external")).toBe(2);
    expect(hashReputationWeightMultiplier("hash_sha256", ev, "full")).toBe(1);
    expect(hashReputationWeightMultiplier("ip", ev, "external")).toBe(1);
  });

  it("meaningfulHashDetection ignores weak engine counts", () => {
    const ev = makeEvidence({
      claimType: "reputation_assertion",
      claimValue: "VirusTotal: 1 malicious · 0 suspicious · 62 harmless (63 engines)",
      signal: "supporting",
    });
    // 1 engine / 63 is below the ≥3-engine AND ≥8% bar — not a corroborating dimension.
    expect(meaningfulHashDetection(ev)).toBe(false);
  });

  // A CIRCL/NSRL known-good hit emits a `contradicting` reputation row so a
  // recognized-benign file scores down and skips the hash-critical floor. But
  // known-good software gets weaponized and signed malware exists — so a hash
  // that ALSO carries a real multi-engine VT detection must NOT collapse to the
  // benign floor. VT sits at reliability 0.7 (below the 0.75 reputation bar), so
  // the guard here is that a MEANINGFUL hash detection is authoritative-malicious.
  it("does not collapse a real malware hash to benign when a CIRCL known-good row co-occurs", () => {
    const indicator = makeIndicator({
      type: "hash_sha256",
      value: "8cbd47119356081e70fc023d3ac78af560651e7932636adeca7bec96b09e0e95",
    });
    const circlSource = makeSource({
      id: "src_circl_hashlookup",
      name: "CIRCL hashlookup",
      category: "open_source",
      reliability: 0.9,
      independentDimension: "known_good_hashset",
    });
    const evidence = [
      makeEvidence({
        id: "ev_vt",
        subjectId: indicator.id,
        sourceId: "src_vt",
        claimType: "reputation_assertion",
        claimValue: "VirusTotal: 20 malicious · 0 suspicious · 50 harmless (70 engines)",
        sourceConfidence: 0.95,
        signal: "supporting",
      }),
      makeEvidence({
        id: "ev_circl",
        subjectId: indicator.id,
        sourceId: "src_circl_hashlookup",
        claimType: "reputation_assertion",
        claimValue: "CIRCL hashlookup: known-good software reference (NSRL) · trust 90",
        sourceConfidence: 0.9,
        signal: "contradicting",
        // Enrichment stamps an "enriched" chain entry — that is what makes this a
        // vendor benign signal (src_circl_hashlookup is category open_source).
        chainOfCustody: [{ at: "2026-05-01T00:00:00.000Z", by: "src_circl_hashlookup", action: "enriched" }],
      }),
    ];
    const verdict = computeVerdict(
      indicator,
      evidence,
      { src_vt: vtSource, src_circl_hashlookup: circlSource },
      NOW,
      { scoringScope: "external" }
    );
    // The benign-consensus (noise-domination) ceiling must NOT fire. The known-good
    // contradiction CAPS the malicious-evidence floor one band down (it doesn't erase
    // the meaningful 20/70 detection), so this holds at MEDIUM — elevated above the
    // benign floor (~5) but below the uncontested lone-VT HIGH.
    expect(verdict.assembly.benignConsensusCeiling).toBeNull();
    expect(bucketFromScore(verdict.score)).toBe("medium");
    expect(verdict.assembly.maliciousEvidenceFloor).not.toBeNull();
    expect(verdict.assembly.maliciousFloorCorroborators).toBe(1);
  });
});
