import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { virustotalAdapter } from "@/lib/connectors/virustotal";
import { recordedFutureAdapter } from "@/lib/connectors/recorded-future";
import { getAdapter } from "@/lib/connectors/registry";

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("virustotalAdapter", () => {
  it("returns fixture claims without an API key", async () => {
    const res = await virustotalAdapter.pull({ tenantId: "t1", config: {} });
    expect(res.claims.length).toBeGreaterThan(0);
    expect(res.claims[0].externalId).toMatch(/^virustotal:fixture:/);
  });

  it("maps analysis stats to confidence", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            id: "1.2.3.4",
            type: "ip_address",
            attributes: {
              last_analysis_date: 1715774400,
              last_analysis_stats: { malicious: 10, suspicious: 2, harmless: 1, undetected: 3 },
              tags: ["c2"],
            },
          },
        }),
        { status: 200 }
      )
    );

    const res = await virustotalAdapter.pull({
      tenantId: "t1",
      config: { apiKey: "k", watchlist: ["1.2.3.4"] },
    });

    expect(res.claims).toHaveLength(1);
    expect(res.claims[0].indicatorValue).toBe("1.2.3.4");
    expect(res.claims[0].signal).toBe("supporting");
    expect(res.claims[0].hints?.tags).toContain("c2");
  });

  it("pulls from tenant inventory when watchlist is empty", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            id: "185.220.101.42",
            type: "ip_address",
            attributes: {
              last_analysis_date: 1715774400,
              last_analysis_stats: { malicious: 2, suspicious: 0, harmless: 10, undetected: 5 },
            },
          },
        }),
        { status: 200 }
      )
    );

    const res = await virustotalAdapter.pull({
      tenantId: "t1",
      config: { apiKey: "k" },
      inventoryIndicators: [{ type: "ip", value: "185.220.101.42" }],
    });

    expect(res.claims).toHaveLength(1);
    expect(res.claims[0].indicatorValue).toBe("185.220.101.42");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("recordedFutureAdapter", () => {
  it("returns fixture claims without a token", async () => {
    const res = await recordedFutureAdapter.pull({ tenantId: "t1", config: {} });
    expect(res.claims.length).toBeGreaterThan(0);
    expect(res.claims[0].externalId).toMatch(/^recordedfuture:fixture:/);
  });

  it("maps risk scores from the risk list", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            results: [
              {
                entity: { id: "e1", name: "203.0.113.5", type: "IpAddress" },
                risk: { score: 90, criticality: 5, criticalityLabel: "Very Critical" },
                timestamps: { lastSeen: "2026-05-15T12:00:00.000Z" },
                evidenceDetails: [{ summary: "C2 node" }],
              },
            ],
          },
        }),
        { status: 200 }
      )
    );

    const res = await recordedFutureAdapter.pull({
      tenantId: "t1",
      config: { apiToken: "token" },
    });

    expect(res.claims).toHaveLength(1);
    expect(res.claims[0].indicatorValue).toBe("203.0.113.5");
    expect(res.claims[0].sourceConfidence).toBeCloseTo(0.9, 1);
    expect(res.claims[0].signal).toBe("supporting");
  });
});

describe("registry includes new adapters", () => {
  it("resolves VirusTotal and Recorded Future", () => {
    expect(getAdapter("virustotal")).toBe(virustotalAdapter);
    expect(getAdapter("recorded_future")).toBe(recordedFutureAdapter);
  });
});
