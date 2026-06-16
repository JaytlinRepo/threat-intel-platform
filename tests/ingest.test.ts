// ingestNormalizedClaims contracts. The store mutation that persists
// connector pull results — upserts indicators (idempotent on value), upserts
// evidence (idempotent on externalId via the ev_ext_ id prefix), emits an
// IntegrationSyncEvent, and bumps the integration's counters + status.

import { beforeEach, describe, expect, it } from "vitest";
import { useStore } from "@/lib/store";
import type { NormalizedClaim } from "@/lib/connectors/types";

// Snapshot the store's mutable slices once, then restore before each test so
// cases stay independent.
const snapshot = {
  indicators: useStore.getState().indicators,
  evidence: useStore.getState().evidence,
  integrations: useStore.getState().integrations,
  integrationSyncEvents: useStore.getState().integrationSyncEvents,
  audit: useStore.getState().audit,
};

beforeEach(() => {
  useStore.setState({
    indicators: snapshot.indicators.map((i) => ({ ...i })),
    evidence: snapshot.evidence.map((e) => ({ ...e })),
    integrations: snapshot.integrations.map((i) => ({ ...i })),
    integrationSyncEvents: snapshot.integrationSyncEvents.map((e) => ({ ...e })),
    audit: snapshot.audit.map((a) => ({ ...a })),
  });
});

const integrationId = useStore.getState().integrations[0]?.id ?? "int_test";

function claim(over: Partial<NormalizedClaim> = {}): NormalizedClaim {
  return {
    externalId: "vendor:fixture:1",
    indicatorType: "ip",
    indicatorValue: "203.0.113.99",
    claimType: "reputation_assertion",
    claimSummary: "Vendor: malicious",
    sourceConfidence: 0.85,
    observedAt: "2026-05-15T12:00:00.000Z",
    assertedAt: "2026-05-15T12:00:00.000Z",
    signal: "supporting",
    ...over,
  };
}

describe("ingestNormalizedClaims", () => {
  it("creates a new indicator + evidence when the value is unknown", () => {
    const before = useStore.getState().indicators.length;
    const r = useStore.getState().ingestNormalizedClaims({
      integrationId,
      sourceId: "src_test",
      claims: [claim()],
      outcome: "success",
      durationMs: 42,
    });
    expect(r.indicatorsCreated).toBe(1);
    expect(r.indicatorsUpdated).toBe(0);
    expect(r.evidenceCreated).toBe(1);
    expect(useStore.getState().indicators.length).toBe(before + 1);
  });

  it("updates the existing indicator when the value already exists", () => {
    const existing = useStore.getState().indicators[0];
    const r = useStore.getState().ingestNormalizedClaims({
      integrationId,
      sourceId: "src_test",
      claims: [claim({ indicatorValue: existing.value, hints: { tags: ["new-tag"] } })],
      outcome: "success",
      durationMs: 10,
    });
    expect(r.indicatorsCreated).toBe(0);
    expect(r.indicatorsUpdated).toBe(1);
    const after = useStore.getState().indicators.find((i) => i.value === existing.value);
    expect(after?.tags).toContain("new-tag");
  });

  it("is idempotent on externalId — replaying the same claim does not double-insert evidence", () => {
    useStore.getState().ingestNormalizedClaims({
      integrationId,
      sourceId: "src_test",
      claims: [claim()],
      outcome: "success",
      durationMs: 1,
    });
    const evCountAfterFirst = useStore.getState().evidence.length;
    const r = useStore.getState().ingestNormalizedClaims({
      integrationId,
      sourceId: "src_test",
      claims: [claim()],
      outcome: "success",
      durationMs: 1,
    });
    expect(r.evidenceCreated).toBe(0);
    expect(useStore.getState().evidence.length).toBe(evCountAfterFirst);
  });

  it("merges hints into the indicator without dropping prior tags / techniques", () => {
    useStore.getState().ingestNormalizedClaims({
      integrationId,
      sourceId: "src_test",
      claims: [
        claim({
          indicatorValue: "1.2.3.4",
          hints: { tags: ["alpha"], mitreTechniques: ["T1071.001"] },
        }),
      ],
      outcome: "success",
      durationMs: 1,
    });
    useStore.getState().ingestNormalizedClaims({
      integrationId,
      sourceId: "src_test",
      claims: [
        claim({
          externalId: "vendor:fixture:2",
          indicatorValue: "1.2.3.4",
          hints: { tags: ["beta"], mitreTechniques: ["T1566.001"] },
        }),
      ],
      outcome: "success",
      durationMs: 1,
    });
    const ind = useStore.getState().indicators.find((i) => i.value === "1.2.3.4")!;
    expect(ind.tags).toEqual(expect.arrayContaining(["alpha", "beta"]));
    expect(ind.mitreTechniques).toEqual(
      expect.arrayContaining(["T1071.001", "T1566.001"])
    );
  });

  it("emits an IntegrationSyncEvent on every call", () => {
    const before = useStore.getState().integrationSyncEvents.length;
    useStore.getState().ingestNormalizedClaims({
      integrationId,
      sourceId: "src_test",
      claims: [claim()],
      outcome: "success",
      durationMs: 22,
    });
    const after = useStore.getState().integrationSyncEvents;
    expect(after.length).toBe(before + 1);
    expect(after[0].integrationId).toBe(integrationId);
    expect(after[0].direction).toBe("pull");
    expect(after[0].outcome).toBe("success");
    expect(after[0].durationMs).toBe(22);
  });

  it("bumps integration.lastPullAt and counters on success", () => {
    useStore.getState().ingestNormalizedClaims({
      integrationId,
      sourceId: "src_test",
      claims: [claim(), claim({ externalId: "x", indicatorValue: "1.2.3.99" })],
      outcome: "success",
      durationMs: 5,
    });
    const after = useStore.getState().integrations.find((i) => i.id === integrationId)!;
    expect(after.lastPullAt).toBeTruthy();
    expect(after.pullCount24h).toBeGreaterThanOrEqual(2);
    expect(after.status).toBe("healthy");
  });

  it("marks the integration degraded + bumps errorCount24h on failure", () => {
    const before = useStore
      .getState()
      .integrations.find((i) => i.id === integrationId)!.errorCount24h;
    useStore.getState().ingestNormalizedClaims({
      integrationId,
      sourceId: "src_test",
      claims: [],
      outcome: "failure",
      durationMs: 3,
      errorMessage: "auth failed",
    });
    const after = useStore.getState().integrations.find((i) => i.id === integrationId)!;
    expect(after.errorCount24h).toBe(before + 1);
    expect(after.status).toBe("degraded");
  });

  it("appends an audit entry", () => {
    const before = useStore.getState().audit.length;
    useStore.getState().ingestNormalizedClaims({
      integrationId,
      sourceId: "src_test",
      claims: [claim()],
      outcome: "success",
      durationMs: 1,
    });
    const after = useStore.getState().audit;
    expect(after.length).toBe(before + 1);
    expect(after[0].action).toBe("evidence.add");
    expect(after[0].resourceId).toBe(integrationId);
  });
});
