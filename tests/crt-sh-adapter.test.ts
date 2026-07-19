import { describe, expect, it, vi } from "vitest";
import { crtShAdapter } from "@/lib/connectors/crt-sh";
import type { AdapterContext } from "@/lib/connectors/types";
import { collectRelatedIndicators } from "@/lib/enrichment/related-indicators";
import type { EnrichmentResult } from "@/lib/enrichment/types";

function ctx(config: Record<string, unknown>, fetchImpl: typeof fetch): AdapterContext {
  return { tenantId: "t1", config, fetch: fetchImpl };
}

function crtResponse(body: unknown, status = 200): typeof fetch {
  return vi.fn(async () =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })
  ) as unknown as typeof fetch;
}

const CERTS = [
  { issuer_name: "C=US, O=Let's Encrypt, CN=R3", common_name: "claimsj.cyou", name_value: "claimsj.cyou\nwww.claimsj.cyou" },
  { issuer_name: "C=US, O=Let's Encrypt, CN=R3", common_name: "mail.claimsj.cyou", name_value: "*.claimsj.cyou\napi.claimsj.cyou" },
  { issuer_name: "C=US, O=Let's Encrypt, CN=R3", common_name: "unrelated.example.com", name_value: "unrelated.example.com" },
];

describe("crtShAdapter", () => {
  it("emits a tls_observation claim with sibling hostnames", async () => {
    const result = await crtShAdapter.pull(
      ctx({ lookupType: "domain", lookupValue: "claimsj.cyou" }, crtResponse(CERTS))
    );
    expect(result.claims).toHaveLength(1);
    const claim = result.claims[0]!;
    expect(claim.claimType).toBe("tls_observation");
    expect(claim.signal).toBe("neutral");
    expect(claim.claimSummary).toMatch(/3 certificates/);
    expect(claim.claimSummary).toMatch(/Let's Encrypt/);
    const siblings = (claim.hints?.associatedIndicators ?? []).map((a) => a.value);
    expect(siblings).toContain("www.claimsj.cyou");
    expect(siblings).toContain("api.claimsj.cyou");
    expect(siblings).not.toContain("unrelated.example.com"); // different apex
    expect(siblings).not.toContain("claimsj.cyou"); // subject excluded
  });

  it("returns no claims for non-domain indicators", async () => {
    const fetchImpl = crtResponse([]);
    const result = await crtShAdapter.pull(ctx({ lookupType: "ip", lookupValue: "1.2.3.4" }, fetchImpl));
    expect(result.claims).toHaveLength(0);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("returns no claims when crt.sh has no certs", async () => {
    const result = await crtShAdapter.pull(
      ctx({ lookupType: "domain", lookupValue: "none.example" }, crtResponse([]))
    );
    expect(result.claims).toHaveLength(0);
  });
});

describe("collectRelatedIndicators — cert siblings", () => {
  it("surfaces tls_observation associated indicators as graph peers", () => {
    const enrichment: EnrichmentResult = {
      indicatorType: "domain",
      indicatorValue: "claimsj.cyou",
      durationMs: 1,
      filledClaimTypes: ["tls_observation"],
      claims: [],
      sources: [
        {
          kind: "crt_sh",
          displayName: "crt.sh",
          vendor: "crt.sh",
          status: "success",
          claims: [
            {
              externalId: "crtsh:claimsj.cyou:certificates",
              indicatorType: "domain",
              indicatorValue: "claimsj.cyou",
              claimType: "tls_observation",
              claimSummary: "2 certificates in CT logs",
              sourceConfidence: 0.3,
              observedAt: "2026-07-19T00:00:00.000Z",
              assertedAt: "2026-07-19T00:00:00.000Z",
              signal: "neutral",
              hints: {
                associatedIndicators: [
                  { type: "domain", value: "www.claimsj.cyou", relation: "shared certificate" },
                ],
              },
            },
          ],
        },
      ],
    };
    const peers = collectRelatedIndicators(enrichment);
    expect(peers.map((p) => p.value)).toContain("www.claimsj.cyou");
    expect(peers.find((p) => p.value === "www.claimsj.cyou")?.relation).toBe("shared certificate");
  });
});
