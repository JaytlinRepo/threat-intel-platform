import { describe, expect, it, vi } from "vitest";
import { mandiantAdapter } from "@/lib/connectors/mandiant";
import { recordedFutureAdapter } from "@/lib/connectors/recorded-future";
import { mispAdapter } from "@/lib/connectors/misp";

describe("mandiantAdapter lookup", () => {
  it("queries Mandiant by indicator value on enrichment", async () => {
    const fetchMock = vi.fn();
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ access_token: "token" }), { status: 200 })
    );
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          indicators: [
            {
              id: "ind_lookup",
              type: "ipv4",
              value: "203.0.113.50",
              first_seen: "2026-06-01T00:00:00Z",
              last_seen: "2026-06-02T00:00:00Z",
              mscore: 88,
              associated_actors: [{ id: "a1", name: "APT29" }],
            },
          ],
        }),
        { status: 200 }
      )
    );

    const result = await mandiantAdapter.pull({
      tenantId: "tenant_test",
      config: {
        clientId: "client",
        clientSecret: "secret",
        enrichmentMode: "lookup",
        lookupType: "ip",
        lookupValue: "203.0.113.50",
      },
      fetch: fetchMock,
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[1][0])).toContain("value=203.0.113.50");
    expect(result.claims[0]?.claimSummary).toContain("mscore 88");
  });
});

describe("recordedFutureAdapter lookup", () => {
  it("queries Recorded Future entity risk for an IP", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            entity: { id: "rf1", name: "203.0.113.50", type: "IpAddress" },
            risk: { score: 82, criticality: 4, criticalityLabel: "Critical" },
            timestamps: { lastSeen: "2026-06-02T00:00:00Z" },
          },
        }),
        { status: 200 }
      )
    );

    const result = await recordedFutureAdapter.pull({
      tenantId: "tenant_test",
      config: {
        apiToken: "rf_token",
        enrichmentMode: "lookup",
        lookupType: "ip",
        lookupValue: "203.0.113.50",
      },
      fetch: fetchMock,
    });

    expect(String(fetchMock.mock.calls[0][0])).toContain("/v2/ip/203.0.113.50");
    expect(result.claims[0]?.claimSummary).toContain("risk 82");
  });
});

describe("mispAdapter lookup", () => {
  it("searches MISP attributes by value", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          response: [
            {
              Event: {
                id: "99",
                info: "Sector share",
                date: "2026-06-01",
                publish_timestamp: "1717200000",
                Orgc: { name: "ISAC" },
                Attribute: [
                  {
                    id: "1",
                    type: "ip-src",
                    category: "Network activity",
                    value: "203.0.113.50",
                    to_ids: true,
                    timestamp: "1717200000",
                  },
                ],
              },
            },
          ],
        }),
        { status: 200 }
      )
    );

    const result = await mispAdapter.pull({
      tenantId: "tenant_test",
      config: {
        baseUrl: "https://misp.example.com",
        apiKey: "misp_key",
        enrichmentMode: "lookup",
        lookupType: "ip",
        lookupValue: "203.0.113.50",
      },
      fetch: fetchMock,
    });

    const body = JSON.parse(fetchMock.mock.calls[0][1]?.body as string) as { value?: string };
    expect(body.value).toBe("203.0.113.50");
    expect(result.claims[0]?.claimSummary).toContain("Sector share");
  });
});
