import { describe, expect, it, vi } from "vitest";
import {
  entityRoute,
  fetchVirusTotalEnrichment,
  indicatorTypeForValue,
} from "@/lib/connectors/virustotal-enrichment";
import {
  virustotalContextFromEnrichment,
  virustotalContextFromEvidence,
} from "@/lib/enrichment/virustotal-display";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { Evidence, Indicator } from "@/lib/types";

describe("fetchVirusTotalEnrichment — full depth", () => {
  it("returns reputation, network telemetry, and passive DNS claims", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: "185.220.101.42",
              type: "ip_address",
              attributes: {
                last_analysis_date: 1715774400,
                last_modification_date: 1715774400,
                last_analysis_stats: {
                  malicious: 15,
                  suspicious: 3,
                  harmless: 45,
                  undetected: 28,
                },
                tags: ["tor", "suspicious-udp"],
                country: "DE",
                continent: "EU",
                asn: 60729,
                as_owner: "Zwiebelfreunde e.V.",
                network: "185.220.101.0/24",
                reputation: -12,
                total_votes: { harmless: 2, malicious: 8 },
              },
            },
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              {
                id: "185.220.101.42relay.tor.example",
                attributes: {
                  date: 1715700000,
                  host_name: "relay.tor.example",
                  ip_address: "185.220.101.42",
                },
              },
            ],
          }),
          { status: 200 }
        )
      );

    const bundle = await fetchVirusTotalEnrichment("185.220.101.42", {
      apiKey: "test-key",
      enrichmentDepth: "full",
      fetch: fetchMock,
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toContain("/resolutions?limit=5");
    // Second reputation_assertion is the soft community-sentiment claim —
    // 8 malicious vs 2 harmless votes clears the net-malicious bar.
    expect(bundle.claims.map((c) => c.claimType)).toEqual([
      "reputation_assertion",
      "community_reputation",
      "network_telemetry",
      "passive_dns",
    ]);
    const community = bundle.claims[1];
    expect(community.claimSummary).toContain("community sentiment");
    expect(community.signal).toBe("supporting");
    expect(community.sourceConfidence).toBeLessThan(0.5);
    expect(bundle.claims[2].claimSummary).toContain("DE");
    expect(bundle.claims[2].claimSummary).toContain("AS60729");
    expect(bundle.associatedIndicators).toEqual([
      expect.objectContaining({ type: "domain", value: "relay.tor.example" }),
    ]);
  });

  it("stays reputation-only when enrichmentDepth is omitted", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            id: "8.8.8.8",
            type: "ip_address",
            attributes: {
              last_analysis_date: 1715774400,
              last_analysis_stats: { malicious: 0, suspicious: 0, harmless: 55, undetected: 36 },
            },
          },
        }),
        { status: 200 }
      )
    );

    const bundle = await fetchVirusTotalEnrichment("8.8.8.8", {
      apiKey: "test-key",
      fetch: fetchMock,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(bundle.claims).toHaveLength(1);
    expect(bundle.claims[0].claimType).toBe("reputation_assertion");
  });

  it("never emits a benign community claim (community can flag, not vouch)", async () => {
    // example.com-like: clean engines + strongly POSITIVE community reputation.
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            id: "example.com",
            type: "domain",
            attributes: {
              last_analysis_date: 1715774400,
              last_analysis_stats: { malicious: 0, suspicious: 0, harmless: 70, undetected: 2 },
              reputation: 120,
              total_votes: { harmless: 40, malicious: 1 },
            },
          },
        }),
        { status: 200 }
      )
    );

    const bundle = await fetchVirusTotalEnrichment("example.com", {
      apiKey: "test-key",
      fetch: fetchMock,
    });

    // Only the engine reputation claim — no community claim, no contradicting vote.
    expect(bundle.claims).toHaveLength(1);
    expect(bundle.claims.every((c) => !c.claimSummary.includes("community sentiment"))).toBe(true);
  });

  it("emits a soft community claim on strongly negative reputation alone", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            id: "bad.example",
            type: "domain",
            attributes: {
              last_analysis_date: 1715774400,
              last_analysis_stats: { malicious: 1, suspicious: 0, harmless: 40, undetected: 10 },
              reputation: -60,
              total_votes: { harmless: 5, malicious: 2 },
            },
          },
        }),
        { status: 200 }
      )
    );

    const bundle = await fetchVirusTotalEnrichment("bad.example", {
      apiKey: "test-key",
      fetch: fetchMock,
    });

    const community = bundle.claims.find((c) => c.claimSummary.includes("community sentiment"));
    expect(community?.signal).toBe("supporting");
    expect(community?.claimSummary).toContain("reputation -60");
  });
});

