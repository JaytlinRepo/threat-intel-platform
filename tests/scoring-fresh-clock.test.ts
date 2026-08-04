import { describe, expect, it } from "vitest";
import {
  freshScoringClock,
  futureDatedActiveEvidence,
  assertNoFutureDatedEvidence,
  FRESH_CLOCK_BUFFER_MS,
} from "@/lib/scoring-fresh-clock";
import { computeVerdict } from "@/lib/scoring";
import { makeEvidence, makeIndicator, makeSource } from "./fixtures";

const abuseipdb = makeSource({
  id: "src_abuseipdb",
  name: "AbuseIPDB",
  category: "vendor",
  reliability: 0.78,
});

// Evidence stamped a few seconds AFTER a pre-sampled clock — the exact shape of
// the bug: enrichment ran, rows got a later assertedAt, and a caller who sampled
// the clock first would silently drop them.
const capturedAt = "2026-07-30T14:00:00.000Z";
const assertedDuringEnrichment = "2026-07-30T14:00:07.000Z";

function ip(id: string) {
  return makeIndicator({ id, type: "ip", value: "203.0.113.9" });
}

function strongRow(subjectId: string) {
  return makeEvidence({
    id: "e_strong",
    subjectId,
    sourceId: "src_abuseipdb",
    claimType: "reputation_assertion",
    signal: "supporting",
    sourceConfidence: 1,
    observedAt: assertedDuringEnrichment,
    assertedAt: assertedDuringEnrichment,
    claimValue: "AbuseIPDB: 100% abuse confidence · 700 reports (90d)",
  });
}

describe("freshScoringClock", () => {
  it("lands strictly after the newest assertion, so no active row is dropped", () => {
    const ind = ip("ip_a");
    const ev = [strongRow(ind.id)];
    const clock = freshScoringClock(ev);
    expect(clock.getTime()).toBe(
      new Date(assertedDuringEnrichment).getTime() + FRESH_CLOCK_BUFFER_MS
    );
    expect(futureDatedActiveEvidence(ind.id, ev, clock)).toHaveLength(0);
  });

  it("is deterministic (pure function of the evidence) when no floor is given", () => {
    const ev = [strongRow("ip_b")];
    expect(freshScoringClock(ev).toISOString()).toBe(freshScoringClock(ev).toISOString());
  });

  it("honors a floor for at-least-now live scoring", () => {
    const ev = [strongRow("ip_c")];
    const floor = new Date("2026-08-01T00:00:00.000Z"); // later than any assertion
    expect(freshScoringClock(ev, floor).getTime()).toBe(floor.getTime() + FRESH_CLOCK_BUFFER_MS);
  });

  it("anchors on verdict-bearing claims, not a later contextual resolution", () => {
    const reputationAt = "2026-07-03T18:00:00.000Z";
    const laterResolutionAt = "2026-08-01T12:00:00.000Z";
    const ev = [
      makeEvidence({
        id: "e_rep",
        subjectId: "ip_ctx",
        sourceId: "src_abuseipdb",
        claimType: "reputation_assertion",
        signal: "supporting",
        observedAt: reputationAt,
        assertedAt: reputationAt,
      }),
      makeEvidence({
        id: "e_dns",
        subjectId: "ip_ctx",
        sourceId: "src_abuseipdb",
        claimType: "passive_dns",
        signal: "neutral",
        observedAt: laterResolutionAt,
        assertedAt: laterResolutionAt,
      }),
    ];
    expect(freshScoringClock(ev).getTime()).toBe(
      new Date(reputationAt).getTime() + FRESH_CLOCK_BUFFER_MS
    );
  });

  it("regression: a pre-sampled clock silently drops the strong row; the fresh clock keeps it", () => {
    const ind = ip("ip_d");
    const ev = [strongRow(ind.id)];
    const sources = { src_abuseipdb: abuseipdb };
    // The bug: score at the too-early capturedAt → strong row dropped → hollow score.
    const preSampled = new Date(capturedAt);
    expect(futureDatedActiveEvidence(ind.id, ev, preSampled)).toHaveLength(1);
    const hollow = computeVerdict(ind, ev, sources, preSampled, { scoringScope: "external" }).score;
    // The fix: evidence-derived clock keeps the row → a materially higher score.
    const fresh = freshScoringClock(ev);
    const real = computeVerdict(ind, ev, sources, fresh, { scoringScope: "external" }).score;
    expect(real).toBeGreaterThan(hollow);
  });
});

describe("assertNoFutureDatedEvidence", () => {
  it("throws with a diagnostic when the clock predates an active row", () => {
    const ind = ip("ip_e");
    const ev = [strongRow(ind.id)];
    expect(() => assertNoFutureDatedEvidence(ind.id, ev, new Date(capturedAt))).toThrow(
      /sampled before enrichment finished/
    );
  });

  it("passes for a clock derived by freshScoringClock", () => {
    const ind = ip("ip_f");
    const ev = [strongRow(ind.id)];
    expect(() => assertNoFutureDatedEvidence(ind.id, ev, freshScoringClock(ev))).not.toThrow();
  });
});
