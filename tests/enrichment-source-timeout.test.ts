import { afterEach, describe, expect, it } from "vitest";
import {
  defaultEnrichmentSourceTimeoutMs,
  enrichmentSourceTimeoutMs,
} from "@/lib/enrichment/source-timeout";

describe("enrichmentSourceTimeoutMs", () => {
  const prevGlobal = process.env.ENRICHMENT_SOURCE_TIMEOUT_MS;
  const prevOtx = process.env.ENRICHMENT_SOURCE_TIMEOUT_MS_ALIENVAULT_OTX;

  afterEach(() => {
    if (prevGlobal === undefined) delete process.env.ENRICHMENT_SOURCE_TIMEOUT_MS;
    else process.env.ENRICHMENT_SOURCE_TIMEOUT_MS = prevGlobal;
    if (prevOtx === undefined) delete process.env.ENRICHMENT_SOURCE_TIMEOUT_MS_ALIENVAULT_OTX;
    else process.env.ENRICHMENT_SOURCE_TIMEOUT_MS_ALIENVAULT_OTX = prevOtx;
  });

  it("defaults other vendors to 12s and OTX to at least 20s", () => {
    delete process.env.ENRICHMENT_SOURCE_TIMEOUT_MS;
    delete process.env.ENRICHMENT_SOURCE_TIMEOUT_MS_ALIENVAULT_OTX;
    expect(defaultEnrichmentSourceTimeoutMs()).toBe(12_000);
    expect(enrichmentSourceTimeoutMs("virustotal")).toBe(12_000);
    expect(enrichmentSourceTimeoutMs("alienvault_otx")).toBe(20_000);
  });

  it("honors per-kind and global env overrides", () => {
    process.env.ENRICHMENT_SOURCE_TIMEOUT_MS = "8000";
    expect(enrichmentSourceTimeoutMs("abuseipdb")).toBe(8000);
    // OTX still floors at 20s unless explicitly overridden lower/higher.
    expect(enrichmentSourceTimeoutMs("alienvault_otx")).toBe(20_000);
    process.env.ENRICHMENT_SOURCE_TIMEOUT_MS_ALIENVAULT_OTX = "25000";
    expect(enrichmentSourceTimeoutMs("alienvault_otx")).toBe(25_000);
  });
});
