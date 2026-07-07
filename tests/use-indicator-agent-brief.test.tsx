/** @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { useIndicatorAgentBrief } from "@/components/indicators/use-indicator-agent-brief";
import { clearIndicatorBriefCache, setStoredIndicatorBrief } from "@/lib/indicator-brief-cache";
import type { IndicatorIntelProfile } from "@/lib/indicator-intel-profile";
import type { IndicatorBriefToolContext } from "@/lib/indicator-brief-types";

vi.mock("@/lib/indicator-brief-actions", () => ({
  getIndicatorBriefAzureStatusAction: vi.fn(async () => ({ configured: true })),
  getPersistedIndicatorBriefAction: vi.fn(async () => null),
}));

vi.mock("@/lib/indicator-brief-client", () => ({
  requestIndicatorBriefGeneration: vi.fn(async () => ({
    brief: {
      headline: "Block this IP",
      summary: "C2 infrastructure",
      bullets: ["Seen in your network"],
      sourceLinks: [],
    },
    suggestedSteps: [],
    thinkingTrace: "",
    source: "azure",
    stepsSource: "azure",
    configured: true,
  })),
}));

vi.mock("@/lib/persistence/config", () => ({
  isPersistenceEnabledClient: () => false,
}));

const profile: IndicatorIntelProfile = {
  assessment: {
    headline: "Block",
    summary: "Suspicious IP",
    verdictLine: "Score 700/1000.",
    reasoning: ["Seen in outbound traffic"],
  },
  platform: { links: [], linkCount: 0 },
  external: { bullets: [], sourceLinks: [], loading: false },
  unifiedBullets: ["Seen in outbound traffic"],
  suggestedSteps: [],
};

const toolContext: IndicatorBriefToolContext = {
  indicator: {
    id: "ind_test",
    type: "ip",
    value: "203.0.113.10",
    state: "published",
    activityClass: "c2",
    internalObservation: true,
    tags: [],
  },
  platform: {
    narrativeSummary: "C2 activity",
    verdictLine: "Score 700/1000.",
    scoreReasoning: ["Seen in outbound traffic"],
    recommendation: {
      action: "block",
      actionLabel: "Block this IP",
      confidencePct: 82,
      reasons: ["Outbound C2 pattern"],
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
  agentTools: {
    mitre: { techniques: [], byTactic: [] },
    documents: { evidenceNotes: [] },
    enrichment: { planMode: "standard", rationale: "test", available: [], invoked: [] },
  },
};

describe("useIndicatorAgentBrief thinking", () => {
  beforeEach(() => {
    clearIndicatorBriefCache();
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  it("activates thinking for an uncached indicator", async () => {
    const { result } = renderHook(() =>
      useIndicatorAgentBrief({
        tenantId: "tenant_a",
        toolContext,
        intelProfile: profile,
        deterministicSteps: [],
        waitForExternal: false,
      })
    );

    await waitFor(() => {
      expect(result.current.thinkingActive).toBe(true);
    });
    expect(result.current.showThinking).toBe(true);
    expect(result.current.thinkingTarget.length).toBeGreaterThan(0);
    expect(result.current.brief).toBeNull();
  });

  it("reveals the brief after the minimum thinking window", async () => {
    const { result } = renderHook(() =>
      useIndicatorAgentBrief({
        tenantId: "tenant_a",
        toolContext,
        intelProfile: profile,
        deterministicSteps: [],
        waitForExternal: false,
      })
    );

    await waitFor(() => {
      expect(result.current.thinkingActive).toBe(true);
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 2900));
    });

    await waitFor(() => {
      expect(result.current.brief?.headline).toBe("Block this IP");
    });
    expect(result.current.thinkingActive).toBe(false);
    expect(result.current.thinkingDurationMs).toBeGreaterThan(0);
  }, 10000);

  it("starts synthesis when vendor loading completes", async () => {
    const loadingProfile: IndicatorIntelProfile = {
      ...profile,
      external: { bullets: [], sourceLinks: [], loading: true },
    };

    const { result, rerender } = renderHook(
      ({ prof }: { prof: IndicatorIntelProfile }) =>
        useIndicatorAgentBrief({
          tenantId: "tenant_a",
          toolContext,
          intelProfile: prof,
          deterministicSteps: [],
          waitForExternal: true,
        }),
      { initialProps: { prof: loadingProfile } }
    );

    await waitFor(() => {
      expect(result.current.thinkingActive).toBe(true);
    });

    const { requestIndicatorBriefGeneration } = await import("@/lib/indicator-brief-client");
    expect(requestIndicatorBriefGeneration).not.toHaveBeenCalled();

    rerender({ prof: profile });

    await waitFor(() => {
      expect(requestIndicatorBriefGeneration).toHaveBeenCalled();
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 2900));
    });

    await waitFor(() => {
      expect(result.current.brief?.headline).toBe("Block this IP");
    });
    expect(result.current.thinkingActive).toBe(false);
  }, 10000);

  it("skips thinking when a cached brief exists", async () => {
    setStoredIndicatorBrief("tenant_a", "ind_test", {
      brief: {
        headline: "Cached brief",
        summary: "From last week",
        bullets: [],
        sourceLinks: [],
      },
      suggestedSteps: [],
      source: "azure",
      stepsSource: "deterministic",
    });

    const { result } = renderHook(() =>
      useIndicatorAgentBrief({
        tenantId: "tenant_a",
        toolContext,
        intelProfile: profile,
        deterministicSteps: [],
        waitForExternal: false,
      })
    );

    await waitFor(() => {
      expect(result.current.brief?.headline).toBe("Cached brief");
    });
    expect(result.current.thinkingActive).toBe(false);
    expect(result.current.showThinking).toBe(false);
    const { requestIndicatorBriefGeneration } = await import("@/lib/indicator-brief-client");
    expect(requestIndicatorBriefGeneration).not.toHaveBeenCalled();
  });
});
