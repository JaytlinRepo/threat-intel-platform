import { describe, expect, it } from "vitest";
import { applicableEnrichmentKinds } from "@/lib/enrichment/orchestrator";

describe("useIndicatorEnrichment prerequisites", () => {
  it("enriches common indicator types on open", () => {
    expect(applicableEnrichmentKinds("ip")).toContain("virustotal");
    expect(applicableEnrichmentKinds("ip")).toContain("greynoise");
    expect(applicableEnrichmentKinds("ip")).toContain("abuseipdb");
    expect(applicableEnrichmentKinds("domain")).toContain("virustotal");
  });
});
