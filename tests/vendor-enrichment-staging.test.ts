import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearStagingVendorCacheForTests,
  listStagingVendorCacheEntries,
  readStagingVendorCache,
  readStagingVendorCacheStale,
  removeStagingVendorCacheIfUnchanged,
  stagingVendorCacheCount,
  writeStagingVendorCache,
} from "@/lib/enrichment/staging-cache";
import {
  isWeeklyVendorCacheWriteMode,
  vendorCacheExpiresAt,
  writeVendorEnrichmentCache,
} from "@/lib/enrichment/cache";
import { flushVendorEnrichmentCacheJob } from "@/lib/jobs/flush-vendor-enrichment-cache";
import * as vendorCacheRepo from "@/lib/persistence/repositories/vendor-cache";

describe("weekly vendor enrichment staging", () => {
  beforeEach(() => {
    clearStagingVendorCacheForTests();
    vi.unstubAllEnvs();
    vi.stubEnv("DATABASE_URL", "postgresql://postgres:dev@localhost:5432/threat_intel");
    vi.stubEnv("VENDOR_ENRICHMENT_CACHE", "1");
    vi.stubEnv("VENDOR_ENRICHMENT_CACHE_WRITE_MODE", "weekly");
  });

  afterEach(() => {
    clearStagingVendorCacheForTests();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("defaults to weekly write mode", () => {
    vi.stubEnv("VENDOR_ENRICHMENT_CACHE_WRITE_MODE", "");
    expect(isWeeklyVendorCacheWriteMode()).toBe(true);
  });

  it("stages live pulls in memory instead of Postgres", async () => {
    const upsert = vi.spyOn(vendorCacheRepo, "upsertVendorEnrichmentCache");

    await writeVendorEnrichmentCache({
      kind: "greynoise",
      indicatorType: "ip",
      indicatorValue: "203.0.113.1",
      pullConfig: {},
      claims: [
        {
          externalId: "gn:1",
          indicatorType: "ip",
          indicatorValue: "203.0.113.1",
          claimType: "reputation_assertion",
          claimSummary: "malicious",
          sourceConfidence: 0.8,
          observedAt: "2026-06-01T00:00:00.000Z",
          assertedAt: "2026-06-01T00:00:00.000Z",
          signal: "supporting",
        },
      ],
    });

    expect(upsert).not.toHaveBeenCalled();
    expect(stagingVendorCacheCount()).toBe(1);
    const hit = readStagingVendorCache({
      kind: "greynoise",
      indicatorType: "ip",
      indicatorValue: "203.0.113.1",
      cacheKey: "community",
    });
    expect(hit?.claims).toHaveLength(1);
  });

  it("flushes staging entries to Postgres on the weekly job", async () => {
    const upsert = vi
      .spyOn(vendorCacheRepo, "upsertVendorEnrichmentCache")
      .mockResolvedValue(undefined);

    writeStagingVendorCache({
      kind: "virustotal",
      indicatorType: "ip",
      indicatorValue: "8.8.8.8",
      cacheKey: "reputation",
      claims: [],
      expiresAt: vendorCacheExpiresAt([]),
    });

    const result = await flushVendorEnrichmentCacheJob();
    expect(result.skipped).toBe(false);
    expect(result.flushed).toBe(1);
    expect(upsert).toHaveBeenCalledOnce();
    expect(stagingVendorCacheCount()).toBe(0);
  });

  it("removeStagingVendorCacheIfUnchanged keeps newer staging entry", () => {
    writeStagingVendorCache({
      kind: "greynoise",
      indicatorType: "ip",
      indicatorValue: "203.0.113.1",
      cacheKey: "community",
      claims: [],
      expiresAt: vendorCacheExpiresAt([]),
    });
    const snapshot = listStagingVendorCacheEntries()[0]!;

    writeStagingVendorCache({
      kind: "greynoise",
      indicatorType: "ip",
      indicatorValue: "203.0.113.1",
      cacheKey: "community",
      claims: [
        {
          externalId: "gn:2",
          indicatorType: "ip",
          indicatorValue: "203.0.113.1",
          claimType: "reputation_assertion",
          claimSummary: "newer pull",
          sourceConfidence: 0.8,
          observedAt: "2026-06-02T00:00:00.000Z",
          assertedAt: "2026-06-02T00:00:00.000Z",
          signal: "supporting",
        },
      ],
      expiresAt: vendorCacheExpiresAt([
        {
          externalId: "gn:2",
          indicatorType: "ip",
          indicatorValue: "203.0.113.1",
          claimType: "reputation_assertion",
          claimSummary: "newer pull",
          sourceConfidence: 0.8,
          observedAt: "2026-06-02T00:00:00.000Z",
          assertedAt: "2026-06-02T00:00:00.000Z",
          signal: "supporting",
        },
      ]),
    });

    expect(removeStagingVendorCacheIfUnchanged(snapshot)).toBe(false);
    expect(stagingVendorCacheCount()).toBe(1);
  });

  it("keeps expired staging entries for stale last-known-good reads", () => {
    writeStagingVendorCache({
      kind: "alienvault_otx",
      indicatorType: "ip",
      indicatorValue: "45.148.10.143",
      cacheKey: "community",
      claims: [
        {
          externalId: "otx:1",
          indicatorType: "ip",
          indicatorValue: "45.148.10.143",
          claimType: "reputation_assertion",
          claimSummary: "pulses: 3",
          sourceConfidence: 0.5,
          observedAt: "2026-06-01T00:00:00.000Z",
          assertedAt: "2026-06-01T00:00:00.000Z",
          signal: "supporting",
        },
      ],
      expiresAt: new Date(Date.now() - 60_000),
    });

    expect(
      readStagingVendorCache({
        kind: "alienvault_otx",
        indicatorType: "ip",
        indicatorValue: "45.148.10.143",
        cacheKey: "community",
      })
    ).toBeNull();
    expect(stagingVendorCacheCount()).toBe(1);
    expect(
      readStagingVendorCacheStale({
        kind: "alienvault_otx",
        indicatorType: "ip",
        indicatorValue: "45.148.10.143",
        cacheKey: "community",
      })?.claims[0]?.claimSummary
    ).toBe("pulses: 3");
  });
});
