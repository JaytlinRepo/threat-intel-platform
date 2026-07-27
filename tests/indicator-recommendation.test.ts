import { describe, expect, it } from "vitest";
import {
  buildChallengeCaseNote,
  computeIndicatorRecommendation,
} from "@/lib/indicator-recommendation";
import { computeVerdict, SCORE_FLOOR_CRITICAL, SCORE_FLOOR_HIGH } from "@/lib/scoring";
import { makeEvidence, makeIndicator, makeSource, NOW } from "./fixtures";

describe("computeIndicatorRecommendation", () => {
  it("recommends block for high-score c2 indicators with supporting evidence", () => {
    const source = makeSource({ reliability: 0.9 });
    const indicator = makeIndicator({
      type: "domain",
      value: "evil.example",
      activityClass: "c2",
      internalObservation: true,
    });
    const evidence = [
      makeEvidence({
        claimType: "sandbox_detonation",
        signal: "supporting",
        sourceId: source.id,
      }),
      makeEvidence({
        id: "ev_b",
        claimType: "reputation_assertion",
        signal: "supporting",
        sourceId: source.id,
      }),
    ];
    const verdict = computeVerdict(indicator, evidence, { [source.id]: source }, NOW, {
      scoringScope: "full",
    });
    expect(verdict.score).toBeGreaterThanOrEqual(SCORE_FLOOR_HIGH);

    const rec = computeIndicatorRecommendation(indicator, verdict, evidence, {
      [source.id]: source,
    });
    expect(rec.action).toBe("block");
    expect(rec.actionLabel).toBe("Block this domain");
    expect(rec.confidencePct).toBeGreaterThan(0);
    expect(rec.reasons.length).toBeGreaterThan(0);
  });

  it("downgrades block to monitor for a Tor exit (shared-infra collateral), but a non-Tor twin still blocks", () => {
    const sources = {
      src_vt: makeSource({ id: "src_vt", reliability: 0.9, independentDimension: "dim_vt" }),
      src_abuse: makeSource({ id: "src_abuse", reliability: 0.9, independentDimension: "dim_abuse" }),
      src_gn: makeSource({ id: "src_gn", reliability: 0.85, independentDimension: "dim_gn" }),
    };
    const indicator = makeIndicator({ type: "ip", value: "185.220.101.42", activityClass: "c2" });
    // Strong external reputation across independent dimensions. NO tenant observation,
    // so the collateral guard is allowed to fire (a Tor exit seen inside your own
    // telemetry stays blockable via tenantThreat). The Tor-exit score ceiling usually
    // holds the exit below HIGH; the recommendation still surfaces the collateral
    // reason and never hard-blocks shared exit infra below CRITICAL.
    const baseEvidence = [
      makeEvidence({ id: "e_vt", sourceId: "src_vt", claimType: "reputation_assertion", signal: "supporting", sourceConfidence: 0.95, claimValue: "VirusTotal: 14 malicious · 3 suspicious · 46 harmless (91 engines)" }),
      makeEvidence({ id: "e_abuse", sourceId: "src_abuse", claimType: "reputation_assertion", signal: "supporting", sourceConfidence: 1, claimValue: "AbuseIPDB: 100% abuse confidence" }),
      makeEvidence({ id: "e_gn", sourceId: "src_gn", claimType: "greynoise_classification", signal: "supporting", sourceConfidence: 0.85, claimValue: "GreyNoise: malicious" }),
    ];
    const torMarker = makeEvidence({
      id: "e_net",
      sourceId: "src_abuse",
      claimType: "network_telemetry",
      signal: "neutral",
      claimValue: "AbuseIPDB network: Network for Tor exit traffic · PTR for-privacy.net",
    });

    const torEvidence = [...baseEvidence, torMarker];
    const torVerdict = computeVerdict(indicator, torEvidence, sources, NOW, { scoringScope: "external" });
    expect(torVerdict.score).toBeLessThan(SCORE_FLOOR_CRITICAL);
    const torRec = computeIndicatorRecommendation(indicator, torVerdict, torEvidence, sources);
    expect(torRec.action).toBe("monitor");
    expect(torRec.reasons.some((r) => r.id === "tor-exit-collateral")).toBe(true);

    // Same evidence WITHOUT the Tor marker → the guard must not fire.
    const twinVerdict = computeVerdict(indicator, baseEvidence, sources, NOW, { scoringScope: "external" });
    expect(twinVerdict.score).toBeGreaterThanOrEqual(SCORE_FLOOR_HIGH);
    const twinRec = computeIndicatorRecommendation(indicator, twinVerdict, baseEvidence, sources);
    expect(twinRec.action).toBe("block");
  });

  it("recommends allow for mass scanners with vendor benign and no tenant sightings", () => {
    const source = makeSource({ id: "src_greynoise", category: "vendor" });
    const indicator = makeIndicator({
      isMassScanner: true,
      internalObservation: false,
      activityClass: "scanning",
    });
    const evidence = [
      makeEvidence({
        claimType: "greynoise_classification",
        signal: "contradicting",
        sourceId: source.id,
      }),
    ];
    const verdict = computeVerdict(indicator, evidence, { [source.id]: source }, NOW);
    const rec = computeIndicatorRecommendation(indicator, verdict, evidence, {
      [source.id]: source,
    });
    expect(rec.action).toBe("allow");
    expect(rec.reasons.some((r) => r.id === "mass-scanner" || r.id === "vendor-benign")).toBe(true);
  });

  it("recommends monitor for mass scanners without vendor benign or tenant sightings", () => {
    const source = makeSource();
    const indicator = makeIndicator({
      isMassScanner: true,
      internalObservation: false,
      activityClass: "scanning",
    });
    const evidence = [makeEvidence({ sourceId: source.id })];
    const verdict = computeVerdict(indicator, evidence, { [source.id]: source }, NOW);
    const rec = computeIndicatorRecommendation(indicator, verdict, evidence, {
      [source.id]: source,
    });
    expect(rec.action).toBe("monitor");
  });

  it("includes production observation in reasons when internally observed", () => {
    const source = makeSource();
    const indicator = makeIndicator({ internalObservation: true });
    const evidence = [makeEvidence({ claimType: "network_telemetry", sourceId: source.id })];
    const verdict = computeVerdict(indicator, evidence, { [source.id]: source }, NOW, {
      scoringScope: "full",
    });
    const rec = computeIndicatorRecommendation(indicator, verdict, evidence, {
      [source.id]: source,
    });
    expect(rec.reasons.some((r) => r.text.includes("your environment"))).toBe(true);
  });

  it("floors confidence for high scores with sparse enrichment", () => {
    const sources = {
      src_a: makeSource({ id: "src_a", reliability: 1.0, independentDimension: "dim_a" }),
      src_b: makeSource({ id: "src_b", reliability: 1.0, independentDimension: "dim_b" }),
    };
    const indicator = makeIndicator({ internalObservation: true, activityClass: "c2" });
    const evidence = [
      makeEvidence({
        id: "e1",
        sourceId: "src_a",
        claimType: "human_analyst_assertion",
        sourceConfidence: 1.0,
      }),
      makeEvidence({
        id: "e2",
        sourceId: "src_b",
        claimType: "human_analyst_assertion",
        sourceConfidence: 1.0,
      }),
    ];
    const verdict = computeVerdict(indicator, evidence, sources, NOW, { scoringScope: "full" });
    expect(verdict.completeness).toBeLessThan(0.5);
    expect(verdict.score).toBeGreaterThanOrEqual(SCORE_FLOOR_HIGH);

    const rec = computeIndicatorRecommendation(indicator, verdict, evidence, sources);
    expect(rec.action).toBe("block");
    const floor =
      verdict.score >= SCORE_FLOOR_CRITICAL ? 75 : verdict.score >= SCORE_FLOOR_HIGH ? 65 : 35;
    expect(rec.confidencePct).toBeGreaterThanOrEqual(floor);
  });
});

describe("buildChallengeCaseNote", () => {
  it("embeds rationale and evidence trail", () => {
    const source = makeSource({ name: "VirusTotal" });
    const indicator = makeIndicator({ type: "domain", value: "test.example" });
    const evidence = [
      makeEvidence({
        claimType: "reputation_assertion",
        claimValue: "5/70 vendors flagged malicious",
        sourceId: source.id,
      }),
    ];
    const verdict = computeVerdict(indicator, evidence, { [source.id]: source }, NOW, {
      scoringScope: "full",
    });
    const rec = computeIndicatorRecommendation(indicator, verdict, evidence, {
      [source.id]: source,
    });
    const note = buildChallengeCaseNote({
      recommendation: rec,
      indicator,
      evidence,
      sources: { [source.id]: source },
      analystRationale: "Partner CDN false positive",
    });
    expect(note).toContain("Challenged platform recommendation");
    expect(note).toContain("Partner CDN false positive");
    expect(note).toContain("VirusTotal");
    expect(note).toContain("test.example");
  });
});
