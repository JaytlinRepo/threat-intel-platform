import { describe, expect, it, vi } from "vitest";
import { abuseChAdapter } from "@/lib/connectors/abuse-ch";

describe("abuseChAdapter lookup", () => {
  it("queries ThreatFox for IP indicators", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          query_status: "ok",
          data: [
            {
              id: "42",
              ioc: "203.0.113.50",
              ioc_type: "ip:port",
              threat_type: "botnet_cc",
              malware: "win.qakbot",
              malware_printable: "QakBot",
              confidence_level: 75,
              first_seen_utc: "2026-06-01T00:00:00.000Z",
              tags: ["botnet"],
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );

    const result = await abuseChAdapter.pull({
      tenantId: "tenant_test",
      config: {
        apiKey: "abuse_test",
        enrichmentMode: "lookup",
        lookupType: "ip",
        lookupValue: "203.0.113.50",
      },
      fetch: fetchMock,
    });

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(result.claims[0]?.claimSummary).toContain("ThreatFox");
    expect(result.claims[0]?.claimSummary).toContain("QakBot");
  });

  it("treats empty URLhaus body as no record", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("", { status: 200 }));

    const result = await abuseChAdapter.pull({
      tenantId: "tenant_test",
      config: {
        apiKey: "abuse_test",
        enrichmentMode: "lookup",
        lookupType: "url",
        lookupValue: "https://example.test/missing",
      },
      fetch: fetchMock,
    });

    expect(result.claims).toHaveLength(0);
  });
});
