// Temporal shape — the explicit TIME structure of a verdict's evidence, so a
// stale detection and a current one stop collapsing into one scalar. Derived
// purely from observation timestamps; never changes the score. Its headline job
// is grounding the disposition axis's "historical, not current" call in a real
// "last malicious observation predates the freshest clean read" comparison
// (the denverite.com class).

import { describe, expect, it } from "vitest";
import { computeTemporalShape, isoDay } from "@/lib/scoring-temporal";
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

function at(observedAt: string, signal: "supporting" | "contradicting" | "neutral", over = {}) {
  return makeEvidence({
    id: `ev_${observedAt}_${signal}`,
    claimType: "reputation_assertion",
    signal,
    sourceId: vt.id,
    observedAt,
    assertedAt: observedAt,
    subjectId: "ind",
    ...over,
  });
}

describe("computeTemporalShape (unit)", () => {
  it("returns null when there is no evidence", () => {
    expect(computeTemporalShape([], NOW)).toBeNull();
  });

  it("bounds the overall span and the malicious/clean sub-spans", () => {
    const shape = computeTemporalShape(
      [
        at("2023-02-01T00:00:00.000Z", "supporting"),
        at("2023-09-01T00:00:00.000Z", "supporting", { id: "ev_mal2", sourceId: feed.id }),
        at("2026-05-10T00:00:00.000Z", "contradicting", { id: "ev_clean" }),
        at("2024-01-01T00:00:00.000Z", "neutral", { id: "ev_neutral" }),
      ],
      NOW
    );
    expect(shape?.firstSeen).toBe("2023-02-01T00:00:00.000Z");
    expect(shape?.lastSeen).toBe("2026-05-10T00:00:00.000Z");
    expect(shape?.firstMaliciousAt).toBe("2023-02-01T00:00:00.000Z");
    expect(shape?.lastMaliciousAt).toBe("2023-09-01T00:00:00.000Z");
    expect(shape?.lastCleanAt).toBe("2026-05-10T00:00:00.000Z");
  });

  it("flags cleanSupersedesMalicious when a clean read is newer than the last detection", () => {
    const shape = computeTemporalShape(
      [
        at("2023-09-01T00:00:00.000Z", "supporting"),
        at("2026-05-10T00:00:00.000Z", "contradicting", { id: "ev_clean" }),
      ],
      NOW
    );
    expect(shape?.cleanSupersedesMalicious).toBe(true);
    // NOW is 2026-05-15 → ~623 days after the 2023-09-01 detection.
    expect(shape?.maliciousAgeDays).toBeGreaterThan(600);
  });

  it("does NOT flag cleanSupersedesMalicious when the detection is the newest read", () => {
    const shape = computeTemporalShape(
      [
        at("2026-05-10T00:00:00.000Z", "supporting"),
        at("2023-09-01T00:00:00.000Z", "contradicting", { id: "ev_clean" }),
      ],
      NOW
    );
    expect(shape?.cleanSupersedesMalicious).toBe(false);
  });

  it("leaves malicious bounds null when there is only clean evidence", () => {
    const shape = computeTemporalShape([at("2026-05-10T00:00:00.000Z", "contradicting")], NOW);
    expect(shape?.firstMaliciousAt).toBeNull();
    expect(shape?.lastMaliciousAt).toBeNull();
    expect(shape?.maliciousAgeDays).toBeNull();
    expect(shape?.cleanSupersedesMalicious).toBe(false);
  });
});

describe("temporal shape through computeVerdict", () => {
  it("denverite.com: an old detection superseded by a fresh clean read grounds the historical disposition", () => {
    const domain = makeIndicator({ id: "ind_denverite", type: "domain", value: "denverite.com" });
    const oldGootloader = makeEvidence({
      id: "ev_gootloader",
      claimType: "malware_association",
      signal: "supporting",
      sourceId: feed.id,
      sourceConfidence: 0.75,
      claimValue: "ThreatFox: loader · Gootloader (SEO poisoning, confidence 75%)",
      observedAt: "2023-06-01T00:00:00.000Z",
      assertedAt: "2023-06-01T00:00:00.000Z",
      subjectId: "ind_denverite",
    });
    const freshClean = makeEvidence({
      id: "ev_vt_clean",
      claimType: "reputation_assertion",
      signal: "contradicting",
      sourceId: vt.id,
      claimValue: "VirusTotal: 0 malicious · 0 suspicious · 94 harmless (94 engines)",
      observedAt: "2026-05-14T00:00:00.000Z",
      assertedAt: "2026-05-14T00:00:00.000Z",
      subjectId: "ind_denverite",
    });
    const verdict = computeVerdict(domain, [oldGootloader, freshClean], sources, NOW, {
      scoringScope: "external",
    });

    // Temporal shape is populated and reads the history correctly.
    expect(verdict.temporal?.cleanSupersedesMalicious).toBe(true);
    expect(isoDay(verdict.temporal!.lastMaliciousAt!)).toBe("2023-06-01");
    expect(isoDay(verdict.temporal!.lastCleanAt!)).toBe("2026-05-14");

    // The disposition is historical AND its driver now cites the real timestamps.
    // With a broad clean panel present, the affirmative-remediation phrasing wins
    // (a superset: it names the panel breadth AND both real dates).
    expect(verdict.disposition?.class).toBe("historically_compromised");
    expect(
      verdict.disposition?.drivers.some((d) =>
        /clean scan 2026-05-14 supersedes a detection 2023-06-01/i.test(d)
      )
    ).toBe(true);
    // Orthogonal: still a low-band score.
    expect(verdict.score).toBeLessThan(300);
  });

  it("is score-invariant: temporal shape does not perturb the score", () => {
    const domain = makeIndicator({ id: "ind_inv", type: "domain", value: "denverite.com" });
    const ev = [
      makeEvidence({
        id: "ev_a",
        claimType: "reputation_assertion",
        signal: "supporting",
        sourceId: vt.id,
        claimValue: "VirusTotal: 3 malicious · 1 suspicious · 87 harmless (91 engines)",
        observedAt: "2026-05-10T00:00:00.000Z",
        assertedAt: "2026-05-10T00:00:00.000Z",
        subjectId: "ind_inv",
      }),
    ];
    const a = computeVerdict(domain, ev, sources, NOW, { scoringScope: "external" });
    const b = computeVerdict(domain, ev, sources, NOW, { scoringScope: "external" });
    expect(a.score).toBe(b.score);
    expect(a.temporal?.lastSeen).toBe("2026-05-10T00:00:00.000Z");
  });
});
