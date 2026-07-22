import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  extractSplunkIoc,
  inferIndicatorTypeFromValue,
  mapSplunkDispositionOutcome,
  mapSplunkIndicatorType,
} from "@/lib/connectors/workspace-observation-map";
import { normalizeSplunkRow, splunkEsAdapter } from "@/lib/connectors/splunk-es";
import { runAdapterPull } from "@/lib/connectors/runner";
import { getAdapter } from "@/lib/connectors/registry";
import { useStore } from "@/lib/store";
import { createDemoTenantData } from "@/lib/tenant-demo";
import { REF } from "@/lib/reference-iocs";
import { externalEvidenceId, telemetryEvidenceExternalId } from "@/lib/connectors/apply-workspace-observation-scoring";

const TENANT_WORKSPACE = "9f2c7b34-1e8a-4f0d-b9c1-3e1a8f2c7b34";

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

  it("types generic file_hash by value length (MD5 vs SHA-256)", () => {
    const md5 = "d41d8cd98f00b204e9800998ecf8427e";
    const sha256 = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
    expect(mapSplunkIndicatorType("file_hash", md5)).toBe("hash_md5");
    expect(mapSplunkIndicatorType("file_hash", sha256)).toBe("hash_sha256");
    expect(mapSplunkIndicatorType("sha256", sha256)).toBe("hash_sha256");
  });

  it("normalizes a Splunk search row", () => {
    const obs = normalizeSplunkRow(
      {
        indicator: REF.apt29C2,
        indicator_type: "ip",
        count: "9",
        first_time: "2026-06-01T08:00:00.000Z",
        _time: "2026-06-15T12:00:00.000Z",
        action: "blocked",
      },
      "ws_partner_alpha"
    );
    expect(obs).toMatchObject({
      workspaceId: "ws_partner_alpha",
      indicatorValue: REF.apt29C2,
      encounterCount: 9,
      firstObservedAt: "2026-06-01T08:00:00.000Z",
      lastObservedAt: "2026-06-15T12:00:00.000Z",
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
    expect(outcome.errorMessage).toMatch(/couldn't look up|didn't respond/i);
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

  it("merges observations that differ only by indicator value casing", () => {
    const domain = "merge-casing-test.example.com";
    const before = useStore.getState().workspaceObservations.length;
    useStore.getState().ingestWorkspaceObservations({
      integrationId: "int_splunk",
      observations: [
        {
          externalId: "splunk:ws_partner_alpha:domain:merge-casing:day1",
          workspaceId: "ws_partner_alpha",
          indicatorType: "domain",
          indicatorValue: "Merge-Casing-Test.Example.COM",
          observed: true,
          encounterCount: 1,
          lastObservedAt: "2026-06-15T12:00:00.000Z",
        },
      ],
      outcome: "success",
      durationMs: 5,
    });
    const r2 = useStore.getState().ingestWorkspaceObservations({
      integrationId: "int_splunk",
      observations: [
        {
          externalId: "splunk:ws_partner_alpha:domain:merge-casing:day2",
          workspaceId: "ws_partner_alpha",
          indicatorType: "domain",
          indicatorValue: domain,
          observed: true,
          encounterCount: 3,
          lastObservedAt: "2026-06-16T12:00:00.000Z",
        },
      ],
      outcome: "success",
      durationMs: 5,
    });
    expect(r2.observationsUpdated).toBe(1);
    expect(useStore.getState().workspaceObservations.length).toBe(before + 1);
    const row = useStore.getState().workspaceObservations.find(
      (o) =>
        o.workspaceId === "ws_partner_alpha" &&
        o.indicatorType === "domain" &&
        o.indicatorValue === domain
    );
    expect(row?.indicatorValue).toBe(domain);
    expect(row?.encounterCount).toBe(3);
  });

  it("synthesizes network_telemetry evidence for local workspace Splunk hits", () => {
    useStore.getState().assignIntegrationWorkspace("int_splunk", TENANT_WORKSPACE);

    const indicator = useStore
      .getState()
      .indicators.find((i) => i.type === "ip" && i.value === REF.apt29C2);
    expect(indicator).toBeDefined();

    const extId = telemetryEvidenceExternalId({
      integrationId: "int_splunk",
      workspaceId: TENANT_WORKSPACE,
      indicatorType: "ip",
      indicatorValue: REF.apt29C2,
    });
    const evId = externalEvidenceId(extId);

    const result = useStore.getState().ingestWorkspaceObservations({
      integrationId: "int_splunk",
      observations: [
        {
          externalId: `splunk:${TENANT_WORKSPACE}:ip:${REF.apt29C2}:2026-06-16`,
          workspaceId: TENANT_WORKSPACE,
          indicatorType: "ip",
          indicatorValue: REF.apt29C2,
          observed: true,
          encounterCount: 12,
          lastObservedAt: new Date().toISOString(),
          dispositionOutcome: "blocked",
        },
      ],
      outcome: "success",
      durationMs: 10,
    });

    expect(result.telemetryEvidenceCreated).toBe(1);
    expect(result.indicatorsScoringUpdated).toBe(1);

    const updated = useStore.getState().indicators.find((i) => i.id === indicator!.id);
    expect(updated?.internalObservation).toBe(true);
    expect(updated?.internalObservationCount).toBeGreaterThanOrEqual(12);

    const telemetry = useStore.getState().evidence.find((e) => e.id === evId);
    expect(telemetry?.claimType).toBe("network_telemetry");
    expect(telemetry?.sourceId).toBe("src_internal_siem");
  });

  it("does not score partner-only consortium observations", () => {
    const beforeEvidence = useStore.getState().evidence.length;
    useStore.getState().ingestWorkspaceObservations({
      integrationId: "int_splunk",
      observations: [
        {
          externalId: "splunk:ws_partner_alpha:ip:9.9.9.9:day",
          workspaceId: "ws_partner_alpha",
          indicatorType: "ip",
          indicatorValue: "9.9.9.9",
          observed: true,
          encounterCount: 20,
          dispositionOutcome: "blocked",
        },
      ],
      outcome: "success",
      durationMs: 5,
    });
    expect(useStore.getState().evidence.length).toBe(beforeEvidence);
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
