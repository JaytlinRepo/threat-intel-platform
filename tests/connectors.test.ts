// Connector framework contracts. The runner + GreyNoise adapter + registry
// form the smallest end-to-end production-shape slice: adapter in, normalized
// claims out, structured error categorization on failure.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runAdapterPull } from "@/lib/connectors/runner";
import { getAdapter, registeredKinds } from "@/lib/connectors/registry";
import { greynoiseAdapter } from "@/lib/connectors/greynoise";
import { abuseipdbAdapter } from "@/lib/connectors/abuseipdb";
import { AdapterError } from "@/lib/connectors/types";

describe("registry", () => {
  it("returns the GreyNoise adapter by kind", () => {
    expect(getAdapter("greynoise")).toBe(greynoiseAdapter);
  });

  it("returns the AbuseIPDB adapter by kind", () => {
    expect(getAdapter("abuseipdb")).toBe(abuseipdbAdapter);
  });

  it("returns the Splunk adapter by kind", () => {
    expect(getAdapter("splunk_es")).not.toBeNull();
  });

  it("returns null for kinds without a registered adapter", () => {
    expect(getAdapter("panorama")).toBeNull();
  });

  it("lists every registered kind", () => {
    expect(registeredKinds()).toContain("greynoise");
  });
});

describe("greynoiseAdapter — descriptor", () => {
  it("declares an apiKey secret field", () => {
    const apiKeyField = greynoiseAdapter.descriptor.authFields.find(
      (f) => f.key === "apiKey"
    );
    expect(apiKeyField).toBeDefined();
    expect(apiKeyField?.kind).toBe("secret");
  });

  it("publishes a non-zero default poll interval", () => {
    expect(greynoiseAdapter.descriptor.defaultPollIntervalMinutes).toBeGreaterThan(0);
  });
});

describe("greynoiseAdapter — fixture fallback (no API key)", () => {
  it("returns deterministic fixture claims when no apiKey is configured", async () => {
    const res = await greynoiseAdapter.pull({ tenantId: "t1", config: {} });
    expect(res.claims.length).toBeGreaterThan(0);
    expect(res.claims[0].externalId).toMatch(/^greynoise:fixture:/);
    expect(res.claims[0].indicatorType).toBe("ip");
  });
});

