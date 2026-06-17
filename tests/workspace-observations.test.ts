import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  extractSplunkIoc,
  inferIndicatorTypeFromValue,
  mapSplunkDispositionOutcome,
} from "@/lib/connectors/workspace-observation-map";
import { normalizeSplunkRow, splunkEsAdapter } from "@/lib/connectors/splunk-es";
import { runAdapterPull } from "@/lib/connectors/runner";
import { getAdapter } from "@/lib/connectors/registry";
import { useStore } from "@/lib/store";
import { createDemoTenantData } from "@/lib/tenant-bootstrap";
import { REF } from "@/lib/reference-iocs";

describe("workspace observation mapping", () => {
  it("maps Splunk action strings to disposition outcomes", () => {
    expect(mapSplunkDispositionOutcome("blocked")).toBe("blocked");
    expect(mapSplunkDispositionOutcome("bypassed")).toBe("bypassed");
    expect(mapSplunkDispositionOutcome("no_match")).toBe("no_encounter");
  });

  it("extracts IOC from Splunk row columns", () => {
    const ioc = extractSplunkIoc({
      src_ip: "203.0.113.7",
      count: "5",
    });
    expect(ioc?.value).toBe("203.0.113.7");
    expect(inferIndicatorTypeFromValue("203.0.113.7")).toBe("ip");
  });

  it("normalizes a Splunk search row", () => {
    const obs = normalizeSplunkRow(
      {
        indicator: REF.apt29C2,
        indicator_type: "ip",
        count: "9",
        _time: "2026-06-15T12:00:00.000Z",
        action: "blocked",
      },
      "ws_partner_alpha"
    );
    expect(obs).toMatchObject({
      workspaceId: "ws_partner_alpha",
      indicatorValue: REF.apt29C2,
      encounterCount: 9,
      dispositionOutcome: "blocked",
      observed: true,
    });
  });
});

describe("splunkEsAdapter", () => {
  it("is registered in the adapter registry", () => {
    expect(getAdapter("splunk_es")).toBe(splunkEsAdapter);
    expect(splunkEsAdapter.descriptor.pullOutput).toBe("workspace_observations");
  });

  it("returns fixture observations when unconfigured", async () => {
    const res = await splunkEsAdapter.pull({
      tenantId: "t1",
      config: {},
      workspaceId: "ws_partner_alpha",
      inventoryIndicators: [{ type: "ip", value: REF.apt29C2 }],
    });
    expect(res.claims).toHaveLength(0);
    expect(res.workspaceObservations?.length).toBeGreaterThan(0);
    expect(res.workspaceObservations?.[0].workspaceId).toBe("ws_partner_alpha");
  });

  it("fails without workspaceId", async () => {
    const outcome = await runAdapterPull({
      integrationId: "int_splunk",
      tenantId: "t1",
      kind: "splunk_es",
      config: {},
    });
    expect(outcome.outcome).toBe("failure");
    expect(outcome.errorMessage).toMatch(/workspaceId/i);
  });
});

describe("ingestWorkspaceObservations", () => {
  beforeEach(() => {
    useStore.setState(createDemoTenantData());
    useStore.getState().setConsortiumHubEnabled(true);
    useStore.getState().seedConsortiumDemo();
  });

  it("upserts observation rows idempotently", () => {
    const before = useStore.getState().workspaceObservations.length;
    const r1 = useStore.getState().ingestWorkspaceObservations({
      integrationId: "int_splunk",
      observations: [
        {
          externalId: "splunk:ws_partner_alpha:ip:1.2.3.4:2026-06-16",
          workspaceId: "ws_partner_alpha",
          indicatorType: "ip",
          indicatorValue: "1.2.3.4",
          observed: true,
          encounterCount: 2,
          lastObservedAt: new Date().toISOString(),
          dispositionOutcome: "blocked",
        },
      ],
      outcome: "success",
      durationMs: 12,
    });
    expect(r1.observationsCreated).toBe(1);
    const r2 = useStore.getState().ingestWorkspaceObservations({
      integrationId: "int_splunk",
      observations: [
        {
          externalId: "splunk:ws_partner_alpha:ip:1.2.3.4:2026-06-16",
          workspaceId: "ws_partner_alpha",
          indicatorType: "ip",
          indicatorValue: "1.2.3.4",
          observed: true,
          encounterCount: 5,
          lastObservedAt: new Date().toISOString(),
          dispositionOutcome: "blocked",
        },
      ],
      outcome: "success",
      durationMs: 8,
    });
    expect(r2.observationsUpdated).toBe(1);
    expect(useStore.getState().workspaceObservations.length).toBe(before + 1);
    const row = useStore.getState().workspaceObservations.find(
      (o) => o.indicatorValue === "1.2.3.4" && o.workspaceId === "ws_partner_alpha"
    );
    expect(row?.encounterCount).toBe(5);
  });

  it("keeps separate rows per integration for the same workspace indicator", () => {
    useStore.getState().ingestWorkspaceObservations({
      integrationId: "int_splunk",
      observations: [
        {
          externalId: "splunk:ws_partner_alpha:ip:5.5.5.5:day",
          workspaceId: "ws_partner_alpha",
          indicatorType: "ip",
          indicatorValue: "5.5.5.5",
          observed: true,
          encounterCount: 4,
        },
      ],
      outcome: "success",
      durationMs: 5,
    });
    useStore.getState().ingestWorkspaceObservations({
      integrationId: "int_crowdstrike",
      observations: [
        {
          externalId: "cs:ws_partner_alpha:ip:5.5.5.5:day",
          workspaceId: "ws_partner_alpha",
          indicatorType: "ip",
          indicatorValue: "5.5.5.5",
          observed: true,
          encounterCount: 2,
        },
      ],
      outcome: "success",
      durationMs: 5,
    });

    const rows = useStore.getState().workspaceObservations.filter(
      (o) => o.indicatorValue === "5.5.5.5" && o.workspaceId === "ws_partner_alpha"
    );
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.integrationId).sort()).toEqual(["int_crowdstrike", "int_splunk"]);
    expect(rows.find((r) => r.integrationId === "int_splunk")?.sourceId).toBe("src_internal_siem");
    expect(rows.find((r) => r.integrationId === "int_crowdstrike")?.sourceId).toBe("src_internal_edr");
  });
});

describe("splunkEsAdapter live pull", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("maps mocked Splunk JSON results", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          results: [
            {
              indicator: "198.51.100.10",
              indicator_type: "ip",
              count: "4",
              _time: "2026-06-16T08:00:00.000Z",
              action: "blocked",
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );

    const res = await splunkEsAdapter.pull({
      tenantId: "t1",
      workspaceId: "ws_partner_beta",
      config: {
        searchApiUrl: "https://splunk.example:8089",
        searchToken: "token",
      },
      inventoryIndicators: [{ type: "ip", value: "198.51.100.10" }],
    });

    expect(res.workspaceObservations).toHaveLength(1);
    expect(res.workspaceObservations![0]).toMatchObject({
      indicatorValue: "198.51.100.10",
      encounterCount: 4,
      dispositionOutcome: "blocked",
    });
  });
});
