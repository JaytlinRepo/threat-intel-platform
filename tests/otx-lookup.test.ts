import { describe, expect, it, vi } from "vitest";
import { alienvaultOtxAdapter } from "@/lib/connectors/alienvault-otx";

describe("alienvaultOtxAdapter lookup", () => {
  it("queries indicator general endpoint for enrichment", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          reputation: 2,
          pulse_info: {
            count: 3,
            pulses: [
              { name: "Phishing infra", tags: ["phishing"] },
              { name: "C2 nodes", tags: ["c2"] },
            ],
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );

    const result = await alienvaultOtxAdapter.pull({
      tenantId: "tenant_test",
      config: {
        apiKey: "otx_test",
        enrichmentMode: "lookup",
        lookupType: "domain",
        lookupValue: "evil.example",
      },
      fetch: fetchMock,
    });

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/indicators/domain/evil.example/general"),
      expect.any(Object)
    );
    expect(result.claims[0]?.claimSummary).toContain("3 community pulses");
  });
});
