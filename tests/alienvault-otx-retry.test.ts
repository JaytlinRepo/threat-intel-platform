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
    // /general aborts on the first attempt then succeeds on retry; /malware
    // (associated files, kicked in parallel) returns an empty list. The mock is
    // URL-aware because the parallel /malware call would otherwise consume the
    // abort meant for /general.
    let generalCalls = 0;
    const fetchMock = vi.fn(async (url: string | URL) => {
      const href = typeof url === "string" ? url : url.toString();
      if (href.includes("/malware")) {
        return new Response(JSON.stringify({ data: [] }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      generalCalls += 1;
      if (generalCalls === 1) {
        throw Object.assign(new Error("aborted"), { name: "AbortError" });
      }
      return new Response(JSON.stringify(okBody), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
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

    expect(generalCalls).toBe(2);
    expect(result.claims).toHaveLength(1);
    expect(result.claims[0]?.claimSummary).toContain("Emotet");
  });
});
