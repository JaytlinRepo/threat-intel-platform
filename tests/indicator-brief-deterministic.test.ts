import { describe, expect, it } from "vitest";
import { buildDeterministicAgentBrief } from "@/lib/indicator-brief-deterministic";
import type { IndicatorIntelProfile } from "@/lib/indicator-intel-profile";

const sampleProfile: IndicatorIntelProfile = {
  assessment: {
    headline: "High · C2 IP",
    summary: "Suspicious command-and-control activity linked to tracked infrastructure.",
    verdictLine: "Score 720/1000.",
    reasoning: ["Internal observation bonus applied."],
  },
  platform: { links: [], linkCount: 0 },
  external: {
    bullets: ["No malicious detections or abuse reports from external sources."],
    sourceLinks: [{ name: "VirusTotal", href: "https://example.com/vt" }],
    loading: false,
  },
  unifiedBullets: [
    "Internal observation bonus applied.",
    "No malicious detections or abuse reports from external sources.",
  ],
  conditionalDisposition: [],
  suggestedSteps: [
    {
      id: "investigate-production",
      kind: "investigate",
      title: "Prioritize triage — observed in your environment",
    },
  ],
};

describe("buildDeterministicAgentBrief", () => {
  it("maps intel profile to agent brief shape", () => {
    const brief = buildDeterministicAgentBrief(sampleProfile);
    expect(brief.headline).toBe("High · C2 IP.");
    expect(brief.bullets).toEqual(sampleProfile.unifiedBullets);
    expect(brief.sourceLinks).toHaveLength(1);
  });
});
