import { describe, expect, it } from "vitest";
import {
  buildAssessmentBullets,
  buildEnvironmentParagraph,
  buildIndicatorProfileRows,
  buildIndicatorReport,
  buildMaliciousnessParagraph,
  indicatorReportDoc,
  indicatorReportFilename,
  indicatorReportHtml,
  withReportSensitivity,
} from "@/lib/indicator-report";
import type { IndicatorIntelProfile } from "@/lib/indicator-intel-profile";
import type { Indicator } from "@/lib/types";
import { makeVerdict } from "./fixtures";

const indicator: Indicator = {
  id: "ind_test",
  type: "ip",
  value: "203.0.113.50",
  state: "published",
  createdAt: "2026-06-01T00:00:00.000Z",
  submittedBy: "user_1",
  sensitivity: "TLP:AMBER",
  activityClass: "c2",
  tags: ["c2"],
  threatGroupIds: ["tg_apt29"],
  campaignIds: [],
  mitreTechniques: ["T1071.001"],
  internalObservation: true,
  internalObservationCount: 12,
  isMassScanner: false,
};

const verdict = makeVerdict({
  score: 720,
  uncertaintyLow: 680,
  uncertaintyHigh: 760,
  completeness: 0.72,
  flaggedLowConfidence: false,
  assembly: {
    base: 500,
    evidenceDelta: 180,
    internalObservationBonus: 40,
    cveLinkBonus: 0,
    unanimousMaliciousBonus: 0,
    sourceConsensusMultiplier: 1,
    massScannerCeiling: null,
    knownInfraCeiling: null,
    torExitCeiling: null,
    benignConsensusCeiling: null,
    dropperUrlFloor: null,
    authoritativeVerdictFloor: null,
    maliciousEvidenceFloor: null,
    maliciousFloorCorroborators: null,
    maliciousFloorSourceConfidence: null,
    ipReputationFloor: null,
    ipReputationFloorDimensions: null,
    ipCorroboratedFloor: null,
    cleanConsensusCertainty: false,
    dispositionDampener: null,
    finalScore: 720,
  },
  aggregation: {
    dimensions: [],
    disagreement: 0.1,
    effectiveN: 3,
    rawN: 4,
    weightedTotal: 180,
    naiveTotal: 200,
  },
  decomposition: [
    {
      evidenceId: "ev_1",
      sourceId: "src_abuseipdb",
      claimType: "reputation_assertion",
      contribution: 120,
      weight: 1,
      recencyMultiplier: 1,
      explanation: "high confidence abuse",
    },
  ],
  indicatorId: "ind_test",
  computedAt: "2026-06-01T00:00:00.000Z",
  modelVersion: "1",
});

const intelProfile: IndicatorIntelProfile = {
  assessment: {
    headline: "High · C2 IP",
    summary:
      "Multiple vendor sources associate this IP with command-and-control infrastructure.",
    verdictLine: "Verdict score 720/1000 — high confidence malicious.",
    reasoning: ["AbuseIPDB reports high confidence abuse."],
  },
  platform: { links: [], linkCount: 0 },
  external: {
    bullets: ["VirusTotal: 8/90 engines flagged malicious."],
    sourceLinks: [],
    loading: false,
  },
  unifiedBullets: ["Internal SIEM observed blocked connections."],
  conditionalDisposition: [],
  suggestedSteps: [],
};

const threatGroups = [
  {
    id: "tg_apt29",
    canonicalName: "APT29",
    aliases: [],
    motivation: "espionage",
    origin: "RU",
    active: true,
  },
];

describe("buildIndicatorProfileRows", () => {
  it("includes indicator identity and verdict fields", () => {
    const rows = buildIndicatorProfileRows({
      indicator,
      verdict,
      threatGroups,
      campaigns: [],
      evidenceCount: 5,
    });
    expect(rows.find((r) => r.label === "Indicator value")?.value).toBe("203.0.113.50");
    expect(rows.find((r) => r.label === "Verdict")?.value).toContain("720/1000");
    expect(rows.find((r) => r.label === "Threat actors")?.value).toBe("APT29");
    expect(rows.find((r) => r.label === "MITRE techniques")?.value).toBe("T1071.001");
  });
});

describe("buildMaliciousnessParagraph", () => {
  it("opens with indicator identity and includes assessment context", () => {
    const text = buildMaliciousnessParagraph({
      indicator,
      verdict,
      intelProfile,
      threatGroups,
      campaigns: [],
    });
    expect(text).toContain("203.0.113.50");
    expect(text).toContain("TLP:AMBER");
    expect(text).toContain("command-and-control");
    expect(text).toContain("APT29");
    expect(text).toContain("T1071.001");
  });
});

describe("buildAssessmentBullets", () => {
  it("deduplicates reasoning and vendor bullets", () => {
    const bullets = buildAssessmentBullets({ intelProfile, indicator });
    expect(bullets.length).toBeGreaterThan(0);
    expect(bullets.some((b) => b.includes("AbuseIPDB"))).toBe(true);
  });
});

