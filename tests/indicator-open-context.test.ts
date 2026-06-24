import { describe, it, expect } from "vitest";
import { buildIndicatorOpenContext } from "@/lib/indicator-open-context";
import { computeVerdict } from "@/lib/scoring";
import { computeSourceAgreement } from "@/lib/source-agreement";
import { makeEvidence, makeIndicator, makeSource, makeThreatGroup } from "./fixtures";
import type { IntelligenceRequirement } from "@/lib/types";

const emptyRelated = {
  sameThreatGroup: [],
  sameCampaign: [],
  sameCluster: [],
  totalDistinct: 0,
};

describe("buildIndicatorOpenContext", () => {
  it("synthesizes headline, verdict line, and platform links", () => {
    const indicator = makeIndicator({
      id: "ind_1",
      value: "203.0.113.10",
      activityClass: "c2",
      threatGroupIds: ["tg_apt29"],
      internalObservation: true,
      description: "Finance workstation beaconing.",
    });
    const evidence = [
      makeEvidence({
        id: "e1",
        subjectId: "ind_1",
        claimType: "network_telemetry",
        sourceId: "src_internal",
        signal: "supporting",
      }),
    ];
    const sources = {
      src_internal: makeSource({ id: "src_internal", name: "Internal SIEM", category: "internal" }),
    };
    const irs: IntelligenceRequirement[] = [
      {
        id: "ir_1",
        pir: "PIR-1: APT targeting our sector",
        description: "Nation-state activity",
        priority: "p1",
        owner: "u_priya",
        active: true,
        matchRule: {
          combinator: "AND",
          conditions: [{ kind: "threat_group_in", values: ["tg_apt29"] }],
        },
      },
    ];
    const verdict = computeVerdict(indicator, evidence, sources);
    const ctx = buildIndicatorOpenContext({
      indicator,
      verdict,
      evidence,
      sources,
      threatGroups: [makeThreatGroup({ id: "tg_apt29", canonicalName: "APT29" })],
      campaigns: [],
      cases: [{ id: "case_1", title: "Finance C2", status: "open" } as never],
      memberClusters: [
        {
          id: "cluster_1",
          groupId: 416416,
          kind: "infrastructure",
          bridgeType: "infra_fingerprint",
          label: "Shared TLS",
          bridge: "same cert",
          indicatorIds: ["ind_1", "ind_2"],
          firstSeen: new Date().toISOString(),
          lastSeen: new Date().toISOString(),
          topSourceIds: [],
          hasInternal: true,
          supportingEvidenceIds: [],
        },
      ],
      discoveredAssociations: [],
      intelligenceRequirements: irs,
      related: emptyRelated,
      sourceAgreement: computeSourceAgreement("ind_1", evidence, sources),
    });

    expect(ctx.headline).toContain("C2");
    expect(ctx.summary).toContain("Finance workstation");
    expect(ctx.verdictLine).toMatch(/Score \d+\/1000/);
    expect(ctx.verdictLine).not.toMatch(/evidence complete/i);
    expect(ctx.reasoning.some((r) => r.includes("Internal observation"))).toBe(true);
    expect(ctx.links.some((l) => l.label === "APT29")).toBe(true);
    expect(ctx.links.some((l) => l.label.includes("416416"))).toBe(true);
    expect(ctx.links.some((l) => l.label.startsWith("PIR-1"))).toBe(true);
    expect(ctx.suggestedActions.length).toBeGreaterThan(0);
  });
});
