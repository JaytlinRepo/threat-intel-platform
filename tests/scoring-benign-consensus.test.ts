import { describe, expect, it } from "vitest";
import {
  assessBenignConsensus,
  BENIGN_CONSENSUS_CEILING,
} from "@/lib/scoring-benign-consensus";
import { computeVerdictAsOf, computeScoreConfidence } from "@/lib/scoring";
import type { Evidence, Source } from "@/lib/types";
import { makeEvidence, makeIndicator, makeSource, NOW } from "./fixtures";

// Source tiers mirroring seed.ts: VT/GreyNoise are vendor detection-grade,
// AlienVault OTX is low-reliability open-source (crowd), sandbox is vendor.
const sources: Record<string, Source> = {
  src_vt: makeSource({ id: "src_vt", name: "VirusTotal", category: "vendor", reliability: 0.7 }),
  src_greynoise: makeSource({
    id: "src_greynoise",
    name: "GreyNoise",
    category: "vendor",
    reliability: 0.94,
  }),
  src_otx: makeSource({
    id: "src_otx",
    name: "AlienVault OTX",
    category: "open_source",
    reliability: 0.55,
  }),
  src_sandbox: makeSource({
    id: "src_sandbox",
    name: "Hatching Triage",
    category: "vendor",
    reliability: 0.83,
  }),
  // Credible commercial feed above the authoritative bar (0.75) — its malicious
  // reputation is a real detection, not a crowd vote.
  src_mand: makeSource({ id: "src_mand", name: "Mandiant", category: "feed", reliability: 0.86 }),
  // Curated malware feed (abuse.ch / ThreatFox): 0.72 — below the reputation bar
  // but above the curated-feed bar (0.7), so its named-family attribution counts.
  src_abuse_ch: makeSource({
    id: "src_abuse_ch",
    name: "URLhaus (abuse.ch)",
    category: "open_source",
    reliability: 0.72,
  }),
  src_internal: makeSource({ id: "src_internal", category: "internal", reliability: 0.9 }),
};

// Fresh relative to NOW (2026-05-15) so recency decay doesn't sink the score
// below the ceiling in the integration tests.
const RECENT = "2026-05-14T00:00:00.000Z";

// VT engine consensus is clean (0 malicious) → benign, contradicting.
const vtClean = makeEvidence({
  id: "ev_vt_clean",
  sourceId: "src_vt",
  claimType: "reputation_assertion",
  claimValue: "VirusTotal: 0 malicious · 2 suspicious · 70 harmless",
  signal: "contradicting",
  observedAt: RECENT,
  assertedAt: RECENT,
});

// Soft attribution: OTX pulses linking scattershot malware families.
const otxAttribution = (id: string): Evidence =>
  makeEvidence({
    id,
    sourceId: "src_otx",
    claimType: "malware_association",
    claimValue: "OTX pulse: linked to WebToolbar",
    signal: "supporting",
    sourceConfidence: 0.9,
    observedAt: RECENT,
    assertedAt: RECENT,
  });

describe("assessBenignConsensus", () => {
  it("flags noise domination: clean detection consensus + only soft attribution", () => {
    const assessment = assessBenignConsensus(
      [vtClean, otxAttribution("ev1"), otxAttribution("ev2")],
      sources
    );
    expect(assessment.authoritativeBenign).toBe(true);
    expect(assessment.authoritativeMalicious).toBe(false);
    expect(assessment.noiseDominated).toBe(true);
    expect(assessment.crowdMaliciousShare).toBe(1);
    expect(assessment.reason).toMatch(/discounted as noise/);
  });

  it("does NOT suppress when a detection-grade source flags malicious (sandbox)", () => {
    const sandboxHit = makeEvidence({
      id: "ev_sbx",
      sourceId: "src_sandbox",
      claimType: "sandbox_detonation",
      signal: "supporting",
    });
    const assessment = assessBenignConsensus([vtClean, otxAttribution("ev1"), sandboxHit], sources);
    expect(assessment.authoritativeMalicious).toBe(true);
    expect(assessment.noiseDominated).toBe(false);
  });

  it("does NOT suppress when a credible vendor reputation flags malicious", () => {
    const vtMalicious = makeEvidence({
      id: "ev_vt_mal",
      sourceId: "src_greynoise", // reliability 0.94 ≥ authoritative bar
      claimType: "reputation_assertion",
      signal: "supporting",
    });
    // No benign signal here → also not benign, but assert the malicious gate too.
    const assessment = assessBenignConsensus([vtMalicious, otxAttribution("ev1")], sources);
    expect(assessment.authoritativeMalicious).toBe(true);
    expect(assessment.noiseDominated).toBe(false);
  });

  it("does NOT suppress when a curated feed attributes a named family / active C2", () => {
    // ThreatFox botnet_cc attribution from abuse.ch (0.72) — a real C2, not an
    // OTX pulse. Even with VT clean + soft OTX pulses it must not be suppressed.
    const threatFoxC2 = makeEvidence({
      id: "ev_tf_c2",
      sourceId: "src_abuse_ch",
      claimType: "malware_association",
      claimValue: "ThreatFox: botnet_cc · Cobalt Strike (confidence 75%)",
      signal: "supporting",
      sourceConfidence: 0.75,
      observedAt: RECENT,
      assertedAt: RECENT,
    });
    const assessment = assessBenignConsensus(
      [vtClean, otxAttribution("ev1"), threatFoxC2],
      sources
    );
    expect(assessment.authoritativeMalicious).toBe(true);
    expect(assessment.noiseDominated).toBe(false);
  });

  it("still suppresses when the only attribution is a soft OTX pulse (crowd, 0.55)", () => {
    // Guards the boundary: OTX (0.55) stays below the curated-feed bar (0.7).
    const assessment = assessBenignConsensus(
      [vtClean, otxAttribution("ev1"), otxAttribution("ev2")],
      sources
    );
    expect(assessment.authoritativeMalicious).toBe(false);
    expect(assessment.noiseDominated).toBe(true);
  });

  it("does NOT suppress when there is no authoritative benign signal", () => {
    const assessment = assessBenignConsensus([otxAttribution("ev1"), otxAttribution("ev2")], sources);
    expect(assessment.authoritativeBenign).toBe(false);
    expect(assessment.noiseDominated).toBe(false);
  });

  it("tenant threat overrides suppression (full scope)", () => {
    const assessment = assessBenignConsensus([vtClean, otxAttribution("ev1")], sources, {
      tenantThreat: true,
    });
    expect(assessment.authoritativeMalicious).toBe(true);
    expect(assessment.noiseDominated).toBe(false);
  });

  it("no suppression when there is nothing to suppress (no supporting evidence)", () => {
    const assessment = assessBenignConsensus([vtClean], sources);
    expect(assessment.noiseDominated).toBe(false);
  });
});

