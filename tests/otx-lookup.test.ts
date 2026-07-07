import { describe, expect, it, vi } from "vitest";
import { alienvaultOtxAdapter } from "@/lib/connectors/alienvault-otx";
import { REF } from "@/lib/reference-iocs";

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

  it("parses structured malware families and ATT&CK ids from pulse metadata", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          pulse_info: {
            count: 1,
            pulses: [
              {
                name: "APT36 campaign",
                malware_families: [{ id: "Crimson RAT", display_name: "Crimson RAT" }],
                attack_ids: [{ id: "T1566", display_name: "T1566 - Phishing" }],
              },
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
        lookupType: "hash_sha256",
        lookupValue: REF.eicarSha256,
      },
      fetch: fetchMock,
    });

    expect(result.claims[0]?.claimSummary).toContain("Crimson RAT");
    expect(result.claims[0]?.claimSummary).toContain("T1566");
    expect(result.claims[0]?.hints?.mitreTechniques).toContain("T1566");
  });

  it("uses file slug for hash enrichment API paths", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          pulse_info: { count: 2, pulses: [{ name: "IOC Blocking", tags: ["malware"] }] },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );

    await alienvaultOtxAdapter.pull({
      tenantId: "tenant_test",
      config: {
        apiKey: "otx_test",
        enrichmentMode: "lookup",
        lookupType: "hash_sha256",
        lookupValue: REF.eicarSha256,
      },
      fetch: fetchMock,
    });

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining(`/indicators/file/${REF.eicarSha256}/general`),
      expect.any(Object)
    );
  });
});
