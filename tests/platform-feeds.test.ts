import { describe, expect, it, beforeEach, vi } from "vitest";
import { isValidCveId, normalizeCveId } from "@/lib/platform-feeds/cve-id";
import {
  getPlatformFeedCounts,
  isOnKevCatalog,
  loadPlatformFeedSeed,
  replaceKevCatalog,
  resetPlatformFeedRegistry,
} from "@/lib/platform-feeds/registry";
import { syncPlatformFeeds, resetKevCatalogFreshness } from "@/lib/platform-feeds/sync";
import { SEED_KEV_ENTRIES } from "@/lib/platform-feeds/seed";
import { materializeVulnerabilityEvidence } from "@/lib/platform-feeds/materialize";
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

describe("syncPlatformFeeds KEV failure handling", () => {
  beforeEach(() => {
    resetPlatformFeedRegistry();
    resetKevCatalogFreshness();
  });

  it("retains a populated KEV catalog when a re-sync fetch fails", async () => {
    // Simulate a prior successful live sync: seed plus an extra live CVE.
    const liveEntry = { ...SEED_KEV_ENTRIES[0], cveId: "CVE-2099-0001" };
    replaceKevCatalog([...SEED_KEV_ENTRIES, liveEntry]);
    const before = getPlatformFeedCounts().kev;

    const originalFetch = global.fetch;
    global.fetch = vi.fn().mockRejectedValue(new Error("network down")) as typeof fetch;
    try {
      const summary = await syncPlatformFeeds([]);
      expect(summary.kevFetched).toBe(false);
      // The transient failure must not clobber the live catalog down to seed.
      expect(isOnKevCatalog("CVE-2099-0001")).toBe(true);
      expect(getPlatformFeedCounts().kev).toBe(before);
    } finally {
      global.fetch = originalFetch;
    }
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
