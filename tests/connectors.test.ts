// Connector framework contracts. The runner + GreyNoise adapter + registry
// form the smallest end-to-end production-shape slice: adapter in, normalized
// claims out, structured error categorization on failure.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runAdapterPull } from "@/lib/connectors/runner";
import { getAdapter, registeredKinds } from "@/lib/connectors/registry";
import { greynoiseAdapter } from "@/lib/connectors/greynoise";
import { AdapterError } from "@/lib/connectors/types";

describe("registry", () => {
  it("returns the GreyNoise adapter by kind", () => {
    expect(getAdapter("greynoise")).toBe(greynoiseAdapter);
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

describe("greynoiseAdapter — live pull with mocked fetch", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("maps a malicious classification to a supporting claim", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ip: "203.0.113.7",
          seen: true,
          classification: "malicious",
          first_seen: "2026-05-14T08:00:00.000Z",
          last_seen: "2026-05-15T08:00:00.000Z",
          actor: "Tor",
          tags: ["tor-exit"],
          metadata: { category: "tor" },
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
    expect(res.claims[0].indicatorValue).toBe("203.0.113.7");
    expect(res.claims[0].hints?.isMassScanner).toBe(false);
  });

  it("maps a benign classification to a contradicting claim", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ip: "8.8.8.8",
          seen: true,
          classification: "benign",
          first_seen: "2026-05-10T08:00:00.000Z",
          last_seen: "2026-05-15T08:00:00.000Z",
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );

    const res = await greynoiseAdapter.pull({
      tenantId: "t1",
      config: { apiKey: "fake-key", watchlistIps: ["8.8.8.8"] },
    });
    expect(res.claims[0].signal).toBe("contradicting");
  });

  it("flags mass-scanner classification on hint.isMassScanner", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ip: "104.131.10.5",
          seen: true,
          classification: "unknown",
          last_seen: "2026-05-15T08:00:00.000Z",
          metadata: { category: "mass_scanner" },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );

    const res = await greynoiseAdapter.pull({
      tenantId: "t1",
      config: { apiKey: "k", watchlistIps: ["104.131.10.5"] },
    });
    expect(res.claims[0].hints?.isMassScanner).toBe(true);
    expect(res.claims[0].signal).toBe("neutral");
  });

  it("skips records older than lastPullAt", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ip: "203.0.113.7",
          seen: true,
          classification: "malicious",
          last_seen: "2026-05-01T00:00:00.000Z",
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
      new Response("", { status: 401 })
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

// AdapterError class smoke test — make sure instanceof + name agree.
describe("AdapterError", () => {
  it("sets name and kind", () => {
    const e = new AdapterError("auth", "bad key");
    expect(e.name).toBe("AdapterError");
    expect(e.kind).toBe("auth");
    expect(e.message).toBe("bad key");
  });
});
