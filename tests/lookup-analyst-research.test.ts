import { describe, expect, it } from "vitest";
import {
  buildLookupAnalystWebSearchQuery,
  extractThreatActorLabel,
  formatLookupStandaloneAnalystOpener,
  formatLookupStandaloneAnalystReply,
  isLookupAdvisoryTopicQuestion,
  isLookupStandaloneAnalystTopic,
  isLookupThreatActorQuestion,
} from "@/lib/agent/lookup-analyst-research";
import { buildLookupAgentReply } from "@/lib/agent/lookup-respond";
import { enrichLookupAgentDeliverReply } from "@/lib/agent/lookup-deliver";
import { runAgentResearchTools } from "@/lib/agent/research-tools/run-research-tools";
import { buildAgentPageContext } from "@/lib/agent/context";
import { isLookupAutoWebSearchQuestion } from "@/lib/agent/lookup-indicator-analysis";
import type { AgentMessage } from "@/lib/agent/types";

const lookupContext = buildAgentPageContext({
  pathname: "/lookup",
  searchParams: new URLSearchParams(),
});

const openIpSession = {
  sessionId: "ses_1",
  value: "61.62.156.169",
  normalizedValue: "61.62.156.169",
  indicatorType: "ip" as const,
  hasBrief: true,
  hasEnrichment: true,
  vendorSourceCount: 3,
  evidenceCount: 5,
};

const scatteredSpiderThread: AgentMessage[] = [
  {
    id: "msg_1",
    role: "user",
    content: "tell me about scattered spider",
    mode: "agent",
    at: "2026-07-07T00:00:00.000Z",
  },
];

const apt29Thread: AgentMessage[] = [
  {
    id: "msg_1",
    role: "user",
    content: "tell me about APT29",
    mode: "agent",
    at: "2026-07-07T00:00:00.000Z",
  },
  {
    id: "msg_2",
    role: "assistant",
    content: "Here's what I can pull together on **APT29** from open threat reporting.",
    mode: "agent",
    at: "2026-07-07T00:00:01.000Z",
  },
];

describe("isLookupStandaloneAnalystTopic", () => {
  it("detects conversational threat actor and CVE questions", () => {
    expect(isLookupStandaloneAnalystTopic("tell me about APT29")).toBe(true);
    expect(isLookupStandaloneAnalystTopic("TELL ME ABOUT SCATTERED SPIDER")).toBe(true);
    expect(isLookupStandaloneAnalystTopic("what is CVE-2024-1234")).toBe(true);
    expect(isLookupStandaloneAnalystTopic("explain T1566 phishing")).toBe(true);
    expect(isLookupStandaloneAnalystTopic("t1560")).toBe(true);
    expect(isLookupStandaloneAnalystTopic("tell me about this indicator")).toBe(false);
  });

  it("keeps IOC-contextual attribution on the open session", () => {
    expect(isLookupThreatActorQuestion("who is the threat actor behind this IP")).toBe(false);
    expect(isLookupThreatActorQuestion("tell me about APT29")).toBe(true);
  });

  it("treats actor follow-ups as standalone when the thread names an actor", () => {
    expect(isLookupStandaloneAnalystTopic("do they go by any alias?", scatteredSpiderThread)).toBe(
      true
    );
    expect(isLookupStandaloneAnalystTopic("any related articles?", apt29Thread)).toBe(true);
  });
});

describe("buildLookupAnalystWebSearchQuery", () => {
  it("builds actor-focused queries without an open IOC", () => {
    expect(buildLookupAnalystWebSearchQuery("tell me about APT29")).toContain("APT29");
    expect(buildLookupAnalystWebSearchQuery("TELL ME ABOUT SCATTERED SPIDER")).toContain(
      "Scattered Spider"
    );
    expect(extractThreatActorLabel("what do we know about Lazarus")).toBe("Lazarus");
  });

  it("does not prepend the open IOC for standalone actor research", () => {
    const session = {
      sessionId: "ses_1",
      value: "61.62.156.169",
      normalizedValue: "61.62.156.169",
      indicatorType: "ip" as const,
      hasBrief: true,
      hasEnrichment: true,
      vendorSourceCount: 1,
      evidenceCount: 1,
    };
    const query = buildLookupAnalystWebSearchQuery("tell me about scattered spider", session);
    expect(query).not.toContain("61.62.156.169");
    expect(query.toLowerCase()).toContain("scattered spider");
  });

  it("uses the thread actor for alias follow-ups instead of the open IOC", () => {
    const query = buildLookupAnalystWebSearchQuery(
      "do they go by any alias?",
      openIpSession,
      scatteredSpiderThread
    );
    expect(query).not.toContain("61.62.156.169");
    expect(query.toLowerCase()).toContain("scattered spider");
  });

  it("uses the thread actor for article follow-ups instead of the open IOC", () => {
    const query = buildLookupAnalystWebSearchQuery(
      "any related articles?",
      openIpSession,
      apt29Thread
    );
    expect(query).not.toContain("61.62.156.169");
    expect(query).toContain("APT29");
    expect(query.toLowerCase()).toContain("articles");
  });
});

