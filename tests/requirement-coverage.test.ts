import { describe, expect, it } from "vitest";
import {
  neededArchetypesForRequirement,
  recommendCoverageForRequirement,
} from "@/lib/requirement-coverage";
import type { IntegrationKind, IntelligenceRequirement } from "@/lib/types";

// A realistic tenant: baseline enrichment + commercial intel + sector sharing +
// detection connectors — but NO dark-web or supply-chain source.
const AVAILABLE: IntegrationKind[] = [
  "virustotal",
  "abuseipdb",
  "greynoise",
  "alienvault_otx",
  "abuse_ch",
  "mandiant",
  "recorded_future",
  "misp",
  "sector_isac",
  "splunk_es",
  "defender_xdr",
  "crowdstrike_falcon",
];

function pir(over: Partial<IntelligenceRequirement>): IntelligenceRequirement {
  return {
    id: "pir_x",
    pir: "PIR",
    description: "",
    priority: "p1",
    owner: "Kira",
    active: true,
    ...over,
  };
}

describe("recommendCoverageForRequirement", () => {
  it("flags supply-chain requirements as a genuine collection gap (no connector exists)", () => {
    const cov = recommendCoverageForRequirement({
      requirement: pir({
        id: "pir_3",
        pir: "PIR-3: Supply chain compromise indicators",
        description: "Vendor and service-provider compromises with downstream impact.",
      }),
      availableKinds: AVAILABLE,
    });
    expect(cov.fullyCovered).toBe(false);
    const gap = cov.gaps.find((g) => g.archetype === "supply_chain");
    expect(gap).toBeTruthy();
    expect(gap!.connectorAvailable).toBe(false); // no source exists yet
  });

  it("flags dark-forum / insider requirements as a dark-web gap", () => {
    const cov = recommendCoverageForRequirement({
      requirement: pir({
        id: "pir_4",
        pir: "PIR-4: Insider recruitment / dark forum mentions",
        description: "Mentions of our brand, employees, or systems in cybercriminal forums.",
      }),
      availableKinds: AVAILABLE,
    });
    expect(cov.gaps.some((g) => g.archetype === "dark_web")).toBe(true);
  });

  it("marks an APT-sector requirement fully covered when commercial + sector sharing are available", () => {
    const cov = recommendCoverageForRequirement({
      requirement: pir({
        id: "pir_1",
        pir: "PIR-1: APT targeting our sector",
        description: "State-sponsored espionage targeting financial services.",
      }),
      availableKinds: AVAILABLE,
    });
    expect(cov.needed).toContain("commercial_intel");
    expect(cov.fullyCovered).toBe(true);
  });

  it("surfaces a dark-web gap on ransomware IAB even with commercial intel connected", () => {
    const cov = recommendCoverageForRequirement({
      requirement: pir({
        id: "pir_2",
        pir: "PIR-2: Ransomware initial access brokers",
        description: "Initial access brokers selling access to financial services.",
      }),
      availableKinds: AVAILABLE,
    });
    expect(cov.covered).toContain("commercial_intel");
    expect(cov.gaps.some((g) => g.archetype === "dark_web")).toBe(true);
  });

  it("uses the match rule when present (tag_in dark-web → dark_web)", () => {
    const needed = neededArchetypesForRequirement(
      pir({
        pir: "Custom",
        description: "no keywords here",
        matchRule: { combinator: "OR", conditions: [{ kind: "tag_in", values: ["dark-web"] }] },
      })
    );
    expect(needed).toContain("dark_web");
  });

  it("treats CVE/KEV and OSINT reputation as built-in (never a gap)", () => {
    const cov = recommendCoverageForRequirement({
      requirement: pir({
        pir: "KEV exposure",
        description: "kev-linked exploited vulnerabilities",
        matchRule: { combinator: "AND", conditions: [{ kind: "kev_linked" }] },
      }),
      availableKinds: [],
    });
    expect(cov.covered).toContain("vulnerability_intel");
    expect(cov.gaps.some((g) => g.archetype === "vulnerability_intel")).toBe(false);
  });
});