describe("buildEnvironmentParagraph", () => {
  it("describes environment presence and sources", () => {
    const text = buildEnvironmentParagraph({
      environmentSeen: {
        inEnvironment: true,
        firstSeenAt: "2026-05-01T00:00:00.000Z",
        lastSeenAt: "2026-06-10T00:00:00.000Z",
      },
      environmentScopeHubView: false,
      sourceObservationRollup: [
        {
          sourceId: "src_internal_siem",
          sourceName: "Splunk ES",
          category: "internal",
          count: 12,
          firstObservedAt: "2026-05-01T00:00:00.000Z",
          lastObservedAt: "2026-06-10T00:00:00.000Z",
          integrationId: "int_splunk",
          integrationLabel: "Splunk ES",
        },
      ],
      internalObsTotal: 12,
    });
    expect(text).toContain("observed in your environment");
    expect(text).toContain("1 internal source");
  });

  it("states when not observed in environment", () => {
    const text = buildEnvironmentParagraph({
      environmentSeen: { inEnvironment: false },
      environmentScopeHubView: false,
      sourceObservationRollup: [],
      internalObsTotal: 0,
    });
    expect(text).toContain("has not been observed");
  });
});

describe("indicatorReportFilename", () => {
  it("builds stable filenames by extension", () => {
    const report = buildIndicatorReport({
      indicator,
      verdict,
      intelProfile,
      threatGroups,
      campaigns: [],
      environmentSeen: { inEnvironment: false },
      environmentScopeHubView: false,
      sourceObservationRollup: [],
      internalObsTotal: 0,
      generatedAt: "2026-06-16T12:00:00.000Z",
    });
    expect(indicatorReportFilename(report, "doc")).toBe(
      "indicator-report-203-0-113-50-2026-06-16.doc"
    );
    expect(indicatorReportFilename(report, "pdf")).toBe(
      "indicator-report-203-0-113-50-2026-06-16.pdf"
    );
  });
});

describe("buildIndicatorReport", () => {
  it("builds CTI-style sections and export documents", () => {
    const report = buildIndicatorReport({
      indicator,
      verdict,
      intelProfile,
      threatGroups,
      campaigns: [],
      environmentSeen: { inEnvironment: true, lastSeenAt: "2026-06-10T00:00:00.000Z" },
      environmentScopeHubView: false,
      sourceObservationRollup: [
        {
          sourceId: "src_internal_siem",
          sourceName: "Splunk ES",
          category: "internal",
          count: 5,
          lastObservedAt: "2026-06-10T00:00:00.000Z",
          integrationId: "int_splunk",
          integrationLabel: "Splunk ES",
        },
        {
          sourceId: "src_virustotal",
          sourceName: "VirusTotal",
          category: "vendor",
          count: 1,
        },
      ],
      internalObsTotal: 5,
      evidenceCount: 8,
      generatedAt: "2026-06-16T12:00:00.000Z",
    });

    expect(report.headline).toBe("High · C2 IP");
    expect(report.reportSensitivity).toBe("TLP:AMBER");
    expect(report.profileRows.find((r) => r.label === "TLP marking")?.value).toBe("TLP:AMBER");
    expect(report.profileRows.length).toBeGreaterThan(5);
    expect(report.assessmentBullets.length).toBeGreaterThan(0);
    expect(report.tableRows).toHaveLength(1);
    expect(report.tableRows[0].source).toBe("Splunk ES");
    expect(indicatorReportHtml(report)).toContain("Key finding");
    expect(indicatorReportHtml(report)).toContain("TLP:AMBER");
    expect(indicatorReportHtml(report)).toContain("Indicator profile");
    expect(indicatorReportDoc(report)).toContain("Maliciousness assessment");
  });

  it("falls back to a verdict-based headline when intel headline is empty", () => {
    const report = buildIndicatorReport({
      indicator,
      verdict,
      intelProfile: {
        ...intelProfile,
        assessment: { ...intelProfile.assessment, headline: "   " },
      },
      threatGroups,
      campaigns: [],
      environmentSeen: { inEnvironment: false },
      environmentScopeHubView: false,
      sourceObservationRollup: [],
      internalObsTotal: 0,
      evidenceCount: 0,
    });

    expect(report.headline).toBe("High IP address assessment");
  });

  it("uses the chosen report TLP instead of the platform record", () => {
    const report = buildIndicatorReport({
      indicator,
      verdict,
      intelProfile,
      threatGroups,
      campaigns: [],
      environmentSeen: { inEnvironment: false },
      environmentScopeHubView: false,
      sourceObservationRollup: [],
      internalObsTotal: 0,
      reportSensitivity: "TLP:GREEN",
    });

    expect(report.reportSensitivity).toBe("TLP:GREEN");
    expect(report.profileRows.find((r) => r.label === "TLP marking")?.value).toBe("TLP:GREEN");
    expect(report.maliciousnessParagraph).toContain("TLP:GREEN");
    expect(report.maliciousnessParagraph).not.toContain("TLP:AMBER");
  });
});

describe("withReportSensitivity", () => {
  it("updates TLP across profile and narrative", () => {
    const base = buildIndicatorReport({
      indicator,
      verdict,
      intelProfile,
      threatGroups,
      campaigns: [],
      environmentSeen: { inEnvironment: false },
      environmentScopeHubView: false,
      sourceObservationRollup: [],
      internalObsTotal: 0,
    });
    const updated = withReportSensitivity(base, "TLP:RED");

    expect(updated.reportSensitivity).toBe("TLP:RED");
    expect(updated.profileRows.find((r) => r.label === "TLP marking")?.value).toBe("TLP:RED");
    expect(updated.maliciousnessParagraph).toContain("TLP:RED");
  });
});
