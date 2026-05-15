// Indicator-relations helper contracts. Asserts the three relation buckets
// + the de-duplicated total used in the panel's "Related indicators · N"
// header.

import { describe, it, expect } from "vitest";
import { computeRelatedIndicators } from "@/lib/indicator-relations";
import { makeIndicator, makeThreatGroup } from "./fixtures";

const apt29 = makeThreatGroup({ id: "tg_apt29", canonicalName: "APT29" });
const fin7 = makeThreatGroup({ id: "tg_fin7", canonicalName: "FIN7" });

describe("computeRelatedIndicators", () => {
  it("returns empty buckets when the indicator has no relationships", () => {
    const subject = makeIndicator({ id: "s", threatGroupIds: [], campaignIds: [] });
    const peers = [makeIndicator({ id: "p1", threatGroupIds: ["tg_apt29"] })];
    const r = computeRelatedIndicators(subject, [subject, ...peers], [], {}, [apt29]);
    expect(r.sameThreatGroup).toEqual([]);
    expect(r.sameCampaign).toEqual([]);
    expect(r.totalDistinct).toBe(0);
  });

  it("finds peers sharing a threat group", () => {
    const subject = makeIndicator({ id: "s", threatGroupIds: ["tg_apt29"] });
    const peer = makeIndicator({ id: "p1", threatGroupIds: ["tg_apt29"] });
    const unrelated = makeIndicator({ id: "p2", threatGroupIds: ["tg_fin7"] });
    const r = computeRelatedIndicators(
      subject,
      [subject, peer, unrelated],
      [],
      {},
      [apt29, fin7]
    );
    expect(r.sameThreatGroup.map((i) => i.id)).toEqual(["p1"]);
  });

  it("finds peers sharing a campaign", () => {
    const subject = makeIndicator({ id: "s", campaignIds: ["camp_x"] });
    const peer = makeIndicator({ id: "p1", campaignIds: ["camp_x"] });
    const unrelated = makeIndicator({ id: "p2", campaignIds: ["camp_y"] });
    const r = computeRelatedIndicators(subject, [subject, peer, unrelated], [], {}, []);
    expect(r.sameCampaign.map((i) => i.id)).toEqual(["p1"]);
  });

  it("finds peers sharing a cluster (computed)", () => {
    // Two APT29-attributed indicators land in the same infrastructure cluster
    // via the cluster engine. They should appear as same-cluster peers.
    const subject = makeIndicator({ id: "s", threatGroupIds: ["tg_apt29"] });
    const peer = makeIndicator({ id: "p1", threatGroupIds: ["tg_apt29"] });
    const r = computeRelatedIndicators(subject, [subject, peer], [], {}, [apt29]);
    expect(r.sameCluster.map((i) => i.id)).toContain("p1");
  });

  it("excludes the subject indicator from every bucket", () => {
    const subject = makeIndicator({ id: "s", threatGroupIds: ["tg_apt29"] });
    const r = computeRelatedIndicators(subject, [subject], [], {}, [apt29]);
    expect(r.sameThreatGroup.find((i) => i.id === "s")).toBeUndefined();
    expect(r.sameCampaign.find((i) => i.id === "s")).toBeUndefined();
    expect(r.sameCluster.find((i) => i.id === "s")).toBeUndefined();
  });

  it("de-duplicates totalDistinct across overlapping buckets", () => {
    // p1 shares both a threat group AND a cluster with the subject — should
    // count once in the distinct total.
    const subject = makeIndicator({ id: "s", threatGroupIds: ["tg_apt29"] });
    const peer = makeIndicator({ id: "p1", threatGroupIds: ["tg_apt29"] });
    const r = computeRelatedIndicators(subject, [subject, peer], [], {}, [apt29]);
    expect(r.sameThreatGroup.length).toBeGreaterThanOrEqual(1);
    expect(r.sameCluster.length).toBeGreaterThanOrEqual(1);
    expect(r.totalDistinct).toBe(1);
  });
});
