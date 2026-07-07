/** @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useIdeBrief } from "@/components/ide/use-ide-brief";
import { INDICATOR_BRIEF_GENERATION_TIMEOUT_MS } from "@/components/indicators/indicator-brief-hook-helpers";
import type { LookupSessionWithVerdict } from "@/lib/ide/lookup-repository";
import type { IndicatorIntelProfile } from "@/lib/indicator-intel-profile";
import type { GenerateIndicatorBriefResponse } from "@/lib/indicator-brief-generate";
import { getIndicatorBriefAzureStatusAction } from "@/lib/indicator-brief-actions";

const ensureBriefMock = vi.fn((_sessionId: string): Promise<GenerateIndicatorBriefResponse> => {
  throw new Error("not configured");
});

vi.mock("@/lib/indicator-brief-actions", () => ({
  getIndicatorBriefAzureStatusAction: vi.fn(async () => ({ configured: true })),
}));

vi.mock("@/lib/indicator-brief-client", () => ({
  requestLookupBriefGeneration: (sessionId: string) => ensureBriefMock(sessionId),
}));

const intelProfile: IndicatorIntelProfile = {
  assessment: {
    headline: "Block this IP",
    summary: "Suspicious scanning host",
    verdictLine: "Score 700/1000.",
    reasoning: ["Seen scanning across many ports"],
  },
  platform: { links: [], linkCount: 0 },
  external: { bullets: [], sourceLinks: [{ name: "GreyNoise", href: "https://gn" }], loading: false },
  unifiedBullets: ["Seen scanning across many ports"],
  suggestedSteps: [],
};

function makeSession(overrides: Partial<LookupSessionWithVerdict> = {}): LookupSessionWithVerdict {
  return {
    id: "sess_1",
    indicatorType: "ip",
    value: "203.0.113.10",
    normalizedValue: "203.0.113.10",
    enrichment: { indicatorType: "ip", indicatorValue: "203.0.113.10", sources: [], claims: [], filledClaimTypes: [], durationMs: 1 },
    brief: null,
    mitreTechniqueIds: [],
    inferredActivityClass: "scanning",
    notes: null,
    createdAt: "2026-07-01T00:00:00Z",
    lastViewedAt: "2026-07-01T00:00:00Z",
    verdict: null,
    verdictEvidence: [],
    verdictSources: [],
    verdictChip: null,
    traits: [],
    tags: [],
    intelProfile,
    ...overrides,
  };
}

const azureResult: GenerateIndicatorBriefResponse = {
  brief: { headline: "AI: Block this IP", summary: "Synthesized", bullets: ["Scanner"], sourceLinks: [] },
  suggestedSteps: [],
  thinkingTrace: "",
  source: "azure",
  stepsSource: "azure",
  configured: true,
};

function pendingAzureResult(): {
  promise: Promise<GenerateIndicatorBriefResponse>;
  resolve: (value: GenerateIndicatorBriefResponse) => void;
} {
  let resolve!: (value: GenerateIndicatorBriefResponse) => void;
  const promise = new Promise<GenerateIndicatorBriefResponse>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe("useIdeBrief", () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.mocked(getIndicatorBriefAzureStatusAction).mockResolvedValue({ configured: true });
    vi.useRealTimers();
  });

  it("shows thinking before the AI brief resolves", async () => {
    const pending = pendingAzureResult();
    ensureBriefMock.mockReturnValue(pending.promise);
    const { result } = renderHook(() => useIdeBrief(makeSession()));

    await waitFor(() => expect(result.current.thinkingActive).toBe(true));
    expect(result.current.showThinkingBlock).toBe(true);
    expect(result.current.brief).toBeNull();
    expect(result.current.thinkingTarget.length).toBeGreaterThan(0);

    await act(async () => {
      pending.resolve(azureResult);
      await pending.promise;
    });
  });

  it("reveals the AI synthesis when generation completes", async () => {
    ensureBriefMock.mockResolvedValue(azureResult);
    const { result } = renderHook(() => useIdeBrief(makeSession()));

    await waitFor(() => expect(result.current.brief?.headline).toBe("AI: Block this IP"));
    expect(result.current.source).toBe("azure");
    expect(result.current.thinkingActive).toBe(false);
    expect(result.current.thinkingDurationMs).toBeGreaterThanOrEqual(0);
  });

  it("shows a persisted session brief immediately without synthesizing", async () => {
    const { result } = renderHook(() => useIdeBrief(makeSession({ brief: azureResult })));

    await waitFor(() => expect(result.current.brief?.headline).toBe("AI: Block this IP"));
    expect(result.current.thinkingActive).toBe(false);
    expect(result.current.showThinkingBlock).toBe(false);
    expect(ensureBriefMock).not.toHaveBeenCalled();
  });

  it("runs synthesis exactly once for a stable session", async () => {
    ensureBriefMock.mockResolvedValue(azureResult);
    const session = makeSession();
    const { rerender } = renderHook(({ s }: { s: LookupSessionWithVerdict }) => useIdeBrief(s), {
      initialProps: { s: session },
    });

    await waitFor(() => expect(ensureBriefMock).toHaveBeenCalledTimes(1));
    rerender({ s: session });
    rerender({ s: { ...session } });
    expect(ensureBriefMock).toHaveBeenCalledTimes(1);
  });

  it("does not synthesize when the session has no intel profile", async () => {
    const { result } = renderHook(() => useIdeBrief(makeSession({ intelProfile: null })));

    await waitFor(() => expect(result.current.synthesisLoading).toBe(false));
    expect(result.current.brief).toBeNull();
    expect(ensureBriefMock).not.toHaveBeenCalled();
  });

  it("retries synthesis after effect cleanup (React strict-mode remount)", async () => {
    const pending = pendingAzureResult();
    ensureBriefMock.mockReturnValue(pending.promise);
    const { result, unmount } = renderHook(() => useIdeBrief(makeSession()));

    await waitFor(() => expect(result.current.thinkingActive).toBe(true));
    unmount();

    ensureBriefMock.mockResolvedValue(azureResult);
    const { result: remounted } = renderHook(() => useIdeBrief(makeSession()));
    await waitFor(() => expect(ensureBriefMock).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(remounted.current.brief?.headline).toBe("AI: Block this IP"));
  });

  it("falls back to a deterministic brief when synthesis fails", async () => {
    ensureBriefMock.mockRejectedValue(new Error("Azure unavailable"));
    const { result } = renderHook(() => useIdeBrief(makeSession()));

    await waitFor(() => expect(result.current.brief?.headline).toBe("Block this IP"));
    expect(result.current.source).toBe("deterministic");
    expect(result.current.thinkingActive).toBe(false);
  });

  it("upgrades to Azure when synthesis finishes after the soft timeout", async () => {
    vi.useFakeTimers();
    let resolveGeneration!: (value: GenerateIndicatorBriefResponse) => void;
    ensureBriefMock.mockImplementation(
      () =>
        new Promise<GenerateIndicatorBriefResponse>((resolve) => {
          resolveGeneration = resolve;
        })
    );

    const { result } = renderHook(() => useIdeBrief(makeSession()));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(result.current.thinkingActive).toBe(true);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(INDICATOR_BRIEF_GENERATION_TIMEOUT_MS + 3_000);
    });

    expect(result.current.brief?.headline).toBe("Block this IP");
    expect(result.current.source).toBe("deterministic");

    await act(async () => {
      resolveGeneration(azureResult);
      await vi.runAllTimersAsync();
    });

    expect(result.current.brief?.headline).toBe("AI: Block this IP");
    expect(result.current.source).toBe("azure");
  });

  it("does not downgrade Azure when the soft timeout fires later", async () => {
    vi.useFakeTimers();
    ensureBriefMock.mockResolvedValue(azureResult);

    const { result } = renderHook(() => useIdeBrief(makeSession()));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });

    expect(result.current.source).toBe("azure");
    expect(result.current.brief?.headline).toBe("AI: Block this IP");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(INDICATOR_BRIEF_GENERATION_TIMEOUT_MS);
    });

    expect(result.current.source).toBe("azure");
    expect(result.current.brief?.headline).toBe("AI: Block this IP");
  });
});
