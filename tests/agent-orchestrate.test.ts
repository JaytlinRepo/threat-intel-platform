import { describe, expect, it } from "vitest";
import { buildAgentPageContext } from "@/lib/agent/context";
import { planAgentTools } from "@/lib/agent/orchestrate";
import { buildWebSearchQuery, isWebSearchRequest } from "@/lib/agent/tools/web-search";
import { formatWebSearchCitations, formatWebSearchNarrative, runWebSearch } from "@/lib/server/web-search";
import { buildAgentReply } from "@/lib/agent/respond";

describe("agent tool orchestration", () => {
  const context = buildAgentPageContext({
    pathname: "/workbench/indicators",
    searchParams: new URLSearchParams(),
  });

  it("plans web search for open-web phrasing", () => {
    expect(isWebSearchRequest("search the web for CVE-2024-1234")).toBe(true);
    const plan = planAgentTools({
      question: "search the web for CVE-2024-1234 advisory",
      context,
      indicators: [],
    });
    expect(plan.actions[0]?.kind).toBe("web_search");
    expect(plan.toolSteps[0]?.label).toBe("Web search");
  });

  it("builds CVE-focused search queries", () => {
    expect(buildWebSearchQuery("google CVE-2024-9999 latest")).toBe(
      "CVE-2024-9999 vulnerability advisory"
    );
  });

  it("includes tool steps in enterprise replies", () => {
    const reply = buildAgentReply({
      question: "search the web for latest news on CVE-2024-1234",
      context,
      indicators: [],
    });
    expect(reply.proposedActions?.[0]?.kind).toBe("web_search");
    expect(reply.toolSteps?.length).toBeGreaterThan(0);
  });
});

describe("runWebSearch", () => {
  it("returns deterministic citations without Tavily configured", async () => {
    const response = await runWebSearch("CVE-2024-1234");
    expect(response.provider).toBe("deterministic");
    expect(response.results.some((hit) => hit.url.includes("nvd.nist.gov"))).toBe(true);
    expect(formatWebSearchNarrative(response)).toContain("external citations");
    expect(formatWebSearchNarrative(response)).not.toContain("https://");
    expect(formatWebSearchCitations(response)).toContain("external citations");
  });

  it("returns public intel links for IP queries without Tavily", async () => {
    const response = await runWebSearch("61.62.156.169 IP threat intelligence reputation");
    expect(response.provider).toBe("deterministic");
    expect(response.results.some((hit) => hit.url.includes("virustotal.com"))).toBe(true);
    expect(response.results.some((hit) => hit.url.includes("abuseipdb.com"))).toBe(true);
  });

  it("returns open-web search for forum-style queries", async () => {
    const response = await runWebSearch("61.62.156.169 IP threat intelligence forum blog");
    expect(response.results.some((hit) => hit.url.includes("duckduckgo.com"))).toBe(true);
  });
});
