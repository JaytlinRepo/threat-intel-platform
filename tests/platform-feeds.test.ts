import { describe, expect, it, beforeEach } from "vitest";
import { isValidCveId, normalizeCveId } from "@/lib/platform-feeds/cve-id";
import { resetPlatformFeedRegistry, loadPlatformFeedSeed } from "@/lib/platform-feeds/registry";
import {
  materializeVulnerabilityEvidence,
  mergeVulnerabilityEvidence,
} from "@/lib/platform-feeds/materialize";
import {
  buildTenantCveStateFromLinks,
  extractCveIdsFromIndicator,
  vulnerabilityIdForCve,
} from "@/lib/vulnerabilities/indicator-cve";
import { buildSeedIndicatorCveLinks } from "@/lib/seed-indicator-cve-links";
import { vulnerabilityLookupKey } from "@/lib/vulnerabilities/lookup";
import type { Indicator } from "@/lib/types";

describe("normalizeCveId", () => {
  it("uppercases and trims CVE ids", () => {
    expect(normalizeCveId(" cve-2024-3400 ")).toBe("CVE-2024-3400");
  });
});

describe("extractCveIdsFromIndicator", () => {
  it("reads CVE shorthand tags and inline description text", () => {
    const ids = extractCveIdsFromIndicator({
      tags: ["cve-2024-3400", "edge"],
      description: "Matches CVE-2024-3400 exploitation on GlobalProtect.",
    });
    expect(ids).toEqual(["CVE-2024-3400"]);
  });
});

describe("materializeVulnerabilityEvidence", () => {
  beforeEach(() => {
    resetPlatformFeedRegistry();
    loadPlatformFeedSeed();
  });

  it("materializes NVD, KEV, and EPSS rows for seeded CVEs", () => {
    const rows = materializeVulnerabilityEvidence("vuln_test", "CVE-2024-3400");
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => r.subjectKind === "vulnerability")).toBe(true);
  });
});

describe("mergeVulnerabilityEvidence", () => {
  beforeEach(() => {
    resetPlatformFeedRegistry();
    loadPlatformFeedSeed();
  });

  it("re-materializing unchanged evidence preserves the original rows and reports no change", () => {
    const first = mergeVulnerabilityEvidence([], "vuln_test", "CVE-2024-3400");
    expect(first.created).toBe(3);
    expect(first.updated).toBe(0);

    const second = mergeVulnerabilityEvidence(first.evidence, "vuln_test", "CVE-2024-3400");
    expect(second.created).toBe(0);
    expect(second.updated).toBe(0);

    // The store short-circuits on created === 0 && updated === 0, and the rows
    // keep their original assertedAt + chain of custody (append-only, §2).
    for (const row of first.evidence) {
      const preserved = second.evidence.find((e) => e.id === row.id);
      expect(preserved).toBe(row);
    }
  });

  it("replaces a platform row only when the reference fact actually changed", () => {
    const first = mergeVulnerabilityEvidence([], "vuln_test", "CVE-2024-3400");
    const staleRows = first.evidence.map((row) =>
      row.claimType === "known_exploited"
        ? { ...row, claimValue: "outdated KEV description" }
        : row
    );

    const merged = mergeVulnerabilityEvidence(staleRows, "vuln_test", "CVE-2024-3400");
    expect(merged.created).toBe(0);
    expect(merged.updated).toBe(1);
  });
});

describe("buildTenantCveStateFromLinks", () => {
  beforeEach(() => {
    resetPlatformFeedRegistry();
    loadPlatformFeedSeed();
  });

  it("materializes demo explicit indicator CVE links", () => {
    const indicator: Indicator = {
      id: "ind_007",
      type: "ip",
      value: "45.155.205.18",
      state: "published",
      createdAt: new Date().toISOString(),
      submittedBy: "u_test",
      sensitivity: "TLP:AMBER",
      activityClass: "exfiltration",
      tags: [],
      threatGroupIds: [],
      campaignIds: [],
      internalObservation: false,
      isMassScanner: false,
    };
    const { indicatorCveLinks, vulnerabilities, evidence } = buildTenantCveStateFromLinks(
      [indicator],
      buildSeedIndicatorCveLinks(),
      { trackedBy: "u_test" }
    );
    expect(indicatorCveLinks).toHaveLength(1);
    expect(indicatorCveLinks[0]!.relationshipType).toBe("post_exploitation");
    expect(vulnerabilities[0]!.cveId).toBe("CVE-2024-3400");
    expect(evidence.some((e) => e.claimType === "known_exploited")).toBe(true);
  });
});

describe("vulnerabilityLookupKey", () => {
  it("normalizes CVE ids for dedup", () => {
    expect(vulnerabilityLookupKey("cve-2024-3400")).toBe("CVE-2024-3400");
  });
});

describe("vulnerabilityIdForCve", () => {
  it("derives stable tenant ids from CVE", () => {
    expect(vulnerabilityIdForCve("CVE-2024-3400")).toBe("vuln_cve_2024_3400");
  });
});
