import { describe, expect, it } from "vitest";
import {
  abuseipdbGuiUrl,
  buildExternalIntelSummary,
  formatOtxAssessmentBullet,
  mergeBulletLists,
  platformBriefBullets,
  virustotalGuiUrl,
} from "@/lib/vendor-intel-snapshot";
import { classifyAbuseIPDBActivity } from "@/lib/connectors/abuseipdb-activity";
import type { AbuseIPDBReportRow } from "@/lib/connectors/abuseipdb-types";
import type { EnrichmentResult } from "@/lib/enrichment/types";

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

  it("shows the malicious/suspicious breakdown when VT reports a real split", () => {
    const summary = buildExternalIntelSummary({
      indicatorType: "ip",
      indicatorValue: "203.0.113.9",
      virustotalContext: {
        metadataSummary: "VirusTotal: 16 malicious · 2 suspicious · 43 harmless",
        peers: [],
      },
    });

    // Matches the Intelligence-tab decomposition rather than collapsing to
    // "18 of 91 flagged malicious or suspicious".
    expect(summary.bullets[0]).toContain("16 malicious · 2 suspicious");
    expect(summary.bullets[0]).not.toContain("flagged malicious or suspicious");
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

describe("formatOtxAssessmentBullet", () => {
  it("keeps structured markers and drops pulse title lists", () => {
    const bullet = formatOtxAssessmentBullet(
      "OTX: 3 community pulses · malware: Emotet · ATT&CK: T1071 · Spamhaus DROP; Some Long C2 Pulse Title; Another Pulse"
    );
    expect(bullet).toContain("3 community pulses");
    expect(bullet).toContain("malware: Emotet");
    expect(bullet).toContain("ATT&CK: T1071");
    expect(bullet).not.toContain("Spamhaus");
    expect(bullet).not.toContain("; ");
  });

  it("surfaces OTX bullets without pulse titles in external summary", () => {
    const enrichment: EnrichmentResult = {
      indicatorType: "ip",
      indicatorValue: "45.148.10.143",
      sources: [
        {
          kind: "alienvault_otx",
          displayName: "AlienVault OTX",
          vendor: "AT&T",
          status: "success",
          claims: [
            {
              externalId: "otx:1",
              indicatorType: "ip",
              indicatorValue: "45.148.10.143",
              claimType: "reputation_assertion",
              claimSummary:
                "OTX: 4 community pulses · malware: Cobalt Strike · ATT&CK: T1071 · Garbage Pulse A; Garbage Pulse B",
              sourceConfidence: 0.4,
              observedAt: "2026-07-01T00:00:00.000Z",
              assertedAt: "2026-07-01T00:00:00.000Z",
              signal: "supporting",
            },
          ],
        },
      ],
      claims: [],
      filledClaimTypes: ["reputation_assertion"],
      durationMs: 1,
    };
    const summary = buildExternalIntelSummary({
      indicatorType: "ip",
      indicatorValue: "45.148.10.143",
      enrichment,
    });
    const otxBullet = summary.bullets.find((b) => /OTX:/i.test(b));
    expect(otxBullet).toBeTruthy();
    expect(otxBullet).toContain("Cobalt Strike");
    expect(otxBullet).not.toContain("Garbage Pulse");
  });

  it("surfaces associated-file malware + date as Instant Assessment context", () => {
    const hash =
      "f7a8990967451895c005989eb9d865b1527b280fee281277e6febdd360e66297";
    const enrichment: EnrichmentResult = {
      indicatorType: "ip",
      indicatorValue: "46.151.182.31",
      sources: [
        {
          kind: "alienvault_otx",
          displayName: "AlienVault OTX",
          vendor: "AT&T",
          status: "success",
          claims: [
            {
              externalId: "otx:1",
              indicatorType: "ip",
              indicatorValue: "46.151.182.31",
              claimType: "reputation_assertion",
              claimSummary: "OTX: 43 community pulses",
              sourceConfidence: 0.3,
              observedAt: "2026-07-01T00:00:00.000Z",
              assertedAt: "2026-07-01T00:00:00.000Z",
              signal: "neutral",
            },
            {
              externalId: "otx:associated_files:ip:46.151.182.31",
              indicatorType: "ip",
              indicatorValue: "46.151.182.31",
              claimType: "document_reference",
              claimSummary:
                "Associated file f7a899096745…e66297 · seen 2026-05-30 · ConnectWise — co-occurrence context, not a verdict on this indicator",
              sourceConfidence: 0.4,
              observedAt: "2026-05-30T01:37:44.000Z",
              assertedAt: "2026-05-30T01:37:44.000Z",
              signal: "neutral",
              hints: {
                associatedIndicators: [
                  {
                    type: "hash_sha256",
                    value: hash,
                    relation: "associated file",
                    observedAt: "2026-05-30T01:37:44",
                    malwareFamily: "ConnectWise",
                  },
                ],
                malwareFamilies: ["ConnectWise"],
              },
            },
          ],
        },
      ],
      claims: [],
      filledClaimTypes: ["reputation_assertion", "document_reference"],
      durationMs: 1,
    };
    const summary = buildExternalIntelSummary({
      indicatorType: "ip",
      indicatorValue: "46.151.182.31",
      enrichment,
    });
    const fileBullet = summary.bullets.find((b) => /Associated file/i.test(b));
    expect(fileBullet).toMatch(/seen 2026-05-30/);
    expect(fileBullet).toMatch(/ConnectWise/);
    expect(fileBullet).toMatch(/not a verdict/i);
  });
});
