/** @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { useIndicatorAgentBrief } from "@/components/indicators/use-indicator-agent-brief";
import { clearIndicatorBriefCache, setStoredIndicatorBrief } from "@/lib/indicator-brief-cache";
import { INDICATOR_BRIEF_GENERATION_TIMEOUT_MS } from "@/components/indicators/indicator-brief-hook-helpers";
import type { IndicatorIntelProfile } from "@/lib/indicator-intel-profile";
import type { IndicatorBriefToolContext } from "@/lib/indicator-brief-types";
import type { GenerateIndicatorBriefResponse } from "@/lib/indicator-brief-generate";

vi.mock("@/lib/indicator-brief-actions", () => ({
  getIndicatorBriefAzureStatusAction: vi.fn(async () => ({ configured: true })),
  getPersistedIndicatorBriefAction: vi.fn(async () => null),
}));

const azureResult: GenerateIndicatorBriefResponse = {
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
};

vi.mock("@/lib/indicator-brief-client", () => ({
  requestIndicatorBriefGeneration: vi.fn(async () => azureResult),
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
  conditionalDisposition: [],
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
    vi.clearAllMocks();
  });

  afterEach(() => {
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
    expect(result.current.showThinking).toBe(false);
    expect(result.current.synthesisLoading).toBe(false);
    expect(result.current.thinkingDurationMs).toBeGreaterThan(0);
  }, 10000);

  it("starts synthesis when vendor loading completes without restarting the effect", async () => {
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
      expect(requestIndicatorBriefGeneration).toHaveBeenCalledTimes(1);
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 2900));
    });

    await waitFor(() => {
      expect(result.current.brief?.headline).toBe("Block this IP");
    });
    expect(result.current.thinkingActive).toBe(false);
    expect(requestIndicatorBriefGeneration).toHaveBeenCalledTimes(1);
  }, 10000);

  it("does not cancel in-flight synthesis when the intel profile updates", async () => {
    let resolveGeneration!: (value: GenerateIndicatorBriefResponse) => void;
    const { requestIndicatorBriefGeneration } = await import("@/lib/indicator-brief-client");
    vi.mocked(requestIndicatorBriefGeneration).mockImplementation(
      () =>
        new Promise<GenerateIndicatorBriefResponse>((resolve) => {
          resolveGeneration = resolve;
        })
    );

    const enrichedProfile: IndicatorIntelProfile = {
      ...profile,
      external: {
        bullets: ["GreyNoise: malicious scanner"],
        sourceLinks: [{ name: "GreyNoise", href: "https://gn" }],
        loading: false,
      },
    };

    const { result, rerender } = renderHook(
      ({ prof }: { prof: IndicatorIntelProfile }) =>
        useIndicatorAgentBrief({
          tenantId: "tenant_a",
          toolContext,
          intelProfile: prof,
          deterministicSteps: [],
          waitForExternal: false,
        }),
      { initialProps: { prof: profile } }
    );

    await waitFor(() => {
      expect(requestIndicatorBriefGeneration).toHaveBeenCalledTimes(1);
    });

    rerender({ prof: enrichedProfile });
    expect(requestIndicatorBriefGeneration).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveGeneration(azureResult);
      await new Promise((r) => setTimeout(r, 2900));
    });

    await waitFor(() => {
      expect(result.current.brief?.headline).toBe("Block this IP");
    });
    expect(result.current.thinkingActive).toBe(false);
  }, 10000);

  it("falls back to deterministic when synthesis fails", async () => {
    const { requestIndicatorBriefGeneration } = await import("@/lib/indicator-brief-client");
    vi.mocked(requestIndicatorBriefGeneration).mockRejectedValue(new Error("Brief API failed"));

    const { result } = renderHook(() =>
      useIndicatorAgentBrief({
        tenantId: "tenant_a",
        toolContext,
        intelProfile: profile,
        deterministicSteps: [],
        waitForExternal: false,
      })
    );

    await waitFor(() => expect(result.current.thinkingActive).toBe(true));

    await act(async () => {
      await new Promise((r) => setTimeout(r, 2900));
    });

    await waitFor(() => expect(result.current.brief?.headline).toBe("Block."));
    expect(result.current.source).toBe("deterministic");
    expect(result.current.thinkingActive).toBe(false);
  }, 10000);

  it("shows an interim deterministic brief at the soft timeout", async () => {
    vi.useFakeTimers();
    let resolveGeneration!: (value: GenerateIndicatorBriefResponse) => void;
    const { requestIndicatorBriefGeneration } = await import("@/lib/indicator-brief-client");
    vi.mocked(requestIndicatorBriefGeneration).mockImplementation(
      () =>
        new Promise<GenerateIndicatorBriefResponse>((resolve) => {
          resolveGeneration = resolve;
        })
    );

    const { result } = renderHook(() =>
      useIndicatorAgentBrief({
        tenantId: "tenant_a",
        toolContext,
        intelProfile: profile,
        deterministicSteps: [],
        waitForExternal: false,
      })
    );

    // Flush the quiet cache-probe microtasks, then synthesis beginThinking.
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(result.current.thinkingActive).toBe(true);
    expect(result.current.thinkingTarget).not.toMatch(/Checking whether we already wrote/i);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(INDICATOR_BRIEF_GENERATION_TIMEOUT_MS + 3_000);
    });

    expect(result.current.brief?.headline).toBe("Block.");
    expect(result.current.source).toBe("deterministic");

    await act(async () => {
      resolveGeneration(azureResult);
      await vi.runAllTimersAsync();
    });

    expect(result.current.brief?.headline).toBe("Block this IP");
    expect(result.current.source).toBe("azure");
    expect(result.current.thinkingActive).toBe(false);
  });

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

  it("cancels synthesis when switching indicators", async () => {
    let resolveFirst!: (value: GenerateIndicatorBriefResponse) => void;
    const { requestIndicatorBriefGeneration } = await import("@/lib/indicator-brief-client");
    vi.mocked(requestIndicatorBriefGeneration)
      .mockImplementationOnce(
        () =>
          new Promise<GenerateIndicatorBriefResponse>((resolve) => {
            resolveFirst = resolve;
          })
      )
      .mockResolvedValueOnce({
        ...azureResult,
        brief: { ...azureResult.brief, headline: "Second indicator brief" },
      });

    const secondContext: IndicatorBriefToolContext = {
      ...toolContext,
      indicator: { ...toolContext.indicator, id: "ind_other", value: "198.51.100.4" },
    };

    const { result, rerender } = renderHook(
      ({ ctx }: { ctx: IndicatorBriefToolContext }) =>
        useIndicatorAgentBrief({
          tenantId: "tenant_a",
          toolContext: ctx,
          intelProfile: profile,
          deterministicSteps: [],
          waitForExternal: false,
        }),
      { initialProps: { ctx: toolContext } }
    );

    await waitFor(() => {
      expect(requestIndicatorBriefGeneration).toHaveBeenCalledTimes(1);
    });

    rerender({ ctx: secondContext });

    await waitFor(() => {
      expect(requestIndicatorBriefGeneration).toHaveBeenCalledTimes(2);
    });

    await act(async () => {
      resolveFirst(azureResult);
      await new Promise((r) => setTimeout(r, 100));
    });

    expect(result.current.brief?.headline).not.toBe("Block this IP");

    await act(async () => {
      await new Promise((r) => setTimeout(r, 2900));
    });

    await waitFor(() => {
      expect(result.current.brief?.headline).toBe("Second indicator brief");
    });
  }, 10000);
});
