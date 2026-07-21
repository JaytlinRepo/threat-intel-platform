import { describe, expect, it } from "vitest";
import { buildIndicatorDecisionRecord } from "@/lib/indicator-decision-record";
import { seedTenantAssets } from "@/lib/seed-org-assets";
import { makeEvidence, makeIndicator, makeSource } from "./fixtures";

const indicator = makeIndicator({
  id: "ind_1",
  type: "ip",
  value: "203.0.113.50",
  state: "published",
  activityClass: "c2",
  threatGroupIds: ["tg_apt29"],
  tags: [],
  createdAt: "2026-06-01T12:00:00Z",
  isMassScanner: false,
  internalObservation: true,
  internalObservationCount: 3,
});

const sources = {
  src_1: makeSource({
    id: "src_1",
    name: "Mandiant",
    category: "vendor",
    reliability: 0.9,
  }),
};

const evidence = [
  makeEvidence({
    id: "ev_1",
    subjectId: "ind_1",
    sourceId: "src_1",
    claimType: "reputation_assertion",
    claimValue: "C2 beaconing",
    signal: "supporting",
    observedAt: "2026-06-01T11:00:00Z",
    sourceConfidence: 0.85,
  }),
];

describe("buildIndicatorDecisionRecord", () => {
  it("bundles verdict, recommendation, and hub signals", () => {
    const record = buildIndicatorDecisionRecord({
      indicator,
      evidence,
      sources,
      irMatchIds: ["ir_apt_targeting_us"],
    });

    expect(record.verdict.score).toBeGreaterThan(0);
    expect(record.recommendation.action).toBeTruthy();
    expect(record.recommendation.confidencePct).toBeGreaterThan(0);
    expect(record.headline.length).toBeGreaterThan(0);
    expect(record.hubSignals.irMatchCount).toBe(1);
    expect(record.hubSignals.hasInternalObservation).toBe(true);
  });

  it("includes org exposure when assets correlate", () => {
    const record = buildIndicatorDecisionRecord({
      indicator: { ...indicator, value: "grants.acmefinancial.com", type: "domain" },
      evidence,
      sources,
      tenantAssets: seedTenantAssets,
    });

    expect(record.hubSignals.hasOrgExposure).toBe(true);
    expect(record.orgContext.matchedAssets.length).toBeGreaterThan(0);
  });
});
