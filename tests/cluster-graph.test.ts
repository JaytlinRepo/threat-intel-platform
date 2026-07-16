import { describe, it, expect } from "vitest";
import {
  buildClusterGraph,
  clusterStarPositions,
  INTELLIGENCE_GRAPH_CANVAS_W,
  INTELLIGENCE_GRAPH_CANVAS_H,
  type ClusterGraphInput,
} from "@/lib/intelligence-graph";
import type { Indicator } from "@/lib/types";

function indicator(id: string, value: string): Indicator {
  return {
    id,
    value,
    type: "ip",
    activityClass: "c2",
    threatGroupIds: [],
    campaignIds: [],
    createdAt: "2026-07-01T00:00:00.000Z",
  } as unknown as Indicator;
}

const baseCluster: ClusterGraphInput = {
  id: "cl_1",
  label: "Shared TLS cert",
  bridge: "TLS SHA1 ab12…",
  kind: "infrastructure",
  indicatorIds: ["ind_1", "ind_2", "ind_3"],
};

describe("buildClusterGraph", () => {
  it("puts the bridge at the hub and every member on a clickable node", () => {
    const inds = [indicator("ind_1", "1.1.1.1"), indicator("ind_2", "2.2.2.2"), indicator("ind_3", "3.3.3.3")];
    const { nodes, edges } = buildClusterGraph(baseCluster, inds);

    const hub = nodes.find((n) => n.id === "cl_1");
    expect(hub?.kind).toBe("campaign");
    expect(hub?.entity).toBeUndefined(); // hub isn't an openable record

    const members = nodes.filter((n) => n.kind === "indicator");
    expect(members).toHaveLength(3);
    expect(members.every((m) => m.entity?.kind === "indicator")).toBe(true);

    // Star topology: one edge from the hub to each member.
    expect(edges).toHaveLength(3);
    expect(edges.every((e) => e.from === "cl_1")).toBe(true);
  });

  it("draws evidence-cited bridges solid and emergent bridges inferred", () => {
    const inds = [indicator("ind_1", "1.1.1.1"), indicator("ind_2", "2.2.2.2")];
    const infra = buildClusterGraph({ ...baseCluster, indicatorIds: ["ind_1", "ind_2"] }, inds);
    expect(infra.edges.every((e) => e.kind === "direct")).toBe(true);

    const emergent = buildClusterGraph(
      { ...baseCluster, kind: "emergent", discoveryScore: 0.72, indicatorIds: ["ind_1", "ind_2"] },
      inds
    );
    expect(emergent.edges.every((e) => e.kind === "inferred")).toBe(true);
    expect(emergent.edges[0].confidence).toBeCloseTo(0.72);
  });

  it("skips member ids with no matching indicator instead of emitting dead nodes", () => {
    const inds = [indicator("ind_1", "1.1.1.1")]; // ind_2, ind_3 missing
    const { nodes, edges } = buildClusterGraph(baseCluster, inds);
    expect(nodes.filter((n) => n.kind === "indicator")).toHaveLength(1);
    expect(edges).toHaveLength(1);
  });

  it("hangs an attributed actor off the hub as amber context", () => {
    const inds = [indicator("ind_1", "1.1.1.1"), indicator("ind_2", "2.2.2.2")];
    const { nodes, edges } = buildClusterGraph(
      { ...baseCluster, indicatorIds: ["ind_1", "ind_2"] },
      inds,
      { id: "tg_1", canonicalName: "APT29", motivation: "espionage" }
    );
    expect(nodes.find((n) => n.id === "tg_1")?.kind).toBe("threat_group");
    expect(edges.some((e) => e.from === "tg_1" && e.to === "cl_1" && e.kind === "attribution")).toBe(true);
  });

  it("lays the hub at the center with members spread on a ring around it", () => {
    const positions = clusterStarPositions("cl_1", ["ind_1", "ind_2", "ind_3"]);
    const cx = INTELLIGENCE_GRAPH_CANVAS_W / 2;
    const cy = INTELLIGENCE_GRAPH_CANVAS_H / 2;
    expect(positions["cl_1"]).toEqual({ x: cx, y: cy });
    // Members are distinct and none collapses onto the hub center.
    const members = ["ind_1", "ind_2", "ind_3"].map((id) => positions[id]);
    const distinct = new Set(members.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`));
    expect(distinct.size).toBe(3);
    expect(members.every((p) => Math.hypot(p.x - cx, p.y - cy) > 50)).toBe(true);
  });

  it("keeps members off the horizontal axis through the hub so labels don't collide", () => {
    // Two members would otherwise land dead-left/right of the hub; the angular
    // offset lifts them off the hub's own label line.
    const positions = clusterStarPositions("cl_1", ["ind_1", "ind_2"]);
    const cy = INTELLIGENCE_GRAPH_CANVAS_H / 2;
    expect(positions["ind_1"].y).not.toBeCloseTo(cy, 0);
    expect(positions["ind_2"].y).not.toBeCloseTo(cy, 0);
  });

  it("pins an attributed actor to the top of the canvas", () => {
    const positions = clusterStarPositions("cl_1", ["ind_1", "ind_2"], "tg_1");
    expect(positions["tg_1"].x).toBe(INTELLIGENCE_GRAPH_CANVAS_W / 2);
    expect(positions["tg_1"].y).toBeLessThan(INTELLIGENCE_GRAPH_CANVAS_H / 4);
  });
});
