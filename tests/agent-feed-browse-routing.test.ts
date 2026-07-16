import { describe, expect, it } from "vitest";
import { isFeedBrowseRequest, planWebSearchTool } from "@/lib/agent/tools/web-search";
import type { AgentToolPlanInput } from "@/lib/agent/tools/types";

function input(question: string): AgentToolPlanInput {
  return {
    question,
    context: { surface: "analyst_ide" },
    indicators: [],
  } as unknown as AgentToolPlanInput;
}

describe("feed-browse routing → web_search (feed-blended)", () => {
  it("detects explicit feed references", () => {
    expect(isFeedBrowseRequest("what's new in my feeds?")).toBe(true);
    expect(isFeedBrowseRequest("anything new from the feeds today")).toBe(true);
    expect(isFeedBrowseRequest("open my feed library")).toBe(true);
  });

  it("detects browse-verb + feed-noun phrasing", () => {
    expect(isFeedBrowseRequest("latest articles on ransomware")).toBe(true);
    expect(isFeedBrowseRequest("pull recent posts about Volt Typhoon")).toBe(true);
    expect(isFeedBrowseRequest("catch me up on the blogs")).toBe(true);
  });

  it("does NOT hijack indicator / research questions", () => {
    expect(isFeedBrowseRequest("what is the reputation of 185.220.101.42")).toBe(false);
    expect(isFeedBrowseRequest("recent activity on this indicator")).toBe(false);
    expect(isFeedBrowseRequest("tell me about APT29")).toBe(false);
  });

  it("routes a feed-browse question to the web_search tool with feed-aware labels", () => {
    const plan = planWebSearchTool(input("what's new in my feeds about ransomware"));
    expect(plan).not.toBeNull();
    expect(plan!.actions[0]!.kind).toBe("web_search");
    expect(plan!.toolStep.label).toBe("Your feeds + web");
    expect(plan!.actions[0]!.label).toMatch(/from your feeds/i);
  });

  it("keeps the plain web-search label for a generic web search", () => {
    const plan = planWebSearchTool(input("search the web for CVE-2024-3400"));
    expect(plan).not.toBeNull();
    expect(plan!.toolStep.label).toBe("Web search");
  });
});