describe("virustotalContextFromEvidence", () => {
  const indicators: Indicator[] = [
    {
      id: "ind_peer",
      type: "domain",
      value: "relay.tor.example",
      state: "published",
      createdAt: "2026-01-01T00:00:00.000Z",
      submittedBy: "u1",
      sensitivity: "TLP:GREEN",
      activityClass: "c2",
      tags: [],
      threatGroupIds: [],
      campaignIds: [],
      internalObservation: false,
      isMassScanner: false,
    },
  ];

  it("parses reputation assertion from seeded VT evidence", () => {
    const evidence: Evidence[] = [
      {
        id: "ev_vt_rep",
        subjectId: "ind_main",
        subjectKind: "indicator",
        claimType: "reputation_assertion",
        claimValue: "VT: 47/72 AV detections, family IcedID.",
        sourceId: "src_vt",
        sourceConfidence: 0.7,
        observedAt: "2026-06-01T12:00:00.000Z",
        assertedAt: "2026-06-01T12:00:00.000Z",
        isTransitive: false,
        chainOfCustody: [],
        signal: "supporting",
      },
    ];

    const ctx = virustotalContextFromEvidence(
      "ind_main",
      "9c8af3cce5d3b6bd6f8f9b1c3e7a4d2f1a8b5c9e0d4f7a2b6c9e1d3f5a7b9c1e",
      evidence,
      []
    );

    expect(ctx?.metadataSummary).toContain("47/72");
  });

  it("accumulates network telemetry onto the reputation summary", () => {
    const evidence: Evidence[] = [
      {
        id: "ev_vt_rep",
        subjectId: "ind_main",
        subjectKind: "indicator",
        claimType: "reputation_assertion",
        claimValue: "VT: 47/72 AV detections, family IcedID.",
        sourceId: "src_vt",
        sourceConfidence: 0.7,
        observedAt: "2026-06-01T12:00:00.000Z",
        assertedAt: "2026-06-01T12:00:00.000Z",
        isTransitive: false,
        chainOfCustody: [],
        signal: "supporting",
      },
      {
        id: "ev_net",
        subjectId: "ind_main",
        subjectKind: "indicator",
        claimType: "network_telemetry",
        claimValue:
          "VirusTotal network: DE (EU) · AS60729 Zwiebelfreunde e.V. · community score -12",
        sourceId: "src_vt",
        sourceConfidence: 0.7,
        observedAt: "2026-06-01T12:00:00.000Z",
        assertedAt: "2026-06-01T12:00:00.000Z",
        isTransitive: false,
        chainOfCustody: [],
        signal: "neutral",
      },
    ];

    const ctx = virustotalContextFromEvidence(
      "ind_main",
      "9c8af3cce5d3b6bd6f8f9b1c3e7a4d2f1a8b5c9e0d4f7a2b6c9e1d3f5a7b9c1e",
      evidence,
      []
    );

    expect(ctx?.metadataSummary).toContain("47/72");
    expect(ctx?.metadataSummary).toContain("DE (EU)");
  });

  it("parses network telemetry and passive DNS evidence", () => {
    const evidence: Evidence[] = [
      {
        id: "ev_net",
        subjectId: "ind_main",
        subjectKind: "indicator",
        claimType: "network_telemetry",
        claimValue:
          "VirusTotal network: DE (EU) · AS60729 Zwiebelfreunde e.V. · community score -12",
        sourceId: "src_vt",
        sourceConfidence: 0.7,
        observedAt: "2026-06-01T12:00:00.000Z",
        assertedAt: "2026-06-01T12:00:00.000Z",
        isTransitive: false,
        chainOfCustody: [],
        signal: "neutral",
      },
      {
        id: "ev_pd",
        subjectId: "ind_main",
        subjectKind: "indicator",
        claimType: "passive_dns",
        claimValue: "VirusTotal resolution: relay.tor.example ↔ 185.220.101.42",
        sourceId: "src_vt",
        sourceConfidence: 0.65,
        observedAt: "2026-06-01T11:00:00.000Z",
        assertedAt: "2026-06-01T11:00:00.000Z",
        isTransitive: false,
        chainOfCustody: [],
        signal: "neutral",
      },
    ];

    const ctx = virustotalContextFromEvidence(
      "ind_main",
      "185.220.101.42",
      evidence,
      indicators
    );

    expect(ctx?.metadataSummary).toContain("DE");
    expect(ctx?.peers).toHaveLength(1);
    expect(ctx?.peers[0]).toMatchObject({
      value: "relay.tor.example",
      inInventory: true,
      inventoryId: "ind_peer",
    });
  });
});

