import { describe, expect, it } from "vitest";
import {
  buildIndicatorThreatActorContext,
  resolveThreatGroupsForIndicator,
} from "@/lib/indicator-threat-actor-context";
import { seedCampaigns, seedThreatGroups } from "@/lib/seed";
import { makeEvidence, makeIndicator, makeSource } from "./fixtures";

describe("resolveThreatGroupsForIndicator", () => {
  it("resolves groups from threatGroupIds and campaign evidence text", () => {
    const indicator = makeIndicator({ threatGroupIds: [], tags: [] });
    const evidence = [
      makeEvidence({
        claimType: "campaign_association",
        claimValue: "Mandiant attributes infra to NOBELIUM cluster",
      }),
    ];
    const resolved = resolveThreatGroupsForIndicator(
      indicator,
      evidence,
      seedThreatGroups
    );
    expect(resolved.some((g) => g.id === "tg_apt29")).toBe(true);
  });

  it("resolves actor tags to catalog groups", () => {
    const indicator = makeIndicator({ threatGroupIds: [], tags: ["actor:TA505"] });
    const resolved = resolveThreatGroupsForIndicator(indicator, [], seedThreatGroups);
    expect(resolved.some((g) => g.id === "tg_ta505")).toBe(true);
  });
});

describe("buildIndicatorThreatActorContext", () => {
  it("aggregates techniques, malware, and nation-state origin", () => {
    const source = makeSource({ id: "src_mandiant", name: "Mandiant" });
    const indicator = makeIndicator({
      id: "ind_test",
      threatGroupIds: ["tg_ta505"],
      mitreTechniques: ["T1566.001"],
    });
    const evidence = [
      makeEvidence({
        id: "ev_mal",
        sourceId: source.id,
        claimType: "malware_association",
        claimValue: "Mandiant: TA505 IcedID variant active across financial services.",
      }),
      makeEvidence({
        id: "ev_ttp",
        sourceId: source.id,
        claimType: "ttp_observation",
        claimValue: "Loader stage uses T1204.002.",
      }),
    ];

    const ctx = buildIndicatorThreatActorContext(
      indicator,
      evidence,
      { [source.id]: source },
      seedThreatGroups,
      seedCampaigns,
      [
        indicator,
        makeIndicator({ id: "ind_peer", threatGroupIds: ["tg_ta505"] }),
      ]
    );

    expect(ctx.hasContext).toBe(true);
    expect(ctx.nationStates).toContain("Russia-aligned");
    expect(ctx.malware.some((m) => m.name === "IcedID")).toBe(true);
    expect(ctx.techniques.some((t) => t.id === "T1566.001")).toBe(true);
    expect(ctx.techniques.some((t) => t.id === "T1204.002")).toBe(true);
    expect(ctx.attributions[0]?.peerIndicatorCount).toBe(1);
    expect(ctx.summaryLine).toContain("TA505");
    expect(ctx.summaryLine).toContain("IcedID");
  });

  it("does not treat MITRE techniques alone as threat actor context", () => {
    const indicator = makeIndicator({
      id: "ind_scanner",
      threatGroupIds: [],
      activityClass: "scanning",
      mitreTechniques: ["T1595.001"],
    });

    const ctx = buildIndicatorThreatActorContext(
      indicator,
      [],
      {},
      seedThreatGroups,
      seedCampaigns
    );

    expect(ctx.techniques.some((t) => t.id === "T1595.001")).toBe(true);
    expect(ctx.hasContext).toBe(false);
    expect(ctx.attributions).toHaveLength(0);
    expect(ctx.summaryLine).toBe("");
  });
});
