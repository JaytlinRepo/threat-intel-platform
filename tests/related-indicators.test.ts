// Shared related-indicator extraction — the pivot data behind the lookup UI
// section and the agent's associated-IOC tool.

import { describe, expect, it } from "vitest";
import {
  collectRelatedIndicators,
  virustotalRelationsUrl,
} from "@/lib/enrichment/related-indicators";
import type { EnrichmentResult } from "@/lib/enrichment/types";

function enrichment(): EnrichmentResult {
  return {
    indicatorType: "ip",
    indicatorValue: "185.220.101.42",
    durationMs: 1200,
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
            indicatorValue: "185.220.101.42",
            claimType: "passive_dns",
            claimSummary: "VirusTotal resolution: 185.220.101.42 ↔ relay.tor.example",
            sourceConfidence: 0.7,
            observedAt: "2026-03-01T12:00:00.000Z",
            assertedAt: "2026-03-01T12:00:00.000Z",
            signal: "neutral",
            hints: {
              associatedIndicators: [
                { type: "domain", value: "relay.tor.example", relation: "resolves to" },
              ],
            },
          },
        ],
      },
    ],
  };
}

describe("collectRelatedIndicators", () => {
  it("pulls linked peers from passive-DNS claims with a relation label", () => {
    const peers = collectRelatedIndicators(enrichment());
    const peer = peers.find((p) => p.value === "relay.tor.example");
    expect(peer?.type).toBe("domain");
    expect(peer?.relation).toBeTruthy();
  });

  it("parses co-resolved peers from the claim summary", () => {
    const e = enrichment();
    // Drop the structured hint so only the "↔" summary drives extraction.
    e.sources[0].claims[0].hints = {};
    const peers = collectRelatedIndicators(e);
    expect(peers.some((p) => p.value === "relay.tor.example")).toBe(true);
  });

  it("never includes the subject indicator itself and dedupes", () => {
    const e = enrichment();
    e.sources[0].claims.push({
      externalId: "vt:pdns:2",
      indicatorType: "ip",
      indicatorValue: "185.220.101.42",
      claimType: "passive_dns",
      claimSummary: "VirusTotal resolution: 185.220.101.42 ↔ relay.tor.example",
      sourceConfidence: 0.7,
      observedAt: "2026-03-02T12:00:00.000Z",
      assertedAt: "2026-03-02T12:00:00.000Z",
      signal: "neutral",
      hints: { associatedIndicators: [{ type: "domain", value: "relay.tor.example" }] },
    });
    const peers = collectRelatedIndicators(e);
    expect(peers.filter((p) => p.value === "relay.tor.example")).toHaveLength(1);
    expect(peers.every((p) => p.value !== "185.220.101.42")).toBe(true);
  });

  it("surfaces OTX associated-file hashes from document_reference claims", () => {
    const hash =
      "f7a8990967451895c005989eb9d865b1527b280fee281277e6febdd360e66297";
    const e: EnrichmentResult = {
      indicatorType: "ip",
      indicatorValue: "46.151.182.31",
      durationMs: 1,
      filledClaimTypes: ["document_reference"],
      claims: [],
      sources: [
        {
          kind: "alienvault_otx",
          displayName: "AlienVault OTX",
          vendor: "AlienVault",
          status: "success",
          claims: [
            {
              externalId: "otx:associated_files:ip:46.151.182.31",
              indicatorType: "ip",
              indicatorValue: "46.151.182.31",
              claimType: "document_reference",
              claimSummary: "Associated files (1) · family labels unresolved",
              sourceConfidence: 0.4,
              observedAt: "2026-05-30T01:37:44.000Z",
              assertedAt: "2026-05-30T01:37:44.000Z",
              signal: "neutral",
              hints: {
                associatedIndicators: [
                  { type: "hash_sha256", value: hash, relation: "associated file" },
                ],
              },
            },
          ],
        },
      ],
    };
    const peers = collectRelatedIndicators(e);
    expect(peers).toEqual([
      expect.objectContaining({
        type: "hash_sha256",
        value: hash,
        source: "alienvault_otx",
        relation: "associated file",
      }),
    ]);
  });

  it("still collects associated-file peers when OTX status is empty", () => {
    const hash =
      "f7a8990967451895c005989eb9d865b1527b280fee281277e6febdd360e66297";
    const e: EnrichmentResult = {
      indicatorType: "ip",
      indicatorValue: "46.151.182.31",
      durationMs: 1,
      filledClaimTypes: ["document_reference"],
      claims: [],
      sources: [
        {
          kind: "alienvault_otx",
          displayName: "AlienVault OTX",
          vendor: "AlienVault",
          status: "empty",
          claims: [
            {
              externalId: "otx:associated_files:ip:46.151.182.31",
              indicatorType: "ip",
              indicatorValue: "46.151.182.31",
              claimType: "document_reference",
              claimSummary: "Associated file",
              sourceConfidence: 0.4,
              observedAt: "2026-05-30T01:37:44.000Z",
              assertedAt: "2026-05-30T01:37:44.000Z",
              signal: "neutral",
              hints: {
                associatedIndicators: [
                  { type: "hash_sha256", value: hash, relation: "associated file" },
                ],
              },
            },
          ],
        },
      ],
    };
    expect(collectRelatedIndicators(e)).toHaveLength(1);
  });

  it("builds vendor relation graph URLs per indicator type", () => {
    expect(virustotalRelationsUrl("ip", "1.2.3.4")).toContain("/ip-address/1.2.3.4/relations");
    expect(virustotalRelationsUrl("domain", "evil.example")).toContain("/domain/evil.example/relations");
    expect(virustotalRelationsUrl("hash_sha256", "abc")).toContain("/file/abc/relations");
  });
});
