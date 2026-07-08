import { describe, expect, it } from "vitest";
import {
  enrichLookupAgentDeliverReply,
  extractLegacyWebCitations,
  resolveLookupDeliverBaseContent,
  shouldOverrideLookupEnvironmentRefusal,
  stripLegacyWebDumpFromContent,
} from "@/lib/agent/lookup-deliver";
import type { AgentLookupResearchContext } from "@/lib/agent/lookup-research-context";

const research: AgentLookupResearchContext = {
  activeTabKind: "lookup",
  activeSession: {
    sessionId: "ses_low",
    value: "61.62.156.169",
    normalizedValue: "61.62.156.169",
    indicatorType: "ip",
    hasBrief: true,
    hasEnrichment: true,
    score: 15,
    severity: "low",
    vendorSourceCount: 3,
    evidenceCount: 5,
    assessment: {
      headline: "Internet noise",
      summary: "Background scanning without malware links.",
      verdictLine: "Low concern.",
      bullets: ["GreyNoise tags background noise"],
    },
  },
  bulkValues: [],
  recentHistory: [{ sessionId: "other", normalizedValue: "203.0.113.50", value: "203.0.113.50", indicatorType: "ip" }],
};

describe("lookup deliver", () => {
  it("overrides environment refusal for association questions", () => {
    const refusal =
      "Lookup only includes **IOCs you've researched** — not your enterprise workbench or time-windowed inventory.";
    expect(
      shouldOverrideLookupEnvironmentRefusal(
        "have there been any indicators associated with this one?",
        research,
        refusal
      )
    ).toBe(true);

    const content = resolveLookupDeliverBaseContent({
      question: "have there been any indicators associated with this one?",
      baseContent: refusal,
      research,
    });
    expect(content).toContain("publicly reported");
    expect(content).not.toContain("Lookup only includes");
  });

  it("assembles association replies with structured citations", async () => {
    const result = await enrichLookupAgentDeliverReply({
      question: "have there been any indicators associated with this one?",
      baseContent: "Lookup only includes **IOCs you've researched**",
      research,
      newToolStepId: () => "tool_1",
      webSearch: async () => ({
        ok: true,
        citations: [
          {
            title: "61.62.156.169 · VT relations graph",
            url: "https://www.virustotal.com/gui/ip-address/61.62.156.169/relations",
          },
        ],
      }),
    });

    expect(result.content).toContain("publicly associated");
    expect(result.content).not.toContain("Lookup only includes");
    expect(result.content).not.toContain("https://");
    expect(result.citations?.[0]?.url).toContain("/relations");
  });

  it("strips legacy URL dumps and extracts citation bubbles", () => {
    const legacy = [
      "Lookup only includes **IOCs you've researched**",
      "Web search (deterministic) for **61.62.156.169 related IP**:",
      "1. **61.62.156.169 · VirusTotal (community verdicts)**",
      "   https://www.virustotal.com/gui/ip-address/61.62.156.169",
    ].join("\n");

    const citations = extractLegacyWebCitations(legacy);
    const cleaned = stripLegacyWebDumpFromContent(legacy);

    expect(citations).toHaveLength(1);
    expect(citations[0]?.url).toContain("virustotal.com");
    expect(cleaned).not.toContain("https://");
    expect(cleaned).not.toContain("Web search (deterministic)");
    expect(cleaned).not.toContain("Lookup only includes");
  });

  it("synthesizes article excerpts instead of link-only replies", async () => {
    const result = await enrichLookupAgentDeliverReply({
      question: "are there any documents or articles related to this indicator?",
      baseContent: "Lookup only includes **IOCs you've researched**",
      research,
      newToolStepId: () => "tool_1",
      webSearch: async () => ({
        ok: true,
        citations: [
          {
            title: "Unit 42 · Scanner infrastructure trends",
            url: "https://unit42.paloaltonetworks.com/example",
            snippet: "Mass-scanning IPs often appear in background noise datasets.",
          },
        ],
      }),
      synthesizeWebArticles: async () => ({
        prose: "Public reporting highlights background scanning patterns for this address class.",
        source: "deterministic" as const,
      }),
    });

    expect(result.content).toContain("Public reporting highlights");
    expect(result.content).toContain("From the open web");
    expect(result.content).not.toContain("https://");
    expect(result.citations?.[0]?.url).toContain("unit42");
  });
});
