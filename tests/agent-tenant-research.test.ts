import { describe, expect, it } from "vitest";
import { runTenantSearchTool } from "@/lib/agent/research-tools/tenant-search";
import { runTenantIndicatorGetTool } from "@/lib/agent/research-tools/tenant-indicator";
import { runLookupSessionAnalyzeTool } from "@/lib/agent/research-tools/lookup-session";
import { enrichPlatformAgentDeliverReply } from "@/lib/agent/platform-deliver";
import { makeIndicator, makeEvidence, makeSource } from "@/tests/fixtures";

const tenant = {
  indicators: [
    makeIndicator({ id: "ind_1", value: "203.0.113.50", type: "ip", state: "published" }),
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
};

describe("tenant research tools", () => {
  it("previews workbench search matches", () => {
    const result = runTenantSearchTool({
      question: "show high severity indicators from the last 7 days",
      surface: "workbench",
      tenant,
    });
    expect(result?.toolId).toBe("tenant_search");
    expect(result?.claims.length).toBeGreaterThan(0);
  });

  it("returns tenant indicator claims for scoped questions", () => {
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
    expect(result?.toolId).toBe("tenant_indicator_get");
    expect(result?.claims.some((c) => c.fact.includes("203.0.113.50"))).toBe(true);
  });
});

describe("lookup session analyze tool", () => {
  it("includes score and assessment claims", () => {
    const result = runLookupSessionAnalyzeTool(
      {
        sessionId: "ses_1",
        value: "61.62.156.169",
        normalizedValue: "61.62.156.169",
        indicatorType: "ip",
        hasBrief: true,
        hasEnrichment: true,
        score: 720,
        severity: "high",
        vendorSourceCount: 3,
        evidenceCount: 5,
        assessment: {
          headline: "Elevated concern",
          summary: "Multiple vendors report malicious context.",
          verdictLine: "Score reflects vendor consensus.",
          bullets: ["GreyNoise: malicious", "VT: 12/70 detections"],
        },
      },
      "tell me about this indicator"
    );
    expect(result.claims.some((c) => c.id === "lookup_session_score")).toBe(true);
    expect(result.claims.some((c) => c.source === "lookup_assessment")).toBe(true);
  });
});

describe("enrichPlatformAgentDeliverReply", () => {
  it("synthesizes workbench inventory answers", async () => {
    const result = await enrichPlatformAgentDeliverReply({
      question: "show indicators from the last 7 days",
      baseContent: "fallback",
      researchContext: {
        question: "show indicators from the last 7 days",
        surface: "workbench",
        tenant,
      },
      webSearch: async () => ({ ok: false }),
      synthesizeResearch: async ({ bundle }) => ({
        prose: bundle.claims.map((c) => `• ${c.fact}`).join("\n"),
        source: "deterministic",
      }),
      newToolStepId: () => "tool_1",
    });
    expect(result.content).toContain("workbench inventory");
    expect(result.toolSteps?.some((s) => s.label === "Workbench search")).toBe(true);
    expect(result.content).not.toBe("fallback");
  });
});
