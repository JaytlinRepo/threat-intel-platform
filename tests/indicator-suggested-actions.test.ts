import { describe, expect, it } from "vitest";
import { computeIndicatorVerdict } from "@/lib/indicator-verdict";
import { computeSourceAgreement } from "@/lib/source-agreement";
import { computeIndicatorRecommendation } from "@/lib/indicator-recommendation";
import { correlateIndicatorToAssets } from "@/lib/org-context";
import {
  buildIndicatorSuggestedSteps,
  suggestedStepKindLabel,
  suggestedStepsToLabels,
} from "@/lib/indicator-suggested-actions";
import { parseSuggestedStepsPayload } from "@/lib/indicator-brief-suggested-steps-llm";
import { makeEvidence, makeIndicator, makeSource } from "./fixtures";
import type { IntelligenceRequirement } from "@/lib/types";

const emptyRelated = {
  sameThreatGroup: [],
  sameCampaign: [],
  sameCluster: [],
  totalDistinct: 0,
};

describe("buildIndicatorSuggestedSteps", () => {
  it("prioritizes enforce step tied to recommendation", () => {
    const indicator = makeIndicator({
      id: "ind_1",
      internalObservation: true,
      activityClass: "c2",
    });
    const evidence = [
      makeEvidence({
        subjectId: "ind_1",
        claimType: "network_telemetry",
        sourceId: "src_internal",
        signal: "supporting",
      }),
    ];
    const sources = {
      src_internal: makeSource({ id: "src_internal", name: "Internal SIEM", category: "internal" }),
    };
    const verdict = computeIndicatorVerdict(indicator, evidence, sources);
    const orgContext = correlateIndicatorToAssets(indicator, []);
    const recommendation = computeIndicatorRecommendation(
      indicator,
      verdict,
      evidence,
      sources,
      orgContext
    );
    const sourceAgreement = computeSourceAgreement("ind_1", evidence, sources);

    const steps = buildIndicatorSuggestedSteps({
      indicator,
      verdict,
      recommendation,
      orgContext,
      sourceAgreement,
      matchedIrs: [],
      cases: [],
      related: emptyRelated,
      memberClusterCount: 0,
      discoveredAssociationCount: 0,
    });

    expect(steps.length).toBeGreaterThan(0);
    expect(steps[0]!.kind).toBe("enforce");
    expect(steps[0]!.title).toBe(recommendation.actionLabel);
    expect(steps.some((s) => s.kind === "investigate")).toBe(true);
  });

  it("includes IR correlate step when requirements match", () => {
    const indicator = makeIndicator({ threatGroupIds: ["tg_apt29"] });
    const irs: IntelligenceRequirement[] = [
      {
        id: "ir_1",
        pir: "PIR-1: Sector targeting",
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
    const evidence: never[] = [];
    const sources = {};
    const verdict = computeIndicatorVerdict(indicator, evidence, sources);
    const orgContext = correlateIndicatorToAssets(indicator, []);
    const recommendation = computeIndicatorRecommendation(
      indicator,
      verdict,
      evidence,
      sources,
      orgContext
    );

    const steps = buildIndicatorSuggestedSteps({
      indicator,
      verdict,
      recommendation,
      orgContext,
      sourceAgreement: computeSourceAgreement(indicator.id, evidence, sources),
      matchedIrs: irs,
      cases: [],
      related: emptyRelated,
      memberClusterCount: 0,
      discoveredAssociationCount: 0,
    });

    expect(steps.some((s) => s.kind === "correlate" && s.title.includes("PIR-1"))).toBe(true);
  });
});

describe("suggestedStepsToLabels", () => {
  it("formats title and detail", () => {
    const labels = suggestedStepsToLabels([
      { id: "a", kind: "enforce", title: "Block", detail: "High confidence" },
    ]);
    expect(labels[0]).toBe("Block — High confidence");
    expect(suggestedStepKindLabel("enforce")).toBe("Enforce");
  });
});

describe("parseSuggestedStepsPayload", () => {
  const draft = [
    { id: "enforce-block", kind: "enforce" as const, title: "Block this IP", detail: "80% confidence" },
  ];

  it("parses valid LLM JSON", () => {
    const parsed = parseSuggestedStepsPayload(
      {
        steps: [
          {
            id: "enforce-block",
            kind: "enforce",
            title: "Block immediately",
            detail: "Align with SIEM sightings",
          },
        ],
      },
      draft
    );
    expect(parsed?.[0]?.title).toBe("Block immediately");
    expect(parsed?.[0]?.kind).toBe("enforce");
  });

  it("rejects invalid kinds", () => {
    expect(
      parseSuggestedStepsPayload({ steps: [{ kind: "delete", title: "Nope" }] }, draft)
    ).toBeNull();
  });
});
