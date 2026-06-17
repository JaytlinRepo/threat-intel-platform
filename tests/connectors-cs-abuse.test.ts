import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { abuseChAdapter } from "@/lib/connectors/abuse-ch";
import { crowdstrikeFalconAdapter } from "@/lib/connectors/crowdstrike-falcon";
import { getAdapter } from "@/lib/connectors/registry";
import { runAdapterPush } from "@/lib/connectors/runner";

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const csConfig = {
  clientId: "cs-client",
  clientSecret: "cs-secret",
};

const okCsToken = () =>
  new Response(JSON.stringify({ access_token: "cs-tok" }), { status: 200 });

describe("abuseChAdapter", () => {
  it("returns fixture claims without an API key", async () => {
    const res = await abuseChAdapter.pull({ tenantId: "t1", config: {} });
    expect(res.claims.length).toBeGreaterThan(0);
    expect(res.claims[0].externalId).toMatch(/^abusech:fixture:/);
  });

  it("maps URLhaus entries to normalized claims", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          query_status: "ok",
          urls: [
            {
              id: "12345",
              url: "https://evil.example/malware.exe",
              url_status: "online",
              host: "evil.example",
              dateadded: "2026-06-15T12:00:00.000Z",
              threat: "malware_download",
              tags: ["exe"],
            },
          ],
        }),
        { status: 200 }
      )
    );

    const res = await abuseChAdapter.pull({
      tenantId: "t1",
      config: { apiKey: "key" },
    });

    expect(res.claims).toHaveLength(1);
    expect(res.claims[0].indicatorValue).toBe("https://evil.example/malware.exe");
    expect(res.claims[0].signal).toBe("supporting");
    expect(res.claims[0].hints?.tags).toContain("urlhaus");
  });
});

describe("crowdstrikeFalconAdapter", () => {
  it("returns fixture push without credentials", async () => {
    const r = await crowdstrikeFalconAdapter.push!(
      { tenantId: "t1", config: {} },
      { indicatorType: "ip", indicatorValue: "1.2.3.4", action: "block", verdictScore: 90 }
    );
    expect(r.outcome).toBe("accepted");
    expect(r.vendorRecordId).toMatch(/^crowdstrike-fixture:/);
  });

  it("exchanges token then POSTs a custom IOC", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValueOnce(okCsToken());
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ resources: ["ioc-id-99"] }), { status: 200 })
    );

    const r = await crowdstrikeFalconAdapter.push!(
      { tenantId: "t1", config: csConfig },
      {
        indicatorType: "ip",
        indicatorValue: "203.0.113.7",
        action: "block",
        verdictScore: 92,
      }
    );

    expect(r.outcome).toBe("accepted");
    expect(r.vendorRecordId).toBe("ioc-id-99");

    const body = JSON.parse(fetchMock.mock.calls[1][1]!.body as string);
    expect(body.indicators[0].type).toBe("ipv4");
    expect(body.indicators[0].action).toBe("prevent");
    expect(body.indicators[0].severity).toBe("high");
  });

  it("maps monitor to detect", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValueOnce(okCsToken());
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ resources: ["x"] }), { status: 200 })
    );

    await crowdstrikeFalconAdapter.push!(
      { tenantId: "t1", config: csConfig },
      {
        indicatorType: "domain",
        indicatorValue: "evil.example",
        action: "monitor",
        verdictScore: 50,
      }
    );

    const body = JSON.parse(fetchMock.mock.calls[1][1]!.body as string);
    expect(body.indicators[0].action).toBe("detect");
    expect(body.indicators[0].severity).toBe("informational");
  });

  it("rejects unsupported indicator types", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValueOnce(okCsToken());
    const r = await crowdstrikeFalconAdapter.push!(
      { tenantId: "t1", config: csConfig },
      { indicatorType: "email", indicatorValue: "a@b.c", action: "block", verdictScore: 90 }
    );
    expect(r.outcome).toBe("rejected");
    expect(fetchMock.mock.calls).toHaveLength(1);
  });
});

describe("registry includes new adapters", () => {
  it("resolves CrowdStrike and Abuse.ch", () => {
    expect(getAdapter("crowdstrike_falcon")).toBe(crowdstrikeFalconAdapter);
    expect(getAdapter("abuse_ch")).toBe(abuseChAdapter);
  });
});

describe("runAdapterPush — CrowdStrike", () => {
  it("accepts via fixture when creds missing", async () => {
    const out = await runAdapterPush({
      integrationId: "int_cs",
      tenantId: "t1",
      kind: "crowdstrike_falcon",
      config: {},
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
});
