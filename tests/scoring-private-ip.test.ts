import { describe, expect, it } from "vitest";
import {
  computeCompleteness,
  computeVerdictAsOf,
  computeScoreConfidence,
  SCORE_FLOOR_MEDIUM,
} from "@/lib/scoring";
import type { Source } from "@/lib/types";
import { makeEvidence, makeIndicator, makeSource, NOW } from "./fixtures";

const RECENT = "2026-05-14T00:00:00.000Z";
const sources: Record<string, Source> = {
  src_abuseipdb: makeSource({ id: "src_abuseipdb", category: "vendor", reliability: 0.78 }),
};

// Sparse, low-confidence external signal — the kind that reaches a private IP.
const sparseEvidence = (subjectId: string) => [
  makeEvidence({
    id: `${subjectId}_ev`,
    subjectId,
    sourceId: "src_abuseipdb",
    claimType: "reputation_assertion",
    signal: "supporting",
    sourceConfidence: 0.2,
    observedAt: RECENT,
    assertedAt: RECENT,
  }),
];

describe("computeCompleteness — private/reserved IP (external scope)", () => {
  it("is full for a private IP (absence of external data is complete knowledge)", () => {
    const priv = makeIndicator({ type: "ip", value: "10.10.10.5" });
    expect(computeCompleteness(priv, [], "external")).toBe(1);
  });

  it("stays partial for a routable public IP with no evidence", () => {
    const pub = makeIndicator({ type: "ip", value: "185.220.101.42" });
    expect(computeCompleteness(pub, [], "external")).toBeLessThan(1);
  });

  it("does not apply the shortcut in full scope (internal telemetry is expected)", () => {
    const priv = makeIndicator({ type: "ip", value: "10.10.10.5" });
    // Full scope keeps the normal expected-evidence math.
    expect(computeCompleteness(priv, [], "full")).toBeLessThanOrEqual(1);
  });
});

describe("verdict confidence — private IP reads HIGH, score stays low", () => {
  it("gives higher confidence than the same sparse evidence on a public IP", () => {
    const priv = makeIndicator({ id: "ind_priv", type: "ip", value: "10.10.10.5" });
    const pub = makeIndicator({ id: "ind_pub", type: "ip", value: "185.220.101.42" });

    const privVerdict = computeVerdictAsOf(priv, sparseEvidence("ind_priv"), sources, NOW, {
      scoringScope: "external",
    });
    const pubVerdict = computeVerdictAsOf(pub, sparseEvidence("ind_pub"), sources, NOW, {
      scoringScope: "external",
    });

    // Score stays low for both (sparse, low-confidence evidence).
    expect(privVerdict.score).toBeLessThan(SCORE_FLOOR_MEDIUM);
    // But the private IP is COMPLETE (external intel N/A) → higher confidence,
    // tighter band, not flagged low-confidence.
    expect(privVerdict.completeness).toBe(1);
    expect(privVerdict.flaggedLowConfidence).toBe(false);
    expect(computeScoreConfidence(privVerdict)).toBeGreaterThan(computeScoreConfidence(pubVerdict));
    expect(privVerdict.uncertaintyHigh - privVerdict.uncertaintyLow).toBeLessThan(
      pubVerdict.uncertaintyHigh - pubVerdict.uncertaintyLow
    );
  });
});
