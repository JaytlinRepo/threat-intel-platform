/**
 * Static + behavioral guardrails for IDE lookup brief synthesis regressions.
 * @vitest-environment jsdom
 */
import "@testing-library/jest-dom/vitest";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi, afterEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import {
  ENTERPRISE_BRIEF_CACHE_PROBE_SNIPPET,
  IDE_BRIEF_FORBIDDEN_HOOK_IMPORTS,
  IDE_BRIEF_REQUIRED_HOOK_IMPORT,
  IDE_BRIEF_REQUIRED_SCHEDULER,
  IDE_LOOKUP_THINKING_PREFIX,
} from "@/lib/ide/brief-synthesis-contract";
import { useIdeBrief } from "@/components/ide/use-ide-brief";
import type { GenerateIndicatorBriefResponse } from "@/lib/indicator-brief-generate";
import type { LookupSessionWithVerdict } from "@/lib/ide/lookup-repository";
import type { IndicatorIntelProfile } from "@/lib/indicator-intel-profile";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function readSource(relativePath: string): string {
  return readFileSync(resolve(ROOT, relativePath), "utf8");
}

const ensureBriefMock = vi.fn((_sessionId: string): Promise<GenerateIndicatorBriefResponse> => {
  throw new Error("not configured");
});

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
  conditionalDisposition: [],
  suggestedSteps: [],
};

function makeSession(overrides: Partial<LookupSessionWithVerdict> = {}): LookupSessionWithVerdict {
  return {
    id: "sess_guard",
    indicatorType: "ip",
    value: "144.91.66.169",
    normalizedValue: "144.91.66.169",
    enrichment: {
      indicatorType: "ip",
      indicatorValue: "144.91.66.169",
      sources: [],
      claims: [],
      filledClaimTypes: [],
      durationMs: 1,
    },
    brief: null,
    mitreTechniqueIds: [],
    inferredActivityClass: "scanning",
    notes: null,
      analystOutcome: null,
    lastManualEnrichmentAt: null,
    createdAt: "2026-07-01T00:00:00Z",
    lastViewedAt: "2026-07-01T00:00:00Z",
    verdict: null,
    verdictEvidence: [],
    verdictSources: [],
    verdictChip: null,
    traits: [],
    tags: [],
    intelProfile,
    glanceWhy: null,
    ...overrides,
  };
}

const azureResult: GenerateIndicatorBriefResponse = {
  brief: {
    headline: "AI: Block this IP",
    summary: "Synthesized",
    bullets: ["Scanner"],
    sourceLinks: [],
  },
  suggestedSteps: [],
  thinkingTrace: "",
  source: "azure",
  stepsSource: "azure",
  configured: true,
};

describe("IDE brief synthesis guardrails (static)", () => {
  const ideBriefHookSource = readSource("components/ide/use-ide-brief.ts");
  const lookupWorkspaceSource = readSource("components/ide/lookup-workspace.tsx");
  const enterpriseBriefHookSource = readSource("components/indicators/use-indicator-agent-brief.ts");

  it("forbids blocking server-action probes in useIdeBrief", () => {
    for (const forbidden of IDE_BRIEF_FORBIDDEN_HOOK_IMPORTS) {
      expect(ideBriefHookSource).not.toContain(forbidden);
    }
  });

  it("requires HTTP brief client + soft-timeout scheduler in useIdeBrief", () => {
    expect(ideBriefHookSource).toContain(IDE_BRIEF_REQUIRED_HOOK_IMPORT);
    expect(ideBriefHookSource).toContain(IDE_BRIEF_REQUIRED_SCHEDULER);
  });

  it("schedules brief API in the same effect turn as beginThinking (no await gate)", () => {
    const beginIdx = ideBriefHookSource.indexOf("beginThinking();");
    const scheduleIdx = ideBriefHookSource.indexOf("scheduleBriefSynthesisWithSoftTimeout({");
    const generationPromiseIdx = ideBriefHookSource.indexOf(
      "generationPromise: requestLookupBriefGeneration(sessionId)"
    );

    expect(beginIdx).toBeGreaterThan(-1);
    expect(scheduleIdx).toBeGreaterThan(beginIdx);
    expect(generationPromiseIdx).toBeGreaterThan(scheduleIdx);

    const betweenBeginAndSchedule = ideBriefHookSource.slice(beginIdx, scheduleIdx);
    expect(betweenBeginAndSchedule).not.toMatch(/\bawait\b/);
  });

  it("ignores soft-timeout interim reveals so Assessment paints once", () => {
    expect(ideBriefHookSource).toContain("if (meta.interim) return;");
  });

  it("overview Assessment does not mount InstantAssessment under thinking", () => {
    const lookupDetailSource = readSource("components/ide/lookup-detail.tsx");
    expect(lookupDetailSource).not.toContain("LookupInstantAssessment");
    expect(lookupDetailSource).toContain("ThinkingNarration");
    expect(lookupDetailSource).toContain("IndicatorIntelBrief");
    expect(lookupDetailSource).toContain("briefSource={briefSource}");
    expect(lookupDetailSource).toContain("Investigation assistant");
  });

  it("hydrates Assessment only from azure session briefs", () => {
    expect(ideBriefHookSource).toContain('sessionBrief.source !== "azure"');
    expect(ideBriefHookSource).toContain("if (!sessionBrief || sessionBrief.source !== \"azure\") return null;");
  });

  it("InstantAssessment refuses facts+thinking composition (belt-and-suspenders)", () => {
    const instantSource = readSource("components/ide/lookup-instant-assessment.tsx");
    expect(instantSource).toContain("if (thinking)");
    // Facts path must not reintroduce a thinking slot under bullets / verdict.
    expect(instantSource).not.toMatch(/verdictLine[\s\S]*\{thinking \?/);
  });

  it("only depends on sessionId for the synthesis effect (not session.brief)", () => {
    expect(ideBriefHookSource).toMatch(/}, \[sessionId\]\);/);
    expect(ideBriefHookSource).not.toMatch(/}, \[sessionId, session\?\.brief\]\);/);
  });

  it("mounts only the active workspace tab content", () => {
    expect(lookupWorkspaceSource).toContain("const activeTab = tabs.find((tab) => tab.id === activeId)");
    expect(lookupWorkspaceSource).toContain("{activeTab.kind === \"lookup\" && <LookupDetail session={activeTab.session} />}");
    expect(lookupWorkspaceSource).not.toContain('active ? "" : "hidden"');
  });

  it("keeps enterprise brief effect deps narrow (no externalLoading invalidation)", () => {
    expect(enterpriseBriefHookSource).toMatch(/}, \[tenantId, indicatorId, cacheSetters\]\);/);
    expect(enterpriseBriefHookSource).not.toContain("externalLoading");
  });
});

