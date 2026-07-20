import { describe, it, expect } from "vitest";
import {
  parseVtDetectionFromClaim,
  hashVendorConsensusBonus,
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
  it("treats vendor reputation as the external completeness baseline for hashes", () => {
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
    expect(computeCompleteness(indicator, evidence, "external")).toBe(1);
  });

  it("scores strong lone VirusTotal hash consensus as critical", () => {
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
    expect(verdict.score).toBeGreaterThanOrEqual(800);
    expect(bucketFromScore(verdict.score)).toBe("critical");
    expect(verdict.assembly.hashVendorConsensusBonus).toBeGreaterThan(400);
    expect(verdict.flaggedLowConfidence).toBe(false);
  });

  it("does not apply hash consensus bonus to IPs with lone VirusTotal reputation", () => {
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
    expect(verdict.assembly.hashVendorConsensusBonus).toBe(0);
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

  it("hashVendorConsensusBonus ignores weak engine counts", () => {
    const ev = makeEvidence({
      claimType: "reputation_assertion",
      claimValue: "VirusTotal: 1 malicious · 0 suspicious · 62 harmless (63 engines)",
      signal: "supporting",
    });
    expect(hashVendorConsensusBonus("hash_sha256", [ev], "external")).toBe(0);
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
    // row deliberately skips the hash-critical floor (so this is NOT force-critical),
    // but the real VT detection keeps the score elevated at medium rather than
    // collapsing to the benign floor (~5).
    expect(verdict.assembly.benignConsensusCeiling).toBeNull();
    expect(verdict.score).toBeGreaterThan(200);
  });
});
