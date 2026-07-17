import { describe, expect, it, vi } from "vitest";
import { shodanAdapter } from "@/lib/connectors/shodan";

describe("shodanAdapter", () => {
  it("maps host response to network telemetry claim", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          ip_str: "203.0.113.50",
          ports: [443, 22],
          vulns: ["CVE-2024-1234"],
          org: "Example ISP",
          asn: "AS64496",
          hostnames: ["scan.example"],
          last_update: "2026-06-01T12:00:00.000Z",
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );

    const result = await shodanAdapter.pull({
      tenantId: "tenant_test",
      config: { apiKey: "shodan_test", watchlistIps: ["203.0.113.50"] },
      fetch: fetchMock,
    });

    expect(result.claims).toHaveLength(1);
    expect(result.claims[0]?.claimType).toBe("network_telemetry");
    expect(result.claims[0]?.claimSummary).toContain("open ports 443, 22");
    expect(result.claims[0]?.claimSummary).toContain("CVE-2024-1234");
    // CVEs are also surfaced structurally for the NVD/KEV/EPSS reference layer.
    expect(result.claims[0]?.hints?.cveLinks).toEqual([
      { cveId: "CVE-2024-1234", relationshipType: "vendor_attributed", context: "Shodan host banner" },
    ]);
  });

  it("explains membership requirement when host lookup returns 403", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: "Requires membership or higher to access" }), {
        status: 403,
        headers: { "content-type": "application/json" },
      })
    );

    await expect(
      shodanAdapter.pull({
        tenantId: "tenant_test",
        config: { apiKey: "shodan_test", watchlistIps: ["203.0.113.50"] },
        fetch: fetchMock,
      })
    ).rejects.toThrow(/Membership API key with query credits/);
  });
});