describe("computeVerdict — benign-consensus ceiling", () => {
  // id defaults to "ind_test" to match makeEvidence's subjectId (scoring filters
  // evidence by subjectId === indicator.id).
  const indicator = makeIndicator({ type: "domain", value: "example.com" });

  it("collapses a noise-dominated score to the benign floor", () => {
    const evidence = [
      vtClean,
      otxAttribution("ev1"),
      otxAttribution("ev2"),
      otxAttribution("ev3"),
      otxAttribution("ev4"),
    ];
    const verdict = computeVerdictAsOf(indicator, evidence, sources, NOW);
    expect(verdict.score).toBeLessThanOrEqual(BENIGN_CONSENSUS_CEILING);
    expect(verdict.assembly.benignConsensusCeiling).not.toBeNull();
  });

  it("reads HIGH confidence — a benign consensus is confident, not uncertain", () => {
    const evidence = [
      vtClean,
      otxAttribution("ev1"),
      otxAttribution("ev2"),
      otxAttribution("ev3"),
      otxAttribution("ev4"),
    ];
    const verdict = computeVerdictAsOf(indicator, evidence, sources, NOW);
    // Confident that it's benign → full completeness, not flagged low-confidence.
    expect(verdict.completeness).toBe(1);
    expect(verdict.flaggedLowConfidence).toBe(false);
    expect(computeScoreConfidence(verdict)).toBeGreaterThan(0.8);
  });

  it("leaves a real detection-backed score intact (authoritative vendor reputation)", () => {
    const vendorMalicious = makeEvidence({
      id: "ev_mand",
      sourceId: "src_mand", // reliability 0.86 ≥ authoritative bar
      claimType: "reputation_assertion",
      claimValue: "Mandiant: active C2 infrastructure",
      signal: "supporting",
      sourceConfidence: 0.9,
      observedAt: RECENT,
      assertedAt: RECENT,
    });
    // A credible vendor detection alongside soft OTX noise — real threat, no
    // benign consensus to trigger suppression, score stands.
    const evidence = [otxAttribution("ev1"), otxAttribution("ev2"), vendorMalicious];
    const verdict = computeVerdictAsOf(indicator, evidence, sources, NOW);
    expect(verdict.assembly.benignConsensusCeiling).toBeNull();
    expect(verdict.score).toBeGreaterThan(BENIGN_CONSENSUS_CEILING);
  });

  it("does not suppress even with a benign signal when a credible detection flags it", () => {
    const vendorMalicious = makeEvidence({
      id: "ev_mand2",
      sourceId: "src_mand",
      claimType: "reputation_assertion",
      signal: "supporting",
      sourceConfidence: 0.9,
      observedAt: RECENT,
      assertedAt: RECENT,
    });
    // VT-benign vs Mandiant-malicious genuinely conflict; the score is whatever
    // the evidence math yields — the key is our ceiling does NOT force it down.
    const verdict = computeVerdictAsOf(
      indicator,
      [vtClean, otxAttribution("ev1"), vendorMalicious],
      sources,
      NOW
    );
    expect(verdict.assembly.benignConsensusCeiling).toBeNull();
  });
});
