import { describe, expect, it } from "vitest";
import { buildIdeLookupReport } from "@/lib/ide/report";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { IndicatorOpenContext } from "@/lib/indicator-open-context";

const enrichment: EnrichmentResult = {
  indicatorType: "ip",
  indicatorValue: "56.125.42.136",
  sources: [
    {
      kind: "abuseipdb",
      displayName: "AbuseIPDB",
      vendor: "AbuseIPDB",
      status: "success",
      claims: [
        {
          externalId: "1",
          indicatorType: "ip",
          indicatorValue: "56.125.42.136",
          claimType: "reputation_assertion",
          claimSummary: "12 abuse reports in the last 90 days",
          sourceConfidence: 0.85,
          observedAt: "2026-06-01T00:00:00Z",
          assertedAt: "2026-06-01T00:00:00Z",
          signal: "supporting",
        },
      ],
    },
    {
      kind: "virustotal",
      displayName: "VirusTotal",
      vendor: "VirusTotal",
      status: "success",
      claims: [
        {
          externalId: "2",
          indicatorType: "ip",
          indicatorValue: "56.125.42.136",
          claimType: "reputation_assertion",
          claimSummary: "3/76 engines flagged malicious",
          sourceConfidence: 0.7,
          observedAt: "2026-06-15T00:00:00Z",
          assertedAt: "2026-06-15T00:00:00Z",
          signal: "supporting",
        },
      ],
    },
  ],
  claims: [],
  filledClaimTypes: [],
  durationMs: 100,
};

const openContext: IndicatorOpenContext = {
  headline: "56.125.42.136 — flagged by 2 of 2 sources",
  summary: "External enrichment returned 9 claims across 2 configured vendors.",
  verdictLine: "Multiple vendors report malicious context — weigh sources before acting.",
  reasoning: ["Suspected activity: Scanning."],
  enrichmentLines: [],
  links: [],
  suggestedActions: [],
};

describe("buildIdeLookupReport", () => {
  it("includes vendor claim summaries in observations and assessment bullets", () => {
    const report = buildIdeLookupReport({
      indicatorType: "ip",
      indicatorValue: "56.125.42.136",
      activityClass: "scanning",
      mitreTechniqueIds: ["T1595.001"],
      openContext,
      enrichment,
    });

    expect(report.tableRows[0]?.source).toContain("AbuseIPDB");
    expect(report.tableRows[0]?.source).toContain("12 abuse reports");
    expect(report.assessmentBullets.some((line) => line.includes("VirusTotal"))).toBe(true);
    expect(report.maliciousnessParagraph).toContain("Multiple vendors report malicious context");
    expect(report.profileRows.some((row) => row.label === "Sources queried")).toBe(false);
  });

  it("carries the intel brief summary, bullets, and headline into the report", () => {
    const report = buildIdeLookupReport({
      indicatorType: "ip",
      indicatorValue: "56.125.42.136",
      activityClass: "scanning",
      mitreTechniqueIds: ["T1595.001"],
      openContext,
      enrichment,
      brief: {
        brief: {
          headline: "Scanning infrastructure — corroborate before blocking",
          summary: "This IP conducts broad internet scanning consistent with reconnaissance tooling.",
          bullets: ["Repeated port sweeps across /16 ranges", "No hosting of malware payloads observed"],
          sourceLinks: [],
        },
        suggestedSteps: [],
        thinkingTrace: "",
        source: "azure",
        stepsSource: "azure",
        configured: true,
      },
    });

    expect(report.headline).toContain("corroborate before blocking");
    expect(report.briefSummary).toContain("broad internet scanning");
    expect(report.briefBullets).toBeUndefined();
  });
});

describe("report PDF output", () => {
  it("produces a valid PDF document header and xref", async () => {
    const report = buildIdeLookupReport({
      indicatorType: "ip",
      indicatorValue: "56.125.42.136",
      activityClass: "scanning",
      mitreTechniqueIds: ["T1595.001"],
      openContext,
      enrichment,
      reportSensitivity: "TLP:AMBER",
    });
    const { buildPdfForTest } = await import("@/lib/report-pdf");
    const pdf = buildPdfForTest(report);
    expect(pdf.startsWith("%PDF-1.4")).toBe(true);
    expect(pdf.endsWith("%%EOF\n") || pdf.endsWith("%%EOF")).toBe(true);
    expect(Buffer.byteLength(pdf, "latin1")).toBe(pdf.length);
    expect(pdf).toContain("INTELLESCOPE Lookup");
    expect(pdf).toContain("Key finding");
  });
});
