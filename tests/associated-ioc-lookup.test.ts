import { describe, expect, it } from "vitest";
import {
  formatAssociationDeliverReply,
  runAssociatedIocLookupTool,
} from "@/lib/agent/research-tools/associated-ioc-lookup";
import { runAgentResearchTools } from "@/lib/agent/research-tools/run-research-tools";
import type { EnrichmentResult } from "@/lib/enrichment/types";

const lookupSession = {
  sessionId: "ses_1",
  value: "185.220.101.42",
  normalizedValue: "185.220.101.42",
  indicatorType: "ip" as const,
  hasBrief: false,
  hasEnrichment: true,
  vendorSourceCount: 1,
  evidenceCount: 3,
};

function enrichmentWithPassiveDns(): EnrichmentResult {
  return {
    indicatorType: "ip",
    indicatorValue: "185.220.101.42",
    durationMs: 1200,
    filledClaimTypes: ["passive_dns"],
    claims: [],
    sources: [
      {
        kind: "virustotal",
        displayName: "VirusTotal",
        vendor: "VirusTotal",
        status: "success",
        claims: [
          {
            externalId: "vt:pdns:1",
            indicatorType: "ip",
            indicatorValue: "185.220.101.42",
            claimType: "passive_dns",
            claimSummary: "VirusTotal resolution: 185.220.101.42 ↔ relay.tor.example",
            sourceConfidence: 0.7,
            observedAt: "2026-03-01T12:00:00.000Z",
            assertedAt: "2026-03-01T12:00:00.000Z",
            signal: "neutral",
            hints: {
              associatedIndicators: [{ type: "domain", value: "relay.tor.example" }],
            },
          },
        ],
      },
    ],
  };
}

describe("runAssociatedIocLookupTool", () => {
  it("returns passive-DNS peers from session enrichment", () => {
    const result = runAssociatedIocLookupTool({
      question: "are there any indicators associated with this one?",
      surface: "analyst_ide",
      lookupSession: {
        ...lookupSession,
        enrichment: enrichmentWithPassiveDns(),
      },
    });

    expect(result?.toolId).toBe("associated_ioc_lookup");
    expect(result?.claims.some((claim) => claim.fact.includes("relay.tor.example"))).toBe(true);
    expect(result?.claims.some((claim) => claim.fact.includes("passive-DNS"))).toBe(true);
    expect(result?.citations?.[0]?.url).toContain("virustotal.com");
  });

  it("does not run for non-association questions", () => {
    const result = runAssociatedIocLookupTool({
      question: "what does this score mean?",
      surface: "analyst_ide",
      lookupSession: {
        ...lookupSession,
        enrichment: enrichmentWithPassiveDns(),
      },
    });
    expect(result).toBeNull();
  });

  it("guides refresh when enrichment is missing", () => {
    const result = runAssociatedIocLookupTool({
      question: "any related IOCs?",
      surface: "analyst_ide",
      lookupSession: { ...lookupSession, hasEnrichment: false, enrichment: null },
    });
    expect(result?.claims[0]?.fact).toContain("refresh enrichment");
  });
});

describe("runAgentResearchTools association routing", () => {
  it("includes associated_ioc_lookup for association questions on lookup", () => {
    const bundle = runAgentResearchTools("have there been any indicators associated with this one?", {
      question: "have there been any indicators associated with this one?",
      surface: "analyst_ide",
      lookupSession: {
        ...lookupSession,
        enrichment: enrichmentWithPassiveDns(),
      },
    });

    expect(bundle.tools.some((tool) => tool.toolId === "associated_ioc_lookup")).toBe(true);
    expect(bundle.tools.some((tool) => tool.toolId === "lookup_session_analyze")).toBe(false);
    expect(bundle.claims.some((claim) => claim.fact.includes("relay.tor.example"))).toBe(true);
  });

  it("includes associated_ioc_lookup for association questions on platform", async () => {
    const { makeEvidence, makeIndicator, makeSource, makeThreatGroup } = await import(
      "@/tests/fixtures"
    );
    const indicator = makeIndicator({
      id: "ind_focus",
      type: "ip",
      value: "185.220.101.42",
      threatGroupIds: ["tg_1"],
    });
    const peer = makeIndicator({
      id: "ind_peer",
      type: "domain",
      value: "peer.example",
      threatGroupIds: ["tg_1"],
    });
    const source = makeSource({ id: "src_vt", category: "vendor", name: "VirusTotal" });
    const evidence = makeEvidence({
      id: "ev_pdns",
      subjectId: indicator.id,
      sourceId: source.id,
      claimType: "passive_dns",
      claimValue: "VirusTotal resolution: 185.220.101.42 ↔ relay.tor.example",
      chainOfCustody: [{ at: "2026-07-01T00:00:00.000Z", by: "system", action: "enriched" }],
    });

    const bundle = runAgentResearchTools("any related indicators?", {
      question: "any related indicators?",
      surface: "platform",
      pageContext: {
        pathname: "/workbench/indicators",
        surface: "platform",
        locationLabel: "Indicators",
        narrative: "",
        overlayStack: [],
        summary: "",
        focus: { kind: "indicator", id: indicator.id },
      },
      tenant: {
        indicators: [indicator, peer],
        evidence: [evidence],
        sources: { [source.id]: source },
        cases: [],
        threatGroups: [makeThreatGroup({ id: "tg_1" })],
      },
    });

    expect(bundle.tools.some((tool) => tool.toolId === "associated_ioc_lookup")).toBe(true);
    expect(bundle.claims.some((claim) => claim.fact.includes("relay.tor.example"))).toBe(true);
    expect(bundle.claims.some((claim) => claim.fact.includes("peer.example"))).toBe(true);
  });
});

describe("formatAssociationDeliverReply", () => {
  it("returns a short peer list and research-support line", () => {
    const tool = runAssociatedIocLookupTool({
      question: "any related IOCs?",
      surface: "analyst_ide",
      lookupSession: {
        ...lookupSession,
        enrichment: enrichmentWithPassiveDns(),
      },
    });
    const text = formatAssociationDeliverReply({
      value: lookupSession.normalizedValue,
      tool: tool ?? undefined,
      webCitationCount: 2,
    });
    expect(text).toContain("Associations for");
    expect(text).toContain("relay.tor.example");
    expect(text).toMatch(/Want me to look up \*\*relay\.tor\.example\*\*/);
    expect(text).not.toContain("From the open web");
  });
});
