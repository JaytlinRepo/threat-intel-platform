import { describe, expect, it } from "vitest";
import {
  classifyAbuseIPDBActivity,
  classifyAbuseIPDBActivityFromReportClaims,
  hasSevereBlockedActivity,
  isFailedLowImpactActivity,
  isFailedMidImpactActivity,
  parseReportClaimToRow,
} from "../lib/connectors/abuseipdb-activity";
import type { AbuseIPDBReportRow } from "../lib/connectors/abuseipdb-types";

function report(comment: string, categoryNames: string[] = []): AbuseIPDBReportRow {
  return { reportedAt: new Date().toISOString(), comment, categoryIds: [], categoryNames };
}

describe("classifyAbuseIPDBActivity", () => {
  it("identifies SSH brute-force with failed/blocked disposition", () => {
    const profile = classifyAbuseIPDBActivity([
      report("Failed password for root from 45.148.10.141 port 52344 ssh2", ["Brute-Force", "SSH"]),
      report("Invalid user admin — sshd preauth disconnect", ["Brute-Force", "SSH"]),
      report("Jul 20 fail2ban banned repeated auth failures", ["SSH"]),
    ]);
    expect(profile).not.toBeNull();
    expect(profile!.activities[0]?.type).toBe("credential_bruteforce");
    expect(profile!.disposition).toBe("failed");
    expect(profile!.failedCount).toBe(3);
    expect(profile!.summary).toContain("failed/blocked");
  });

  it("flags a successful login as succeeded, not failed", () => {
    const profile = classifyAbuseIPDBActivity([
      report("Accepted password for oracle — session opened, host compromised"),
    ]);
    expect(profile!.disposition).toBe("succeeded");
    expect(profile!.succeededCount).toBe(1);
  });

  it("reports mixed disposition when both markers appear", () => {
    const profile = classifyAbuseIPDBActivity([
      report("Failed password for root"),
      report("Accepted password for admin, logged in"),
    ]);
    expect(profile!.disposition).toBe("mixed");
  });

  it("classifies port scanning and web-app attacks by type", () => {
    const scan = classifyAbuseIPDBActivity([report("Port scan detected across 40 ports", ["Port Scan"])]);
    expect(scan!.activities[0]?.type).toBe("port_scan");

    const web = classifyAbuseIPDBActivity([report("GET /wp-login.php and sql injection attempt", ["Web App Attack"])]);
    expect(web!.activities.some((a) => a.type === "web_app_attack")).toBe(true);
  });

  it("uses category names when comments are empty (disposition unknown)", () => {
    const profile = classifyAbuseIPDBActivity(
      [report("", ["Brute-Force", "SSH"])],
      [{ id: 18, name: "Brute-Force", count: 5 }]
    );
    expect(profile!.activities[0]?.type).toBe("credential_bruteforce");
    expect(profile!.disposition).toBe("unknown");
  });

  it("returns null when there is nothing to classify", () => {
    expect(classifyAbuseIPDBActivity([])).toBeNull();
    expect(classifyAbuseIPDBActivity([report("", [])])).toBeNull();
  });
});

describe("parseReportClaimToRow", () => {
  it("parses categories, reporter, and comment from a report claim", () => {
    const row = parseReportClaimToRow(
      "AbuseIPDB report: Brute-Force, SSH · reporter US — Failed password for root port 52344 ssh2"
    );
    expect(row).not.toBeNull();
    expect(row!.categoryNames).toEqual(["Brute-Force", "SSH"]);
    expect(row!.reporterCountryCode).toBe("US");
    expect(row!.comment).toBe("Failed password for root port 52344 ssh2");
  });

  it("returns null for a non-report claim string", () => {
    expect(parseReportClaimToRow("AbuseIPDB: 100% abuse confidence")).toBeNull();
    expect(parseReportClaimToRow("VirusTotal: 5 malicious")).toBeNull();
  });

  it("carries the supplied reportedAt", () => {
    const row = parseReportClaimToRow("AbuseIPDB report: SSH — Invalid user", "2026-07-20T00:00:00Z");
    expect(row!.reportedAt).toBe("2026-07-20T00:00:00Z");
  });
});

describe("classifyAbuseIPDBActivityFromReportClaims", () => {
  it("re-derives a failed brute-force profile from persisted report claims", () => {
    const profile = classifyAbuseIPDBActivityFromReportClaims([
      "AbuseIPDB report: Brute-Force, SSH · reporter US — Failed password for root ssh2",
      "AbuseIPDB report: Brute-Force, SSH · reporter DE — Invalid user admin, sshd preauth disconnect",
    ]);
    expect(profile).not.toBeNull();
    expect(profile!.activities[0]?.type).toBe("credential_bruteforce");
    expect(profile!.disposition).toBe("failed");
  });

  it("returns null when no strings are report claims", () => {
    expect(
      classifyAbuseIPDBActivityFromReportClaims(["AbuseIPDB: 90% abuse confidence", "GreyNoise: benign"])
    ).toBeNull();
  });
});

