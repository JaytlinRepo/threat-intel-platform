import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { panoramaAdapter } from "@/lib/connectors/panorama";
import { proofpointTapAdapter } from "@/lib/connectors/proofpoint-tap";
import { zscalerZiaAdapter } from "@/lib/connectors/zscaler-zia";
import { ciscoUmbrellaAdapter } from "@/lib/connectors/cisco-umbrella";
import { sentineloneAdapter } from "@/lib/connectors/sentinelone";
import { qradarAdapter } from "@/lib/connectors/qradar";
import { elasticSecurityAdapter } from "@/lib/connectors/elastic-security";
import { splunkEsAdapter } from "@/lib/connectors/splunk-es";
import { getAdapter } from "@/lib/connectors/registry";
import {
  integrationSupportsPush,
  PUSH_CAPABLE_KINDS,
} from "@/lib/integrations/push-eligibility";
import { makeIntegration } from "./dr-push-fixtures";

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const pushCommand = {
  indicatorType: "ip" as const,
  indicatorValue: "203.0.113.55",
  action: "block" as const,
  verdictScore: 88,
};

describe("D&R push adapters — registry", () => {
  it("registers all new customer connector kinds", () => {
    for (const kind of [
      "panorama",
      "proofpoint_tap",
      "zscaler_zia",
      "cisco_umbrella",
      "sentinelone",
      "qradar",
      "elastic_security",
    ] as const) {
      expect(getAdapter(kind)).not.toBeNull();
    }
  });
});

describe("D&R push adapters — fixture fallback", () => {
  it.each([
    ["panorama", panoramaAdapter],
    ["proofpoint", proofpointTapAdapter],
    ["zscaler", zscalerZiaAdapter],
    ["umbrella", ciscoUmbrellaAdapter],
    ["sentinelone", sentineloneAdapter],
    ["qradar", qradarAdapter],
    ["elastic", elasticSecurityAdapter],
  ] as const)("accepts %s without live credentials", async (_label, adapter) => {
    const result = await adapter.push!(
      { tenantId: "t1", config: {} },
      pushCommand
    );
    expect(result.outcome).toBe("accepted");
    expect(result.vendorRecordId).toMatch(/fixture/);
  });
});

describe("splunkEsAdapter — HEC push", () => {
  it("accepts fixture when HEC creds are missing", async () => {
    const result = await splunkEsAdapter.push!(
      { tenantId: "t1", config: { searchApiUrl: "https://splunk.example" } },
      pushCommand
    );
    expect(result.outcome).toBe("accepted");
    expect(result.vendorRecordId).toMatch(/^splunk:fixture:/);
  });

  it("POSTs to HEC when token and URL are configured", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValueOnce(new Response("", { status: 200 }));

    const result = await splunkEsAdapter.push!(
      {
        tenantId: "t1",
        config: {
          hecUrl: "https://splunk.example:8088/services/collector/event",
          hecToken: "hec-token",
        },
      },
      pushCommand
    );

    expect(result.outcome).toBe("accepted");
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://splunk.example:8088/services/collector/event");
    expect(init?.headers).toMatchObject({
      Authorization: "Splunk hec-token",
    });
  });
});

describe("push eligibility", () => {
  it("includes splunk and new D&R kinds", () => {
    expect(PUSH_CAPABLE_KINDS).toContain("splunk_es");
    expect(PUSH_CAPABLE_KINDS).toContain("panorama");
    expect(integrationSupportsPush(makeIntegration({ kind: "panorama" }))).toBe(true);
    expect(integrationSupportsPush(makeIntegration({ kind: "microsoft_sentinel" }))).toBe(
      false
    );
  });
});

describe("panoramaAdapter — live push", () => {
  it("POSTs indicator payload when credentials are present", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValueOnce(new Response("", { status: 200 }));

    const result = await panoramaAdapter.push!(
      {
        tenantId: "t1",
        config: {
          apiUrl: "https://panorama.example",
          apiKey: "key",
          edlName: "threatgrid-edl",
        },
      },
      pushCommand
    );

    expect(result.outcome).toBe("accepted");
    expect(fetchMock).toHaveBeenCalledOnce();
    const body = JSON.parse(fetchMock.mock.calls[0]![1]!.body as string);
    expect(body.indicator_value).toBe(pushCommand.indicatorValue);
  });
});
