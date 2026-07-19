import { describe, expect, it, vi } from "vitest";
import { rdapAdapter } from "@/lib/connectors/rdap";
import type { AdapterContext } from "@/lib/connectors/types";

const DAY = 86_400_000;

function ctx(
  config: Record<string, unknown>,
  fetchImpl: typeof fetch
): AdapterContext {
  return { tenantId: "t1", config, fetch: fetchImpl };
}

function rdapResponse(body: unknown, status = 200): typeof fetch {
  return vi.fn(async () =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/rdap+json" } })
  ) as unknown as typeof fetch;
}

function registeredDaysAgo(days: number): string {
  return new Date(Date.now() - days * DAY).toISOString();
}

describe("rdapAdapter", () => {
  it("flags a newly-registered domain as a supporting signal", async () => {
    const fetchImpl = rdapResponse({
      ldhName: "evil-new.example",
      events: [{ eventAction: "registration", eventDate: registeredDaysAgo(3) }],
    });
    const result = await rdapAdapter.pull(
      ctx({ lookupType: "domain", lookupValue: "evil-new.example" }, fetchImpl)
    );

    expect(result.claims).toHaveLength(1);
    const claim = result.claims[0]!;
    expect(claim.claimType).toBe("whois_record");
    expect(claim.signal).toBe("supporting");
    expect(claim.sourceConfidence).toBeGreaterThan(0.5);
    expect(claim.claimSummary).toMatch(/3 days old/);
    expect(claim.hints?.tags).toContain("newly-registered");
  });

  it("treats an aged domain as neutral, low-confidence context", async () => {
    const fetchImpl = rdapResponse({
      events: [{ eventAction: "registration", eventDate: registeredDaysAgo(4000) }],
    });
    const result = await rdapAdapter.pull(
      ctx({ lookupType: "domain", lookupValue: "old.example" }, fetchImpl)
    );

    expect(result.claims).toHaveLength(1);
    expect(result.claims[0]!.signal).toBe("neutral");
    expect(result.claims[0]!.sourceConfidence).toBeLessThan(0.2);
    expect(result.claims[0]!.hints?.tags).toBeUndefined();
  });

  it("returns no claims for non-domain indicators", async () => {
    const fetchImpl = rdapResponse({});
    const result = await rdapAdapter.pull(
      ctx({ lookupType: "ip", lookupValue: "1.2.3.4" }, fetchImpl)
    );
    expect(result.claims).toHaveLength(0);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("returns no claims on a 404 (unsupported TLD / unregistered)", async () => {
    const fetchImpl = rdapResponse({ errorCode: 404 }, 404);
    const result = await rdapAdapter.pull(
      ctx({ lookupType: "domain", lookupValue: "nope.invalidtld" }, fetchImpl)
    );
    expect(result.claims).toHaveLength(0);
  });

  it("returns no claims when there is no registration event", async () => {
    const fetchImpl = rdapResponse({ events: [{ eventAction: "last changed", eventDate: registeredDaysAgo(10) }] });
    const result = await rdapAdapter.pull(
      ctx({ lookupType: "domain", lookupValue: "norec.example" }, fetchImpl)
    );
    expect(result.claims).toHaveLength(0);
  });
});