describe("indicatorTypeForValue", () => {
  it("maps common IOC shapes", () => {
    expect(indicatorTypeForValue("185.220.101.42")).toBe("ip");
    expect(indicatorTypeForValue("evil.example.com")).toBe("domain");
  });

  it("classifies SHA-256 before the loose IPv6 hex pattern", () => {
    const sha256 = "8cbd47119356081e70fc023d3ac78af560651e7932636adeca7bec96b09e0e95";
    expect(indicatorTypeForValue(sha256)).toBe("hash_sha256");
    expect(entityRoute(sha256)).toBe(
      `files/${sha256}`
    );
  });
});

describe("virustotalContextFromEnrichment", () => {
  it("derives live context from enrichment claims", () => {
    const enrichment: EnrichmentResult = {
      indicatorType: "ip",
      indicatorValue: "185.220.101.42",
      durationMs: 10,
      filledClaimTypes: [],
      claims: [],
      sources: [
        {
          kind: "virustotal",
          displayName: "VirusTotal",
          vendor: "Google",
          status: "success",
          claims: [
            {
              externalId: "virustotal:network:ip_address:185.220.101.42:1",
              indicatorType: "ip",
              indicatorValue: "185.220.101.42",
              claimType: "network_telemetry",
              claimSummary: "VirusTotal network: DE (EU) · AS60729 Zwiebelfreunde e.V.",
              sourceConfidence: 0.7,
              observedAt: "2026-06-01T12:00:00.000Z",
              assertedAt: "2026-06-01T12:00:00.000Z",
              signal: "neutral",
              hints: { vtMetadata: { entityType: "ip_address", country: "DE" } },
            },
            {
              externalId: "virustotal:passive_dns:relay.tor.example:185.220.101.42:1",
              indicatorType: "ip",
              indicatorValue: "185.220.101.42",
              claimType: "passive_dns",
              claimSummary: "VirusTotal resolution: relay.tor.example ↔ 185.220.101.42",
              sourceConfidence: 0.65,
              observedAt: "2026-06-01T11:00:00.000Z",
              assertedAt: "2026-06-01T11:00:00.000Z",
              signal: "neutral",
              hints: {
                associatedIndicators: [{ type: "domain", value: "relay.tor.example" }],
              },
            },
          ],
        },
      ],
    };

    const ctx = virustotalContextFromEnrichment(enrichment, []);
    expect(ctx?.metadataSummary).toContain("DE");
    expect(ctx?.peers[0].value).toBe("relay.tor.example");
  });
});
