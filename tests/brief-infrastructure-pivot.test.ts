// Infrastructure pivot for the Lookup assessment — walks a thin VT-only domain
// out to its resolving IPs so the brief can pull the real story together.
// Modeled on the real bluezno.cyou → 46.151.182.157 (RapidStealer C2) case.

import { describe, expect, it, vi } from "vitest";
import {
  buildInfrastructurePivot,
  infrastructurePivotBullets,
  shouldPivotForThinSubject,
} from "@/lib/ide/brief-infrastructure-pivot";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { NormalizedClaim } from "@/lib/connectors/types";

function claim(partial: Partial<NormalizedClaim>): NormalizedClaim {
  return {
    externalId: "x",
    indicatorType: "ip",
    indicatorValue: "0.0.0.0",
    claimType: "reputation_assertion",
    claimSummary: "",
    sourceConfidence: 0.9,
    observedAt: "2026-07-20T00:00:00.000Z",
    assertedAt: "2026-07-20T00:00:00.000Z",
    signal: "supporting",
    ...partial,
  };
}

/** Thin subject: VirusTotal-only malicious signal + a passive-DNS IP peer. */
function thinDomainEnrichment(): EnrichmentResult {
  return {
    indicatorType: "domain",
    indicatorValue: "bluezno.cyou",
    durationMs: 10,
    filledClaimTypes: ["reputation_assertion", "passive_dns"],
    claims: [],
    sources: [
      {
        kind: "virustotal",
        displayName: "VirusTotal",
        vendor: "Google",
        status: "success",
        claims: [
          claim({
            indicatorValue: "bluezno.cyou",
            claimType: "reputation_assertion",
            claimSummary: "VirusTotal: 12 malicious · 2 suspicious · 44 harmless (91 engines)",
            signal: "supporting",
          }),
          claim({
            indicatorValue: "bluezno.cyou",
            claimType: "passive_dns",
            claimSummary: "VirusTotal resolution: bluezno.cyou ↔ 46.151.182.157",
            signal: "neutral",
            hints: {
              associatedIndicators: [{ type: "ip", value: "46.151.182.157", relation: "resolves to" }],
            },
          }),
        ],
      },
      {
        kind: "alienvault_otx",
        displayName: "AlienVault OTX",
        vendor: "AlienVault",
        status: "empty",
        claims: [],
      },
    ],
  };
}

/** The resolving IP: ThreatFox-confirmed RapidStealer C2 + sibling .cyou domains. */
function peerIpEnrichment(): EnrichmentResult {
  const abuseClaims = [
    claim({
      indicatorValue: "46.151.182.157",
      claimType: "malware_association",
      claimSummary: "ThreatFox: botnet_cc · RapidStealer (confidence 100%)",
      signal: "supporting",
    }),
    claim({
      indicatorValue: "46.151.182.157",
      claimType: "malware_association",
      claimSummary: "ThreatFox: payload_delivery · RapidStealer (confidence 100%)",
      signal: "supporting",
    }),
  ];
  const vtClaims = [
    claim({
      indicatorValue: "46.151.182.157",
      claimType: "reputation_assertion",
      claimSummary: "VirusTotal: 18 malicious · 4 suspicious · 41 harmless (91 engines)",
      signal: "supporting",
    }),
    claim({
      indicatorValue: "46.151.182.157",
      claimType: "network_telemetry",
      claimSummary:
        "AbuseIPDB network: LU · Data Center/Web Hosting/Transit · AS205759 Ghosty Networks LLC",
      signal: "neutral",
    }),
    ...["criolqs.cyou", "chrysqn.cyou", "ripezvo.cyou", "variuqi.cyou", "arcanif.cyou"].map(
      (d, i) =>
        claim({
          externalId: `pdns:${i}`,
          indicatorValue: "46.151.182.157",
          claimType: "passive_dns",
          claimSummary: `VirusTotal resolution: ${d} ↔ 46.151.182.157`,
          signal: "neutral",
          hints: { associatedIndicators: [{ type: "domain", value: d }] },
        })
    ),
  ];
  return {
    indicatorType: "ip",
    indicatorValue: "46.151.182.157",
    durationMs: 10,
    filledClaimTypes: ["malware_association", "reputation_assertion", "passive_dns"],
    claims: [...abuseClaims, ...vtClaims],
    sources: [
      {
        kind: "abuse_ch",
        displayName: "Abuse.ch",
        vendor: "Abuse.ch",
        status: "success",
        claims: abuseClaims,
      },
      {
        kind: "virustotal",
        displayName: "VirusTotal",
        vendor: "Google",
        status: "success",
        claims: vtClaims,
      },
    ],
  };
}