describe("IDE brief synthesis guardrails (behavioral)", () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  it("never surfaces enterprise cache-probe copy in IDE thinking", async () => {
    ensureBriefMock.mockImplementation(() => new Promise(() => {}));
    const { result } = renderHook(() => useIdeBrief(makeSession()));

    expect(result.current.thinkingTarget).toContain(IDE_LOOKUP_THINKING_PREFIX);
    expect(result.current.thinkingTarget).not.toContain(ENTERPRISE_BRIEF_CACHE_PROBE_SNIPPET);

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
    });

    expect(result.current.thinkingTarget).not.toContain(ENTERPRISE_BRIEF_CACHE_PROBE_SNIPPET);
  });

  it("calls the brief API on mount without waiting for a server-action probe", () => {
    ensureBriefMock.mockImplementation(() => new Promise(() => {}));
    renderHook(() => useIdeBrief(makeSession()));
    expect(ensureBriefMock).toHaveBeenCalledTimes(1);
    expect(ensureBriefMock).toHaveBeenCalledWith("sess_guard");
  });

  it("always ends with a visible brief or clears thinking (never blank stuck state)", async () => {
    ensureBriefMock.mockResolvedValue(azureResult);
    const { result } = renderHook(() => useIdeBrief(makeSession()));

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 2900));
    });

    await waitFor(() => expect(result.current.brief?.headline).toBe("AI: Block this IP"));

    const hasBrief = Boolean(result.current.brief) && !result.current.synthesisLoading;
    const hasThinking = result.current.showThinkingBlock;
    expect(hasBrief || hasThinking).toBe(true);
    expect(hasBrief).toBe(true);
    expect(result.current.thinkingActive).toBe(false);
  }, 10000);

  it("hydrates azure session brief without calling the brief API", async () => {
    const { result } = renderHook(() => useIdeBrief(makeSession({ brief: azureResult })));

    await waitFor(() => expect(result.current.brief?.headline).toBe("AI: Block this IP"));
    expect(ensureBriefMock).not.toHaveBeenCalled();
    expect(result.current.showThinkingBlock).toBe(false);
  });

  it("does not hydrate a deterministic session brief as Assessment", async () => {
    ensureBriefMock.mockImplementation(() => new Promise(() => {}));
    const { result } = renderHook(() =>
      useIdeBrief(
        makeSession({
          brief: {
            ...azureResult,
            source: "deterministic",
            brief: {
              headline: "Allow this IP",
              summary: "Vendor context only",
              bullets: ["GreyNoise benign"],
              sourceLinks: [],
            },
          },
        })
      )
    );

    expect(result.current.brief).toBeNull();
    expect(result.current.source).toBe("deterministic");
    expect(ensureBriefMock).toHaveBeenCalledTimes(1);
  });
});
