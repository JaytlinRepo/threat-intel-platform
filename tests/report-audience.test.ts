import { describe, expect, it } from "vitest";
import type { IndicatorReport } from "@/lib/indicator-report";
import {
  indicatorReportFilename,
  indicatorReportHtml,
  indicatorReportMarkdown,
} from "@/lib/indicator-report";
import { projectReportForAudience } from "@/lib/report/audience";

const BASE: IndicatorReport = {
  title: "Indicator report · 203.0.113.50",
  generatedAt: "2026-06-16T12:00:00.000Z",
  reportSensitivity: "TLP:AMBER",
  headline: "High · C2 IP",
  indicatorValue: "203.0.113.50",
  indicatorType: "ip",
  verdict: {
    score: 82,
    severityLabel: "High",
    uncertaintyLow: 70,
    uncertaintyHigh: 90,
    confidence: 80,
  },
  mitreTechniques: ["T1071.001"],
  profileRows: [
    { label: "Indicator value", value: "203.0.113.50" },
    { label: "Type", value: "IP address" },
    { label: "TLP marking", value: "TLP:AMBER" },
    { label: "Verdict", value: "82 / High" },
    { label: "Record state", value: "published" },
    { label: "Evidence claims", value: "8" },
    { label: "Tags", value: "c2" },
  ],
  maliciousnessParagraph: "Vendor evidence supports a high-confidence C2 assessment.",
  assessmentBullets: ["Bullet one", "Bullet two", "Bullet three", "Bullet four"],
  environmentParagraph: "Seen in Splunk ES within the last 7 days.",
  tableRows: [
    {
      indicator: "203.0.113.50",
      type: "IP address",
      source: "Splunk ES",
      firstObserved: "2026-06-01",
      lastObserved: "2026-06-10",
    },
  ],
  briefSummary: "Long-form intel brief for analysts.",
  briefBullets: ["Brief A", "Brief B"],
  rationaleLines: ["reputation_assertion: +12.0 · VT"],
};

describe("projectReportForAudience", () => {
  it("executive keeps the finding and drops evidence depth", () => {
    const exec = projectReportForAudience(BASE, "executive");
    expect(exec.audience).toBe("executive");
    expect(exec.title).toMatch(/^Executive brief ·/);
    expect(exec.tableRows).toHaveLength(0);
    expect(exec.rationaleLines).toBeUndefined();
    expect(exec.mitreTechniques).toEqual([]);
    expect(exec.assessmentBullets).toHaveLength(3);
    expect(exec.profileRows.every((row) =>
      ["Indicator value", "Type", "TLP marking", "Verdict"].includes(row.label)
      || ["Suspected activity", "Threat actors", "Campaigns", "Sensitivity"].includes(row.label)
    )).toBe(true);
    expect(exec.briefSummary).toBe(BASE.briefSummary);
    expect(indicatorReportHtml(exec)).not.toContain("Environment observations");
    expect(indicatorReportHtml(exec)).toContain("Executive brief");
  });

  it("technical keeps rationale and drops the conversational brief", () => {
    const technical = projectReportForAudience(BASE, "technical");
    expect(technical.audience).toBe("technical");
    expect(technical.briefSummary).toBeUndefined();
    expect(technical.briefBullets).toBeUndefined();
    expect(technical.rationaleLines).toEqual(BASE.rationaleLines);
    expect(technical.tableRows).toHaveLength(1);
    expect(indicatorReportHtml(technical)).toContain("Per-evidence rationale");
    expect(indicatorReportMarkdown(technical)).toContain("Per-evidence rationale");
  });

  it("full keeps everything and stamps the audience", () => {
    const full = projectReportForAudience(BASE, "full");
    expect(full.audience).toBe("full");
    expect(full.briefSummary).toBe(BASE.briefSummary);
    expect(full.tableRows).toHaveLength(1);
    expect(indicatorReportFilename(full, "pdf")).toBe(
      "indicator-report-full-203-0-113-50-2026-06-16.pdf"
    );
    expect(indicatorReportFilename(projectReportForAudience(BASE, "executive"), "md")).toBe(
      "indicator-report-exec-203-0-113-50-2026-06-16.md"
    );
  });
});
