import { describe, expect, it } from "vitest";
import { runTenantDispositionSearchTool } from "@/lib/agent/research-tools/tenant-dispositions";
import { runTenantDetectionStackHealthTool } from "@/lib/agent/research-tools/tenant-detection-stack";
import { runTenantIndicatorGetTool } from "@/lib/agent/research-tools/tenant-indicator";
import { runAgentResearchTools } from "@/lib/agent/research-tools/run-research-tools";
import type { AgentTenantResearchData } from "@/lib/agent/research-tools/context";
import { makeEvidence, makeIndicator, makeSource } from "@/tests/fixtures";
import type { Disposition, Integration, IntegrationSyncEvent } from "@/lib/types";

const dispositions: Disposition[] = [
  {
    id: "disp_1",
    indicatorId: "ind_1",
    controlId: "ctrl_splunk",
    controlKind: "siem",
    deployedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    outcome: "bypassed",
    bypassCause: "coverage_gap",
    analystConfirmed: true,
    encounterCount: 4,
    blockCount: 0,
    lastEncounterAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "disp_2",
    indicatorId: "ind_1",
    controlId: "ctrl_defender",
    controlKind: "edr",
    deployedAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
    outcome: "blocked",
    analystConfirmed: true,
    encounterCount: 12,
    blockCount: 12,
    lastEncounterAt: new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString(),
  },
];

const integrations: Integration[] = [
  {
    id: "int_splunk",
    kind: "splunk_es",
    category: "detection_response",
    displayName: "Splunk ES",
    vendor: "Splunk",
    status: "degraded",
    authConfigured: true,
    pushCount24h: 10,
    pullCount24h: 8,
    errorCount24h: 3,
    lastPullAt: "2026-07-11T10:00:00.000Z",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-07-11T10:00:00.000Z",
    createdBy: "u_admin",
  },
  {
    id: "int_vt",
    kind: "virustotal",
    category: "threat_intel",
    displayName: "VirusTotal",
    vendor: "Google",
    status: "healthy",
    authConfigured: true,
    pushCount24h: 0,
    pullCount24h: 40,
    errorCount24h: 0,
    lastPullAt: "2026-07-11T11:00:00.000Z",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-07-11T11:00:00.000Z",
    createdBy: "u_admin",
  },
];

const syncEvents: IntegrationSyncEvent[] = [
  {
    id: "sync_1",
    integrationId: "int_splunk",
    at: "2026-07-11T10:00:00.000Z",
    direction: "pull",
    outcome: "partial",
    durationMs: 1200,
    errorMessage: "timeout on one index",
  },
];

const tenant: AgentTenantResearchData = {
  indicators: [
    makeIndicator({
      id: "ind_1",
      value: "203.0.113.50",
      type: "ip",
      state: "published",
      internalObservation: true,
      internalObservationCount: 3,
      isMassScanner: false,
    }),
  ],
  evidence: [
    makeEvidence({
      id: "ev_1",
      subjectId: "ind_1",
      subjectKind: "indicator",
      sourceId: "src_vt",
    }),
  ],
  sources: { src_vt: makeSource({ id: "src_vt", name: "VirusTotal" }) },
  cases: [],
  threatGroups: [],
  dispositions,
  integrations,
  integrationSyncEvents: syncEvents,
};

describe("tenant disposition search", () => {
  it("rolls up bypassed outcomes for platform surface", () => {
    const result = runTenantDispositionSearchTool({
      question: "what was bypassed last 7 days",
      surface: "workbench",
      tenant,
    });
    expect(result?.toolId).toBe("tenant_disposition_search");
    expect(result?.claims.some((c) => c.fact.includes("bypassed"))).toBe(true);
    expect(result?.claims.some((c) => c.fact.includes("coverage gap"))).toBe(true);
  });

  it("does not run on Lookup surface", () => {
    const result = runTenantDispositionSearchTool({
      question: "what was bypassed last 7 days",
      surface: "analyst_ide",
      tenant,
    });
    expect(result).toBeNull();
  });
});

