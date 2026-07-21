import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import {
  buildDefaultSplQuery,
  splunkEsAdapter,
} from "@/lib/connectors/splunk-es";
import {
  buildKql,
  microsoftSentinelAdapter,
} from "@/lib/connectors/microsoft-sentinel";
import { SIEM_INVENTORY_QUERY_LIMIT } from "@/lib/connectors/siem-query-limits";

describe("SIEM inventory query limits", () => {
  it("exports a shared inventory slice limit", () => {
    expect(SIEM_INVENTORY_QUERY_LIMIT).toBe(50);
  });

  it("buildDefaultSplQuery never emits unbounded true when inventory is empty", () => {
    const query = buildDefaultSplQuery([]);
    expect(query).not.toMatch(/\btrue\b/);
    expect(query).toContain("__siem_inventory_empty__");
  });

  it("buildDefaultSplQuery scopes values when inventory is present", () => {
    const query = buildDefaultSplQuery([{ type: "ip", value: "203.0.113.10" }]);
    expect(query).toContain('indicator="203.0.113.10"');
    expect(query).not.toContain("__siem_inventory_empty__");
  });

  it("buildKql never omits Indicator filter when inventory is empty", () => {
    const query = buildKql([]);
    expect(query).toContain("| where false");
    expect(query).not.toMatch(/\| where Indicator in/);
  });

  it("buildKql scopes Indicator in (...) when inventory is present", () => {
    const query = buildKql([{ type: "ip", value: "203.0.113.10" }]);
    expect(query).toContain('| where Indicator in ("203.0.113.10")');
    expect(query).not.toContain("| where false");
  });
});

describe("SIEM empty-inventory pull short-circuit", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("Splunk skips the search API when inventory is empty and no custom searchQuery", async () => {
    const res = await splunkEsAdapter.pull({
      tenantId: "t1",
      workspaceId: "ws_partner_beta",
      config: {
        searchApiUrl: "https://splunk.example:8089",
        searchToken: "token",
      },
      inventoryIndicators: [],
    });

    expect(globalThis.fetch).not.toHaveBeenCalled();
    expect(res.workspaceObservations).toEqual([]);
    expect(res.claims).toEqual([]);
  });

  it("Splunk still calls the API when admin sets a custom searchQuery", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response(JSON.stringify({ results: [] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    );

    const res = await splunkEsAdapter.pull({
      tenantId: "t1",
      workspaceId: "ws_partner_beta",
      config: {
        searchApiUrl: "https://splunk.example:8089",
        searchToken: "token",
        searchQuery: "search index=notable | head 1",
      },
      inventoryIndicators: [],
    });

    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    expect(res.workspaceObservations).toEqual([]);
  });

  it("Sentinel skips Log Analytics when inventory is empty (configured)", async () => {
    const res = await microsoftSentinelAdapter.pull({
      tenantId: "t1",
      workspaceId: "ws_sentinel",
      config: {
        tenantId: "aad-tenant",
        clientId: "client",
        clientSecret: "secret",
        workspaceId: "law-workspace",
      },
      inventoryIndicators: [],
    });

    expect(globalThis.fetch).not.toHaveBeenCalled();
    expect(res.workspaceObservations).toEqual([]);
    expect(res.claims).toEqual([]);
  });

  it("Sentinel fixture path is unchanged when unconfigured", async () => {
    const res = await microsoftSentinelAdapter.pull({
      tenantId: "t1",
      workspaceId: "ws_sentinel",
      config: {},
      inventoryIndicators: [],
    });

    expect(globalThis.fetch).not.toHaveBeenCalled();
    expect(res.workspaceObservations?.length).toBeGreaterThan(0);
  });
});
