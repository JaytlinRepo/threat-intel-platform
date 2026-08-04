import { describe, expect, it } from "vitest";
import {
  discoverCampaignChoreography,
  discoverCompositeWeakSignals,
  discoverHiddenGraphPaths,
  discoverAssociations,
  candidateWeakPairsByBucket,
  WEAK_SIGNAL_BUCKET_MEMBER_CAP,
} from "@/lib/cluster-discovery";
import { computeClusters } from "@/lib/clusters";
import { seedEvidence, seedIndicators } from "@/lib/seed";
import { makeEvidence, makeIndicator, makeSource } from "./fixtures";

describe("cluster-discovery", () => {
  it("finds hidden 2-hop path between indicators with different threat groups", () => {
    const indicators = [
      makeIndicator({ id: "ind_hash", threatGroupIds: ["tg_ta505"], type: "hash_sha256" }),
      makeIndicator({ id: "ind_c2", threatGroupIds: ["tg_apt29"], type: "ip" }),
      makeIndicator({ id: "ind_dom", threatGroupIds: ["tg_apt29"], type: "domain" }),
    ];
    const evidence = [
      makeEvidence({
        id: "ev_bridge",
        subjectId: "ind_hash",
        claimType: "infrastructure_overlap",
        isTransitive: true,
        bridgingEntityId: "ind_c2",
        claimValue: "Shared C2.",
      }),
      makeEvidence({
        id: "ev_tls_a",
        subjectId: "ind_c2",
        claimType: "tls_observation",
        claimValue: "TLS cert CN matches SHARED template.",
      }),
      makeEvidence({
        id: "ev_tls_b",
        subjectId: "ind_dom",
        claimType: "tls_observation",
        claimValue: "TLS cert CN matches SHARED template.",
      }),
    ];

    const hidden = discoverHiddenGraphPaths(indicators, evidence);
    const pair = hidden.find(
      (d) =>
        d.indicatorIds.includes("ind_hash") && d.indicatorIds.includes("ind_dom")
    );
    expect(pair).toBeDefined();
    expect(pair!.novelty).toBe("graph_path");
    expect(pair!.discoverySignals.length).toBeGreaterThanOrEqual(2);
  });

  it("detects campaign choreography across indicator types", () => {
    const indicators = [
      makeIndicator({
        id: "i_ip",
        type: "ip",
        campaignIds: ["camp_x"],
        createdAt: "2026-06-01T10:00:00Z",
      }),
      makeIndicator({
        id: "i_dom",
        type: "domain",
        campaignIds: ["camp_x"],
        createdAt: "2026-06-01T14:00:00Z",
      }),
    ];
    const waves = discoverCampaignChoreography(indicators);
    expect(waves).toHaveLength(1);
    expect(waves[0]!.indicatorIds).toHaveLength(2);
  });
});

describe("computeClusters() with seed mock vendor evidence", () => {
  const sources = {
    src_mandiant: makeSource({ id: "src_mandiant", independentDimension: "commercial_intel_b" }),
    src_recordedfuture: makeSource({
      id: "src_recordedfuture",
      independentDimension: "commercial_intel_a",
    }),
    src_internal_siem: makeSource({ id: "src_internal_siem", independentDimension: "internal" }),
    src_internal_edr: makeSource({ id: "src_internal_edr", independentDimension: "internal" }),
    src_analyst_priya: makeSource({
      id: "src_analyst_priya",
      category: "human",
      independentDimension: "human_analyst_priya",
    }),
    src_alienvault_otx: makeSource({
      id: "src_alienvault_otx",
      independentDimension: "open_community",
    }),
    src_greynoise: makeSource({ id: "src_greynoise", independentDimension: "internet_scanning" }),
    src_sandbox: makeSource({ id: "src_sandbox", independentDimension: "sandbox" }),
    src_vt: makeSource({ id: "src_vt", independentDimension: "av_aggregator" }),
    src_misp_partner: makeSource({ id: "src_misp_partner", independentDimension: "sector_sharing" }),
  };

  it("surfaces emergent associations from demo seed evidence", () => {
    const clusters = computeClusters(seedIndicators, seedEvidence, sources);
    const emergent = clusters.filter((c) => c.kind === "emergent");
    expect(emergent.length).toBeGreaterThan(0);

    const hiddenIcedIdPhish = emergent.find(
      (c) =>
        c.bridgeType === "graph_path" &&
        c.indicatorIds.includes("ind_004") &&
        c.indicatorIds.includes("ind_002")
    );
    expect(hiddenIcedIdPhish).toBeDefined();
    expect(hiddenIcedIdPhish!.supportingEvidenceIds.length).toBeGreaterThan(0);
  });

  it("forms passive DNS pool infrastructure cluster from mock RF/Mandiant claims", () => {
    const clusters = computeClusters(seedIndicators, seedEvidence, sources);
    const pool = clusters.find(
      (c) =>
        c.kind === "infrastructure" &&
        c.label.toLowerCase().includes("ff_fin7_kit_2025")
    );
    expect(pool).toBeDefined();
    expect(pool!.indicatorIds).toEqual(expect.arrayContaining(["ind_005", "ind_008"]));
  });
});

