import { afterEach, describe, expect, it, vi } from "vitest";
import { openphishAdapter, __resetOpenPhishCache } from "@/lib/connectors/openphish";
import type { AdapterContext } from "@/lib/connectors/types";
import { AdapterError } from "@/lib/connectors/types";

function ctx(config: Record<string, unknown>, fetchImpl: typeof fetch): AdapterContext {
  return { tenantId: "t1", config, fetch: fetchImpl };
}

function feedResponse(lines: string[], status = 200): typeof fetch {
  return vi.fn(async () =>
    new Response(lines.join("\n"), { status, headers: { "content-type": "text/plain" } })
  ) as unknown as typeof fetch;
}

const FEED = [
  "https://secure-login.evil.example/verify",
  "http://paypal.phish.test/account",
  "# comment line",
  "",
];

afterEach(() => __resetOpenPhishCache());

describe("openphishAdapter", () => {
  it("flags a listed domain with a supporting phishing verdict", async () => {
    __resetOpenPhishCache();
    const result = await openphishAdapter.pull(
      ctx({ lookupType: "domain", lookupValue: "secure-login.evil.example" }, feedResponse(FEED))
    );
    expect(result.claims).toHaveLength(1);
    const claim = result.claims[0]!;
    expect(claim.claimType).toBe("reputation_assertion");
    expect(claim.signal).toBe("supporting");
    expect(claim.claimSummary).toMatch(/OpenPhish/i);
    expect(claim.hints?.tags).toContain("phishing");
  });

  it("flags a listed exact URL", async () => {
    __resetOpenPhishCache();
    const result = await openphishAdapter.pull(
      ctx(
        { lookupType: "url", lookupValue: "http://paypal.phish.test/account" },
        feedResponse(FEED)
      )
    );
    expect(result.claims).toHaveLength(1);
    expect(result.claims[0]!.signal).toBe("supporting");
  });

  it("matches a URL whose host is a known phishing host even if the path differs", async () => {
    __resetOpenPhishCache();
    const result = await openphishAdapter.pull(
      ctx(
        { lookupType: "url", lookupValue: "http://paypal.phish.test/some/other/path" },
        feedResponse(FEED)
      )
    );
    expect(result.claims).toHaveLength(1);
  });

  it("emits no claim (not a benign verdict) when the indicator is not on the feed", async () => {
    __resetOpenPhishCache();
    const result = await openphishAdapter.pull(
      ctx({ lookupType: "domain", lookupValue: "wikipedia.org" }, feedResponse(FEED))
    );
    expect(result.claims).toHaveLength(0);
  });

  it("returns no claims for non domain/url indicators without fetching", async () => {
    __resetOpenPhishCache();
    const fetchImpl = feedResponse(FEED);
    const result = await openphishAdapter.pull(ctx({ lookupType: "ip", lookupValue: "1.2.3.4" }, fetchImpl));
    expect(result.claims).toHaveLength(0);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("caches the feed across lookups (one fetch for two indicators)", async () => {
    __resetOpenPhishCache();
    const fetchImpl = feedResponse(FEED);
    await openphishAdapter.pull(ctx({ lookupType: "domain", lookupValue: "secure-login.evil.example" }, fetchImpl));
    await openphishAdapter.pull(ctx({ lookupType: "domain", lookupValue: "paypal.phish.test" }, fetchImpl));
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("throws a transient AdapterError when the feed is unavailable", async () => {
    __resetOpenPhishCache();
    await expect(
      openphishAdapter.pull(
        ctx({ lookupType: "domain", lookupValue: "x.example" }, feedResponse([], 503))
      )
    ).rejects.toBeInstanceOf(AdapterError);
  });
});
