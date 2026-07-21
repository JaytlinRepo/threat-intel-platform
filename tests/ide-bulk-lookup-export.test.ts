/** @vitest-environment jsdom */
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { exportBulkLookupCsv } from "@/lib/ide/bulk-lookup-export";
import type { IdeBulkLookupRow } from "@/lib/ide/bulk-lookup";

describe("exportBulkLookupCsv", () => {
  const rows: IdeBulkLookupRow[] = [
    {
      line: 1,
      value: "1.2.3.4",
      sessionId: "session_1",
      indicatorType: "ip",
      normalizedValue: "1.2.3.4",
    verdictChip: {
      score: 640,
      uncertaintyLow: 600,
      uncertaintyHigh: 680,
      completeness: 0.75,
      confidence: 0.75,
      severity: "high",
    },
      headline: "Flagged by multiple sources",
    },
  ];

  beforeEach(() => {
    vi.stubGlobal("URL", {
      createObjectURL: vi.fn(() => "blob:test"),
      revokeObjectURL: vi.fn(),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("downloads a CSV with score and assessment columns", () => {
    const click = vi.fn();
    const anchor = {
      href: "",
      download: "",
      click,
    } as unknown as HTMLAnchorElement;
    const createElement = vi.spyOn(document, "createElement").mockReturnValue(anchor);
    const appendChild = vi.spyOn(document.body, "appendChild").mockImplementation(() => anchor);
    const removeChild = vi.spyOn(document.body, "removeChild").mockImplementation(() => anchor);

    exportBulkLookupCsv(rows);

    expect(createElement).toHaveBeenCalledWith("a");
    expect(anchor.download).toMatch(/^lookup-bulk-\d{4}-\d{2}-\d{2}-\d{4}\.csv$/);
    expect(click).toHaveBeenCalled();
    expect(appendChild).toHaveBeenCalled();
    expect(removeChild).toHaveBeenCalled();
  });
});
