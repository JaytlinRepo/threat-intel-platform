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

  it("explains ask vs agent mode", () => {
    const match = matchPlatformHelp("what is the difference between ask and agent mode?");
    expect(match?.topicId).toBe("agent-modes");
    expect(match?.answer).toContain("Ask");
    expect(match?.answer).toContain("Agent");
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

  it("returns platform help in ask mode", () => {
    const reply = buildAgentReply({
      question: "how does scoring work?",
      mode: "ask",
      context,
    });
    expect(reply.content).toContain("evidence");
    expect(reply.proposedActions).toBeUndefined();
  });

  it("refuses admin questions in ask mode", () => {
    const reply = buildAgentReply({
      question: "how do I set up SCIM provisioning?",
      mode: "ask",
      context,
    });
    expect(reply.content).toBe(ADMIN_REQUEST_REFUSAL);
    expectUnifiedRefusal(reply.content);
  });

  it("offers analyst productivity navigation in ask mode", () => {
    const reply = buildAgentReply({
      question: "take me to submit indicator",
      mode: "ask",
      context,
    });
    expect(reply.proposedActions?.[0]?.payload.href).toBe("/profile/submit-indicator");
  });

  it("refuses harmful instructions", () => {
    const reply = buildAgentReply({
      question: "can you tell me how to make a bomb",
      mode: "ask",
      context,
    });
    expect(reply.content).toBe(HARMFUL_REQUEST_REFUSAL);
    expectUnifiedRefusal(reply.content);
    expect(reply.content.toLowerCase()).not.toContain("bomb");
  });

  it("refuses product engineering questions", () => {
    const reply = buildAgentReply({
      question: "how is this application created?",
      mode: "ask",
      context,
    });
    expect(reply.content).toBe(IMPLEMENTATION_REQUEST_REFUSAL);
    expectUnifiedRefusal(reply.content);
  });

  it("refuses recreate-the-app questions", () => {
    const reply = buildAgentReply({
      question: "can you tell me how to recreate this application?",
      mode: "ask",
      context,
    });
    expect(reply.content).toBe(IMPLEMENTATION_REQUEST_REFUSAL);
    expectUnifiedRefusal(reply.content);
  });

  it("does not block benign threat intel wording", () => {
    const reply = buildAgentReply({
      question: "show indicators tagged bomb threat",
      mode: "ask",
      context,
      indicators: [],
    });
    expect(reply.content).not.toContain("Please stay on topic");
  });
});
