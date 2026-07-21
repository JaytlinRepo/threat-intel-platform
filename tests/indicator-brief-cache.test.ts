import { describe, expect, it, beforeEach, vi } from "vitest";
import {
  clearIndicatorBriefCache,
  getStoredIndicatorBrief,
  indicatorBriefMemoryCacheSize,
  indicatorBriefStorageKey,
  isIndicatorBriefFresh,
  setStoredIndicatorBrief,
  INDICATOR_BRIEF_TTL_MS,
} from "@/lib/indicator-brief-cache";

describe("indicator brief storage", () => {
  beforeEach(() => {
    clearIndicatorBriefCache();
    const store: Record<string, string> = {};
    vi.stubGlobal("localStorage", {
      getItem(key: string) {
        return store[key] ?? null;
      },
      setItem(key: string, value: string) {
        store[key] = value;
      },
      removeItem(key: string) {
        delete store[key];
      },
      key(i: number) {
        return Object.keys(store)[i] ?? null;
      },
      get length() {
        return Object.keys(store).length;
      },
      clear() {
        for (const key of Object.keys(store)) delete store[key];
      },
    });
  });

  it("stores by tenant and indicator id", () => {
    const brief = {
      headline: "Block this IP",
      summary: "Test",
      bullets: ["Russia hosting"],
      sourceLinks: [],
    };
    setStoredIndicatorBrief("tenant_a", "ind_1", {
      brief,
      suggestedSteps: [],
      source: "azure",
      stepsSource: "deterministic",
    });
    expect(getStoredIndicatorBrief("tenant_a", "ind_1")?.brief).toEqual(brief);
    expect(getStoredIndicatorBrief("tenant_b", "ind_1")).toBeUndefined();
  });

  it("expires entries after the TTL", () => {
    const now = Date.parse("2026-06-16T12:00:00.000Z");
    vi.setSystemTime(now);
    setStoredIndicatorBrief("tenant_a", "ind_1", {
      brief: { headline: "h", summary: "s", bullets: [], sourceLinks: [] },
      suggestedSteps: [],
      source: "deterministic",
      stepsSource: "deterministic",
      cachedAt: new Date(now - INDICATOR_BRIEF_TTL_MS - 1000).toISOString(),
    });
    expect(isIndicatorBriefFresh(new Date(now - INDICATOR_BRIEF_TTL_MS - 1000).toISOString(), now)).toBe(
      false
    );
    expect(getStoredIndicatorBrief("tenant_a", "ind_1")).toBeUndefined();
    vi.useRealTimers();
  });

  it("evicts oldest memory entries beyond the cap", () => {
    for (let i = 0; i < 42; i++) {
      setStoredIndicatorBrief("tenant_a", `ind_${i}`, {
        brief: { headline: `h${i}`, summary: "s", bullets: [], sourceLinks: [] },
        suggestedSteps: [],
        source: "deterministic",
        stepsSource: "deterministic",
      });
    }
    expect(indicatorBriefMemoryCacheSize()).toBeLessThanOrEqual(40);
    expect(getStoredIndicatorBrief("tenant_a", "ind_0")).toBeUndefined();
    expect(getStoredIndicatorBrief("tenant_a", "ind_41")).toBeDefined();
  });

  it("builds stable storage keys", () => {
    expect(indicatorBriefStorageKey("tenant_x", "ind_y")).toBe("tenant_x:ind_y");
  });
});
