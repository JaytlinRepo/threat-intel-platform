/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import type { InterpretSearchResponse } from "@/lib/search/actions";

// The hook debounces a server round-trip; drive it with fake timers and a
// controllable mock so we can assert what it shows between keystrokes.
const interpretSearchAction = vi.fn(
  async (input: string): Promise<InterpretSearchResponse> => ({
    // "azure" source is the tell: a real refinement that differs from the
    // instant deterministic parse. A stale response leaking through would
    // show source "azure" for an input it does not describe.
    result: {
      query: {
        types: [],
        activities: [],
        sourceCategories: [],
        states: [],
        threatGroupIds: [],
        tags: [],
        unboundTerms: [],
        text: input,
      },
      confidence: "high",
      bindings: [{ token: input, boundTo: `value:${input}` }],
      ambiguities: [],
    },
    source: "azure",
  })
);

vi.mock("@/lib/search/actions", () => ({
  interpretSearchAction: (input: string) => interpretSearchAction(input),
}));

import { useSearchInterpretation } from "@/lib/use-search-interpretation";

describe("useSearchInterpretation", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    interpretSearchAction.mockClear();
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  async function settleRemote() {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
  }

  it("shows the current input's deterministic parse instantly, never a prior input's refinement", async () => {
    const { result, rerender } = renderHook(
      ({ input }) => useSearchInterpretation(input),
      { initialProps: { input: "apt29 beacon" } }
    );

    // Instant deterministic chips before any debounce resolves.
    expect(result.current.source).toBe("deterministic");

    // Let the refinement for the first query land.
    await settleRemote();
    expect(result.current.source).toBe("azure");
    expect(result.current.result.query.text).toBe("apt29 beacon");

    // User edits the query. The refinement for the OLD input must not be shown
    // for the NEW input — the hook must fall back to the fresh deterministic
    // parse until a refinement for the new input arrives.
    rerender({ input: "fin7 phishing" });
    expect(result.current.source).toBe("deterministic");
    expect(result.current.result.query.text).not.toBe("apt29 beacon");
    expect(result.current.loading).toBe(true);

    // After the new debounce resolves, the refinement for the new input shows.
    await settleRemote();
    expect(result.current.source).toBe("azure");
    expect(result.current.result.query.text).toBe("fin7 phishing");
  });
});
