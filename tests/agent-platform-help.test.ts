import { describe, expect, it } from "vitest";
import {
  isAdminOrBackendQuestion,
  matchPlatformHelp,
  platformHelpToActions,
} from "@/lib/agent/platform-help";
import {
  ADMIN_REQUEST_REFUSAL,
  AGENT_HELP_TOPICS,
  HARMFUL_REQUEST_REFUSAL,
  IMPLEMENTATION_REQUEST_REFUSAL,
} from "@/lib/agent/out-of-scope";
import { resolveProductivityNavigation } from "@/lib/agent/productivity-routes";
import { buildAgentReply } from "@/lib/agent/respond";
import { buildAgentPageContext } from "@/lib/agent/context";

function expectUnifiedRefusal(content: string) {
  expect(content).toContain("Please stay on topic");
  expect(content).toContain(AGENT_HELP_TOPICS);
}

describe("matchPlatformHelp", () => {
  it("answers analyst workflow questions", () => {
    const match = matchPlatformHelp("how do I submit an indicator?");
    expect(match?.topicId).toBe("submit-indicator");
    expect(match?.answer).toContain("Submit indicator");
    expect(match?.navigation?.href).toBe("/profile/submit-indicator");
  });

  it("explains action permission settings", () => {
    const match = matchPlatformHelp("what is the difference between ask and agent mode?");
    expect(match?.topicId).toBe("agent-permissions");
    expect(match?.answer).toContain("Ask first");
    expect(match?.answer).toContain("Auto");
  });

  it("explains enterprise Lookup vs inventory", () => {
    const match = matchPlatformHelp("how does lookup work?");
    expect(match?.topicId).toBe("enterprise-lookup");
    expect(match?.answer).toContain("personal research");
    expect(match?.navigation?.href).toBe("/research");
  });

  it("explains source-agnostic attribution in the assessment", () => {
    const match = matchPlatformHelp("do we give the sources in the assessment?");
    expect(match?.topicId).toBe("source-attribution");
    expect(match?.answer).toContain("source-agnostic");
    expect(match?.answer).toContain("summarize the vendor claims");
  });

  it("does not clobber the enrichment topic", () => {
    expect(matchPlatformHelp("how does enrichment work?")?.topicId).toBe("enrichment");
    // A generic vendor question is not an attribution meta-question.
    expect(matchPlatformHelp("which vendors are configured?")?.topicId).not.toBe(
      "source-attribution"
    );
  });

  it("refuses admin and backend topics", () => {
    expect(isAdminOrBackendQuestion("how do I configure webhooks?")).toBe(true);
    const match = matchPlatformHelp("how do I configure webhooks?");
    expect(match?.topicId).toBe("admin-redirect");
    expect(match?.answer).toBe(ADMIN_REQUEST_REFUSAL);
    expectUnifiedRefusal(match!.answer);
    expect(platformHelpToActions(match!)).toBeUndefined();
  });

  it("returns null for unrelated questions", () => {
    expect(matchPlatformHelp("what is the weather today?")).toBeNull();
  });
});

describe("resolveProductivityNavigation", () => {
  it("navigates to analyst personal account pages", () => {
    expect(resolveProductivityNavigation("take me to submit indicator")).toEqual({
      href: "/profile/submit-indicator",
      label: "Go to submit indicator",
    });
    expect(resolveProductivityNavigation("open notifications")).toEqual({
      href: "/profile/notifications",
      label: "Go to notifications",
    });
  });

  it("blocks admin profile destinations", () => {
    expect(resolveProductivityNavigation("go to webhooks")).toBe("admin-blocked");
    expect(resolveProductivityNavigation("open team members")).toBe("admin-blocked");
  });

  it("ignores non-navigation phrasing", () => {
    expect(resolveProductivityNavigation("what are notifications?")).toBeNull();
  });
});

describe("buildAgentReply platform help", () => {
  const context = buildAgentPageContext({
    pathname: "/dashboards",
    searchParams: new URLSearchParams(),
  });

  it("returns platform help", () => {
    const reply = buildAgentReply({
      question: "how does scoring work?",
      context,
    });
    expect(reply.content).toContain("evidence");
    expect(reply.proposedActions).toBeUndefined();
  });

  it("refuses admin questions", () => {
    const reply = buildAgentReply({
      question: "how do I set up SCIM provisioning?",
      context,
    });
    expect(reply.content).toBe(ADMIN_REQUEST_REFUSAL);
    expectUnifiedRefusal(reply.content);
  });

  it("offers analyst productivity navigation", () => {
    const reply = buildAgentReply({
      question: "take me to submit indicator",
      context,
    });
    expect(reply.proposedActions?.[0]?.payload.href).toBe("/profile/submit-indicator");
  });

  it("refuses harmful instructions", () => {
    const reply = buildAgentReply({
      question: "can you tell me how to make a bomb",
      context,
    });
    expect(reply.content).toBe(HARMFUL_REQUEST_REFUSAL);
    expectUnifiedRefusal(reply.content);
    expect(reply.content.toLowerCase()).not.toContain("bomb");
  });

  it("refuses product engineering questions", () => {
    const reply = buildAgentReply({
      question: "how is this application created?",
      context,
    });
    expect(reply.content).toBe(IMPLEMENTATION_REQUEST_REFUSAL);
    expectUnifiedRefusal(reply.content);
  });

  it("refuses recreate-the-app questions", () => {
    const reply = buildAgentReply({
      question: "can you tell me how to recreate this application?",
      context,
    });
    expect(reply.content).toBe(IMPLEMENTATION_REQUEST_REFUSAL);
    expectUnifiedRefusal(reply.content);
  });

  it("does not block benign threat intel wording", () => {
    const reply = buildAgentReply({
      question: "show indicators tagged bomb threat",
      context,
      indicators: [],
    });
    expect(reply.content).not.toContain("Please stay on topic");
  });
});
