import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  ingestEnrichBatchSize,
  ingestEnrichVendorDailyBudget,
  isIngestAutoEnrichEnabled,
} from "@/lib/enrichment/ingest-auto-enrich-config";
import {
  isLowSeverityForIngestEnrich,
  shouldSkipIngestAutoEnrich,
} from "@/lib/enrichment/ingest-auto-enrich-gates";
import {
  isWithinVendorLiveCallBudget,
  recordVendorLiveCall,
  resetVendorLiveCallBudgetsForTests,
  vendorLiveCallsRemaining,
  vendorLiveCallsUsed,
} from "@/lib/enrichment/vendor-api-budget";
import {
  claimPendingIndicatorEnrichments,
  completePendingIndicatorEnrichment,
  deferPendingIndicatorEnrichment,
  enqueuePendingIndicatorEnrichments,
  resetMemoryPendingEnrichmentQueueForTests,
} from "@/lib/enrichment/pending-ingest-enrichment-queue";
import { SCORE_FLOOR_MEDIUM } from "@/lib/scoring";
import { cronJobForSchedule } from "@/lib/jobs/schedule";
import type { Evidence, Source } from "@/lib/types";

describe("ingest auto-enrich config", () => {
  const prev = { ...process.env };

  afterEach(() => {
    process.env = { ...prev };
  });

  it("defaults on unless USE_PERSISTENCE=0 or explicitly off", () => {
    delete process.env.INGEST_AUTO_ENRICH;
    delete process.env.USE_PERSISTENCE;
    expect(isIngestAutoEnrichEnabled()).toBe(true);

    process.env.USE_PERSISTENCE = "0";
    expect(isIngestAutoEnrichEnabled()).toBe(false);

    process.env.INGEST_AUTO_ENRICH = "1";
    expect(isIngestAutoEnrichEnabled()).toBe(true);

    process.env.INGEST_AUTO_ENRICH = "off";
    expect(isIngestAutoEnrichEnabled()).toBe(false);
  });

  it("parses batch size and vendor daily budget with defaults", () => {
    delete process.env.INGEST_ENRICH_BATCH_SIZE;
    delete process.env.INGEST_ENRICH_VENDOR_DAILY_BUDGET;
    expect(ingestEnrichBatchSize()).toBe(25);
    expect(ingestEnrichVendorDailyBudget()).toBe(200);

    process.env.INGEST_ENRICH_BATCH_SIZE = "10";
    process.env.INGEST_ENRICH_VENDOR_DAILY_BUDGET = "5";
    expect(ingestEnrichBatchSize()).toBe(10);
    expect(ingestEnrichVendorDailyBudget()).toBe(5);
  });
});

describe("ingest auto-enrich skip gates", () => {
  const sources: Record<string, Source> = {
    src_vt: {
      id: "src_vt",
      name: "VirusTotal",
      category: "vendor",
      reliability: 0.8,
      agreementWith: {},
      independentDimension: "commercial-feeds",
      description: "test",
    },
  };

  it("treats scores below medium floor as low severity", () => {
    expect(isLowSeverityForIngestEnrich(SCORE_FLOOR_MEDIUM - 1)).toBe(true);
    expect(isLowSeverityForIngestEnrich(SCORE_FLOOR_MEDIUM)).toBe(false);
  });

  it("skips low severity when not recently enriched", () => {
    const gate = shouldSkipIngestAutoEnrich({
      indicatorId: "ind_1",
      evidence: [],
      sources: {},
      score: SCORE_FLOOR_MEDIUM - 10,
    });
    expect(gate).toEqual({ skip: true, reason: "low_severity" });
  });

  it("does not apply low-severity skip for analyst bulk_submit", () => {
    const gate = shouldSkipIngestAutoEnrich({
      indicatorId: "ind_1",
      evidence: [],
      sources: {},
      score: SCORE_FLOOR_MEDIUM - 10,
      reason: "bulk_submit",
    });
    expect(gate).toEqual({ skip: false });
  });

  it("skips when vendor evidence is fresher than the 7-day window", () => {
    const nowMs = Date.parse("2026-07-21T12:00:00.000Z");
    const evidence: Evidence[] = [
      {
        id: "ev_1",
        subjectId: "ind_1",
        subjectKind: "indicator",
        claimType: "reputation_assertion",
        claimValue: "malicious",
        sourceId: "src_vt",
        sourceConfidence: 0.9,
        observedAt: "2026-07-20T12:00:00.000Z",
        assertedAt: "2026-07-20T12:00:00.000Z",
        isTransitive: false,
        chainOfCustody: [],
        signal: "supporting",
      },
    ];
    const gate = shouldSkipIngestAutoEnrich({
      indicatorId: "ind_1",
      evidence,
      sources,
      score: SCORE_FLOOR_MEDIUM + 50,
      nowMs,
    });
    expect(gate).toEqual({ skip: true, reason: "recently_enriched" });
  });

  it("does not skip medium+ without recent vendor evidence", () => {
    const gate = shouldSkipIngestAutoEnrich({
      indicatorId: "ind_1",
      evidence: [],
      sources: {},
      score: SCORE_FLOOR_MEDIUM + 10,
    });
    expect(gate).toEqual({ skip: false });
  });
});

