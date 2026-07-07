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
    expect(verdict.assembly.hashVendorConsensusBonus).toBeGreaterThan(200);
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
});
