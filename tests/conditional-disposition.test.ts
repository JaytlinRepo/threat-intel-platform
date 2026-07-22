import { beforeAll, describe, expect, it } from "vitest";
import { deriveConditionalDisposition } from "@/lib/agent/conditional-disposition";
import { classifyAbuseIPDBActivity } from "@/lib/connectors/abuseipdb-activity";
import type { AbuseIPDBIndicatorContext, AbuseIPDBReportRow } from "@/lib/connectors/abuseipdb-types";
import type { NormalizedClaim } from "@/lib/connectors/types";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import { loadPlatformFeedSeed } from "@/lib/platform-feeds/registry";

beforeAll(() => {
  loadPlatformFeedSeed(); // makes CVE-2021-44228 resolvable from the registry cache
});

function enrichment(sourceKind: string, claims: NormalizedClaim[]): EnrichmentResult {
  return {
    indicatorType: "ip",
    indicatorValue: "x",
    sources: [
      {
        kind: sourceKind as EnrichmentResult["sources"][number]["kind"],
        displayName: sourceKind,
        vendor: sourceKind,
        status: "success",
        claims,
      },
    ],
    claims,
    filledClaimTypes: [],
    durationMs: 0,
  };
}

function abuseClaim(context: AbuseIPDBIndicatorContext): NormalizedClaim {
  return {
    externalId: "abuseipdb:check:1",
    indicatorType: "ip",
    indicatorValue: "x",
    claimType: "reputation_assertion",
    claimSummary: "AbuseIPDB reputation",
    sourceConfidence: 0.8,
    observedAt: "",
    assertedAt: "",
    signal: "supporting",
    hints: { abuseipdb: context },
  };
}

function bruteReport(comment: string): AbuseIPDBReportRow {
  return { reportedAt: "", comment, categoryIds: [18, 22], categoryNames: ["Brute-Force", "SSH"] };
}

const failedBruteProfile = classifyAbuseIPDBActivity([
  bruteReport("Failed password for invalid user admin — authentication failure [preauth]"),
  bruteReport("fail2ban banned after repeated failed login"),
])!;

