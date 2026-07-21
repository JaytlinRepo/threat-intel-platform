import { describe, expect, it } from "vitest";
import { buildAgentPageContext } from "@/lib/agent/context";
import { buildAgentReply } from "@/lib/agent/respond";
import { parseNavigationIntent } from "@/lib/agent/navigation";
import { resolveAppNavigation } from "@/lib/agent/app-routes";
import type { Indicator } from "@/lib/types";

const indicators: Array<Pick<Indicator, "id" | "type" | "value">> = [
  { id: "ind_test_ip", type: "ip", value: "203.0.113.50" },
  { id: "ind_test_domain", type: "domain", value: "evil.example.com" },
];

const dashboardsContext = buildAgentPageContext({
  pathname: "/dashboards",
  searchParams: new URLSearchParams(),
});

type Expected =
  | { kind: "navigate"; href: string }
  | { kind: "run_search"; tab?: string; queryIncludes?: string }
  | { kind: "open_entity"; id: string; tab?: string };

function expectNavigation(prompt: string, expected: Expected, context = dashboardsContext) {
  const actions = parseNavigationIntent(prompt, context, indicators);
  expect(actions.length).toBeGreaterThan(0);
  const action = actions[0];

  if (expected.kind === "navigate") {
    expect(action.kind).toBe("navigate");
    expect(action.payload.href).toBe(expected.href);
    return;
  }

  if (expected.kind === "run_search") {
    expect(action.kind).toBe("run_search");
    if (expected.tab) expect(action.payload.tab).toBe(expected.tab);
    if (expected.queryIncludes) {
      expect(action.payload.query).toContain(expected.queryIncludes);
    }
    return;
  }

  expect(action.kind).toBe("open_entity");
  expect(action.payload.id).toBe(expected.id);
  if (expected.tab) expect(action.payload.tab).toBe(expected.tab);
}

describe("resolveAppNavigation", () => {
  it.each([
    ["show me patterns this week", "/dashboards?view=patterns"],
    ["I want to see patterns this week", "/dashboards?view=patterns"],
    ["take me to trends", "/dashboards?view=trends"],
    ["show 90 day trends", "/dashboards?view=trends"],
    ["what's happening right now", "/dashboards?view=live"],
    ["go to dashboards", "/dashboards"],
    ["show me clusters", "/intelligence/clusters"],
    ["take me to clusters", "/intelligence/clusters"],
    ["open threat actors", "/intelligence/threat-groups"],
    ["go to intelligence sources", "/intelligence/sources"],
    ["show intelligence requirements", "/intelligence/requirements"],
    ["take me to cases", "/workbench/cases"],
    ["open campaigns", "/workbench/campaigns"],
    ["show analyst workspace", "/ire"],
    ["go to ire", "/ire"],
    ["open individual research environment", "/ire"],
    ["go to workbench events", "/workbench/events"],
    ["show me groups", "/workbench/groups"],
    ["open workbench", "/workbench/indicators"],
    ["open lookup", "/research"],
    ["go to lookup", "/research"],
    ["take me to research", "/research"],
    ["look up 203.0.113.50", "/research?value=203.0.113.50"],
    ["lookup evil.example.com in lookup", "/research?value=evil.example.com"],
  ])("maps %s → %s", (prompt, href) => {
    expect(resolveAppNavigation(prompt)?.href).toBe(href);
  });

  it("look up an IOC prefers personal research over inventory open", () => {
    const actions = parseNavigationIntent(
      "look up 203.0.113.50",
      dashboardsContext,
      indicators
    );
    expect(actions[0]?.kind).toBe("navigate");
    expect(actions[0]?.payload.href).toBe("/research?value=203.0.113.50");
    expect(actions[1]?.kind).toBe("open_entity");
    expect(actions[1]?.payload.id).toBe("ind_test_ip");
  });

  it("look up skips inventory probe when already on Lookup", () => {
    const lookupCtx = buildAgentPageContext({
      pathname: "/research",
      searchParams: new URLSearchParams(),
    });
    const actions = parseNavigationIntent("look up 203.0.113.50", lookupCtx, indicators);
    expect(actions).toHaveLength(1);
    expect(actions[0]?.kind).toBe("navigate");
    expect(actions[0]?.payload.href).toBe("/research?value=203.0.113.50");
  });
});

