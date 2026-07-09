import { describe, expect, it } from "vitest";
import { runCveLookupTool, extractCveIdFromQuestion } from "@/lib/agent/research-tools/cve-lookup";
import {
  runMitreGroupLookupTool,
  runMitreTechniqueLookupTool,
} from "@/lib/agent/research-tools/mitre-group-lookup";
import {
  runAgentResearchTools,
  shouldRunAgentResearchTools,
} from "@/lib/agent/research-tools/run-research-tools";
import { formatResearchClaimsDeterministic } from "@/lib/ai/agent-synthesize";
import { enrichLookupAgentDeliverReply } from "@/lib/agent/lookup-deliver";

describe("cve lookup tool", () => {
  it("extracts CVE ids", () => {
    expect(extractCveIdFromQuestion("what is CVE-2024-3400")).toBe("CVE-2024-3400");
  });

  it("returns platform claims for seeded CVE", () => {
    const result = runCveLookupTool("tell me about CVE-2024-3400");
    expect(result?.claims.some((c) => c.source === "nvd")).toBe(true);
    expect(result?.claims.some((c) => c.source === "cisa_kev")).toBe(true);
  });
});

describe("mitre group lookup tool", () => {
  it("returns tenant + public claims for APT29", () => {
    const result = runMitreGroupLookupTool("tell me about APT29");
    expect(result?.claims.some((c) => c.source === "tenant_threat_group")).toBe(true);
    expect(result?.claims.some((c) => c.source === "public_reporting")).toBe(true);
  });

  it("returns technique ref for T1566 questions", () => {
    const result = runMitreTechniqueLookupTool("explain T1566 phishing");
    expect(result?.claims[0]?.fact).toContain("T1566");
  });

  it("returns technique ref for bare technique IDs", () => {
    const result = runMitreTechniqueLookupTool("t1560");
    expect(result?.claims[0]?.fact).toContain("T1560");
    expect(result?.claims[0]?.fact).toContain("Archive Collected Data");
  });
});

describe("runAgentResearchTools", () => {
  it("bundles tools for standalone analyst topics", () => {
    expect(shouldRunAgentResearchTools("TELL ME ABOUT SCATTERED SPIDER")).toBe(true);
    const bundle = runAgentResearchTools("TELL ME ABOUT SCATTERED SPIDER");
    expect(bundle.tools.some((t) => t.toolId === "mitre_group_lookup")).toBe(true);
    expect(bundle.claims.length).toBeGreaterThan(3);
  });

  it("runs MITRE technique lookup for bare technique IDs", () => {
    expect(shouldRunAgentResearchTools("t1560")).toBe(true);
    const bundle = runAgentResearchTools("t1560");
    expect(bundle.tools.some((tool) => tool.toolId === "mitre_technique_lookup")).toBe(true);
    expect(bundle.claims.some((claim) => claim.id === "technique_T1560")).toBe(true);
  });
});

describe("formatResearchClaimsDeterministic", () => {
  it("formats CVE claims as bullets", () => {
    const bundle = runAgentResearchTools("what is CVE-2024-3400");
    const prose = formatResearchClaimsDeterministic(bundle);
    expect(prose).toContain("CVE-2024-3400");
    expect(prose).toContain("•");
  });
});

describe("enrichLookupAgentDeliverReply research synthesis", () => {
  it("includes tool steps and synthesized body for threat actors", async () => {
    const result = await enrichLookupAgentDeliverReply({
      question: "TELL ME ABOUT SCATTERED SPIDER",
      baseContent: "",
      research: { activeTabKind: null, bulkValues: [], recentHistory: [] },
      webSearch: async () => ({
        ok: true,
        citations: [{ title: "MITRE ATT&CK · group search", url: "https://attack.mitre.org/" }],
      }),
      synthesizeResearch: async ({ bundle }) => ({
        prose: bundle.claims.map((claim) => `• ${claim.fact}`).join("\n"),
        source: "deterministic" as const,
      }),
      newToolStepId: () => "tool_1",
    });

    expect(result.content).toContain("Scattered Spider");
    expect(result.content).toContain("identity-centric");
    expect(result.content).not.toContain("From the open web");
    expect(result.toolSteps?.some((step) => step.label === "MITRE / threat-group lookup")).toBe(
      true
    );
    expect(result.toolSteps?.some((step) => step.label === "Web search")).toBe(true);
  });
});
