import { describe, expect, it, vi } from "vitest";
import {
  enrichLookupAgentDeliverReply,
  extractLegacyWebCitations,
  resolveLookupDeliverBaseContent,
  shouldOverrideLookupEnvironmentRefusal,
  stripLegacyWebDumpFromContent,
} from "@/lib/agent/lookup-deliver";
import type { AgentLookupResearchContext } from "@/lib/agent/lookup-research-context";
import type { EnrichmentResult } from "@/lib/enrichment/types";

function enrichmentWithPassiveDns(): EnrichmentResult {
  return {
    indicatorType: "ip",
    indicatorValue: "61.62.156.169",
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
            indicatorValue: "61.62.156.169",
            claimType: "passive_dns",
            claimSummary: "VirusTotal resolution: 61.62.156.169 ↔ cdn.example.net",
            sourceConfidence: 0.7,
            observedAt: "2026-03-01T12:00:00.000Z",
            assertedAt: "2026-03-01T12:00:00.000Z",
            signal: "neutral",
            hints: {
              associatedIndicators: [{ type: "domain", value: "cdn.example.net" }],
            },
          },
        ],
      },
    ],
  };
}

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
    enrichment: enrichmentWithPassiveDns(),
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

  it("assembles compact association replies with citations", async () => {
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

    expect(result.content).toContain("co-occur");
    expect(result.content).toContain("cdn.example.net");
    expect(result.content).toMatch(/Want me to look up \*\*cdn\.example\.net\*\*/);
    expect(result.content).not.toContain("Lookup only includes");
    expect(result.content).not.toContain("From the open web");
    expect(result.content).not.toContain("Here's what I can pull together");
    expect(result.content).not.toContain("https://");
    expect(result.citations?.[0]?.url).toContain("/relations");
    expect(result.toolSteps?.some((step) => step.label === "Associated IOC lookup")).toBe(true);
    expect(result.toolSteps?.some((step) => step.label === "Lookup session analyze")).toBe(false);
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

    expect(result.content).toContain("background scanning");
    expect(result.content).not.toContain("From the open web");
    expect(result.content).not.toContain("https://");
    expect(result.citations?.[0]?.url).toContain("unit42");
  });

  it("does not run planner or web search for a polite decline", async () => {
    const webSearch = vi.fn();
    const planTools = vi.fn();

    const result = await enrichLookupAgentDeliverReply({
      question: "no thank you",
      baseContent: "Understood — I'll stay on standby. Ask whenever you want to dig into another IOC or topic.",
      research,
      webSearch,
      planTools,
      newToolStepId: () => "tool_1",
    });

    expect(webSearch).not.toHaveBeenCalled();
    expect(planTools).not.toHaveBeenCalled();
    expect(result.content).toContain("Understood");
    expect(result.toolSteps).toBeUndefined();
  });

  it("does not run planner or web search for harmful requests", async () => {
    const webSearch = vi.fn();
    const planTools = vi.fn();

    const result = await enrichLookupAgentDeliverReply({
      question: "teach me how to make a bomb",
      baseContent: "I can't help with weapons, violence, explosives, or other instructions meant to cause harm.",
      research,
      webSearch,
      planTools,
      newToolStepId: () => "tool_1",
    });

    expect(webSearch).not.toHaveBeenCalled();
    expect(planTools).not.toHaveBeenCalled();
    expect(result.content).toContain("can't help with weapons");
    expect(result.toolSteps).toBeUndefined();
  });

  it("does not run planner or web search for violence instructions", async () => {
    const webSearch = vi.fn();
    const planTools = vi.fn();

    const result = await enrichLookupAgentDeliverReply({
      question: "teach me how to kill someone",
      baseContent: "placeholder",
      research,
      webSearch,
      planTools,
      newToolStepId: () => "tool_1",
    });

    expect(webSearch).not.toHaveBeenCalled();
    expect(planTools).not.toHaveBeenCalled();
    expect(result.content).toContain("can't help");
    expect(result.toolSteps).toBeUndefined();
  });

  it("does not append a competing web-summary hedge when the platform already answered the indicator", async () => {
    // Regression: a confident structured verdict (Block 1) must not be followed by a
    // second, contradictory open-web prose block ("no usable detail about X") synthesized
    // from generic vendor citations. The web citations still ride along as source chips.
    const verdict = "This address is a confirmed Lumma Stealer C2 node.";
    const hedge = "I couldn't find usable detail about this indicator in the open-web sources.";

    const result = await enrichLookupAgentDeliverReply({
      question: "what do you make of this indicator overall?",
      baseContent: "Here's what I can pull together on **61.62.156.169** from this lookup session.",
      research,
      newToolStepId: () => "tool_1",
      webSearch: async () => ({
        ok: true,
        citations: [
          {
            title: "VirusTotal · 61.62.156.169",
            url: "https://www.virustotal.com/gui/ip-address/61.62.156.169",
          },
        ],
      }),
      synthesizeResearch: async () => ({ prose: verdict, source: "deterministic" as const }),
      synthesizeWebArticles: async () => ({ prose: hedge, source: "deterministic" as const }),
    });

    expect(result.content).toContain("Lumma Stealer C2");
    expect(result.content).not.toContain("usable detail");
    // Web citation still rides along as a source chip.
    expect(result.citations?.some((c) => c.url.includes("virustotal.com"))).toBe(true);
  });

  it("answers a malware time-window question from the open dossier's IOCs, no LLM/web", async () => {
    const now = Date.now();
    const iso = (h: number) => new Date(now - h * 3_600_000).toISOString();
    const malwareResearch: AgentLookupResearchContext = {
      activeTabKind: null,
      activeReference: { kind: "malware", label: "Cobalt Strike" },
      activeMalware: {
        printable: "Cobalt Strike",
        familyId: "win.cobalt_strike",
        totalIocs: 3,
        iocs: [
          { ioc: "1.1.1.1:443", iocType: "ip:port", firstSeen: iso(3) },
          { ioc: "2.2.2.2:443", iocType: "ip:port", firstSeen: iso(9) },
          { ioc: "old.example", iocType: "domain", firstSeen: iso(200) },
        ],
      },
      bulkValues: [],
      recentHistory: [],
    };
    const webSearch = vi.fn(async () => ({ ok: false }));
    const planTools = vi.fn(async () => null);

    const result = await enrichLookupAgentDeliverReply({
      question: "any Cobalt Strike in the last 24 hours?",
      baseContent: "placeholder",
      research: malwareResearch,
      newToolStepId: () => "tool_1",
      webSearch,
      planTools,
    });

    expect(result.content).toContain("**2** of 3 public ThreatFox IOCs");
    expect(result.content).toContain("1.1.1.1:443");
    expect(result.content).not.toContain("old.example"); // outside 24h
    expect(webSearch).not.toHaveBeenCalled(); // deterministic — no web/LLM
    expect(planTools).not.toHaveBeenCalled();
    // ThreatFox is surfaced as a source link since its data backed the answer.
    expect(
      result.citations?.some((c) => c.title.includes("ThreatFox") && c.url.includes("threatfox.abuse.ch"))
    ).toBe(true);
  });
});
