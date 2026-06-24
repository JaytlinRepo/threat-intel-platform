import { describe, expect, it } from "vitest";
import {
  buildIndicatorSplQuery,
  executeSplunkSearch,
  querySplunkForIndicator,
  splunkResultColumns,
  splunkWebSearchUrl,
} from "@/lib/integrations/splunk-indicator-query";
import { REF } from "@/lib/reference-iocs";

describe("buildIndicatorSplQuery", () => {
  it("includes type-specific Splunk fields", () => {
    const ip = buildIndicatorSplQuery({ type: "ip", value: "203.0.113.1" });
    expect(ip).toContain('src_ip="203.0.113.1"');
    expect(ip).toContain("index=notable");

    const domain = buildIndicatorSplQuery({ type: "domain", value: "evil.example" });
    expect(domain).toContain('domain="evil.example"');
  });
});

describe("splunkWebSearchUrl", () => {
  it("maps management port to web UI", () => {
    const url = splunkWebSearchUrl("https://splunk.partner.example:8089", "search index=notable");
    expect(url).toContain(":8000");
    expect(url).toContain(encodeURIComponent("search index=notable"));
  });
});

describe("querySplunkForIndicator fixture", () => {
  it("returns demo encounters for known seed IOCs", async () => {
    const result = await querySplunkForIndicator({}, { type: "ip", value: REF.apt29C2 });
    expect(result.fixture).toBe(true);
    expect(result.rows.length).toBe(4);
    expect(result.dispositionOutcome).toBe("bypassed");
    expect(result.encounterCount).toBeGreaterThan(0);
  });

  it("returns demo rows for any IOC without credentials", async () => {
    const result = await querySplunkForIndicator(
      {},
      { type: "ip", value: "198.51.100.1" }
    );
    expect(result.fixture).toBe(true);
    expect(result.rows.length).toBeGreaterThan(0);
    expect(result.message).toContain("demo data");
  });
});

describe("executeSplunkSearch custom SPL", () => {
  it("returns demo rows for arbitrary SPL without credentials", async () => {
    const result = await executeSplunkSearch({}, "search index=main | head 5");
    expect(result.fixture).toBe(true);
    expect(result.rows.length).toBeGreaterThan(1);
  });

  it("picks sensible table columns", () => {
    const cols = splunkResultColumns([
      { _time: "2026-01-01", indicator: "1.2.3.4", action: "blocked", extra_field: "x" },
    ]);
    expect(cols[0]).toBe("_time");
    expect(cols).toContain("indicator");
    expect(cols).toContain("action");
  });
});
