import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ensureKevCatalogFresh,
  refreshKevCatalog,
  resetKevCatalogFreshness,
} from "@/lib/platform-feeds/sync";
import {
  getCveSnapshot,
  isOnKevCatalog,
  resetPlatformFeedRegistry,
} from "@/lib/platform-feeds/registry";

// A CVE that isn't in the seed catalog — proves the LIVE fetch populated it.
const LIVE_CVE = "CVE-2099-0001";

function kevFeedResponse() {
  return new Response(
    JSON.stringify({
      vulnerabilities: [
        {
          cveID: LIVE_CVE,
          vendorProject: "Acme",
          product: "Widget",
          vulnerabilityName: "Acme Widget RCE",
          dateAdded: "2026-07-01",
          shortDescription: "Remote code execution in Acme Widget.",
          requiredAction: "Patch to 2.0.",
          dueDate: "2026-07-21",
          knownRansomwareCampaignUse: "Known",
        },
      ],
    }),
    { status: 200, headers: { "content-type": "application/json" } }
  );
}

describe("KEV catalog freshness (lookup path)", () => {
  beforeEach(() => {
    resetPlatformFeedRegistry();
    resetKevCatalogFreshness();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("refreshKevCatalog fetches the live catalog into the registry", async () => {
    expect(isOnKevCatalog(LIVE_CVE)).toBe(false); // not seeded
    const fetchMock = vi.fn().mockResolvedValue(kevFeedResponse());
    vi.stubGlobal("fetch", fetchMock);

    const ok = await refreshKevCatalog();

    expect(ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(isOnKevCatalog(LIVE_CVE)).toBe(true);
    expect(getCveSnapshot(LIVE_CVE)?.kev?.vulnerabilityName).toBe("Acme Widget RCE");
  });

  it("ensureKevCatalogFresh dedups within the TTL (one fetch)", async () => {
    const fetchMock = vi.fn().mockResolvedValue(kevFeedResponse());
    vi.stubGlobal("fetch", fetchMock);

    await ensureKevCatalogFresh();
    await ensureKevCatalogFresh(); // fresh now — no second fetch

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(isOnKevCatalog(LIVE_CVE)).toBe(true);
  });

  it("backs off after a failed fetch instead of hammering CISA", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error("network down"));
    vi.stubGlobal("fetch", fetchMock);

    expect(await ensureKevCatalogFresh()).toBe(false);
    expect(await ensureKevCatalogFresh()).toBe(false); // within backoff — no retry

    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