describe("tenant detection stack health", () => {
  it("reports degraded connectors without secrets", () => {
    const result = runTenantDetectionStackHealthTool({
      question: "which connectors are degraded",
      surface: "dashboards",
      tenant,
    });
    expect(result?.toolId).toBe("tenant_detection_stack_health");
    expect(result?.claims.some((c) => c.fact.includes("Splunk ES"))).toBe(true);
    expect(result?.claims.some((c) => c.fact.includes("degraded"))).toBe(true);
    const joined = result?.claims.map((c) => c.fact).join(" ") ?? "";
    expect(joined.toLowerCase()).not.toMatch(/secret|password|api key|token/);
  });

  it("does not run on Lookup surface", () => {
    const result = runTenantDetectionStackHealthTool({
      question: "which connectors are degraded",
      surface: "analyst_ide",
      tenant,
    });
    expect(result).toBeNull();
  });
});

describe("tenant indicator environment claims", () => {
  it("includes internal observation and latest disposition on platform", () => {
    const result = runTenantIndicatorGetTool({
      question: "what is the score for 203.0.113.50",
      surface: "workbench",
      tenant,
      pageContext: {
        pathname: "/workbench/indicators",
        surface: "workbench",
        locationLabel: "Indicators",
        narrative: "",
        overlayStack: [],
        focus: { kind: "indicator", id: "ind_1" },
        summary: "",
      },
    });
    expect(result?.claims.some((c) => c.source === "tenant_environment")).toBe(true);
    expect(result?.claims.some((c) => c.fact.includes("Internally observed"))).toBe(true);
    expect(result?.claims.some((c) => c.fact.includes("disposition"))).toBe(true);
  });
});

describe("Lookup isolation for env tools", () => {
  it("does not attach disposition or stack tools when surface is Lookup", () => {
    const bundle = runAgentResearchTools("what was bypassed last 7 days", {
      question: "what was bypassed last 7 days",
      surface: "analyst_ide",
      tenant,
      lookupSession: {
        sessionId: "ses_1",
        value: "203.0.113.50",
        normalizedValue: "203.0.113.50",
        indicatorType: "ip",
        hasBrief: false,
        hasEnrichment: true,
        score: 100,
        severity: "low",
        vendorSourceCount: 1,
        evidenceCount: 1,
      },
    });
    expect(bundle.tools.every((t) => t.toolId !== "tenant_disposition_search")).toBe(true);
    expect(bundle.tools.every((t) => t.toolId !== "tenant_detection_stack_health")).toBe(true);
  });

  it("runs disposition tool on platform surface", () => {
    const bundle = runAgentResearchTools("what was bypassed last 7 days", {
      question: "what was bypassed last 7 days",
      surface: "workbench",
      tenant,
    });
    expect(bundle.tools.some((t) => t.toolId === "tenant_disposition_search")).toBe(true);
  });

  it("runs disposition and indicator tools on enterprise_lookup (tenant present)", () => {
    const dispositionBundle = runAgentResearchTools("what was bypassed last 7 days", {
      question: "what was bypassed last 7 days",
      surface: "enterprise_lookup",
      tenant,
    });
    expect(dispositionBundle.tools.some((t) => t.toolId === "tenant_disposition_search")).toBe(
      true
    );

    const indicatorBundle = runAgentResearchTools("what is the score for 203.0.113.50", {
      question: "what is the score for 203.0.113.50",
      surface: "enterprise_lookup",
      tenant,
      pageContext: {
        pathname: "/research",
        surface: "enterprise_lookup",
        locationLabel: "Research",
        narrative: "",
        overlayStack: [],
        summary: "",
      },
    });
    expect(indicatorBundle.tools.some((t) => t.toolId === "tenant_indicator_get")).toBe(true);
  });
});
