import { describe, expect, it } from "vitest";
import {
  cronJobForSchedule,
  groupVendorCacheRowsForRefresh,
  isIntegrationDueForScheduledPull,
  resolvePullIntervalSeconds,
  SCHEDULED_CONNECTOR_KINDS,
} from "@/lib/jobs/schedule";

describe("SCHEDULED_CONNECTOR_KINDS", () => {
  it("includes only connectors with a real scheduled pull implementation", () => {
    expect(SCHEDULED_CONNECTOR_KINDS).toEqual([
      "splunk_es",
      "microsoft_sentinel",
      "servicenow_cmdb",
    ]);
  });
});

describe("cronJobForSchedule", () => {
  it("maps wrangler cron expressions to job names", () => {
    expect(cronJobForSchedule("0 * * * *")).toBe("connector-sync");
    expect(cronJobForSchedule("0 6 * * *")).toBe("platform-feeds-sync");
    expect(cronJobForSchedule("0 3 * * 0")).toBe("vendor-cache-flush");
    expect(cronJobForSchedule("0 8 * * 1")).toBe("weekly-digest");
    expect(cronJobForSchedule("*/15 * * * *")).toBe("pending-indicator-enrichment");
    expect(cronJobForSchedule("0 3 * * *")).toBeNull();
  });
});

describe("resolvePullIntervalSeconds", () => {
  it("prefers pullIntervalSeconds over pollIntervalMinutes", () => {
    expect(
      resolvePullIntervalSeconds({ pullIntervalSeconds: 120, pollIntervalMinutes: 15 })
    ).toBe(120);
  });

  it("falls back to pollIntervalMinutes then default", () => {
    expect(resolvePullIntervalSeconds({ pollIntervalMinutes: 10 })).toBe(600);
    expect(resolvePullIntervalSeconds({})).toBe(3600);
  });
});

describe("isIntegrationDueForScheduledPull", () => {
  const now = Date.parse("2026-06-16T12:00:00.000Z");

  it("is due when never pulled", () => {
    expect(isIntegrationDueForScheduledPull({ nowMs: now })).toBe(true);
  });

  it("is not due inside the interval window", () => {
    expect(
      isIntegrationDueForScheduledPull({
        nowMs: now,
        lastPullAt: "2026-06-16T11:30:00.000Z",
        pullIntervalSeconds: 3600,
      })
    ).toBe(false);
  });

  it("is due after the interval elapses", () => {
    expect(
      isIntegrationDueForScheduledPull({
        nowMs: now,
        lastPullAt: "2026-06-16T10:00:00.000Z",
        pullIntervalSeconds: 3600,
      })
    ).toBe(true);
  });
});

describe("groupVendorCacheRowsForRefresh", () => {
  it("dedupes by indicator and keeps earliest expiry", () => {
    const rows = [
      {
        indicatorType: "ip",
        indicatorValue: "203.0.113.1",
        expiresAt: new Date("2026-06-17T00:00:00.000Z"),
      },
      {
        indicatorType: "ip",
        indicatorValue: "203.0.113.1",
        expiresAt: new Date("2026-06-16T00:00:00.000Z"),
      },
      {
        indicatorType: "domain",
        indicatorValue: "evil.example",
        expiresAt: new Date("2026-06-15T00:00:00.000Z"),
      },
    ];
    const grouped = groupVendorCacheRowsForRefresh(rows, 10);
    expect(grouped).toHaveLength(2);
    expect(grouped[0]).toMatchObject({
      indicatorType: "domain",
      indicatorValue: "evil.example",
    });
    expect(grouped[1]).toMatchObject({
      indicatorType: "ip",
      indicatorValue: "203.0.113.1",
      earliestExpiryMs: Date.parse("2026-06-16T00:00:00.000Z"),
    });
  });

  it("respects the batch limit", () => {
    const rows = Array.from({ length: 5 }, (_, i) => ({
      indicatorType: "ip",
      indicatorValue: `203.0.113.${i + 1}`,
      expiresAt: new Date(`2026-06-1${i}T00:00:00.000Z`),
    }));
    expect(groupVendorCacheRowsForRefresh(rows, 3)).toHaveLength(3);
  });
});
