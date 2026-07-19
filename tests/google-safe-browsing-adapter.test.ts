import { describe, expect, it, vi } from "vitest";
import { googleSafeBrowsingAdapter } from "@/lib/connectors/google-safe-browsing";
import type { AdapterContext } from "@/lib/connectors/types";
import { AdapterError } from "@/lib/connectors/types";

function ctx(config: Record<string, unknown>, fetchImpl: typeof fetch): AdapterContext {
  return { tenantId: "t1", config: { apiKey: "gsb_test", ...config }, fetch: fetchImpl };
}

function gsbResponse(body: unknown, status = 200): typeof fetch {
  return vi.fn(async () =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })
  ) as unknown as typeof fetch;
}

describe("googleSafeBrowsingAdapter", () => {
  it("emits a supporting phishing verdict for a SOCIAL_ENGINEERING match", async () => {
    const result = await googleSafeBrowsingAdapter.pull(
      ctx(
        { lookupType: "url", lookupValue: "http://evil.example/login" },
        gsbResponse({ matches: [{ threatType: "SOCIAL_ENGINEERING", threat: { url: "http://evil.example/login" } }] })
      )
    );
    expect(result.claims).toHaveLength(1);
    const claim = result.claims[0]!;
    expect(claim.claimType).toBe("reputation_assertion");
    expect(claim.signal).toBe("supporting");
    expect(claim.claimSummary).toMatch(/phishing/i);
    expect(claim.sourceConfidence).toBeGreaterThanOrEqual(0.9);
    expect(claim.hints?.tags).toContain("phishing");
  });

  it("queries a root URL for a domain lookup so host-level threats match", async () => {
    const fetchImpl = gsbResponse({ matches: [{ threatType: "MALWARE" }] });
    await googleSafeBrowsingAdapter.pull(ctx({ lookupType: "domain", lookupValue: "bad.example" }, fetchImpl));
    const body = JSON.parse((fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1].body as string);
    expect(body.threatInfo.threatEntries).toEqual([{ url: "http://bad.example/" }]);
  });

  it("merges multiple threat types into one claim, taking the max confidence", async () => {
    const result = await googleSafeBrowsingAdapter.pull(
      ctx(
        { lookupType: "domain", lookupValue: "bad.example" },
        gsbResponse({ matches: [{ threatType: "UNWANTED_SOFTWARE" }, { threatType: "MALWARE" }] })
      )
    );
    const claim = result.claims[0]!;
    expect(claim.claimSummary).toMatch(/unwanted software/i);
    expect(claim.claimSummary).toMatch(/malware/i);
    expect(claim.sourceConfidence).toBe(0.95); // max(0.75, 0.95)
  });

  it("emits no claim (not a benign verdict) when Safe Browsing returns no matches", async () => {
    const result = await googleSafeBrowsingAdapter.pull(
      ctx({ lookupType: "domain", lookupValue: "wikipedia.org" }, gsbResponse({}))
    );
    expect(result.claims).toHaveLength(0);
  });

  it("returns no claims without an API key, without calling the API", async () => {
    const fetchImpl = gsbResponse({ matches: [{ threatType: "MALWARE" }] });
    const result = await googleSafeBrowsingAdapter.pull({
      tenantId: "t1",
      config: { lookupType: "url", lookupValue: "http://x.example" },
      fetch: fetchImpl,
    });
    expect(result.claims).toHaveLength(0);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("returns no claims for non domain/url indicators", async () => {
    const fetchImpl = gsbResponse({ matches: [] });
    const result = await googleSafeBrowsingAdapter.pull(ctx({ lookupType: "ip", lookupValue: "1.2.3.4" }, fetchImpl));
    expect(result.claims).toHaveLength(0);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("raises an auth AdapterError on 400/403", async () => {
    await expect(
      googleSafeBrowsingAdapter.pull(
        ctx({ lookupType: "url", lookupValue: "http://x.example" }, gsbResponse({}, 403))
      )
    ).rejects.toMatchObject({ kind: "auth" });
  });

  it("raises a rate_limit AdapterError on 429", async () => {
    await expect(
      googleSafeBrowsingAdapter.pull(
        ctx({ lookupType: "url", lookupValue: "http://x.example" }, gsbResponse({}, 429))
      )
    ).rejects.toBeInstanceOf(AdapterError);
  });
});