describe("greynoiseAdapter — Community API v3 (mocked)", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("calls /v3/community/{ip} with key header", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ip: "203.0.113.7",
          noise: true,
          riot: false,
          classification: "malicious",
          name: "unknown",
          last_seen: "2026-05-15",
          message: "Success",
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );

    await greynoiseAdapter.pull({
      tenantId: "t1",
      config: { apiKey: "fake-key", watchlistIps: ["203.0.113.7"] },
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.greynoise.io/v3/community/203.0.113.7",
      expect.objectContaining({
        headers: expect.objectContaining({ key: "fake-key" }),
      })
    );
  });

  it("maps malicious internet noise to a supporting claim", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ip: "203.0.113.7",
          noise: true,
          riot: false,
          classification: "malicious",
          last_seen: "2026-05-15",
          message: "Success",
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );

    const res = await greynoiseAdapter.pull({
      tenantId: "t1",
      config: { apiKey: "fake-key", watchlistIps: ["203.0.113.7"] },
    });

    expect(res.claims).toHaveLength(1);
    expect(res.claims[0].signal).toBe("supporting");
    expect(res.claims[0].claimSummary).toContain("internet noise");
    expect(res.claims[0].hints?.tags).toContain("internet-noise");
  });

  it("maps RIOT benign services to contradicting claims", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ip: "1.1.1.1",
          noise: false,
          riot: true,
          classification: "benign",
          name: "Cloudflare",
          last_seen: "2026-05-15",
          message: "Success",
        }),
        { status: 200 }
      )
    );

    const res = await greynoiseAdapter.pull({
      tenantId: "t1",
      config: { apiKey: "fake-key", watchlistIps: ["1.1.1.1"] },
    });
    expect(res.claims[0].signal).toBe("contradicting");
    expect(res.claims[0].claimSummary).toContain("RIOT");
    expect(res.claims[0].hints?.tags).toContain("riot");
  });

  it("skips IPs with no noise or RIOT signal", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ip: "196.188.245.219",
          noise: false,
          riot: false,
          message: "IP not observed scanning the internet or contained in RIOT data set.",
        }),
        { status: 404 }
      )
    );

    const res = await greynoiseAdapter.pull({
      tenantId: "t1",
      config: { apiKey: "k", watchlistIps: ["196.188.245.219"] },
    });
    expect(res.claims).toEqual([]);
  });

  it("skips records older than lastPullAt", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ip: "203.0.113.7",
          noise: true,
          riot: false,
          classification: "malicious",
          last_seen: "2026-05-01",
          message: "Success",
        }),
        { status: 200 }
      )
    );

    const res = await greynoiseAdapter.pull({
      tenantId: "t1",
      config: { apiKey: "k", watchlistIps: ["203.0.113.7"] },
      lastPullAt: "2026-05-10T00:00:00.000Z",
    });
    expect(res.claims).toEqual([]);
  });

  it("throws AdapterError(auth) on 401", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response(JSON.stringify({ message: "Authentication Error" }), { status: 401 })
    );
    await expect(
      greynoiseAdapter.pull({
        tenantId: "t1",
        config: { apiKey: "bad-key", watchlistIps: ["203.0.113.7"] },
      })
    ).rejects.toMatchObject({ name: "AdapterError", kind: "auth" });
  });

  it("throws AdapterError(rate_limit) on 429 with retryAfterSeconds", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response("", { status: 429, headers: { "retry-after": "30" } })
    );
    await expect(
      greynoiseAdapter.pull({
        tenantId: "t1",
        config: { apiKey: "k", watchlistIps: ["203.0.113.7"] },
      })
    ).rejects.toMatchObject({
      name: "AdapterError",
      kind: "rate_limit",
      retryAfterSeconds: 30,
    });
  });
});

describe("greynoiseAdapter — Enterprise v2 fallback (mocked)", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("uses /v2/noise/context when apiTier is enterprise", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ip: "104.131.10.5",
          seen: true,
          classification: "unknown",
          last_seen: "2026-05-15T08:00:00.000Z",
          metadata: { category: "mass_scanner" },
        }),
        { status: 200 }
      )
    );

    const res = await greynoiseAdapter.pull({
      tenantId: "t1",
      config: {
        apiKey: "k",
        watchlistIps: ["104.131.10.5"],
        apiTier: "enterprise",
      },
    });

    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://api.greynoise.io/v2/noise/context/104.131.10.5"
    );
    expect(res.claims[0].hints?.isMassScanner).toBe(true);
  });
});

describe("runAdapterPull", () => {
  it("returns success outcome + claims when the adapter succeeds", async () => {
    const out = await runAdapterPull({
      integrationId: "int_test",
      tenantId: "t1",
      kind: "greynoise",
      config: {}, // fixture mode
    });
    expect(out.outcome).toBe("success");
    expect(out.claims.length).toBeGreaterThan(0);
    expect(out.durationMs).toBeGreaterThanOrEqual(0);
  });

  it("returns failure when no adapter is registered for the kind", async () => {
    const out = await runAdapterPull({
      integrationId: "int_test",
      tenantId: "t1",
      kind: "splunk_es",
      config: {},
    });
    expect(out.outcome).toBe("failure");
    expect(out.errorKind).toBe("permanent");
  });

  it("categorises AdapterError(auth) thrown by the adapter", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(new Response("", { status: 401 }))
    );
    const out = await runAdapterPull({
      integrationId: "int_test",
      tenantId: "t1",
      kind: "greynoise",
      config: { apiKey: "bad", watchlistIps: ["1.2.3.4"] },
    });
    vi.unstubAllGlobals();
    expect(out.outcome).toBe("failure");
    expect(out.errorKind).toBe("auth");
  });

  it("never throws — wraps unexpected errors as transient", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValueOnce(new Error("ECONNRESET")));
    const out = await runAdapterPull({
      integrationId: "int_test",
      tenantId: "t1",
      kind: "greynoise",
      config: { apiKey: "k", watchlistIps: ["1.2.3.4"] },
    });
    vi.unstubAllGlobals();
    expect(out.outcome).toBe("failure");
    expect(out.errorKind).toBe("transient");
  });
});