describe("vendor live-call soft budget", () => {
  const prev = { ...process.env };

  beforeEach(() => {
    resetVendorLiveCallBudgetsForTests();
    process.env.INGEST_ENRICH_VENDOR_DAILY_BUDGET = "3";
  });

  afterEach(() => {
    resetVendorLiveCallBudgetsForTests();
    process.env = { ...prev };
  });

  it("tracks usage and alerts once when soft budget is crossed — without blocking", () => {
    const now = Date.parse("2026-07-21T12:00:00.000Z");
    expect(vendorLiveCallsRemaining("virustotal", now)).toBe(3);

    expect(recordVendorLiveCall("virustotal", now).shouldAlertBudgetExceeded).toBe(false);
    expect(recordVendorLiveCall("virustotal", now).shouldAlertBudgetExceeded).toBe(false);
    expect(recordVendorLiveCall("virustotal", now).shouldAlertBudgetExceeded).toBe(false);

    const crossed = recordVendorLiveCall("virustotal", now);
    expect(crossed.used).toBe(4);
    expect(crossed.budget).toBe(3);
    expect(crossed.shouldAlertBudgetExceeded).toBe(true);
    // Soft budget: still "over" but callers keep working.
    expect(isWithinVendorLiveCallBudget("virustotal", now)).toBe(false);
    expect(vendorLiveCallsUsed("virustotal", now)).toBe(4);

    // One-shot alert per vendor/day.
    expect(recordVendorLiveCall("virustotal", now).shouldAlertBudgetExceeded).toBe(false);
    expect(canSpendStillInformational()).toBe(true);
  });
});

function canSpendStillInformational(): boolean {
  // Greynoise still under its own soft budget.
  return isWithinVendorLiveCallBudget("greynoise", Date.parse("2026-07-21T12:00:00.000Z"));
}

describe("pending ingest enrichment queue (memory)", () => {
  const prev = { ...process.env };

  beforeEach(() => {
    resetMemoryPendingEnrichmentQueueForTests();
    process.env.INGEST_AUTO_ENRICH = "1";
    process.env.USE_PERSISTENCE = "0";
    delete process.env.DATABASE_URL;
  });

  afterEach(() => {
    resetMemoryPendingEnrichmentQueueForTests();
    process.env = { ...prev };
  });

  it("enqueues, claims, completes, and defers", async () => {
    const n = await enqueuePendingIndicatorEnrichments({
      tenantId: "ten_test",
      indicatorIds: ["ind_a", "ind_b", "ind_a"],
      reason: "feed_ingest",
    });
    expect(n).toBe(2);

    const claimed = await claimPendingIndicatorEnrichments(10);
    expect(claimed).toHaveLength(2);
    expect(claimed.map((r) => r.indicatorId).sort()).toEqual(["ind_a", "ind_b"]);

    await completePendingIndicatorEnrichment(claimed[0]!.id, claimed[0]!.tenantId);
    await deferPendingIndicatorEnrichment({
      id: claimed[1]!.id,
      tenantId: claimed[1]!.tenantId,
      attempts: 1,
      error: "rate limit",
      retryAfterMs: 60_000,
    });

    const next = await claimPendingIndicatorEnrichments(10);
    expect(next).toHaveLength(0);
  });

  it("does nothing when auto-enrich is disabled", async () => {
    process.env.INGEST_AUTO_ENRICH = "0";
    const n = await enqueuePendingIndicatorEnrichments({
      tenantId: "ten_test",
      indicatorIds: ["ind_a"],
    });
    expect(n).toBe(0);
  });

  it("enqueues bulk_submit even when ingest auto-enrich is disabled", async () => {
    process.env.INGEST_AUTO_ENRICH = "0";
    const n = await enqueuePendingIndicatorEnrichments({
      tenantId: "ten_test",
      indicatorIds: ["ind_bulk_1"],
      reason: "bulk_submit",
    });
    expect(n).toBe(1);
  });
});

describe("pending-indicator-enrichment cron mapping", () => {
  it("maps the 15-minute schedule", () => {
    expect(cronJobForSchedule("*/15 * * * *")).toBe("pending-indicator-enrichment");
  });
});
