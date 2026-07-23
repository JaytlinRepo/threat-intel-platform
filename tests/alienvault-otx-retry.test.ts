import { afterEach, describe, expect, it, vi } from "vitest";
import { alienvaultOtxAdapter } from "@/lib/connectors/alienvault-otx";

vi.mock("@/lib/enrichment/cache", () => ({
  withVendorEnrichmentCache: vi.fn(
    async (input: { fetch: () => Promise<{ claims: unknown[] }> }) => {
      const result = await input.fetch();
      return { ...result, fromCache: false };
    }
  ),
  readVendorEnrichmentCacheStale: vi.fn(async () => null),
}));

describe("alienvaultOtxAdapter — lookup retry", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("retries once when the first /general attempt aborts", async () => {
    const okBody = {
      reputation: 0,
      pulse_info: {
        count: 1,
        pulses: [
          {
            name: "C2 infra",
            tags: ["c2"],
            malware_families: [{ display_name: "Emotet" }],
            attack_ids: [{ id: "T1071" }],
            adversary: "APT",
          },
        ],
      },
      false_positive: [],
      validation: [],
    };
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(Object.assign(new Error("aborted"), { name: "AbortError" }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify(okBody), {
          status: 200,
          headers: { "content-type": "application/json" },
        })
      );
    vi.stubGlobal("fetch", fetchMock);

    const result = await alienvaultOtxAdapter.pull({
      tenantId: "t1",
      config: {
        apiKey: "k",
        enrichmentMode: "lookup",
        lookupType: "ip",
        lookupValue: "45.148.10.143",
      },
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.claims).toHaveLength(1);
    expect(result.claims[0]?.claimSummary).toContain("Emotet");
  });
});
