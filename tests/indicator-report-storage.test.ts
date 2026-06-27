import { describe, expect, it, vi } from "vitest";
import type { IndicatorReportRecord } from "@/lib/indicator-report";
import {
  loadIndicatorReports,
  saveIndicatorReports,
} from "@/lib/indicator-report-storage";

describe("indicator-report-storage", () => {
  it("round-trips reports per tenant in sessionStorage", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("window", {});
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    });

    const record: IndicatorReportRecord = {
      id: "irpt_1",
      indicatorId: "ind_1",
      generatedAt: "2026-06-16T12:00:00.000Z",
      generatedBy: "user_1",
      payload: {
        title: "Indicator report · 1.2.3.4",
        generatedAt: "2026-06-16T12:00:00.000Z",
        reportSensitivity: "TLP:AMBER",
        headline: "Test",
        profileRows: [],
        maliciousnessParagraph: "paragraph",
        assessmentBullets: [],
        environmentParagraph: "env",
        tableRows: [],
      },
    };

    saveIndicatorReports("tenant_a", [record]);
    expect(loadIndicatorReports("tenant_a")).toEqual([record]);
    expect(loadIndicatorReports("tenant_b")).toEqual([]);

    vi.unstubAllGlobals();
  });
});
