import { describe, expect, it } from "vitest";
import {
  MAX_CLUSTER_ASSOC_MEMBERS,
  buildClusterAssocGraph,
} from "@/lib/intelligence/cluster-assoc-graph";
import { makeIndicator } from "@/tests/fixtures";

describe("buildClusterAssocGraph", () => {
  it("places the cluster bridge at the center with members as peers", () => {
    const a = makeIndicator({ id: "ind-a", type: "ip", value: "1.2.3.4" });
    const b = makeIndicator({ id: "ind-b", type: "domain", value: "evil.example" });
    const graph = buildClusterAssocGraph(
      {
        id: "clu-1",
        label: "Shared ASN 13335",
        bridge: "AS13335",
        indicatorIds: [a.id, b.id],
      },
      [a, b]
    );

    expect(graph.nodes).toHaveLength(3);
    const center = graph.nodes.find((node) => node.kind === "center");
    expect(center?.id).toBe("cluster:clu-1");
    expect(center?.value).toBe("Shared ASN 13335");
    expect(center?.relation).toBe("AS13335");

    const peers = graph.nodes.filter((node) => node.kind === "peer");
    expect(peers).toHaveLength(2);
    expect(peers.every((peer) => peer.entityId)).toBe(true);
    expect(graph.links).toHaveLength(2);
    expect(graph.links.every((link) => link.source === "cluster:clu-1")).toBe(true);
  });

  it("caps visible members for dense clusters", () => {
    const indicators = Array.from({ length: MAX_CLUSTER_ASSOC_MEMBERS + 5 }, (_, index) =>
      makeIndicator({
        id: `ind-${index}`,
        type: "ip",
        value: `10.0.0.${index}`,
      })
    );
    const graph = buildClusterAssocGraph(
      {
        id: "clu-dense",
        label: "Dense cluster",
        bridge: "same /24",
        indicatorIds: indicators.map((indicator) => indicator.id),
      },
      indicators
    );

    expect(graph.nodes.filter((node) => node.kind === "peer")).toHaveLength(
      MAX_CLUSTER_ASSOC_MEMBERS
    );
  });
});
