import { describe, expect, it } from "vitest";
import { buildAgentPageContext } from "@/lib/agent/context";
import { parseNavigationIntent } from "@/lib/agent/navigation";
import { buildAgentReply } from "@/lib/agent/respond";
import {
  buildThreadFocus,
  referencesDeicticIndicator,
  resolveSessionIndicator,
} from "@/lib/agent/session-memory";
import { parseWorkflowIntent } from "@/lib/agent/workflow-intent";
import type { AgentMessage } from "@/lib/agent/types";
import type { Indicator } from "@/lib/types";

const indicators: Array<
  Pick<Indicator, "id" | "type" | "value" | "state" | "activityClass" | "tags">
> = [
  {
    id: "ind_test_ip",
    type: "ip",
    value: "203.0.113.50",
    state: "published",
    activityClass: "c2",
    tags: [],
  },
  {
    id: "ind_test_domain",
    type: "domain",
    value: "evil.example.com",
    state: "published",
    activityClass: "c2",
    tags: [],
  },
];

const dashboardsContext = buildAgentPageContext({
  pathname: "/dashboards",
  searchParams: new URLSearchParams(),
});

function threadAfterMention(value: string): AgentMessage[] {
  return [
    {
      id: "msg_1",
      role: "user",
      content: `Tell me about ${value}`,
      mode: "agent",
      at: "2026-01-01T00:00:00.000Z",
    },
    {
      id: "msg_2",
      role: "assistant",
      content: `Looking at ${value} in your tenant.`,
      mode: "agent",
      at: "2026-01-01T00:00:01.000Z",
    },
  ];
}

describe("buildThreadFocus", () => {
  it("remembers the latest indicator mentioned in the thread", () => {
    const focus = buildThreadFocus(
      [
        ...threadAfterMention("203.0.113.50"),
        {
          id: "msg_3",
          role: "user",
          content: "What about evil.example.com?",
          mode: "agent",
          at: "2026-01-01T00:00:02.000Z",
        },
      ],
      indicators
    );
    expect(focus.indicatorId).toBe("ind_test_domain");
  });

  it("reads indicator ids from executed proposed actions", () => {
    const focus = buildThreadFocus(
      [
        {
          id: "msg_1",
          role: "assistant",
          content: "Opening indicator.",
          mode: "agent",
          at: "2026-01-01T00:00:00.000Z",
          proposedActions: [
            {
              id: "act_1",
              kind: "open_entity",
              label: "Open indicator",
              payload: { kind: "indicator", id: "ind_test_ip" },
              status: "executed",
            },
          ],
        },
      ],
      indicators
    );
    expect(focus.indicatorId).toBe("ind_test_ip");
  });
});

describe("resolveSessionIndicator", () => {
  it("resolves pull it up from thread memory without page focus", () => {
    const threadFocus = buildThreadFocus(threadAfterMention("203.0.113.50"), indicators);
    const indicator = resolveSessionIndicator("pull it up", dashboardsContext, indicators, threadFocus);
    expect(indicator?.id).toBe("ind_test_ip");
  });

  it("prefers an explicit indicator in the current message over thread memory", () => {
    const threadFocus = buildThreadFocus(threadAfterMention("203.0.113.50"), indicators);
    const indicator = resolveSessionIndicator(
      "open evil.example.com",
      dashboardsContext,
      indicators,
      threadFocus
    );
    expect(indicator?.id).toBe("ind_test_domain");
  });
});

describe("parseNavigationIntent with thread memory", () => {
  it("opens the remembered indicator for pull it up", () => {
    const threadFocus = buildThreadFocus(threadAfterMention("203.0.113.50"), indicators);
    const actions = parseNavigationIntent("pull it up", dashboardsContext, indicators, threadFocus);
    expect(actions[0]).toMatchObject({
      kind: "open_entity",
      payload: { kind: "indicator", id: "ind_test_ip" },
    });
  });
});

describe("parseWorkflowIntent with thread memory", () => {
  it("enriches the remembered indicator without saying this indicator", () => {
    const threadFocus = buildThreadFocus(threadAfterMention("203.0.113.50"), indicators);
    const actions = parseWorkflowIntent("run enrichment", dashboardsContext, indicators, threadFocus);
    expect(actions[0]).toMatchObject({
      kind: "enrich_indicator",
      payload: { indicatorId: "ind_test_ip" },
    });
  });
});

describe("buildAgentReply with thread memory", () => {
  it("offers to open the remembered indicator", () => {
    const reply = buildAgentReply({
      question: "show it",
      context: dashboardsContext,
      indicators,
      messages: threadAfterMention("203.0.113.50"),
      material: {
        indicators,
        vulnerabilities: [],
        indicatorCveLinks: [],
        cases: [],
        threatGroups: [],
        clusterDefinitions: [],
      },
    });
    expect(reply.proposedActions?.[0]).toMatchObject({
      kind: "open_entity",
      payload: { kind: "indicator", id: "ind_test_ip" },
    });
    expect(reply.content).toMatch(/^Opening /);
    expect(reply.content).not.toContain("That's what I have");
    expect(reply.content).not.toContain("I can see **");
  });

  it("opens an indicator without describing it first", () => {
    const reply = buildAgentReply({
      question: "take me to 203.0.113.50",
      context: dashboardsContext,
      indicators,
      material: {
        indicators,
        vulnerabilities: [],
        indicatorCveLinks: [],
        cases: [],
        threatGroups: [],
        clusterDefinitions: [],
      },
    });
    expect(reply.proposedActions?.[0]).toMatchObject({
      kind: "open_entity",
      payload: { kind: "indicator", id: "ind_test_ip" },
    });
    expect(reply.content).toBe("Opening indicator 203.0.113.50.");
    expect(reply.content).not.toContain("I can see **");
  });

  it("grounds ask-mode context on the remembered indicator", () => {
    const reply = buildAgentReply({
      question: "what evidence supports it?",
      context: dashboardsContext,
      indicators,
      messages: threadAfterMention("203.0.113.50"),
      material: {
        indicators,
        vulnerabilities: [],
        indicatorCveLinks: [],
        cases: [],
        threatGroups: [],
        clusterDefinitions: [],
      },
    });
    expect(reply.content).toContain("203.0.113.50");
    expect(reply.content).not.toContain("Not sure what to do");
  });
});

describe("referencesDeicticIndicator", () => {
  it("matches common follow-up phrasing", () => {
    expect(referencesDeicticIndicator("pull it up")).toBe(true);
    expect(referencesDeicticIndicator("open that indicator")).toBe(true);
    expect(referencesDeicticIndicator("show me all indicators")).toBe(false);
  });
});
