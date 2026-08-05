/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  INDICATOR_BRIEF_GENERATION_TIMEOUT_MS,
  scheduleBriefSynthesisWithSoftTimeout,
  type BriefSynthesisSource,
} from "@/components/indicators/indicator-brief-hook-helpers";

type BriefResult = { source: BriefSynthesisSource; headline: string };

describe("scheduleBriefSynthesisWithSoftTimeout", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("reveals an interim deterministic brief at the soft timeout", async () => {
    vi.useFakeTimers();
    const reveals: BriefResult[] = [];
    let resolveGeneration!: (value: BriefResult) => void;
    const generation = new Promise<BriefResult>((resolve) => {
      resolveGeneration = resolve;
    });

    scheduleBriefSynthesisWithSoftTimeout<BriefResult>({
      generationPromise: generation,
      timeoutMs: 1_000,
      interimFallback: () => ({ source: "deterministic", headline: "Interim" }),
      isStale: () => false,
      reveal: (result) => {
        reveals.push(result);
      },
    });

    await vi.advanceTimersByTimeAsync(1_000);
    expect(reveals).toEqual([{ source: "deterministic", headline: "Interim" }]);

    resolveGeneration({ source: "azure", headline: "Azure" });
    await vi.runAllTimersAsync();
    expect(reveals).toEqual([
      { source: "deterministic", headline: "Interim" },
      { source: "azure", headline: "Azure" },
    ]);
  });

  it("does not downgrade azure when the soft timeout fires later", async () => {
    vi.useFakeTimers();
    const reveals: BriefResult[] = [];

    scheduleBriefSynthesisWithSoftTimeout<BriefResult>({
      generationPromise: Promise.resolve({ source: "azure", headline: "Azure" }),
      timeoutMs: 1_000,
      interimFallback: () => ({ source: "deterministic", headline: "Interim" }),
      isStale: () => false,
      reveal: (result) => {
        reveals.push(result);
      },
    });

    await vi.runAllTimersAsync();
    expect(reveals).toEqual([{ source: "azure", headline: "Azure" }]);

    await vi.advanceTimersByTimeAsync(1_000);
    expect(reveals).toEqual([{ source: "azure", headline: "Azure" }]);
  });

  it("skips interim reveal when the server resolves before the timeout", async () => {
    vi.useFakeTimers();
    const reveals: BriefResult[] = [];
    let resolveGeneration!: (value: BriefResult) => void;
    const generation = new Promise<BriefResult>((resolve) => {
      resolveGeneration = resolve;
    });

    scheduleBriefSynthesisWithSoftTimeout<BriefResult>({
      generationPromise: generation,
      timeoutMs: 5_000,
      interimFallback: () => ({ source: "deterministic", headline: "Interim" }),
      isStale: () => false,
      reveal: (result) => {
        reveals.push(result);
      },
    });

    resolveGeneration({ source: "azure", headline: "Azure" });
    await vi.runAllTimersAsync();
    expect(reveals).toEqual([{ source: "azure", headline: "Azure" }]);

    await vi.advanceTimersByTimeAsync(5_000);
    expect(reveals).toEqual([{ source: "azure", headline: "Azure" }]);
  });

  it("documents the production timeout constant as a soft deadline only", () => {
    // Guardrail: if this drops without revisiting scheduleBriefSynthesisWithSoftTimeout,
    // someone may reintroduce Promise.race and drop late Azure responses again.
    expect(INDICATOR_BRIEF_GENERATION_TIMEOUT_MS).toBe(12_000);
  });

  it("does not reveal when the caller marks the generation stale", async () => {
    vi.useFakeTimers();
    const reveals: BriefResult[] = [];
    let stale = false;

    scheduleBriefSynthesisWithSoftTimeout<BriefResult>({
      generationPromise: new Promise<BriefResult>(() => {}),
      timeoutMs: 1_000,
      interimFallback: () => ({ source: "deterministic", headline: "Interim" }),
      isStale: () => stale,
      reveal: (result) => {
        reveals.push(result);
      },
    });

    stale = true;
    await vi.advanceTimersByTimeAsync(1_000);
    expect(reveals).toEqual([]);
  });
});
