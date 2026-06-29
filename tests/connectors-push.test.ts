// Push direction contracts. Proves the Adapter framework works for outbound
// (platform → D&R) calls — first concrete adapter is Microsoft Defender XDR.
// Tests cover: descriptor shape, fixture fallback, OAuth2 token exchange,
// PushAction → vendor-action mapping, indicator-type filtering, duplicate
// (409) handling, clear-by-vendor-record-id, error categorisation.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defenderAdapter } from "@/lib/connectors/defender";
import { runAdapterPush } from "@/lib/connectors/runner";

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const validConfig = {
  tenantId: "00000000-0000-0000-0000-000000000000",
  clientId: "client-id",
  clientSecret: "client-secret",
};

const okToken = (status = 200) =>
  new Response(JSON.stringify({ access_token: "tok" }), { status });

// ─── Descriptor ────────────────────────────────────────────────────────

describe("defenderAdapter — descriptor", () => {
  it("declares tenantId + clientId as text, clientSecret as secret", () => {
    const fields = defenderAdapter.descriptor.authFields;
    expect(fields.find((f) => f.key === "tenantId")?.kind).toBe("text");
    expect(fields.find((f) => f.key === "clientId")?.kind).toBe("text");
    expect(fields.find((f) => f.key === "clientSecret")?.kind).toBe("secret");
  });

  it("exposes a push method", () => {
    expect(typeof defenderAdapter.push).toBe("function");
  });
});

// ─── Fixture fallback ──────────────────────────────────────────────────

describe("defenderAdapter — fixture fallback", () => {
  it("accepts without contacting the vendor when creds missing", async () => {
    const r = await defenderAdapter.push!(
      { tenantId: "t1", config: {} },
      { indicatorType: "ip", indicatorValue: "1.2.3.4", action: "block", verdictScore: 90 }
    );
    expect(r.outcome).toBe("accepted");
    expect(r.vendorRecordId).toMatch(/^defender-fixture:/);
  });
});

// ─── OAuth + indicator POST ────────────────────────────────────────────

describe("defenderAdapter — push pipeline", () => {
  it("exchanges credentials then POSTs the indicator", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValueOnce(okToken());
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ id: "vendor-id-42" }), { status: 200 })
    );

    const r = await defenderAdapter.push!(
      { tenantId: "t1", config: validConfig },
      {
        indicatorType: "ip",
        indicatorValue: "203.0.113.7",
        action: "block",
        verdictScore: 92,
      }
    );

    expect(r.outcome).toBe("accepted");
    expect(r.vendorRecordId).toBe("vendor-id-42");

    // Second call was the indicator POST. Verify Defender body shape.
    const postCall = fetchMock.mock.calls[1];
    const body = JSON.parse(postCall[1]!.body as string);
    expect(body.indicatorType).toBe("IpAddress");
    expect(body.indicatorValue).toBe("203.0.113.7");
    expect(body.action).toBe("BlockAndRemediate");
    expect(body.severity).toBe("High");
  });

  it("maps PushAction → Defender action correctly", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    for (const [action, expected] of [
      ["monitor", "Audit"],
      ["alert", "Warn"],
    ] as const) {
      fetchMock.mockReset();
      fetchMock.mockResolvedValueOnce(okToken());
      fetchMock.mockResolvedValueOnce(
        new Response(JSON.stringify({ id: "x" }), { status: 200 })
      );
      await defenderAdapter.push!(
        { tenantId: "t1", config: validConfig },
        { indicatorType: "domain", indicatorValue: "evil.example", action, verdictScore: 80 }
      );
      const body = JSON.parse(fetchMock.mock.calls[1][1]!.body as string);
      expect(body.action).toBe(expected);
    }
  });

  it("rejects indicator types Defender doesn't support", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValueOnce(okToken());
    const r = await defenderAdapter.push!(
      { tenantId: "t1", config: validConfig },
      { indicatorType: "email", indicatorValue: "a@b.c", action: "block", verdictScore: 90 }
    );
    expect(r.outcome).toBe("rejected");
    // Only the token exchange should have fired — no indicator POST.
    expect(fetchMock.mock.calls).toHaveLength(1);
  });

  it("returns duplicate on 409", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValueOnce(okToken());
    fetchMock.mockResolvedValueOnce(new Response("", { status: 409 }));
    const r = await defenderAdapter.push!(
      { tenantId: "t1", config: validConfig },
      { indicatorType: "ip", indicatorValue: "1.2.3.4", action: "block", verdictScore: 90 }
    );
    expect(r.outcome).toBe("duplicate");
  });

  it("auth error categorised from the token endpoint", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValueOnce(new Response("", { status: 401 }));
    await expect(
      defenderAdapter.push!(
        { tenantId: "t1", config: validConfig },
        { indicatorType: "ip", indicatorValue: "1.2.3.4", action: "block", verdictScore: 80 }
      )
    ).rejects.toMatchObject({ kind: "auth" });
  });

  it("rate_limit propagates retry-after from the indicator POST", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValueOnce(okToken());
    fetchMock.mockResolvedValueOnce(
      new Response("", { status: 429, headers: { "retry-after": "90" } })
    );
    await expect(
      defenderAdapter.push!(
        { tenantId: "t1", config: validConfig },
        { indicatorType: "ip", indicatorValue: "1.2.3.4", action: "block", verdictScore: 80 }
      )
    ).rejects.toMatchObject({ kind: "rate_limit", retryAfterSeconds: 90 });
  });
});

