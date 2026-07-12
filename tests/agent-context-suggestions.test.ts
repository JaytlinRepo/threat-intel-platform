import { describe, expect, it } from "vitest";
import { buildAgentPageContext } from "@/lib/agent/context";
import {
  agentSuggestionHeadline,
  buildAgentContextSuggestions,
} from "@/lib/agent/context-suggestions";
import { makeIndicator, makeThreatGroup } from "@/tests/fixtures";

describe("buildAgentContextSuggestions", () => {
  const indicators = [
    makeIndicator({
      id: "ind_focus",
      value: "203.0.113.50",
      activityClass: "c2",
      tags: ["c2", "emotet"],
      threatGroupIds: ["tg_emotet"],
    }),
    makeIndicator({
      id: "ind_peer",
      value: "198.51.100.9",
      threatGroupIds: ["tg_emotet"],
    }),
  ];

  const material = {
    indicators,
    vulnerabilities: [],
    indicatorCveLinks: [
      {
        id: "link_1",
        indicatorId: "ind_focus",
        cveId: "CVE-2024-1234",
        relationshipType: "indicates_exploitation",
        source: "analyst",
        linkedAt: "2026-05-01T00:00:00.000Z",
        confidence: 0.9,
      },
    ],
    cases: [
      {
        id: "case_1",
        title: "Phishing wave",
        status: "open" as const,
        severity: "elevated" as const,
        indicatorIds: ["ind_focus"],
      },
    ],
    threatGroups: [makeThreatGroup({ id: "tg_emotet", canonicalName: "Emotet" })],
    clusterDefinitions: [],
  };

  it("suggests enrich, report, and related pivots for an open indicator", () => {
    const context = buildAgentPageContext({
      pathname: "/workbench/indicators/ind_focus",
      searchParams: new URLSearchParams(),
      overlayStack: [{ kind: "indicator", id: "ind_focus" }],
      material,
    });

    const suggestions = buildAgentContextSuggestions({ context, material, indicators });
    const prompts = suggestions.map((entry) => entry.prompt);

    expect(prompts).toContain("enrich 203.0.113.50");
    expect(prompts).toContain("generate a report for 203.0.113.50");
    expect(prompts.some((prompt) => prompt.includes("Phishing wave"))).toBe(true);
    expect(prompts).toContain("open CVE-2024-1234");
    expect(prompts).toContain("Emotet indicators");
    expect(prompts).toContain("open 198.51.100.9");
  });

  it("suggests threat-actor search when viewing a group record", () => {
    const context = buildAgentPageContext({
      pathname: "/intelligence/threat-groups/tg_emotet",
      searchParams: new URLSearchParams(),
      material,
    });

    const suggestions = buildAgentContextSuggestions({ context, material, indicators });
    expect(suggestions.some((entry) => entry.prompt === "Emotet indicators")).toBe(true);
  });

  it("falls back to dashboard prompts without a focus", () => {
    const context = buildAgentPageContext({
      pathname: "/dashboards",
      searchParams: new URLSearchParams("view=live"),
      material,
    });

    const suggestions = buildAgentContextSuggestions({ context, material, indicators });
    expect(suggestions[0]?.prompt).toContain("high severity");
  });

  it("offers Lookup-specific prompts on /research", () => {
    const context = buildAgentPageContext({
      pathname: "/research",
      searchParams: new URLSearchParams(),
      material,
    });
    const suggestions = buildAgentContextSuggestions({ context, material, indicators });
    expect(suggestions.some((s) => s.prompt.includes("lookup"))).toBe(true);
    expect(suggestions.some((s) => /look up/i.test(s.prompt))).toBe(true);
  });
});

describe("agentSuggestionHeadline", () => {
  it("grounds the empty state in the current view", () => {
    const context = buildAgentPageContext({
      pathname: "/workbench/indicators/ind_test",
      searchParams: new URLSearchParams(),
      overlayStack: [{ kind: "indicator", id: "ind_test" }],
      material: {
        indicators: [makeIndicator({ id: "ind_test", value: "203.0.113.10" })],
        vulnerabilities: [],
        indicatorCveLinks: [],
        cases: [],
        threatGroups: [],
        clusterDefinitions: [],
      },
    });

    expect(agentSuggestionHeadline(context)).toContain("203.0.113.10");
  });
});
