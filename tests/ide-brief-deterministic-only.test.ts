import { afterEach, describe, expect, it, vi } from "vitest";
import { generateIndicatorBriefResponse } from "@/lib/indicator-brief-generate";
import type { IndicatorBriefToolContext } from "@/lib/indicator-brief-types";

const toolContext: IndicatorBriefToolContext = {
  indicator: {
    id: "ind_1",
    type: "ip",
    value: "203.0.113.10",
    state: "published",
    activityClass: "c2",
    internalObservation: false,
    tags: [],
  },
  platform: {
    narrativeSummary: "Suspicious host",
    verdictLine: "Score 700/1000.",
    scoreReasoning: ["Scanner activity"],
    recommendation: {
      action: "block",
      actionLabel: "Block this IP",
      confidencePct: 80,
      reasons: ["Outbound C2"],
    },
    platformLinks: [],
    suggestedActions: [],
    workflow: {
      openCaseCount: 0,
      matchedIrCount: 0,
      memberClusterCount: 0,
      discoveredAssociationCount: 0,
      relatedIndicatorCount: 0,
    },
  },
  externalToolFacts: [],
  vendorEnrichmentFacts: [],
  sourceLinks: [],
  agentTools: { mitre: { techniques: [], byTactic: [] }, documents: { evidenceNotes: [] }, enrichment: { planMode: "standard", rationale: "test", available: [], invoked: [] } },
};

describe("IDE_BRIEF_DETERMINISTIC_ONLY", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("skips Azure synthesis when IDE_BRIEF_DETERMINISTIC_ONLY=1", async () => {
    vi.stubEnv("IDE_BRIEF_DETERMINISTIC_ONLY", "1");
    vi.stubEnv("AZURE_OPENAI_API_KEY", "test-key");
    vi.stubEnv("AZURE_OPENAI_ENDPOINT", "https://example.openai.azure.com/");
    vi.stubEnv("AZURE_OPENAI_DEPLOYMENT", "gpt-4.1-mini");

    const result = await generateIndicatorBriefResponse(toolContext, []);
    expect(result.source).toBe("deterministic");
    expect(result.brief.headline).toBe("Block this IP.");
  });
});
