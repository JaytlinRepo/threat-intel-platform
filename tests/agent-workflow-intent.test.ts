import { describe, expect, it } from "vitest";
import { buildAgentPageContext } from "@/lib/agent/context";
import { parseWorkflowIntent } from "@/lib/agent/workflow-intent";
import { buildAgentReply } from "@/lib/agent/respond";
import { resolveCaseTemplateFromText } from "@/lib/agent/case-workflow";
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
];

const context = buildAgentPageContext({
  pathname: "/workbench/indicators",
  searchParams: new URLSearchParams(),
});

const focusedContext = buildAgentPageContext({
  pathname: "/dashboards",
  searchParams: new URLSearchParams("indicator=ind_test_ip"),
  overlayStack: [{ kind: "indicator", id: "ind_test_ip" }],
});

describe("resolveCaseTemplateFromText", () => {
  it("detects phishing and ransomware templates", () => {
    expect(resolveCaseTemplateFromText("start a phishing investigation")).toBe(
      "phishing_infrastructure"
    );
    expect(resolveCaseTemplateFromText("create ransomware case")).toBe("ransomware_indicator");
  });
});

describe("parseWorkflowIntent", () => {
  it("proposes case creation", () => {
    const actions = parseWorkflowIntent("start a phishing case", context, indicators);
    expect(actions[0]).toMatchObject({
      kind: "create_case",
      payload: { templateKind: "phishing_infrastructure" },
    });
  });

  it("proposes submit with IOC prefill", () => {
    const actions = parseWorkflowIntent("submit indicator 203.0.113.50", context, indicators);
    expect(actions[0]).toMatchObject({
      kind: "submit_indicator",
      payload: { type: "ip", value: "203.0.113.50" },
    });
  });

  it("proposes enrichment for focused indicator", () => {
    const actions = parseWorkflowIntent("enrich this indicator", focusedContext, indicators);
    expect(actions[0]).toMatchObject({
      kind: "enrich_indicator",
      payload: { indicatorId: "ind_test_ip" },
    });
  });

  it("resolves enrichment from a single-indicator case page", () => {
    const caseContext = buildAgentPageContext({
      pathname: "/workbench/cases/case_phish_1",
      searchParams: new URLSearchParams(),
      material: {
        indicators,
        vulnerabilities: [],
        indicatorCveLinks: [],
        cases: [
          {
            id: "case_phish_1",
            title: "Phishing investigation",
            status: "open",
            severity: "elevated",
            indicatorIds: ["ind_test_ip"],
          },
        ],
        threatGroups: [],
        clusterDefinitions: [],
      },
    });
    const actions = parseWorkflowIntent("enrich this indicator", caseContext, indicators);
    expect(actions[0]).toMatchObject({
      kind: "enrich_indicator",
      payload: { indicatorId: "ind_test_ip" },
    });
  });

  it("proposes report generation from IOC text", () => {
    const actions = parseWorkflowIntent(
      "generate a report for 203.0.113.50",
      context,
      indicators
    );
    expect(actions[0]).toMatchObject({
      kind: "generate_report",
      payload: { indicatorId: "ind_test_ip" },
    });
  });
});

describe("buildAgentReply workflows", () => {
  it("surfaces case workflow in agent mode", () => {
    const reply = buildAgentReply({
      question: "create a ransomware case",
      context,
      indicators,
    });
    expect(reply.proposedActions?.[0]?.kind).toBe("create_case");
  });

  it("does not prefer case workflow over navigation to clusters", () => {
    const reply = buildAgentReply({
      question: "take me to clusters",
      context,
      indicators,
    });
    expect(reply.proposedActions?.[0]).toMatchObject({
      kind: "navigate",
      payload: { href: "/intelligence/clusters" },
    });
  });
});
