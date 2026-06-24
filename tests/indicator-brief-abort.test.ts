import { describe, expect, it } from "vitest";
import {
  BriefGenerationAbortedError,
  isBriefGenerationAborted,
  throwIfAborted,
} from "@/lib/indicator-brief-abort";

describe("indicator brief abort", () => {
  it("throws when signal is already aborted", () => {
    const controller = new AbortController();
    controller.abort();
    expect(() => throwIfAborted(controller.signal)).toThrow(BriefGenerationAbortedError);
  });

  it("detects abort errors", () => {
    expect(isBriefGenerationAborted(new BriefGenerationAbortedError())).toBe(true);
    expect(isBriefGenerationAborted(new DOMException("aborted", "AbortError"))).toBe(true);
    expect(isBriefGenerationAborted(new Error("other"))).toBe(false);
  });
});
