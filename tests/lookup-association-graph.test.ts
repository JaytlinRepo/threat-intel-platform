import { describe, expect, it } from "vitest";
import {
  assocNodeColor,
  assocNodeId,
  buildLookupAssociationGraph,
  mergePeersIntoGraph,
  prettyRelationSource,
} from "@/lib/ide/lookup-association-graph";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { RelatedIndicator } from "@/lib/enrichment/related-indicators";

function enrichmentWithPeers(): EnrichmentResult {
  return {
    indicatorType: "ip",
    indicatorValue: "61.62.156.169",
    durationMs: 10,
    filledClaimTypes: ["passive_dns"],
    claims: [],
    sources: [
      {
        kind: "virustotal",
        displayName: "VirusTotal",
        vendor: "VirusTotal",
        status: "success",
        claims: [
          {
            externalId: "vt:pdns:1",
            indicatorType: "ip",
            indicatorValue: "61.62.156.169",
            claimType: "passive_dns",
            claimSummary: "resolution",
            sourceConfidence: 0.7,
            observedAt: "2026-03-01T12:00:00.000Z",
            assertedAt: "2026-03-01T12:00:00.000Z",
            signal: "neutral",
            hints: {
              associatedIndicators: [
                { type: "domain", value: "cdn.example.net" },
                { type: "domain", value: "cdn.example.net" }, // duplicate
              ],
            },
          },
        ],
      },
    ],
  };
}

describe("buildLookupAssociationGraph", () => {
  it("puts the indicator at the center and peers around it", () => {
    const graph = buildLookupAssociationGraph({
      value: "61.62.156.169",
      indicatorType: "ip",
      severity: "low",
      enrichment: enrichmentWithPeers(),
    });

    const center = graph.nodes.find((n) => n.kind === "center");
    expect(center?.value).toBe("61.62.156.169");
    expect(center?.severity).toBe("low");

    const peers = graph.nodes.filter((n) => n.kind === "peer");
    expect(peers).toHaveLength(1); // duplicate collapsed
    expect(peers[0]!.value).toBe("cdn.example.net");

    expect(graph.links).toHaveLength(1);
    expect(graph.links[0]!.source).toBe(assocNodeId("ip", "61.62.156.169"));
    expect(graph.links[0]!.target).toBe(assocNodeId("domain", "cdn.example.net"));
  });

  it("returns a lone center node when there is no enrichment", () => {
    const graph = buildLookupAssociationGraph({
      value: "8.8.8.8",
      indicatorType: "ip",
      severity: null,
      enrichment: null,
    });
    expect(graph.nodes).toHaveLength(1);
    expect(graph.links).toHaveLength(0);
  });

  it("never self-links when a peer equals the center value", () => {
    const e = enrichmentWithPeers();
    e.sources[0]!.claims[0]!.hints!.associatedIndicators = [
      { type: "ip", value: "61.62.156.169" },
    ];
    const graph = buildLookupAssociationGraph({
      value: "61.62.156.169",
      indicatorType: "ip",
      enrichment: e,
    });
    expect(graph.nodes).toHaveLength(1);
    expect(graph.links).toHaveLength(0);
  });
});

describe("graph helpers", () => {
  it("prettifies relation sources", () => {
    expect(prettyRelationSource("virustotal_passive_dns")).toBe("passive DNS");
    expect(prettyRelationSource("otx_related")).toBe("otx related");
  });

  it("colors the center by severity and peers by type", () => {
    expect(assocNodeColor({ id: "a", value: "x", type: "ip", kind: "center", severity: "critical" })).toBe(
      "#ef4444"
    );
    expect(assocNodeColor({ id: "b", value: "y", type: "domain", kind: "peer" })).toBe("#8b5cf6");
  });
});

describe("mergePeersIntoGraph", () => {
  const base = buildLookupAssociationGraph({
    value: "61.62.156.169",
    indicatorType: "ip",
    severity: "low",
    enrichment: null,
  });
  const peers: RelatedIndicator[] = [
    { type: "domain", value: "a.example", source: "virustotal_passive_dns" },
    { type: "domain", value: "b.example", source: "virustotal_passive_dns" },
  ];

  it("attaches new peers to the expanded node", () => {
    const grown = mergePeersIntoGraph(base, { value: "61.62.156.169", type: "ip" }, peers);
    expect(grown.nodes).toHaveLength(3); // center + 2 new
    expect(grown.links).toHaveLength(2);
    // original graph untouched (new object returned)
    expect(base.nodes).toHaveLength(1);
  });

  it("does not duplicate a node or edge already present", () => {
    const once = mergePeersIntoGraph(base, { value: "61.62.156.169", type: "ip" }, peers);
    const twice = mergePeersIntoGraph(once, { value: "61.62.156.169", type: "ip" }, peers);
    expect(twice.nodes).toHaveLength(3);
    expect(twice.links).toHaveLength(2);
  });
});
