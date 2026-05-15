// Threat-group ATT&CK technique catalogue contract. Every technique seeded on
// a threat group must resolve via lib/mitre. Catches accidental typos in IDs
// + ensures the inline ThreatActorSnippet and detail-page sections stay in
// sync with the catalogue.

import { describe, it, expect } from "vitest";
import { seedThreatGroups } from "@/lib/seed";
import { groupTechniquesByTactic, lookupTechnique } from "@/lib/mitre";

describe("seedThreatGroups attackTechniques", () => {
  it("every seeded group has a non-empty technique list", () => {
    for (const g of seedThreatGroups) {
      expect(g.attackTechniques, `${g.canonicalName} should carry techniques`).toBeDefined();
      expect((g.attackTechniques ?? []).length).toBeGreaterThan(0);
    }
  });

  it("every seeded technique ID resolves to a catalogued ref", () => {
    for (const g of seedThreatGroups) {
      for (const id of g.attackTechniques ?? []) {
        const ref = lookupTechnique(id);
        // Catalogued entries have name !== id; pass-through entries have name === id.
        expect(ref.name, `${g.canonicalName}: ${id} should be in the MITRE catalog`).not.toBe(id);
      }
    }
  });

  it("groups by tactic in kill-chain order for the inline display", () => {
    const apt29 = seedThreatGroups.find((g) => g.id === "tg_apt29");
    const grouped = groupTechniquesByTactic(apt29!.attackTechniques!);
    // APT29 has initial-access + command-and-control + credential-access in
    // the seed; assert kill-chain order is preserved (init-access first).
    const tactics = grouped.map((g) => g.tactic);
    expect(tactics[0]).toBe("initial-access");
  });
});
