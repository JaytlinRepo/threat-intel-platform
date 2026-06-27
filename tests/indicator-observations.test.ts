import { describe, expect, it } from "vitest";
import {
  buildIndicatorSourceObservationRollup,
  computeIndicatorEnvironmentSeen,
  evidenceObservationsBySource,
  internalObservationTotal,
  mergeSourceObservationRows,
  workspaceObservationsBySource,
} from "@/lib/indicator-observations";
import { makeEvidence, makeIndicator } from "./fixtures";

const sources = {
  src_internal_siem: {
    id: "src_internal_siem",
    name: "Internal SIEM",
    category: "internal" as const,
    reliability: 0.95,
    agreementWith: {},
    independentDimension: "internal",
    description: "",
  },
  src_internal_edr: {
    id: "src_internal_edr",
    name: "Internal EDR",
    category: "internal" as const,
    reliability: 0.95,
    agreementWith: {},
    independentDimension: "internal",
    description: "",
  },
  src_mandiant: {
    id: "src_mandiant",
    name: "Mandiant",
    category: "feed" as const,
    reliability: 0.86,
    agreementWith: {},
    independentDimension: "commercial",
    description: "",
  },
};

describe("evidenceObservationsBySource", () => {
  it("groups telemetry evidence by source with counts", () => {
    const evidence = [
      makeEvidence({
        id: "e1",
        subjectId: "i1",
        claimType: "network_telemetry",
        sourceId: "src_internal_siem",
      }),
      makeEvidence({
        id: "e2",
        subjectId: "i1",
        claimType: "sigma_match",
        sourceId: "src_internal_siem",
      }),
      makeEvidence({
        id: "e3",
        subjectId: "i1",
        claimType: "yara_match",
        sourceId: "src_internal_edr",
      }),
      makeEvidence({
        id: "e4",
        subjectId: "i1",
        claimType: "campaign_association",
        sourceId: "src_mandiant",
      }),
    ];

    const rows = evidenceObservationsBySource("i1", evidence, sources);
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.sourceId === "src_internal_siem")?.count).toBe(2);
    expect(rows.find((r) => r.sourceId === "src_internal_edr")?.count).toBe(1);
  });

  it("tracks the latest observedAt per source", () => {
    const evidence = [
      makeEvidence({
        id: "e1",
        subjectId: "i1",
        claimType: "network_telemetry",
        sourceId: "src_internal_siem",
        observedAt: "2026-06-10T12:00:00.000Z",
      }),
      makeEvidence({
        id: "e2",
        subjectId: "i1",
        claimType: "sigma_match",
        sourceId: "src_internal_siem",
        observedAt: "2026-06-15T08:00:00.000Z",
      }),
    ];

    const rows = evidenceObservationsBySource("i1", evidence, sources);
    expect(rows[0].lastObservedAt).toBe("2026-06-15T08:00:00.000Z");
  });
});

describe("workspaceObservationsBySource", () => {
  it("returns one row per integration for the same indicator", () => {
    const indicator = makeIndicator({ id: "i1", type: "ip", value: "1.2.3.4" });
    const rows = workspaceObservationsBySource(
      indicator,
      [
        {
          id: "o1",
          workspaceId: "ws_a",
          integrationId: "int_splunk",
          sourceId: "src_internal_siem",
          indicatorType: "ip",
          indicatorValue: "1.2.3.4",
          observed: true,
          encounterCount: 9,
          lastObservedAt: "2026-06-14T10:00:00.000Z",
        },
        {
          id: "o2",
          workspaceId: "ws_a",
          integrationId: "int_cs",
          sourceId: "src_internal_edr",
          indicatorType: "ip",
          indicatorValue: "1.2.3.4",
          observed: true,
          encounterCount: 3,
          lastObservedAt: "2026-06-16T06:00:00.000Z",
        },
      ],
      sources,
      [
        { id: "int_splunk", displayName: "Splunk ES", kind: "splunk_es" },
        { id: "int_cs", displayName: "CrowdStrike", kind: "crowdstrike_falcon" },
      ],
      { workspaceId: "ws_a" }
    );

    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.count).sort()).toEqual([3, 9]);
    expect(rows.find((r) => r.integrationId === "int_cs")?.lastObservedAt).toBe(
      "2026-06-16T06:00:00.000Z"
    );
  });
});