describe("formatLookupStandaloneAnalystOpener", () => {
  it("does not mention the open IOC for standalone actor research", () => {
    const opener = formatLookupStandaloneAnalystOpener(
      "tell me about scattered spider",
      openIpSession
    );
    expect(opener).toContain("Scattered Spider");
    expect(opener).not.toContain("61.62.156.169");
    expect(opener).not.toContain("open in Lookup");
  });
});

describe("buildLookupAgentReply standalone topics", () => {
  it("answers threat actor questions without an open lookup session", () => {
    const reply = buildLookupAgentReply({
      question: "tell me about APT29",
      context: lookupContext,
      research: { activeTabKind: null, bulkValues: [], recentHistory: [] },
    });
    expect(reply.content).toContain("APT29");
    expect(reply.content).not.toContain("Lookup only includes");
    expect(reply.content).not.toContain("researched");
  });

  it("does not dump the open IOC when asking about a named threat actor", () => {
    const reply = buildLookupAgentReply({
      question: "TELL ME ABOUT SCATTERED SPIDER",
      context: lookupContext,
      research: {
        activeTabKind: "lookup",
        activeSession: {
          sessionId: "ses_1",
          value: "61.62.156.169",
          normalizedValue: "61.62.156.169",
          indicatorType: "ip",
          hasBrief: true,
          hasEnrichment: true,
          score: 15,
          vendorSourceCount: 3,
          evidenceCount: 5,
        },
        bulkValues: [],
        recentHistory: [],
      },
    });
    expect(reply.content).toContain("Scattered Spider");
    expect(reply.content).toContain("identity-centric");
    expect(reply.content).not.toContain("evidence bundle");
    expect(reply.content).not.toContain("Here's what stands out");
    expect(reply.content).not.toContain("61.62.156.169");
    expect(reply.content).not.toContain("open in Lookup");
  });

  it("answers CVE questions conversationally", () => {
    const reply = buildLookupAgentReply({
      question: "what is CVE-2024-1234",
      context: lookupContext,
      research: null,
    });
    expect(reply.content).toContain("CVE-2024-1234");
  });
});

