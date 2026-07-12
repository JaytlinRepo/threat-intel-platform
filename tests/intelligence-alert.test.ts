import { describe, expect, it } from "vitest";
import {
  actNowAlerts,
  deriveIntelligenceAlert,
  deriveIntelligenceAlerts,
  pushWorthyAlerts,
  type AlertSignal,
} from "@/lib/alerts/intelligence-alert";

function signal(overrides: Partial<AlertSignal> = {}): AlertSignal {
  return {
    indicatorId: "ind_1",
    indicatorValue: "185.220.101.42",
    indicatorType: "ip",
    activityLabel: "C2",
    relevance: 80,
    verdictScore: 1000,
    internalObservation: true,
    irMatchCount: 1,
    assetMatchCount: 1,
    attribution: "APT29",
    kevLinked: false,
    recommendationAction: "block",
    recommendationText: "Block this IP",
    recommendationConfidence: 0.86,
    ...overrides,
  };
}

describe("deriveIntelligenceAlert", () => {
  it("suppresses below the relevance floor (noise)", () => {
    expect(deriveIntelligenceAlert(signal({ relevance: 20 }))).toBeNull();
  });

  it("normalizes a 0–1 relevance to 0–100", () => {
    const a = deriveIntelligenceAlert(signal({ relevance: 0.72 }))!;
    expect(a.relevance).toBe(72);
  });

  it("escalates a critical, environment-observed indicator", () => {
    const a = deriveIntelligenceAlert(signal())!;
    expect(a.kind).toBe("escalate");
    expect(a.severity).toBe("critical");
    expect(a.headline).toBe("APT29 — C2 — 185.220.101.42");
    expect(a.reasons[0]).toMatch(/Observed in your environment/);
    expect(a.reasons).toContain("Attributed to APT29.");
    expect(a.recommendedAction).toBe("Block this IP");
  });

  it("flags net-new when observed here but vendors underrate it", () => {
    // low vendor score, but seen in the environment → our decision escalates
    const a = deriveIntelligenceAlert(signal({ verdictScore: 300, relevance: 55 }))!;
    expect(a.kind).toBe("net_new");
  });

  it("marks watch for above-floor-but-lower items", () => {
    const a = deriveIntelligenceAlert(
      signal({ internalObservation: false, verdictScore: 520, relevance: 40, attribution: undefined })
    )!;
    expect(a.kind).toBe("watch");
  });

  it("includes asset + IR + KEV reasons", () => {
    const a = deriveIntelligenceAlert(signal({ assetMatchCount: 2, irMatchCount: 3, kevLinked: true }))!;
    expect(a.reasons).toContain("Maps to 2 assets in your inventory.");
    expect(a.reasons).toContain("Matches 3 intelligence requirements.");
    expect(a.reasons.some((r) => /KEV-linked/.test(r))).toBe(true);
  });
});

describe("deriveIntelligenceAlerts", () => {
  it("orders by severity then relevance and drops noise", () => {
    const alerts = deriveIntelligenceAlerts([
      signal({ indicatorId: "a", relevance: 45, verdictScore: 300, internalObservation: false, attribution: undefined }),
      signal({ indicatorId: "b", relevance: 90, verdictScore: 1000 }),
      signal({ indicatorId: "c", relevance: 10 }), // noise → dropped
    ]);
    expect(alerts.map((a) => a.indicatorId)).toEqual(["b", "a"]);
    expect(alerts[0]!.severity).toBe("critical");
  });

  it("pushWorthy keeps escalate + net_new, drops watch", () => {
    const alerts = deriveIntelligenceAlerts([
      signal({ indicatorId: "crit" }), // escalate
      signal({ indicatorId: "new", verdictScore: 300, relevance: 50 }), // net_new
      signal({ indicatorId: "low", internalObservation: false, verdictScore: 520, relevance: 40, attribution: undefined }), // watch
    ]);
    const pushed = pushWorthyAlerts(alerts).map((a) => a.indicatorId).sort();
    expect(pushed).toEqual(["crit", "new"]);
  });
});

describe("actNowAlerts", () => {
  it("carries the action kind onto the alert", () => {
    const block = deriveIntelligenceAlert(signal({ recommendationAction: "block" }))!;
    const monitor = deriveIntelligenceAlert(signal({ recommendationAction: "monitor" }))!;
    expect(block.recommendedActionKind).toBe("block");
    expect(monitor.recommendedActionKind).toBe("monitor");
  });

  it("keeps block + investigate (act now), drops monitor (→ brief)", () => {
    const alerts = deriveIntelligenceAlerts([
      signal({ indicatorId: "b", recommendationAction: "block" }),
      signal({ indicatorId: "i", recommendationAction: "investigate" }),
      signal({ indicatorId: "m", recommendationAction: "monitor" }),
    ]);
    const acting = actNowAlerts(alerts).map((a) => a.indicatorId).sort();
    expect(acting).toEqual(["b", "i"]);
  });
});

describe("control-bypass escalation", () => {
  it("a bypassed known-bad is critical + escalate, even with a modest score", () => {
    const a = deriveIntelligenceAlert(
      signal({
        internalBypassed: true,
        verdictScore: 300, // modest vendor score
        relevance: 45, // modest relevance
        attribution: undefined,
      })
    )!;
    expect(a.severity).toBe("critical");
    expect(a.kind).toBe("escalate");
    expect(a.internalBypassed).toBe(true);
    expect(a.reasons[0]).toMatch(/[Bb]ypassed a control/);
  });

  it("outranks an equivalent blocked (non-bypassed) sighting", () => {
    const bypassed = deriveIntelligenceAlert(
      signal({ indicatorId: "gap", internalBypassed: true, verdictScore: 300, relevance: 45, attribution: undefined })
    )!;
    const blocked = deriveIntelligenceAlert(
      signal({ indicatorId: "caught", internalBypassed: false, verdictScore: 300, relevance: 45, attribution: undefined })
    )!;
    expect(bypassed.severity).toBe("critical");
    expect(blocked.severity).not.toBe("critical");
  });
});
