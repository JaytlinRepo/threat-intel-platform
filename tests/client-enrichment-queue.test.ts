import { afterEach, describe, expect, it, vi } from "vitest";
import {
  beginInteractiveEnrichmentPriority,
  clearClientEnrichmentQueueForTests,
  clientEnrichmentQueueSizeForTests,
  endInteractiveEnrichmentPriority,
  enqueueBulkSubmitEnrichments,
  interactiveEnrichmentFocusForTests,
} from "@/lib/enrichment/client-enrichment-queue";

afterEach(() => {
  clearClientEnrichmentQueueForTests();
  vi.restoreAllMocks();
});

describe("client bulk enrichment queue", () => {
  it("enqueues unique indicator ids", () => {
    expect(enqueueBulkSubmitEnrichments(["a", "b", "a"])).toBe(2);
    expect(clientEnrichmentQueueSizeForTests()).toBe(2);
  });

  it("drops a queued id when interactive priority begins", () => {
    enqueueBulkSubmitEnrichments(["a", "b", "c"]);
    beginInteractiveEnrichmentPriority("b");
    expect(interactiveEnrichmentFocusForTests()).toBe("b");
    expect(clientEnrichmentQueueSizeForTests()).toBe(2);
    endInteractiveEnrichmentPriority("b");
    expect(interactiveEnrichmentFocusForTests()).toBeNull();
  });

  it("does not re-queue an indicator currently under interactive focus", () => {
    beginInteractiveEnrichmentPriority("x");
    expect(enqueueBulkSubmitEnrichments(["x", "y"])).toBe(1);
    expect(clientEnrichmentQueueSizeForTests()).toBe(1);
  });
});