describe("enrichLookupAgentDeliverReply standalone", () => {
  it("runs web search for analyst topics without an active session", async () => {
    const result = await enrichLookupAgentDeliverReply({
      question: "tell me about APT29",
      baseContent: formatLookupStandaloneAnalystReply("tell me about APT29"),
      research: { activeTabKind: null, bulkValues: [], recentHistory: [] },
      newToolStepId: () => "tool_1",
      webSearch: async () => ({
        ok: true,
        citations: [{ title: "APT29 · open web", url: "https://duckduckgo.com/?q=apt29" }],
      }),
    });
    expect(result.citations?.length).toBeGreaterThan(0);
    expect(result.content).toContain("APT29");
    expect(result.content).not.toContain("https://");
  });

  it("does not analyze the open lookup session for standalone actor questions", async () => {
    const result = await enrichLookupAgentDeliverReply({
      question: "tell me about scattered spider",
      baseContent: formatLookupStandaloneAnalystReply(
        "tell me about scattered spider",
        openIpSession
      ),
      research: {
        activeTabKind: "lookup",
        activeSession: openIpSession,
        bulkValues: [],
        recentHistory: [],
      },
      newToolStepId: () => "tool_1",
      webSearch: async () => ({
        ok: true,
        citations: [{ title: "Scattered Spider · open web", url: "https://example.com/ss" }],
      }),
      synthesizeResearch: async ({ bundle }) => ({
        prose: bundle.claims.map((claim) => `• ${claim.fact}`).join("\n"),
        source: "deterministic" as const,
      }),
    });

    expect(result.content).not.toContain("61.62.156.169");
    expect(result.content).not.toContain("lookup session");
    expect(result.toolSteps?.some((step) => step.label === "Lookup session analyze")).toBe(false);
    expect(result.toolSteps?.some((step) => step.label === "MITRE / threat-group lookup")).toBe(
      true
    );
  });

  it("researches actor aliases from thread context, not the open IOC", async () => {
    let webQuery = "";
    const result = await enrichLookupAgentDeliverReply({
      question: "do they go by any alias?",
      baseContent: formatLookupStandaloneAnalystReply(
        "do they go by any alias?",
        openIpSession,
        scatteredSpiderThread
      ),
      messages: scatteredSpiderThread,
      research: {
        activeTabKind: "lookup",
        activeSession: openIpSession,
        bulkValues: [],
        recentHistory: [],
      },
      newToolStepId: () => "tool_1",
      webSearch: async (query) => {
        webQuery = query;
        return {
          ok: true,
          citations: [{ title: "Scattered Spider aliases", url: "https://example.com/aliases" }],
        };
      },
      synthesizeResearch: async ({ bundle }) => ({
        prose: bundle.claims.map((claim) => `• ${claim.fact}`).join("\n"),
        source: "deterministic" as const,
      }),
    });

    const bundle = runAgentResearchTools("do they go by any alias?", {
      question: "do they go by any alias?",
      surface: "analyst_ide",
      lookupSession: openIpSession,
      messages: scatteredSpiderThread,
    });

    expect(webQuery.toLowerCase()).toContain("scattered spider");
    expect(webQuery).not.toContain("61.62.156.169");
    expect(bundle.tools.some((tool) => tool.toolId === "lookup_session_analyze")).toBe(false);
    expect(bundle.tools.some((tool) => tool.toolId === "mitre_group_lookup")).toBe(true);
    expect(result.content).not.toContain("61.62.156.169");
    expect(result.toolSteps?.some((step) => step.label === "Lookup session analyze")).toBe(false);
  });

  it("researches articles from thread context, not the open IOC", async () => {
    let webQuery = "";
    const result = await enrichLookupAgentDeliverReply({
      question: "any related articles?",
      baseContent: formatLookupStandaloneAnalystReply(
        "any related articles?",
        openIpSession,
        apt29Thread
      ),
      messages: apt29Thread,
      research: {
        activeTabKind: "lookup",
        activeSession: openIpSession,
        bulkValues: [],
        recentHistory: [],
      },
      newToolStepId: () => "tool_1",
      webSearch: async (query) => {
        webQuery = query;
        return {
          ok: true,
          citations: [{ title: "APT29 reporting", url: "https://example.com/apt29" }],
        };
      },
      synthesizeResearch: async ({ bundle }) => ({
        prose: bundle.claims.map((claim) => `• ${claim.fact}`).join("\n"),
        source: "deterministic" as const,
      }),
    });

    expect(webQuery).toContain("APT29");
    expect(webQuery).not.toContain("61.62.156.169");
    expect(result.content).not.toContain("publicly associated");
    expect(result.content).not.toContain("lookup history");
    expect(result.content.toLowerCase()).toContain("apt29");
  });
});

describe("CISA / advisory topic detection", () => {
  it("treats CISA asks and common advisories misspellings as advisory topics", () => {
    expect(isLookupAdvisoryTopicQuestion("tell ne about some recent cisa advisaries")).toBe(true);
    expect(isLookupStandaloneAnalystTopic("tell ne about some recent cisa advisaries")).toBe(true);
    expect(buildLookupAnalystWebSearchQuery("tell ne about some recent cisa advisaries")).toContain(
      "CISA"
    );
    expect(formatLookupStandaloneAnalystOpener("tell ne about some recent cisa advisaries")).toContain(
      "advisories"
    );
  });
});

describe("isLookupAutoWebSearchQuestion", () => {
  it("includes standalone analyst topics", () => {
    expect(isLookupAutoWebSearchQuestion("tell me about APT29")).toBe(true);
    expect(isLookupAutoWebSearchQuestion("what is CVE-2024-1234")).toBe(true);
  });
});
