/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import type { InterpretEntitySearchResponse } from "@/lib/search/actions";

// Echo the input into the (otherwise "azure") refinement so a stale response
// shown for the wrong input is detectable.
const interpretEntitySearchAction = vi.fn(
  async (input: string, _tab: string): Promise<InterpretEntitySearchResponse> => ({
    result: {
      query: { text: input },
      confidence: "high",
      ambiguities: [],
    },
    source: "azure",
  })
);

vi.mock("@/lib/search/actions", () => ({
  interpretEntitySearchAction: (input: string, tab: string) =>
    interpretEntitySearchAction(input, tab),
}));

import { useEntitySearchInterpretation } from "@/lib/use-entity-search-interpretation";

describe("useEntitySearchInterpretation", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    interpretEntitySearchAction.mockClear();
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

  it("never shows a prior input's refinement for the current input", async () => {
    const { result, rerender } = renderHook(
      ({ input }) => useEntitySearchInterpretation(input, "/workbench/cases"),
      { initialProps: { input: "open cases apt29" } }
    );

    expect(result.current.source).toBe("deterministic");

    await settleRemote();
    expect(result.current.source).toBe("azure");
    expect(result.current.result.query.text).toBe("open cases apt29");

    // Edit the query — the refinement for the old input must not be shown.
    rerender({ input: "false positive fin7" });
    expect(result.current.source).toBe("deterministic");
    expect(result.current.result.query.text).not.toBe("open cases apt29");
    expect(result.current.loading).toBe(true);

    await settleRemote();
    expect(result.current.source).toBe("azure");
    expect(result.current.result.query.text).toBe("false positive fin7");
  });
});