describe("isFailedLowImpactActivity", () => {
  it("is true for blocked brute-force / scanning", () => {
    const profile = classifyAbuseIPDBActivity([
      report("Failed password for root", ["Brute-Force", "SSH"]),
      report("Port scan detected", ["Port Scan"]),
    ]);
    expect(isFailedLowImpactActivity(profile!)).toBe(true);
  });

  it("is false when a higher-impact activity dominates", () => {
    const profile = classifyAbuseIPDBActivity([
      report("exploit attempt CVE-2021-44228 log4shell — connection refused", ["Exploited Host"]),
      report("Failed password for root", ["Brute-Force"]),
    ]);
    expect(isFailedLowImpactActivity(profile!)).toBe(false);
  });

  it("is false when disposition is not failed", () => {
    const profile = classifyAbuseIPDBActivity([
      report("Accepted password for oracle, session opened", ["Brute-Force"]),
    ]);
    expect(isFailedLowImpactActivity(profile!)).toBe(false);
  });
});

describe("isFailedMidImpactActivity", () => {
  it("is true for a blocked web-app/exploit attempt (with brute-force)", () => {
    const profile = classifyAbuseIPDBActivity([
      report("exploit attempt CVE-2021-44228 log4shell — connection refused", ["Exploited Host"]),
      report("Failed password for root", ["Brute-Force"]),
    ]);
    // The low tier bails (exploit isn't low), the mid tier catches it.
    expect(isFailedLowImpactActivity(profile!)).toBe(false);
    expect(isFailedMidImpactActivity(profile!)).toBe(true);
  });

  it("is false for pure brute-force / scanning (that's the low tier)", () => {
    const profile = classifyAbuseIPDBActivity([
      report("Failed password for root", ["Brute-Force", "SSH"]),
      report("Port scan detected", ["Port Scan"]),
    ]);
    expect(isFailedMidImpactActivity(profile!)).toBe(false);
  });

  it("is false when disposition is not failed", () => {
    const profile = classifyAbuseIPDBActivity([
      report("SQL injection succeeded, dumped users table", ["Web App Attack"]),
    ]);
    expect(isFailedMidImpactActivity(profile!)).toBe(false);
  });

  it("is false when a severe vector (DDoS) is present below the top two", () => {
    // Dominant activities are web-app + brute-force (dampenable), but a DDoS vector
    // ranked below them with material hits must veto the dampener — a live flood is
    // impactful regardless of "attempt" framing (the 107.189.30.69 multi-vector shape).
    const profile = classifyAbuseIPDBActivity([
      report("GET /wp-login.php sql injection attempt — request blocked", ["Web App Attack"]),
      report("GET /admin xss attempt blocked", ["Web App Attack"]),
      report("POST /xmlrpc.php brute — connection refused", ["Web App Attack"]),
      report("Failed password for root ssh2", ["Brute-Force"]),
      report("Invalid user admin — sshd preauth disconnect", ["Brute-Force"]),
      report("Failed password for oracle ssh2", ["Brute-Force"]),
      report("syn flood detected — connection refused", ["DDoS Attack"]),
      report("udp flood amplification — dropped", ["DDoS Attack"]),
    ]);
    expect(hasSevereBlockedActivity(profile!)).toBe(true);
    expect(isFailedMidImpactActivity(profile!)).toBe(false);
  });

  it("still fires when a lone stray severe hit is below the material threshold", () => {
    // A single spurious severe match (<2 hits) must not keep a genuine failed
    // web-app IP off the milder dampener.
    const profile = classifyAbuseIPDBActivity([
      report("GET /wp-login.php sql injection attempt — request blocked", ["Web App Attack"]),
      report("GET /admin xss attempt blocked", ["Web App Attack"]),
      report("Failed password for root ssh2", ["Brute-Force"]),
      report("single referrer spam note — dropped", ["Spam"]),
    ]);
    expect(hasSevereBlockedActivity(profile!)).toBe(false);
    expect(isFailedMidImpactActivity(profile!)).toBe(true);
  });
});

describe("hasSevereBlockedActivity", () => {
  it("vetoes low-impact dampening when spam appears below the dominant scanning", () => {
    const profile = classifyAbuseIPDBActivity([
      report("Failed password for root ssh2", ["Brute-Force"]),
      report("Invalid user admin — sshd preauth disconnect", ["Brute-Force"]),
      report("Failed password for oracle ssh2", ["Brute-Force"]),
      report("port scan detected — dropped", ["Port Scan"]),
      report("host scan blocked", ["Port Scan"]),
      report("comment spam blocked", ["Spam"]),
      report("form spam rejected", ["Spam"]),
    ]);
    expect(hasSevereBlockedActivity(profile!)).toBe(true);
    expect(isFailedLowImpactActivity(profile!)).toBe(false);
  });

  it("surfaces the severe label in the profile summary so the stamped path can see it", () => {
    const profile = classifyAbuseIPDBActivity([
      report("GET /wp-login.php sql injection attempt — request blocked", ["Web App Attack"]),
      report("GET /admin xss attempt blocked", ["Web App Attack"]),
      report("GET /phpmyadmin sql injection — blocked", ["Web App Attack"]),
      report("Failed password for root ssh2", ["Brute-Force"]),
      report("Invalid user admin — sshd preauth disconnect", ["Brute-Force"]),
      report("syn flood detected — connection refused", ["DDoS Attack"]),
      report("udp flood amplification — dropped", ["DDoS Attack"]),
    ]);
    // DDoS is ranked below the top two but is surfaced in the summary head.
    expect(profile!.summary).toContain("denial-of-service");
  });
});
