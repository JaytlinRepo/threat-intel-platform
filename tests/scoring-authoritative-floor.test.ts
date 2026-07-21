// Authoritative-verdict floor: a hard, CORROBORATED malicious determination
// (near-certain curated malware/C2 attribution, Google Safe Browsing, OpenPhish
// — plus ≥2 independent malicious stances) floors the verdict to its band even
// when the consensus math stopped short. Benign signals (benign-consensus, mass
// scanner, reserved/test host, a contradicting source), a lone stance, and a
// low-confidence attribution must all prevent the floor. See lib/scoring.ts.
import { describe, it, expect } from "vitest";
import { computeVerdict, bucketFromScore, SCORE_FLOOR_HIGH, SCORE_FLOOR_MEDIUM } from "@/lib/scoring";
import { makeEvidence, makeIndicator, makeSource, NOW } from "./fixtures";
import type { Evidence, Source } from "@/lib/types";

const domain = (value = "evilhost.io") => makeIndicator({ type: "domain", value });

// A weak second supporting stance — enough to satisfy the ≥2-stance corroboration
// gate without, on its own, lifting the score to the floored band.
function weakVtSupport(): Evidence {
  return makeEvidence({
    id: "e_vt",
    sourceId: "src_vt",
    claimType: "reputation_assertion",
    signal: "supporting",
    sourceConfidence: 0.55,
    claimValue: "VirusTotal: 9 malicious · 1 suspicious · 52 harmless",
  });
}
const vtSource = makeSource({ id: "src_vt", reliability: 0.7, independentDimension: "dim_vt" });

function verdict(ind: ReturnType<typeof makeIndicator>, evidence: Evidence[], sources: Record<string, Source>) {
  return computeVerdict(ind, evidence, sources, NOW);
}