describe("deriveConditionalDisposition", () => {
  it("returns nothing when enrichment is absent or carries no conditional signal", () => {
    expect(deriveConditionalDisposition(null)).toEqual([]);
    expect(
      deriveConditionalDisposition(
        enrichment("abuseipdb", [abuseClaim({ abuseConfidenceScore: 0, totalReports: 0, categorySummary: [], reports: [] })])
      )
    ).toEqual([]);
  });

  it("emits a failed/blocked brute-force conditional (watch, not a breach)", () => {
    const clauses = deriveConditionalDisposition(
      enrichment("abuseipdb", [
        abuseClaim({
          abuseConfidenceScore: 100,
          totalReports: 210000,
          categorySummary: [],
          reports: [],
          activityProfile: failedBruteProfile,
        }),
      ])
    );
    expect(clauses).toHaveLength(1);
    expect(clauses[0].source).toBe("abuseipdb:credential_bruteforce:failed");
    expect(clauses[0].text).toContain("blocked or failed");
    expect(clauses[0].text).toContain("SSH, RDP, or VPN");
    expect(clauses[0].text).toContain("isn't a sign anyone has broken in");
  });

  it("emits a CVE conditional with product + KEV + ransomware from the platform corpus", () => {
    const shodanClaim: NormalizedClaim = {
      externalId: "shodan:host:1",
      indicatorType: "ip",
      indicatorValue: "x",
      claimType: "vulnerability_metadata",
      claimSummary: "Shodan host banner",
      sourceConfidence: 0.7,
      observedAt: "",
      assertedAt: "",
      signal: "neutral",
      hints: { cveLinks: [{ cveId: "CVE-2021-44228", relationshipType: "indicates_exploitation" }] },
    };
    const clauses = deriveConditionalDisposition(enrichment("shodan", [shodanClaim]));
    expect(clauses).toHaveLength(1);
    expect(clauses[0].text).toContain("CVE-2021-44228");
    expect(clauses[0].text).toContain("Log4j");
    expect(clauses[0].text).toContain("attackers are actively using it right now");
    expect(clauses[0].text).toContain("ransomware attacks");
    expect(clauses[0].text).toMatch(/This matters a lot if you use \*\*.*Log4j\*\*/);
  });

  it("emits a malware-family surface conditional from a ThreatFox association", () => {
    const tfClaim: NormalizedClaim = {
      externalId: "abusech:threatfox:99",
      indicatorType: "domain",
      indicatorValue: "x",
      claimType: "malware_association",
      claimSummary: "ThreatFox: botnet_cc · Lumma Stealer (confidence 90%)",
      sourceConfidence: 0.9,
      observedAt: "",
      assertedAt: "",
      signal: "supporting",
      hints: {},
    };
    const clauses = deriveConditionalDisposition(enrichment("abuse_ch", [tfClaim]));
    expect(clauses).toHaveLength(1);
    expect(clauses[0].source).toBe("malware:Lumma Stealer");
    expect(clauses[0].text).toContain("Lumma Stealer");
    expect(clauses[0].text).toContain("steals saved browser passwords and crypto wallets");
  });

  it("does not invent a surface for an unknown malware family", () => {
    const tfClaim: NormalizedClaim = {
      externalId: "abusech:threatfox:100",
      indicatorType: "domain",
      indicatorValue: "x",
      claimType: "malware_association",
      claimSummary: "ThreatFox: botnet_cc · SomeBrandNewLoader (confidence 75%)",
      sourceConfidence: 0.75,
      observedAt: "",
      assertedAt: "",
      signal: "supporting",
      hints: {},
    };
    expect(deriveConditionalDisposition(enrichment("abuse_ch", [tfClaim]))).toEqual([]);
  });

  it("emits a Tor-exit conditional", () => {
    const clauses = deriveConditionalDisposition(
      enrichment("abuseipdb", [
        abuseClaim({ abuseConfidenceScore: 0, totalReports: 0, categorySummary: [], reports: [], isTor: true }),
      ])
    );
    expect(clauses).toHaveLength(1);
    expect(clauses[0].source).toBe("tor:exit");
    expect(clauses[0].text).toContain("Tor exit node");
  });

  it("emits a mass-scanner conditional when GreyNoise flags it (and no malware family)", () => {
    const gnClaim: NormalizedClaim = {
      externalId: "greynoise:context:1",
      indicatorType: "ip",
      indicatorValue: "x",
      claimType: "network_telemetry",
      claimSummary: "GreyNoise context",
      sourceConfidence: 0.6,
      observedAt: "",
      assertedAt: "",
      signal: "neutral",
      hints: { isMassScanner: true },
    };
    const clauses = deriveConditionalDisposition(enrichment("greynoise", [gnClaim]));
    expect(clauses).toHaveLength(1);
    expect(clauses[0].source).toBe("greynoise:mass-scanner");
  });

  it("caps at 2 clauses, leading with CVE + abuse", () => {
    const shodanClaim: NormalizedClaim = {
      externalId: "shodan:host:2",
      indicatorType: "ip",
      indicatorValue: "x",
      claimType: "vulnerability_metadata",
      claimSummary: "Shodan host banner",
      sourceConfidence: 0.7,
      observedAt: "",
      assertedAt: "",
      signal: "neutral",
      hints: { cveLinks: [{ cveId: "CVE-2021-44228", relationshipType: "indicates_exploitation" }] },
    };
    const abuse = abuseClaim({
      abuseConfidenceScore: 100,
      totalReports: 5000,
      categorySummary: [],
      reports: [],
      isTor: true,
      activityProfile: failedBruteProfile,
    });
    const result: EnrichmentResult = {
      indicatorType: "ip",
      indicatorValue: "x",
      sources: [
        { kind: "shodan", displayName: "shodan", vendor: "shodan", status: "success", claims: [shodanClaim] },
        { kind: "abuseipdb", displayName: "abuseipdb", vendor: "abuseipdb", status: "success", claims: [abuse] },
      ],
      claims: [shodanClaim, abuse],
      filledClaimTypes: [],
      durationMs: 0,
    };
    const clauses = deriveConditionalDisposition(result);
    expect(clauses).toHaveLength(2);
    expect(clauses[0].source).toContain("cve:CVE-2021-44228");
    expect(clauses[1].source).toBe("abuseipdb:credential_bruteforce:failed");
  });
});
