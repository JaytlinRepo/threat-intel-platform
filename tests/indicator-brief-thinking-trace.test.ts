import { describe, expect, it } from "vitest";
import {
  buildThinkingBeatSequence,
  buildVendorWaitThinkingTrace,
  computeThinkingRevealDelay,
  formatThoughtDuration,
  nextHoldingLine,
} from "@/lib/indicator-brief-thinking-trace";
import type { IndicatorIntelProfile } from "@/lib/indicator-intel-profile";

const minimalProfile: IndicatorIntelProfile = {
  assessment: {
    headline: "High",
    summary: "Test",
    verdictLine: "Score 700/1000.",
    reasoning: [],
  },
  platform: { links: [], linkCount: 0 },
  external: {
    bullets: [],
    sourceLinks: [{ name: "VirusTotal", href: "https://vt.example" }],
    loading: true,
  },
  unifiedBullets: [],
  conditionalDisposition: [],
  suggestedSteps: [],
};

describe("indicator brief thinking trace", () => {
  it("uses plain language for vendor wait", () => {
    const text = buildVendorWaitThinkingTrace(minimalProfile);
    expect(text).toContain("VirusTotal");
    expect(text).not.toMatch(/IOC|enrichment|tool context/i);
  });

  it("builds a multi-beat synthesis sequence", () => {
    const beats = buildThinkingBeatSequence({
      phase: "synthesis",
      ctx: {
        indicator: {
          id: "ind_1",
          type: "ip",
          value: "203.0.113.10",
          state: "published",
          activityClass: "c2",
          internalObservation: true,
          tags: [],
        },
        platform: {
          narrativeSummary: "C2 activity",
          verdictLine: "Score 720/1000.",
          scoreReasoning: [],
          recommendation: {
            action: "block",
            actionLabel: "Block this IP",
            confidencePct: 82,
            reasons: [],
          },
          platformLinks: [],
          suggestedActions: [],
          workflow: {
            openCaseCount: 1,
            matchedIrCount: 0,
            memberClusterCount: 0,
            discoveredAssociationCount: 0,
            relatedIndicatorCount: 0,
          },
        },
        externalToolFacts: ["12 of 72 scanners flagged this"],
        vendorEnrichmentFacts: [],
        sourceLinks: [],
        agentTools: {
          mitre: { techniques: [], byTactic: [] },
          documents: { evidenceNotes: [] },
          enrichment: { planMode: "standard", rationale: "test", available: [], invoked: [] },
        },
      },
    });
    expect(beats.length).toBeGreaterThanOrEqual(4);
    expect(beats.some((b) => b.includes("our own network"))).toBe(true);
    expect(beats.some((b) => b.includes("720"))).toBe(true);
    expect(beats.some((b) => b.includes("Outside reports"))).toBe(true);
    expect(beats.join(" ")).not.toMatch(/IOC|dedupe|tool context/i);
  });

  it("cycles holding lines", () => {
    const a = nextHoldingLine("");
    const b = nextHoldingLine(a);
    expect(a).not.toBe(b);
  });

  it("formats thought duration", () => {
    expect(formatThoughtDuration(500)).toBe("Thought for 1s");
    expect(formatThoughtDuration(2500)).toBe("Thought for 3s");
  });

  it("computes reveal delay for minimum thinking visibility", () => {
    expect(computeThinkingRevealDelay(0)).toBe(2800);
    expect(computeThinkingRevealDelay(1000)).toBe(1800);
    expect(computeThinkingRevealDelay(3000)).toBe(0);
  });
});
