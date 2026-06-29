import { describe, expect, it } from "vitest";
import {
  computeNextPullAfter,
  effectivePullIntervalSeconds,
  isBeforeNextPullAfter,
  isIntegrationDueForScheduledPull,
  readUsagePolicyLimits,
  selectScheduledSyncBatch,
  shouldDeferScheduledPull,
  shouldSkipConnectorPull,
} from "@/lib/jobs/usage-policy";
import { makeIntegration } from "./dr-push-fixtures";

const NOW = Date.parse("2026-06-16T12:00:00.000Z");

describe("usage policy limits", () => {
  it("defaults to conservative startup values", () => {
    const limits = readUsagePolicyLimits();
    expect(limits.quotaDeferPct).toBe(85);
    expect(limits.maxSyncsPerCron).toBe(4);
    expect(limits.maxSyncsPerTenant).toBe(2);
  });
});

describe("effectivePullIntervalSeconds", () => {
  it("doubles the interval when quota is in the slowdown band", () => {
    expect(
      effectivePullIntervalSeconds({
        pullIntervalSeconds: 600,
        quotaUsedPct: 75,
      })
    ).toBe(1200);
  });

  it("keeps base interval when quota is low", () => {
    expect(
      effectivePullIntervalSeconds({
        pullIntervalSeconds: 600,
        quotaUsedPct: 40,
      })
    ).toBe(600);
  });
});

describe("shouldDeferScheduledPull", () => {
  it("defers scheduled pulls at high quota", () => {
    const result = shouldDeferScheduledPull({ quotaUsedPct: 0.9 });
    expect(result.defer).toBe(true);
    expect(result.reason).toBe("quota_exhausted");
  });
});

describe("shouldSkipConnectorPull", () => {
  it("skips pulls during backoff and high quota internally", () => {
    expect(shouldSkipConnectorPull({ quotaUsedPct: 0.9 }).skip).toBe(true);
    expect(shouldSkipConnectorPull({ quotaUsedPct: 40 }).skip).toBe(false);
    expect(
      shouldSkipConnectorPull({
        nextPullAfter: new Date(NOW + 30 * 60 * 1000).toISOString(),
        nowMs: NOW,
      }).skip
    ).toBe(true);
  });
});

describe("isIntegrationDueForScheduledPull", () => {
  it("respects nextPullAfter backoff", () => {
    expect(
      isBeforeNextPullAfter(
        NOW,
        new Date(NOW + 30 * 60 * 1000).toISOString()
      )
    ).toBe(true);
    expect(
      isIntegrationDueForScheduledPull({
        nowMs: NOW,
        lastPullAt: "2026-06-16T11:00:00.000Z",
        nextPullAfter: new Date(NOW + 30 * 60 * 1000).toISOString(),
        pullIntervalSeconds: 60,
      })
    ).toBe(false);
  });
});

describe("computeNextPullAfter", () => {
  it("backs off after rate_limit failures", () => {
    const next = computeNextPullAfter({
      nowMs: NOW,
      outcome: "failure",
      errorKind: "rate_limit",
      retryAfterSeconds: 900,
    });
    expect(next).toBe(new Date(NOW + 900 * 1000).toISOString());
  });

  it("clears backoff after success at low quota", () => {
    expect(
      computeNextPullAfter({
        nowMs: NOW,
        outcome: "success",
        quotaUsedPct: 20,
      })
    ).toBeUndefined();
  });
});

describe("selectScheduledSyncBatch", () => {
  it("caps per-cron and per-tenant sync volume", () => {
    const rows = [
      { tenantId: "t1", integration: makeIntegration({ id: "a", quotaUsedPct: 10 }) },
      { tenantId: "t1", integration: makeIntegration({ id: "b", quotaUsedPct: 20 }) },
      { tenantId: "t1", integration: makeIntegration({ id: "c", quotaUsedPct: 30 }) },
      { tenantId: "t2", integration: makeIntegration({ id: "d", quotaUsedPct: 5 }) },
      { tenantId: "t2", integration: makeIntegration({ id: "e", quotaUsedPct: 15 }) },
    ];
    const { selected, deferred } = selectScheduledSyncBatch(rows, {
      quotaDeferPct: 85,
      quotaSlowdownPct: 70,
      quotaManualBlockPct: 98,
      slowdownMultiplier: 2,
      maxSyncsPerCron: 3,
      maxSyncsPerTenant: 2,
      rateLimitBackoffSeconds: 3600,
    });
    expect(selected).toHaveLength(3);
    expect(deferred).toBe(2);
    expect(selected.filter((r) => r.tenantId === "t2")).toHaveLength(2);
  });
});
