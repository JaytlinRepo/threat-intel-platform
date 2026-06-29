import { describe, expect, it } from "vitest";
import { parseNavigationIntent, resolveIndicatorFromText } from "@/lib/agent/navigation";
import { buildAgentPageContext } from "@/lib/agent/context";
import { buildThreadFocus } from "@/lib/agent/session-memory";
import { interpret, renderQuery } from "@/lib/search-query";
import type { Indicator } from "@/lib/types";

const indicators: Array<Pick<Indicator, "id" | "type" | "value">> = [
  { id: "ind_test_ip", type: "ip", value: "203.0.113.50" },
  { id: "ind_test_domain", type: "domain", value: "evil.example.com" },
];

const context = buildAgentPageContext({
  pathname: "/dashboards",
  searchParams: new URLSearchParams(),
});

describe("resolveIndicatorFromText", () => {
  it("resolves by platform id", () => {
    expect(resolveIndicatorFromText("open ind_test_ip", indicators)?.id).toBe("ind_test_ip");
  });

  it("resolves by IP value", () => {
    expect(resolveIndicatorFromText("show me indicator 203.0.113.50", indicators)?.id).toBe(
      "ind_test_ip"
    );
  });

  it("resolves by domain value", () => {
    expect(resolveIndicatorFromText("pull up evil.example.com", indicators)?.id).toBe(
      "ind_test_domain"
    );
  });
});

describe("parseNavigationIntent", () => {
  it("plans a last-7-days indicator search", () => {
    const question = "I want to see all indicators in the last 7 days";
    const actions = parseNavigationIntent(question, context, indicators);
    expect(actions.some((a) => a.kind === "run_search")).toBe(true);
    const search = actions.find((a) => a.kind === "run_search");
    expect(search?.payload.tab).toBe("/workbench/indicators");
    const rendered = renderQuery(interpret(question).query);
    expect(rendered).toContain("observed:[now-7d TO now]");
    expect(search?.payload.query).toBe(rendered);
  });

  it("opens a specific indicator overlay", () => {
    const actions = parseNavigationIntent("open indicator 203.0.113.50", context, indicators);
    expect(actions).toHaveLength(1);
    expect(actions[0].kind).toBe("open_entity");
    expect(actions[0].payload).toEqual({ kind: "indicator", id: "ind_test_ip" });
  });

  it("opens an indicator on the reports tab", () => {
    const actions = parseNavigationIntent(
      "go to reports for 203.0.113.50",
      context,
      indicators
    );
    expect(actions).toHaveLength(1);
    expect(actions[0]).toMatchObject({
      kind: "open_entity",
      payload: { kind: "indicator", id: "ind_test_ip", tab: "reports" },
    });
  });

  it("navigates to dashboards", () => {
    const actions = parseNavigationIntent("take me to dashboards", context, indicators);
    expect(actions[0]).toMatchObject({
      kind: "navigate",
      payload: { href: "/dashboards" },
    });
  });

  it("navigates to patterns this week", () => {
    const actions = parseNavigationIntent("show me patterns this week", context, indicators);
    expect(actions[0]).toMatchObject({
      kind: "navigate",
      payload: { href: "/dashboards?view=patterns" },
    });
  });

  it("navigates to intelligence clusters", () => {
    const actions = parseNavigationIntent("take me to clusters", context, indicators);
    expect(actions[0]).toMatchObject({
      kind: "navigate",
      payload: { href: "/intelligence/clusters" },
    });
  });

  it("lists all indicators without a junk value search", () => {
    const actions = parseNavigationIntent("I want to see all indicators", context, indicators);
    expect(actions[0]).toMatchObject({
      kind: "navigate",
      payload: { href: "/workbench/indicators" },
    });
  });

  it("opens the focused indicator for open that indicator", () => {
    const indicatorContext = buildAgentPageContext({
      pathname: "/workbench/indicators/ind_test_ip",
      searchParams: new URLSearchParams(),
      overlayStack: [{ kind: "indicator", id: "ind_test_ip" }],
    });
    const actions = parseNavigationIntent("open that indicator", indicatorContext, indicators);
    expect(actions[0]).toMatchObject({
      kind: "open_entity",
      payload: { kind: "indicator", id: "ind_test_ip" },
    });
  });

  it("opens a thread-remembered indicator when the user says pull it up", () => {
    const threadFocus = buildThreadFocus(
      [
        {
          id: "msg_1",
          role: "user",
          content: "What do we know about 203.0.113.50?",
          mode: "agent",
          at: "2026-01-01T00:00:00.000Z",
        },
      ],
      indicators
    );
    const actions = parseNavigationIntent("pull it up", context, indicators, threadFocus);
    expect(actions[0]).toMatchObject({
      kind: "open_entity",
      payload: { kind: "indicator", id: "ind_test_ip" },
    });
  });
});