// ─── Clear (DELETE) path ───────────────────────────────────────────────

describe("defenderAdapter — clear", () => {
  it("rejects clear without priorVendorRecordId (before any network call)", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    const r = await defenderAdapter.push!(
      { tenantId: "t1", config: validConfig },
      { indicatorType: "ip", indicatorValue: "1.2.3.4", action: "clear", verdictScore: 0 }
    );
    expect(r.outcome).toBe("rejected");
    // Validation runs before the token exchange — zero network calls.
    expect(fetchMock.mock.calls).toHaveLength(0);
  });

  it("DELETEs by vendorRecordId and accepts the result", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValueOnce(okToken());
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    const r = await defenderAdapter.push!(
      { tenantId: "t1", config: validConfig },
      {
        indicatorType: "ip",
        indicatorValue: "1.2.3.4",
        action: "clear",
        verdictScore: 0,
        priorVendorRecordId: "vendor-id-42",
      }
    );
    expect(r.outcome).toBe("accepted");
    expect(r.vendorRecordId).toBe("vendor-id-42");
    // Second call should be a DELETE.
    expect(fetchMock.mock.calls[1][1]?.method).toBe("DELETE");
  });

  it("treats 404 on clear as already-cleared (duplicate)", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValueOnce(okToken());
    fetchMock.mockResolvedValueOnce(new Response("", { status: 404 }));
    const r = await defenderAdapter.push!(
      { tenantId: "t1", config: validConfig },
      {
        indicatorType: "ip",
        indicatorValue: "1.2.3.4",
        action: "clear",
        verdictScore: 0,
        priorVendorRecordId: "vendor-id-42",
      }
    );
    expect(r.outcome).toBe("duplicate");
  });
});

// ─── runAdapterPush ────────────────────────────────────────────────────

describe("runAdapterPush", () => {
  it("returns success outcome + pushResult when the adapter accepts", async () => {
    const out = await runAdapterPush({
      integrationId: "int_test",
      tenantId: "t1",
      kind: "defender_xdr",
      config: {}, // fixture
      command: {
        indicatorType: "ip",
        indicatorValue: "1.2.3.4",
        action: "block",
        verdictScore: 88,
      },
    });
    expect(out.outcome).toBe("success");
    expect(out.pushResult?.outcome).toBe("accepted");
  });

  it("succeeds when adapter is registered for panorama", async () => {
    const out = await runAdapterPush({
      integrationId: "int_test",
      tenantId: "t1",
      kind: "panorama",
      config: {},
      command: {
        indicatorType: "ip",
        indicatorValue: "1.2.3.4",
        action: "block",
        verdictScore: 80,
      },
    });
    expect(out.outcome).toBe("success");
    expect(out.pushResult?.outcome).toBe("accepted");
  });

  it("fails permanent when no adapter is registered for the kind", async () => {
    const out = await runAdapterPush({
      integrationId: "int_test",
      tenantId: "t1",
      kind: "hatching_triage",
      config: {},
      command: {
        indicatorType: "ip",
        indicatorValue: "1.2.3.4",
        action: "block",
        verdictScore: 80,
      },
    });
    expect(out.outcome).toBe("failure");
    expect(out.errorKind).toBe("permanent");
  });

  it("fails permanent when the adapter is pull-only (no push method)", async () => {
    const out = await runAdapterPush({
      integrationId: "int_test",
      tenantId: "t1",
      kind: "greynoise",
      config: {},
      command: {
        indicatorType: "ip",
        indicatorValue: "1.2.3.4",
        action: "block",
        verdictScore: 80,
      },
    });
    expect(out.outcome).toBe("failure");
    expect(out.errorKind).toBe("permanent");
    expect(out.errorMessage).toMatch(/retry automatically/i);
  });

  it("categorises AdapterError(auth) on push", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(new Response("", { status: 401 }))
    );
    const out = await runAdapterPush({
      integrationId: "int_test",
      tenantId: "t1",
      kind: "defender_xdr",
      config: validConfig,
      command: {
        indicatorType: "ip",
        indicatorValue: "1.2.3.4",
        action: "block",
        verdictScore: 80,
      },
    });
    vi.unstubAllGlobals();
    expect(out.outcome).toBe("failure");
    expect(out.errorKind).toBe("auth");
  });

  it("never throws — wraps unexpected errors as transient", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValueOnce(new Error("ECONNRESET")));
    const out = await runAdapterPush({
      integrationId: "int_test",
      tenantId: "t1",
      kind: "defender_xdr",
      config: validConfig,
      command: {
        indicatorType: "ip",
        indicatorValue: "1.2.3.4",
        action: "block",
        verdictScore: 80,
      },
    });
    vi.unstubAllGlobals();
    expect(out.outcome).toBe("failure");
    expect(out.errorKind).toBe("transient");
  });
});