describe("parseNavigationIntent prompt matrix", () => {
  it.each<[string, Expected]>([
    ["show me patterns this week", { kind: "navigate", href: "/dashboards?view=patterns" }],
    ["take me to clusters", { kind: "navigate", href: "/intelligence/clusters" }],
    ["go to threat actors", { kind: "navigate", href: "/intelligence/threat-groups" }],
    ["open intelligence sources", { kind: "navigate", href: "/intelligence/sources" }],
    ["show cases", { kind: "navigate", href: "/workbench/cases" }],
    ["show indicators", { kind: "navigate", href: "/workbench/indicators" }],
    ["take me to campaigns", { kind: "navigate", href: "/workbench/campaigns" }],
    ["go to analyst", { kind: "navigate", href: "/ire" }],
    ["go to ire", { kind: "navigate", href: "/ire" }],
    ["show platform events", { kind: "navigate", href: "/workbench/events" }],
    ["take me to dashboards", { kind: "navigate", href: "/dashboards" }],
    [
      "I want to see all indicators",
      { kind: "navigate", href: "/workbench/indicators" },
    ],
    [
      "I want to see all indicators in the last 7 days",
      { kind: "run_search", tab: "/workbench/indicators", queryIncludes: "observed:[now-7d TO now]" },
    ],
    [
      "I want to see all c2 related indicators",
      { kind: "run_search", tab: "/workbench/indicators", queryIncludes: "activity:c2" },
    ],
    [
      "show indicators from this week",
      { kind: "run_search", tab: "/workbench/indicators", queryIncludes: "observed:" },
    ],
    ["go to reports for 203.0.113.50", { kind: "open_entity", id: "ind_test_ip", tab: "reports" }],
    ["open indicator 203.0.113.50", { kind: "open_entity", id: "ind_test_ip" }],
    ["pull up evil.example.com", { kind: "open_entity", id: "ind_test_domain" }],
  ])("handles: %s", (prompt, expected) => {
    expectNavigation(prompt, expected);
  });

  it("opens the focused indicator for deictic phrasing", () => {
    const indicatorContext = buildAgentPageContext({
      pathname: "/workbench/indicators/ind_test_ip",
      searchParams: new URLSearchParams(),
      overlayStack: [{ kind: "indicator", id: "ind_test_ip" }],
    });
    expectNavigation("open that indicator", { kind: "open_entity", id: "ind_test_ip" }, indicatorContext);
  });

  it("prefers indicator tab over intelligence section navigation", () => {
    expectNavigation("go to intelligence for evil.example.com", {
      kind: "open_entity",
      id: "ind_test_domain",
      tab: "intelligence",
    });
  });

  it("prefers indicator search over patterns when indicators are mentioned", () => {
    const actions = parseNavigationIntent(
      "show indicators this week",
      dashboardsContext,
      indicators
    );
    expect(actions[0]?.kind).toBe("run_search");
    expect(actions[0]?.payload.tab).toBe("/workbench/indicators");
  });

  it("routes bare search indicators to the workbench tab", () => {
    const actions = parseNavigationIntent("search indicators", dashboardsContext, indicators);
    expect(actions[0]).toMatchObject({
      kind: "navigate",
      payload: { href: "/workbench/indicators" },
    });
  });
});

describe("buildAgentReply navigation integration", () => {
  it.each([
    ["show me patterns this week", "/dashboards?view=patterns"],
    ["take me to clusters", "/intelligence/clusters"],
    ["go to cases", "/workbench/cases"],
  ])("agent mode proposes navigation for: %s", (prompt, href) => {
    const reply = buildAgentReply({
      question: prompt,
      context: dashboardsContext,
      indicators,
    });
    expect(reply.proposedActions?.[0]).toMatchObject({
      kind: "navigate",
      payload: { href },
    });
    expect(reply.content.length).toBeGreaterThan(0);
  });

  it("offers navigation without robotic copy", () => {
    const reply = buildAgentReply({
      question: "show me patterns this week",
      context: dashboardsContext,
      indicators,
    });
    expect(reply.proposedActions?.[0]?.payload.href).toBe("/dashboards?view=patterns");
    expect(reply.content).not.toContain("indexed");
    expect(reply.content).not.toContain("Ask first");
  });
});