describe("shouldPivotForThinSubject", () => {
  it("fires for a VT-only subject with a resolving IP", () => {
    expect(shouldPivotForThinSubject(thinDomainEnrichment())).toBe(true);
  });

  it("does not fire when another verdict-bearing source also supports", () => {
    const e = thinDomainEnrichment();
    e.sources[1] = {
      kind: "openphish",
      displayName: "OpenPhish",
      vendor: "OpenPhish",
      status: "success",
      claims: [
        claim({
          indicatorValue: "bluezno.cyou",
          claimType: "reputation_assertion",
          claimSummary: "OpenPhish: listed",
          signal: "supporting",
        }),
      ],
    };
    expect(shouldPivotForThinSubject(e)).toBe(false);
  });

  it("does not fire when the subject already carries curated attribution", () => {
    const e = thinDomainEnrichment();
    e.sources[0].claims.push(
      claim({
        indicatorValue: "bluezno.cyou",
        claimType: "malware_association",
        claimSummary: "ThreatFox: RapidStealer",
        signal: "supporting",
      })
    );
    expect(shouldPivotForThinSubject(e)).toBe(false);
  });

  it("does not fire with no resolving IP to pivot to", () => {
    const e = thinDomainEnrichment();
    e.sources[0].claims = e.sources[0].claims.filter((c) => c.claimType !== "passive_dns");
    expect(shouldPivotForThinSubject(e)).toBe(false);
  });
});

describe("buildInfrastructurePivot", () => {
  it("distills curated attribution, hosting, and the sibling cluster from the peer IP", async () => {
    const enrichPeer = vi.fn().mockResolvedValue(peerIpEnrichment());
    const pivot = await buildInfrastructurePivot(thinDomainEnrichment(), { enrichPeer });

    expect(enrichPeer).toHaveBeenCalledWith("ip", "46.151.182.157");
    expect(pivot).not.toBeNull();

    const peer = pivot!.peers[0];
    expect(peer.value).toBe("46.151.182.157");
    expect(peer.curatedAttribution.join(" ")).toContain("RapidStealer");
    // Deduped by summary — botnet_cc + payload_delivery are two distinct lines.
    expect(peer.curatedAttribution).toHaveLength(2);
    expect(peer.hosting).toContain("AS205759");
    expect(peer.siblingDomains).toContain("ripezvo.cyou");

    expect(pivot!.siblingCluster?.tld).toBe("cyou");
    expect(pivot!.siblingCluster?.patternNote).toMatch(/look-alike|disposable/);
  });

  it("drops a clean resolving IP (no supporting signal) as noise", async () => {
    const clean: EnrichmentResult = {
      indicatorType: "ip",
      indicatorValue: "46.151.182.157",
      durationMs: 5,
      filledClaimTypes: [],
      claims: [],
      sources: [
        {
          kind: "virustotal",
          displayName: "VirusTotal",
          vendor: "Google",
          status: "success",
          claims: [
            claim({
              indicatorValue: "46.151.182.157",
              claimType: "network_telemetry",
              claimSummary: "VirusTotal network: AS205759",
              signal: "neutral",
            }),
          ],
        },
      ],
    };
    const pivot = await buildInfrastructurePivot(thinDomainEnrichment(), {
      enrichPeer: vi.fn().mockResolvedValue(clean),
    });
    expect(pivot).toBeNull();
  });

  it("renders analyst-voice deterministic bullets", async () => {
    const pivot = await buildInfrastructurePivot(thinDomainEnrichment(), {
      enrichPeer: vi.fn().mockResolvedValue(peerIpEnrichment()),
    });
    const bullets = infrastructurePivotBullets(pivot!);
    expect(bullets.some((b) => b.includes("46.151.182.157") && b.includes("RapidStealer"))).toBe(true);
    expect(bullets.some((b) => /look-alike|disposable/.test(b))).toBe(true);
  });
});
