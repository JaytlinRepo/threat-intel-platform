import { describe, expect, it } from "vitest";
import { buildAgentPageContext, contextGrounding } from "@/lib/agent/context";

const material = {
  indicators: [
    {
      id: "ind_test_ip",
      type: "ip" as const,
      value: "203.0.113.50",
      state: "published" as const,
      activityClass: "c2" as const,
      tags: ["c2", "apt29"],
    },
  ],
  cases: [
    {
      id: "case_phish_1",
      title: "Phishing infrastructure investigation — new",
      status: "open" as const,
      severity: "elevated" as const,
      indicatorIds: ["ind_test_ip"],
    },
  ],
  threatGroups: [{ id: "tg_apt29", canonicalName: "APT29", aliases: ["NOBELIUM"] }],
  clusterDefinitions: [],
  vulnerabilities: [],
  indicatorCveLinks: [],
};

describe("buildAgentPageContext", () => {
  it("indexes workbench indicator route and query", () => {
    const ctx = buildAgentPageContext({
      pathname: "/workbench/indicators/ind_test_ip",
      searchParams: new URLSearchParams("q=c2"),
      material,
    });
    expect(ctx.surface).toBe("workbench");
    expect(ctx.locationLabel).toBe("Workbench · Indicators");
    expect(ctx.workbenchQuery).toBe("c2");
    expect(ctx.focus?.id).toBe("ind_test_ip");
    expect(ctx.focusMaterial?.referAs).toContain("203.0.113.50");
    expect(ctx.narrative).toContain("203.0.113.50");
    expect(ctx.narrative).toContain("c2");
  });

  it("prefers overlay stack focus over route", () => {
    const ctx = buildAgentPageContext({
      pathname: "/workbench/indicators/ind_test_ip",
      searchParams: new URLSearchParams(),
      overlayStack: [
        { kind: "indicator", id: "ind_test_ip" },
        { kind: "threat_group", id: "tg_apt29" },
      ],
      material,
    });
    expect(ctx.focus).toEqual({ kind: "threat_group", id: "tg_apt29" });
    expect(ctx.focusMaterial?.headline).toContain("APT29");
    expect(ctx.narrative).toContain("2 overlays deep");
  });

  it("reads dashboard lens and indicator tab from URL", () => {
    const ctx = buildAgentPageContext({
      pathname: "/dashboards",
      searchParams: new URLSearchParams("view=patterns&indicator=ind_test_ip&indicatorTab=reports"),
      material,
    });
    expect(ctx.locationLabel).toBe("Dashboards · Patterns this week");
    expect(ctx.dashboardView).toBe("patterns");
    expect(ctx.indicatorTab).toBe("reports");
    expect(ctx.focus?.id).toBe("ind_test_ip");
    expect(ctx.narrative).toContain("Reports");
  });

  it("resolves case detail material from legacy path segment", () => {
    const ctx = buildAgentPageContext({
      pathname: "/workbench/cases/case_phish_1",
      searchParams: new URLSearchParams(),
      material,
    });
    expect(ctx.caseMaterial?.headline).toContain("Phishing infrastructure");
    expect(ctx.narrative).toContain("Phishing infrastructure");
  });

  it("resolves case detail material from selected query param", () => {
    const ctx = buildAgentPageContext({
      pathname: "/workbench/cases",
      searchParams: new URLSearchParams("selected=case_phish_1"),
      material,
    });
    expect(ctx.routeCaseId).toBe("case_phish_1");
    expect(ctx.caseMaterial?.headline).toContain("Phishing infrastructure");
  });

  it("labels enterprise Lookup as personal research", () => {
    const ctx = buildAgentPageContext({
      pathname: "/research",
      searchParams: new URLSearchParams("value=203.0.113.50"),
      material,
    });
    expect(ctx.surface).toBe("enterprise_lookup");
    expect(ctx.locationLabel).toBe("Lookup · Personal research");
    expect(ctx.narrative).toContain("Personal research");
  });
});

describe("contextGrounding", () => {
  it("returns a natural reference to focused material", () => {
    const ctx = buildAgentPageContext({
      pathname: "/dashboards",
      searchParams: new URLSearchParams("indicator=ind_test_ip&indicatorTab=reports"),
      material,
    });
    expect(contextGrounding(ctx)).toContain("203.0.113.50");
    expect(contextGrounding(ctx)).toContain("Reports");
  });
});