describe("discoverCompositeWeakSignals — component merge + substantive anchor", () => {
  const at = (h: number) => new Date(Date.UTC(2026, 4, 1, h)).toISOString();

  it("ignores pairs linked only by generic signals (timing + complementary types)", () => {
    // No shared technique / campaign / tag — just 'different types, close in time',
    // which used to spray hundreds of surface-level pairs.
    const indicators = [
      makeIndicator({ id: "g1", type: "ip", createdAt: at(0) }),
      makeIndicator({ id: "g2", type: "domain", createdAt: at(2) }),
    ];
    expect(discoverCompositeWeakSignals(indicators, [], new Set())).toHaveLength(0);
  });

  it("merges indicators sharing a technique into ONE cluster, not N pairs", () => {
    const shared = ["T1071.001"];
    const indicators = [
      makeIndicator({ id: "s1", type: "ip", createdAt: at(0), mitreTechniques: shared }),
      makeIndicator({ id: "s2", type: "domain", createdAt: at(2), mitreTechniques: shared }),
      makeIndicator({ id: "s3", type: "url", createdAt: at(4), mitreTechniques: shared }),
    ];
    const out = discoverCompositeWeakSignals(indicators, [], new Set());
    expect(out).toHaveLength(1);
    expect([...out[0]!.indicatorIds].sort()).toEqual(["s1", "s2", "s3"]);
    expect(out[0]!.label).toContain("3 indicators");
    expect(out[0]!.bridge).toContain("ATT&CK");
  });

  it("caps pairs from a skewed tag bucket so Σ bucket² stays bounded", () => {
    const oversized = WEAK_SIGNAL_BUCKET_MEMBER_CAP + 40;
    const indicators = Array.from({ length: oversized }, (_, index) =>
      makeIndicator({
        id: `skew_${String(index).padStart(4, "0")}`,
        type: index % 2 === 0 ? "ip" : "domain",
        tags: ["c2"],
        createdAt: at(index % 24),
      })
    );
    const pairs = candidateWeakPairsByBucket(indicators);
    const maxPairsFromOneBucket =
      (WEAK_SIGNAL_BUCKET_MEMBER_CAP * (WEAK_SIGNAL_BUCKET_MEMBER_CAP - 1)) / 2;
    expect(pairs.size).toBeLessThanOrEqual(maxPairsFromOneBucket);
    expect(pairs.size).toBe(maxPairsFromOneBucket);
  });

  it("does not cluster a Tor exit with Google DNS from batch-promote tags and timing", () => {
    const promotedAt = "2026-08-04T12:00:00.000Z";
    const observedAt = "2026-08-04T11:55:00.000Z";
    const tor = makeIndicator({
      id: "ind_tor",
      type: "ip",
      value: "185.220.101.42",
      createdAt: promotedAt,
      activityClass: "scanning",
      mitreTechniques: ["T1046", "T1110"],
      tags: [
        "from-vendor-cache",
        "lookup-promoted",
        "tor-exit",
        "internet-noise",
        "port-scan",
        "brute-force",
        "web-app-attack",
        "bad-web-bot",
      ],
    });
    const resolver = makeIndicator({
      id: "ind_dns",
      type: "ip",
      value: "8.8.8.8",
      createdAt: promotedAt,
      activityClass: "unknown",
      mitreTechniques: ["T1046", "T1110"],
      tags: [
        "from-vendor-cache",
        "lookup-promoted",
        "whitelisted",
        "content-delivery-network",
        "port-scan",
        "brute-force",
        "web-app-attack",
        "bad-web-bot",
      ],
    });
    const evidence = [
      makeEvidence({
        id: "ev_tor",
        subjectId: tor.id,
        observedAt,
        assertedAt: promotedAt,
      }),
      makeEvidence({
        id: "ev_dns",
        subjectId: resolver.id,
        observedAt,
        assertedAt: promotedAt,
      }),
    ];
    const out = discoverCompositeWeakSignals([tor, resolver], evidence, new Set());
    expect(out).toHaveLength(0);
  });
});
