import { describe, expect, it } from "vitest";
import {
  abuseipdbGuiUrl,
  buildExternalIntelSummary,
  mergeBulletLists,
  platformBriefBullets,
  virustotalGuiUrl,
} from "@/lib/vendor-intel-snapshot";
import { classifyAbuseIPDBActivity } from "@/lib/connectors/abuseipdb-activity";
import type { AbuseIPDBReportRow } from "@/lib/connectors/abuseipdb-types";

function report(comment: string, categoryNames: string[] = []): AbuseIPDBReportRow {
  return { reportedAt: new Date().toISOString(), comment, categoryIds: [], categoryNames };
}

describe("buildExternalIntelSummary", () => {
  it("builds GUI URLs for supported indicator types", () => {
    expect(virustotalGuiUrl("203.0.113.7")).toBe(
      "https://www.virustotal.com/gui/ip-address/203.0.113.7"
    );
    expect(abuseipdbGuiUrl("203.0.113.7")).toBe(
      "https://www.abuseipdb.com/check/203.0.113.7"
    );
  });

  it("merges vendor facts into one deduplicated bullet list", () => {
    const summary = buildExternalIntelSummary({
      indicatorType: "ip",
      indicatorValue: "45.155.204.0",
      virustotalContext: {
        metadata: {
          entityType: "ip_address",
          country: "RU",
          asOwner: "Cloud.ru",
          communityVotes: { malicious: 0, harmless: 0 },
        },
        metadataSummary:
          "RU (EU) · AS208677 Cloud.ru · 45.155.204.0/23 · community score 0 · 0 malicious / 0 harmless votes",
        peers: [{ type: "domain", value: "a.example", inInventory: false }],
      },
      abuseipdbContext: {
        abuseConfidenceScore: 0,
        totalReports: 0,
        countryCode: "RU",
        domain: "cloud.ru",
        numDistinctUsers: 0,
        categorySummary: [],
        reports: [],
      },
    });

    expect(summary.bullets).toHaveLength(3);
    expect(summary.bullets[0]).toContain("No malicious detections or abuse reports");
    expect(summary.bullets.some((b) => b.includes("Hosted in RU"))).toBe(true);
    expect(summary.bullets.some((b) => b.includes("passive DNS"))).toBe(true);
    expect(summary.bullets.some((b) => b.includes("distinct reporter"))).toBe(false);
    expect(summary.sourceLinks).toHaveLength(2);
  });

  it("parses shorthand VT detection ratios from seed evidence", () => {
    const summary = buildExternalIntelSummary({
      indicatorType: "ip",
      indicatorValue: "203.0.113.8",
      virustotalContext: {
        metadataSummary: "VT: 12/72 detections, phishing category.",
        peers: [],
      },
    });

    expect(summary.bullets[0]).toContain("12 of 72 VirusTotal engines");
    expect(summary.bullets[0]).toContain("phishing category");
    expect(summary.sourceLinks).toHaveLength(1);
  });

  it("summarizes high-confidence AbuseIPDB findings", () => {
    const summary = buildExternalIntelSummary({
      indicatorType: "ip",
      indicatorValue: "203.0.113.7",
      abuseipdbContext: {
        abuseConfidenceScore: 87,
        totalReports: 12,
        categorySummary: [{ id: 18, name: "Brute-Force", count: 2 }],
        reports: [],
      },
    });

    expect(summary.bullets[0]).toContain("87% AbuseIPDB confidence");
    expect(summary.bullets.some((b) => b.includes("Brute-Force"))).toBe(true);
    expect(summary.sourceLinks[0]?.href).toContain("203.0.113.7");
  });

  it("qualifies a high report count with a failed/blocked disposition", () => {
    const activityProfile = classifyAbuseIPDBActivity([
      report("Failed password for root port 52344 ssh2", ["Brute-Force", "SSH"]),
      report("Invalid user admin, sshd preauth disconnect", ["Brute-Force", "SSH"]),
      report("Port scan detected across 40 ports", ["Port Scan"]),
    ])!;
    const summary = buildExternalIntelSummary({
      indicatorType: "ip",
      indicatorValue: "45.148.10.141",
      abuseipdbContext: {
        abuseConfidenceScore: 100,
        totalReports: 210000,
        categorySummary: [],
        reports: [],
        activityProfile,
      },
    });

    const abuseBullet = summary.bullets.find((b) => b.includes("AbuseIPDB confidence"));
    expect(abuseBullet).toContain("100% AbuseIPDB confidence from 210000 reports");
    expect(abuseBullet).toContain("failed or was blocked");
    expect(abuseBullet).toContain("not a confirmed compromise");
  });

  it("flags a succeeded disposition as a possible compromise", () => {
    const activityProfile = classifyAbuseIPDBActivity([
      report("Accepted password for oracle, session opened, host compromised", ["Brute-Force"]),
    ])!;
    const summary = buildExternalIntelSummary({
      indicatorType: "ip",
      indicatorValue: "203.0.113.9",
      abuseipdbContext: {
        abuseConfidenceScore: 92,
        totalReports: 40,
        categorySummary: [],
        reports: [],
        activityProfile,
      },
    });

    const abuseBullet = summary.bullets.find((b) => b.includes("AbuseIPDB confidence"));
    expect(abuseBullet).toContain("succeeded");
    expect(abuseBullet).toContain("possible compromise");
  });

  it("deduplicates merged bullet lists", () => {
    const merged = mergeBulletLists(
      ["Internal observation bonus applied.", "Hosted in RU · Cloud.ru."],
      ["Hosted in RU · Cloud.ru.", "No malicious detections or abuse reports from external sources."]
    );
    expect(merged).toHaveLength(3);
  });

  it("filters platform bullets that duplicate external vendor facts", () => {
    const external = ["87% AbuseIPDB confidence from 12 reports."];
    const platform = platformBriefBullets(
      ["87% AbuseIPDB confidence from 12 reports.", "Internal observation on production endpoints."],
      external
    );
    expect(platform).toHaveLength(1);
    expect(platform[0]).toContain("Internal observation");
  });
});