describe("buildIndicatorSourceObservationRollup", () => {
  it("merges evidence and workspace rows without collapsing distinct integrations", () => {
    const indicator = makeIndicator({ id: "i1", type: "ip", value: "1.2.3.4" });
    const evidence = [
      makeEvidence({
        id: "e1",
        subjectId: "i1",
        claimType: "network_telemetry",
        sourceId: "src_internal_siem",
      }),
    ];

    const rollup = buildIndicatorSourceObservationRollup({
      indicatorId: "i1",
      indicator,
      evidence,
      sources,
      workspaceObservations: [
        {
          id: "o1",
          workspaceId: "ws_a",
          integrationId: "int_cs",
          sourceId: "src_internal_edr",
          indicatorType: "ip",
          indicatorValue: "1.2.3.4",
          observed: true,
          encounterCount: 5,
        },
      ],
      integrations: [{ id: "int_cs", displayName: "CrowdStrike", kind: "crowdstrike_falcon" }],
    });

    expect(rollup).toHaveLength(2);
    expect(internalObservationTotal(rollup)).toBe(6);
  });

  it("sums duplicate keys when merging rows for the same integration", () => {
    const merged = mergeSourceObservationRows(
      [
        {
          sourceId: "src_internal_siem",
          sourceName: "Internal SIEM",
          category: "internal",
          count: 2,
          lastObservedAt: "2026-06-12T00:00:00.000Z",
        },
      ],
      [
        {
          sourceId: "src_internal_siem",
          sourceName: "Internal SIEM",
          category: "internal",
          count: 5,
          integrationId: "int_splunk",
          integrationLabel: "Splunk ES",
          lastObservedAt: "2026-06-16T00:00:00.000Z",
        },
      ]
    );
    expect(merged).toHaveLength(2);
    expect(merged.find((r) => r.integrationId === "int_splunk")?.count).toBe(5);
    expect(merged.find((r) => r.integrationId === "int_splunk")?.lastObservedAt).toBe(
      "2026-06-16T00:00:00.000Z"
    );
    expect(merged.find((r) => !r.integrationId)?.count).toBe(2);
    expect(merged.find((r) => !r.integrationId)?.lastObservedAt).toBe(
      "2026-06-12T00:00:00.000Z"
    );
  });
});

describe("computeIndicatorEnvironmentSeen", () => {
  it("derives first and last seen from internal telemetry evidence", () => {
    const indicator = makeIndicator({
      id: "i1",
      type: "ip",
      value: "1.2.3.4",
      internalObservation: true,
    });
    const evidence = [
      makeEvidence({
        id: "e1",
        subjectId: "i1",
        claimType: "network_telemetry",
        sourceId: "src_internal_siem",
        observedAt: "2026-06-01T08:00:00.000Z",
      }),
      makeEvidence({
        id: "e2",
        subjectId: "i1",
        claimType: "network_telemetry",
        sourceId: "src_internal_edr",
        observedAt: "2026-06-15T08:00:00.000Z",
      }),
    ];

    const seen = computeIndicatorEnvironmentSeen({
      indicatorId: "i1",
      indicator,
      evidence,
      sources,
    });

    expect(seen.inEnvironment).toBe(true);
    expect(seen.firstSeenAt).toBe("2026-06-01T08:00:00.000Z");
    expect(seen.lastSeenAt).toBe("2026-06-15T08:00:00.000Z");
  });

  it("includes workspace observation windows and scopes to a workspace", () => {
    const indicator = makeIndicator({ id: "i1", type: "ip", value: "1.2.3.4" });
    const seen = computeIndicatorEnvironmentSeen({
      indicatorId: "i1",
      indicator,
      evidence: [],
      sources,
      workspaceObservations: [
        {
          id: "o1",
          workspaceId: "ws_a",
          indicatorType: "ip",
          indicatorValue: "1.2.3.4",
          observed: true,
          encounterCount: 3,
          firstObservedAt: "2026-05-20T00:00:00.000Z",
          lastObservedAt: "2026-06-10T00:00:00.000Z",
        },
        {
          id: "o2",
          workspaceId: "ws_b",
          indicatorType: "ip",
          indicatorValue: "1.2.3.4",
          observed: true,
          encounterCount: 1,
          firstObservedAt: "2026-06-01T00:00:00.000Z",
          lastObservedAt: "2026-06-12T00:00:00.000Z",
        },
      ],
      workspaceId: "ws_a",
    });

    expect(seen.inEnvironment).toBe(true);
    expect(seen.firstSeenAt).toBe("2026-05-20T00:00:00.000Z");
    expect(seen.lastSeenAt).toBe("2026-06-10T00:00:00.000Z");
  });

  it("matches workspace observations when stored value casing differs", () => {
    const indicator = makeIndicator({ id: "i1", type: "domain", value: "Example.COM" });
    const seen = computeIndicatorEnvironmentSeen({
      indicatorId: "i1",
      indicator,
      evidence: [],
      sources,
      workspaceObservations: [
        {
          id: "o1",
          workspaceId: "ws_a",
          indicatorType: "domain",
          indicatorValue: "example.com",
          observed: true,
          encounterCount: 2,
          lastObservedAt: "2026-06-10T00:00:00.000Z",
        },
      ],
    });

    expect(seen.inEnvironment).toBe(true);
    expect(seen.lastSeenAt).toBe("2026-06-10T00:00:00.000Z");
  });
});

describe("workspaceObservationsBySource normalization", () => {
  it("matches observations when stored value casing differs", () => {
    const indicator = makeIndicator({ id: "i1", type: "domain", value: "Example.COM" });
    const rows = workspaceObservationsBySource(
      indicator,
      [
        {
          id: "o1",
          workspaceId: "ws_a",
          integrationId: "int_splunk",
          sourceId: "src_internal_siem",
          indicatorType: "domain",
          indicatorValue: "example.com",
          observed: true,
          encounterCount: 4,
          lastObservedAt: "2026-06-14T10:00:00.000Z",
        },
      ],
      sources,
      [{ id: "int_splunk", displayName: "Splunk ES", kind: "splunk_es" }]
    );

    expect(rows).toHaveLength(1);
    expect(rows[0].count).toBe(4);
  });
});