describe("authoritative-verdict floor", () => {
  it("floors a corroborated curated malware/C2 attribution to high", () => {
    const ev = [
      makeEvidence({
        id: "e_tf",
        sourceId: "src_abuse_ch",
        claimType: "malware_association",
        signal: "supporting",
        sourceConfidence: 1,
        claimValue: "ThreatFox: botnet_cc · Lumma Stealer (confidence 100%)",
      }),
      weakVtSupport(),
    ];
    const sources = { src_abuse_ch: makeSource({ id: "src_abuse_ch", reliability: 0.72, independentDimension: "dim_tf" }), src_vt: vtSource };
    const v = verdict(domain(), ev, sources);
    expect(v.score).toBeGreaterThanOrEqual(SCORE_FLOOR_HIGH);
    expect(bucketFromScore(v.score)).toBe("high");
    expect(v.assembly.authoritativeVerdictFloor).not.toBeNull();
  });

  it("floors a corroborated Google Safe Browsing malware verdict to high", () => {
    const ev = [
      makeEvidence({
        id: "e_gsb",
        sourceId: "src_google_safe_browsing",
        claimType: "reputation_assertion",
        signal: "supporting",
        sourceConfidence: 0.95,
        claimValue: "Google Safe Browsing flags this as malware",
      }),
      weakVtSupport(),
    ];
    const sources = { src_google_safe_browsing: makeSource({ id: "src_google_safe_browsing", reliability: 0.85, independentDimension: "dim_gsb" }), src_vt: vtSource };
    expect(bucketFromScore(verdict(domain(), ev, sources).score)).toBe("high");
  });

  it("floors a corroborated OpenPhish phishing verdict to medium (not high)", () => {
    const ev = [
      makeEvidence({
        id: "e_op",
        sourceId: "src_openphish",
        claimType: "reputation_assertion",
        signal: "supporting",
        sourceConfidence: 0.85,
        claimValue: "Listed on OpenPhish as an active phishing site",
      }),
      weakVtSupport(),
    ];
    const sources = { src_openphish: makeSource({ id: "src_openphish", reliability: 0.8, independentDimension: "dim_op" }), src_vt: vtSource };
    const v = verdict(domain(), ev, sources);
    expect(v.score).toBeGreaterThanOrEqual(SCORE_FLOOR_MEDIUM);
    expect(v.score).toBeLessThan(SCORE_FLOOR_HIGH);
    expect(bucketFromScore(v.score)).toBe("medium");
  });

  it("does NOT floor a lone authoritative verdict (corroboration required)", () => {
    const ev = [
      makeEvidence({
        id: "e_gsb",
        sourceId: "src_google_safe_browsing",
        claimType: "reputation_assertion",
        signal: "supporting",
        sourceConfidence: 0.95,
        claimValue: "Google Safe Browsing flags this as malware",
      }),
    ];
    const sources = { src_google_safe_browsing: makeSource({ id: "src_google_safe_browsing", reliability: 0.85 }) };
    const v = verdict(domain(), ev, sources);
    expect(v.assembly.authoritativeVerdictFloor).toBeNull();
  });

  it("does NOT floor a reserved/test host even when corroborated", () => {
    const ev = [
      makeEvidence({
        id: "e_gsb",
        sourceId: "src_google_safe_browsing",
        claimType: "reputation_assertion",
        signal: "supporting",
        sourceConfidence: 0.95,
        claimValue: "Google Safe Browsing flags this as malware",
      }),
      weakVtSupport(),
    ];
    const sources = { src_google_safe_browsing: makeSource({ id: "src_google_safe_browsing", reliability: 0.85, independentDimension: "dim_gsb" }), src_vt: vtSource };
    const v = verdict(domain("malware.testing.google.test"), ev, sources);
    expect(v.score).toBeLessThan(SCORE_FLOOR_HIGH);
    expect(v.assembly.authoritativeVerdictFloor).toBeNull();
  });

  it("does NOT floor when another source contradicts the malicious call", () => {
    const ev = [
      makeEvidence({
        id: "e_tf",
        sourceId: "src_abuse_ch",
        claimType: "malware_association",
        signal: "supporting",
        sourceConfidence: 1,
        claimValue: "ThreatFox: botnet_cc · Lumma Stealer",
      }),
      weakVtSupport(),
      makeEvidence({
        id: "e_clean",
        sourceId: "src_gn",
        claimType: "reputation_assertion",
        signal: "contradicting",
        sourceConfidence: 1,
        claimValue: "GreyNoise: benign scanner",
      }),
    ];
    const sources = {
      src_abuse_ch: makeSource({ id: "src_abuse_ch", reliability: 0.72, independentDimension: "dim_tf" }),
      src_vt: vtSource,
      src_gn: makeSource({ id: "src_gn", reliability: 0.9, independentDimension: "dim_gn" }),
    };
    expect(verdict(domain(), ev, sources).assembly.authoritativeVerdictFloor).toBeNull();
  });

  it("does NOT floor a low-confidence curated attribution even when corroborated", () => {
    const ev = [
      makeEvidence({
        id: "e_tf",
        sourceId: "src_abuse_ch",
        claimType: "malware_association",
        signal: "supporting",
        sourceConfidence: 0.6, // below AUTHORITATIVE_ATTRIBUTION_CONFIDENCE (0.9)
        claimValue: "ThreatFox: possible association (confidence 60%)",
      }),
      weakVtSupport(),
    ];
    const sources = {
      src_abuse_ch: makeSource({
        id: "src_abuse_ch",
        reliability: 0.72,
        independentDimension: "dim_tf",
      }),
      src_vt: vtSource,
    };
    expect(verdict(domain(), ev, sources).assembly.authoritativeVerdictFloor).toBeNull();
  });

  it("does NOT floor a confirmed mass scanner — ceiling stays the bound even when corroboration would otherwise floor high", () => {
    const ev = [
      makeEvidence({
        id: "e_gsb",
        sourceId: "src_google_safe_browsing",
        claimType: "reputation_assertion",
        signal: "supporting",
        sourceConfidence: 0.95,
        claimValue: "Google Safe Browsing flags this as malware",
      }),
      weakVtSupport(),
    ];
    const sources = {
      src_google_safe_browsing: makeSource({
        id: "src_google_safe_browsing",
        reliability: 0.85,
        independentDimension: "dim_gsb",
      }),
      src_vt: vtSource,
    };
    const massScanner = makeIndicator({ type: "domain", value: "evilhost.io", isMassScanner: true });
    const withFloorCandidate = verdict(massScanner, ev, sources);
    expect(withFloorCandidate.assembly.authoritativeVerdictFloor).toBeNull();
    expect(withFloorCandidate.score).toBeLessThanOrEqual(350);

    // Adding more malicious corroboration must not jump above the ceiling then
    // drop — the old gate used “ceiling bound?” which skipped the floor when
    // raw was low and applied it when raw was high (non-monotonic).
    const stronger = [
      ...ev,
      makeEvidence({
        id: "e_malware",
        sourceId: "src_abuse_ch",
        claimType: "malware_association",
        signal: "supporting",
        sourceConfidence: 1,
        claimValue: "ThreatFox: botnet_cc · Lumma Stealer (confidence 100%)",
      }),
    ];
    const sourcesStronger = {
      ...sources,
      src_abuse_ch: makeSource({
        id: "src_abuse_ch",
        reliability: 0.72,
        independentDimension: "dim_tf",
      }),
    };
    const withMoreEvidence = verdict(massScanner, stronger, sourcesStronger);
    expect(withMoreEvidence.score).toBeLessThanOrEqual(350);
    expect(withMoreEvidence.score).toBeGreaterThanOrEqual(withFloorCandidate.score);
  });
});
