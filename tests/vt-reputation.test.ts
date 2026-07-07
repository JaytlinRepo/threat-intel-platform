import { describe, expect, it } from "vitest";
import { resolveVtReputationSignal, refreshVtReputationSignal } from "@/lib/vt-reputation";

describe("resolveVtReputationSignal", () => {
  it("maps strong multi-engine consensus to full supporting confidence", () => {
    const resolution = resolveVtReputationSignal({
      malicious: 18,
      suspicious: 2,
      harmless: 10,
      undetected: 61,
    });

    expect(resolution.signal).toBe("supporting");
    expect(resolution.consensusBand).toBe("strong");
    expect(resolution.sourceConfidence).toBeGreaterThanOrEqual(0.5);
  });

  it("maps weak dissent (few engines, low ratio) to supporting with dampened confidence", () => {
    const resolution = resolveVtReputationSignal({
      malicious: 5,
      suspicious: 1,
      harmless: 85,
      undetected: 0,
    });

    expect(resolution.signal).toBe("supporting");
    expect(resolution.consensusBand).toBe("weak");
    expect(resolution.sourceConfidence).toBeGreaterThanOrEqual(0.28);
    expect(resolution.sourceConfidence).toBeLessThan(0.55);
  });

  it("maps zero detections to contradicting clean consensus", () => {
    const resolution = resolveVtReputationSignal({
      malicious: 0,
      suspicious: 0,
      harmless: 60,
      undetected: 31,
    });

    expect(resolution.signal).toBe("contradicting");
    expect(resolution.consensusBand).toBe("clean");
  });

  it("refreshes stale neutral claims when engine counts show weak dissent", () => {
    const refreshed = refreshVtReputationSignal({
      claimType: "reputation_assertion",
      claimSummary: "VirusTotal: 5 malicious · 1 suspicious · 85 harmless (91 engines)",
      signal: "neutral",
      sourceConfidence: 0.35,
    });

    expect(refreshed.signal).toBe("supporting");
    expect(refreshed.sourceConfidence).toBeGreaterThan(0.35);
  });
});
