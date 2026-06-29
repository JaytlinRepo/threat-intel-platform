import { describe, expect, it, vi, afterEach } from "vitest";
import { hasAdapterCredentials } from "@/lib/enrichment/credentials";
import { mergeAuthConfig } from "@/lib/integrations/auth-fields";
import { integrationAuthFieldsForKind } from "@/lib/integrations/auth-fields";
import { testIntegrationConnection } from "@/lib/integrations/test-connection";

describe("integrationAuthFieldsForKind", () => {
  it("returns adapter descriptor fields for Splunk", () => {
    const fields = integrationAuthFieldsForKind("splunk_es");
    expect(fields.map((f) => f.key)).toEqual([
      "searchApiUrl",
      "searchToken",
      "searchQuery",
      "hecUrl",
      "hecToken",
      "hecIndex",
    ]);
    expect(fields.find((f) => f.key === "searchQuery")?.optional).toBe(true);
    expect(fields.find((f) => f.key === "hecUrl")?.optional).toBe(true);
  });

  it("returns adapter descriptor fields for Defender", () => {
    const fields = integrationAuthFieldsForKind("defender_xdr");
    expect(fields.map((f) => f.key)).toEqual(["tenantId", "clientId", "clientSecret"]);
  });
});

describe("hasAdapterCredentials with optional fields", () => {
  it("does not require optional Splunk searchQuery", () => {
    expect(
      hasAdapterCredentials("splunk_es", {
        searchApiUrl: "https://splunk.example:8089",
        searchToken: "token",
      })
    ).toBe(true);
  });
});

describe("mergeAuthConfig", () => {
  it("merges non-empty patch values", () => {
    expect(mergeAuthConfig({ clientId: "old" }, { clientSecret: "secret" })).toEqual({
      clientId: "old",
      clientSecret: "secret",
    });
  });
});

describe("testIntegrationConnection", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("rejects incomplete Defender credentials", async () => {
    const result = await testIntegrationConnection("defender_xdr", {
      tenantId: "t",
      clientId: "c",
    });
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/Complete the required fields|Enter/i);
  });

  it("accepts valid Defender token exchange", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ access_token: "token" }),
      })
    );

    const result = await testIntegrationConnection("defender_xdr", {
      tenantId: "tenant",
      clientId: "client",
      clientSecret: "secret",
    });
    expect(result.ok).toBe(true);
    expect(result.message).toContain("Defender");
  });

  it("surfaces Defender auth failures", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({}),
      })
    );

    const result = await testIntegrationConnection("defender_xdr", {
      tenantId: "tenant",
      clientId: "client",
      clientSecret: "bad",
    });
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/rejected/i);
  });
});
