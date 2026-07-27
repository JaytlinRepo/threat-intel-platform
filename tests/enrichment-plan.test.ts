import { describe, expect, it } from "vitest";
import { planVendorEnrichmentTools } from "@/lib/enrichment/vendor-tools";
import { buildEnrichmentAgentToolContext } from "@/lib/enrichment/enrichment-agent-tools";
import type { EnrichmentResult } from "@/lib/enrichment/types";

describe("planVendorEnrichmentTools", () => {
  it("standard IP plan uses reputation tools and defers infrastructure/premium", () => {
    const plan = planVendorEnrichmentTools({ indicatorType: "ip", mode: "standard" });
    expect(plan.selectedKinds).toEqual([
      "virustotal",
      "abuseipdb",
      "greynoise",
      "alienvault_otx",
      "abuse_ch",
      "tor_exit",
    ]);
    expect(plan.selectedKinds).not.toContain("shodan");
    expect(plan.selectedKinds).not.toContain("mandiant");
    expect(plan.rationale).toContain("deferred");
  });

  it("comprehensive IP plan includes infrastructure and premium tools", () => {
    const plan = planVendorEnrichmentTools({ indicatorType: "ip", mode: "comprehensive" });
    expect(plan.selectedKinds).toContain("shodan");
    expect(plan.selectedKinds).toContain("mandiant");
  });

  it("standard hash plan skips shodan and premium vendors", () => {
    const plan = planVendorEnrichmentTools({ indicatorType: "hash_sha256", mode: "standard" });
    // CIRCL hashlookup is a keyless known-good reference tool, and Hatching Triage
    // is the first-party detonation verdict — both run in standard hash plans.
    expect(plan.selectedKinds).toEqual([
      "virustotal",
      "alienvault_otx",
      "abuse_ch",
      "circl_hashlookup",
      "hatching_triage",
    ]);
  });

  it("standard URL plan includes OTX + OpenPhish + Safe Browsing alongside VT and abuse.ch", () => {
    const plan = planVendorEnrichmentTools({ indicatorType: "url", mode: "standard" });
    // OpenPhish and Google Safe Browsing are keyless/reputation verdict tools, so they run in standard plans.
    expect(plan.selectedKinds).toEqual([
      "virustotal",
      "alienvault_otx",
      "abuse_ch",
      "openphish",
      "google_safe_browsing",
    ]);
  });

  it("standard email plan selects no vendors while Lookup email is disabled", () => {
    const plan = planVendorEnrichmentTools({ indicatorType: "email", mode: "standard" });
    expect(plan.selectedKinds).toEqual([]);
  });

  it("targeted plan honors explicit vendor list", () => {
    const plan = planVendorEnrichmentTools({
      indicatorType: "ip",
      mode: "targeted",
      targetKinds: ["virustotal", "shodan"],
    });
    expect(plan.selectedKinds).toEqual(["virustotal", "shodan"]);
  });
});

describe("buildEnrichmentAgentToolContext", () => {
  it("marks invoked vs available tools for the brief agent", () => {
    const enrichment: EnrichmentResult = {
      indicatorType: "ip",
      indicatorValue: "1.2.3.4",
      durationMs: 10,
      claims: [],
      filledClaimTypes: [],
      toolPlan: planVendorEnrichmentTools({ indicatorType: "ip", mode: "standard" }),
      sources: [
        {
          kind: "virustotal",
          displayName: "VirusTotal",
          vendor: "Google",
          status: "success",
          claims: [
            {
              externalId: "vt:1",
              indicatorType: "ip",
              indicatorValue: "1.2.3.4",
              claimType: "reputation_assertion",
              claimSummary: "VirusTotal: 5 malicious · 60 harmless (65 engines)",
              sourceConfidence: 0.9,
              observedAt: "2026-01-01T00:00:00.000Z",
              assertedAt: "2026-01-01T00:00:00.000Z",
              signal: "supporting",
            },
          ],
        },
      ],
    };

    const ctx = buildEnrichmentAgentToolContext({ indicatorType: "ip", enrichment });
    expect(ctx.planMode).toBe("standard");
    expect(ctx.invoked).toHaveLength(1);
    expect(ctx.invoked[0]?.toolName).toBe("virustotal_lookup");
    expect(ctx.available.find((t) => t.toolName === "shodan_host_profile")?.selected).toBe(false);
    expect(ctx.available.find((t) => t.toolName === "virustotal_lookup")?.selected).toBe(true);
  });
});