describe("abuseipdbAdapter — fixture fallback (no API key)", () => {
  it("returns deterministic fixture claims when no apiKey is configured", async () => {
    const res = await abuseipdbAdapter.pull({ tenantId: "t1", config: {} });
    expect(res.claims.length).toBeGreaterThan(0);
    expect(res.claims[0].externalId).toMatch(/^abuseipdb:185\.220\.101\.42:reputation:/);
    expect(res.claims.some((c) => c.claimType === "human_analyst_assertion")).toBe(true);
    expect(res.claims[0].indicatorType).toBe("ip");
  });
});

describe("abuseipdbAdapter — check API (mocked)", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("calls /api/v2/check with Key header", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            ipAddress: "203.0.113.7",
            abuseConfidenceScore: 87,
            totalReports: 42,
            lastReportedAt: "2026-05-15T12:00:00+00:00",
            countryCode: "US",
            usageType: "Data Center/Web Hosting/Transit",
            isp: "Example ISP",
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );

    await abuseipdbAdapter.pull({
      tenantId: "t1",
      config: { apiKey: "fake-key", watchlistIps: ["203.0.113.7"] },
    });

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/api\.abuseipdb\.com\/api\/v2\/check.*verbose/),
      expect.objectContaining({
        headers: expect.objectContaining({ Key: "fake-key" }),
      })
    );
  });

  it("maps high abuse confidence to supporting claims with verbose report rows", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            ipAddress: "203.0.113.7",
            abuseConfidenceScore: 87,
            totalReports: 42,
            numDistinctUsers: 12,
            lastReportedAt: "2026-05-15T12:00:00+00:00",
            countryCode: "US",
            countryName: "United States",
            usageType: "Data Center/Web Hosting/Transit",
            isp: "Example ISP",
            domain: "bad.example.net",
            isTor: false,
            reports: [
              {
                reportedAt: "2026-05-15T12:00:00+00:00",
                comment: "SSH brute force",
                categories: [18, 22],
                reporterCountryCode: "DE",
              },
            ],
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );

    const res = await abuseipdbAdapter.pull({
      tenantId: "t1",
      config: { apiKey: "fake-key", watchlistIps: ["203.0.113.7"] },
    });

    expect(res.claims.length).toBeGreaterThanOrEqual(3);
    const reputation = res.claims.find((c) => c.claimType === "reputation_assertion");
    expect(reputation?.signal).toBe("supporting");
    expect(reputation?.claimSummary).toContain("87% abuse confidence");
    expect(reputation?.hints?.abuseipdb?.reports).toHaveLength(1);
    expect(res.claims.some((c) => c.claimType === "network_telemetry")).toBe(true);
    expect(res.claims.some((c) => c.claimType === "human_analyst_assertion")).toBe(true);
  });

  it("maps zero abuse confidence with no reports to neutral reputation", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            ipAddress: "61.110.31.24",
            abuseConfidenceScore: 0,
            totalReports: 0,
            countryCode: "KR",
            usageType: "Fixed Line ISP",
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );

    const res = await abuseipdbAdapter.pull({
      tenantId: "t1",
      config: { apiKey: "fake-key", watchlistIps: ["61.110.31.24"] },
    });

    const reputation = res.claims.find((c) => c.claimType === "reputation_assertion");
    // Absence of reports is context, not an affirmative clean verdict.
    expect(reputation?.signal).toBe("neutral");
    expect(reputation?.sourceConfidence).toBeGreaterThan(0.7);
  });
});

describe("AdapterError", () => {
  it("sets name and kind", () => {
    const e = new AdapterError("auth", "bad key");
    expect(e.name).toBe("AdapterError");
    expect(e.kind).toBe("auth");
    expect(e.message).toBe("bad key");
  });
});
