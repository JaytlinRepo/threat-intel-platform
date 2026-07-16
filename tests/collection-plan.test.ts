import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildCollectionPlan } from "@/lib/collection-plan";
import type { IntegrationKind, IntelligenceRequirement } from "@/lib/types";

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

// The four live PIRs from the Intelligence tab.
const REQUIREMENTS: IntelligenceRequirement[] = [
  { id: "pir_1", pir: "PIR-1: APT targeting our sector", description: "State-sponsored espionage targeting financial services.", priority: "p0", owner: "Kira", active: true },
  { id: "pir_2", pir: "PIR-2: Ransomware initial access brokers", description: "Initial access brokers selling access to financial services.", priority: "p0", owner: "Kira", active: true },
  { id: "pir_3", pir: "PIR-3: Supply chain compromise indicators", description: "Vendor and service-provider compromises with downstream impact.", priority: "p1", owner: "Kira", active: true },
  { id: "pir_4", pir: "PIR-4: Insider recruitment / dark forum mentions", description: "Mentions of our brand, employees, or systems in cybercriminal forums.", priority: "p2", owner: "Kira", active: true },
];

describe("buildCollectionPlan (walkthrough on the live PIRs)", () => {
  it("ranks collection gaps by priority-weighted impact and writes the plan", () => {
    const plan = buildCollectionPlan({ requirements: REQUIREMENTS, availableKinds: AVAILABLE });

    writeFileSync(
      "/tmp/collection-plan.json",
      JSON.stringify(
        {
          coverage: `${plan.requirementsFullyCovered} of ${plan.requirementsTotal} requirements fully covered`,
          recommendations: plan.recommendations.map((r) => ({
            add: r.label,
            impact: `covers ${r.blockedRequirements.length} requirement(s): ${r.blockedRequirements
              .map((b) => `${b.pir.split(":")[0]} (${b.priority.toUpperCase()})`)
              .join(", ")}`,
            impactScore: r.impactScore,
            status: r.connectorAvailable ? "connector available" : "no source yet — collection gap",
            remedy: r.remedy,
          })),
        },
        null,
        2
      )
    );

    expect(plan.requirementsFullyCovered).toBe(1); // only PIR-1
    // Dark-web is highest impact: blocks PIR-2 (P0) + PIR-4 (P2) = 3 + 1 = 4.
    expect(plan.recommendations[0]!.archetype).toBe("dark_web");
    expect(plan.recommendations[0]!.impactScore).toBe(4);
    expect(plan.recommendations[0]!.blockedRequirements).toHaveLength(2);
    // Supply-chain next: PIR-3 (P1) = 2.
    expect(plan.recommendations[1]!.archetype).toBe("supply_chain");
    expect(plan.recommendations[1]!.impactScore).toBe(2);
    // Both are genuine collection gaps (no connector exists yet).
    expect(plan.recommendations.every((r) => r.connectorAvailable === false)).toBe(true);
  });
});
