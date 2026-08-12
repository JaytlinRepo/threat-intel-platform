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
    // Route by endpoint: /general aborts once then succeeds; the /malware
    // associated-files backfill (fired in parallel for non-hash lookups) returns
    // empty. Keyed on URL rather than call order so the parallel /malware fetch
    // can't consume the abort meant for /general.
    const generalCalls: string[] = [];
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/general")) {
        generalCalls.push(url);
        if (generalCalls.length === 1) {
          return Promise.reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
        }
        return Promise.resolve(
          new Response(JSON.stringify(okBody), {
            status: 200,
            headers: { "content-type": "application/json" },
          })
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ data: [] }), {
          status: 200,
          headers: { "content-type": "application/json" },
        })
      );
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

    // /general was retried exactly once after the abort.
    expect(generalCalls).toHaveLength(2);
    expect(result.claims).toHaveLength(1);
    expect(result.claims[0]?.claimSummary).toContain("Emotet");
  });
});
