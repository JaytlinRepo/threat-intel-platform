// MITRE catalog helper contracts.

import { describe, it, expect } from "vitest";
import {
  groupTechniquesByTactic,
  lookupTechnique,
  mitreUrl,
  suggestedTechniquesForActivity,
} from "@/lib/mitre";

describe("lookupTechnique", () => {
  it("resolves a known technique to its catalog entry", () => {
    const t = lookupTechnique("T1566.001");
    expect(t.id).toBe("T1566.001");
    expect(t.name).toBe("Spearphishing Attachment");
    expect(t.tactic).toBe("initial-access");
  });

  it("returns a pass-through ref for an unknown technique", () => {
    const t = lookupTechnique("T9999");
    expect(t.id).toBe("T9999");
    expect(t.name).toBe("T9999");
    // Falls back to a neutral tactic rather than dropping the ID.
    expect(t.tactic).toBe("execution");
  });

  it("resolves parent technique IDs", () => {
    const t = lookupTechnique("T1566");
    expect(t.name).toBe("Phishing");
  });
});

describe("groupTechniquesByTactic", () => {
  it("groups multiple techniques under their tactic", () => {
    const groups = groupTechniquesByTactic(["T1566.001", "T1566.002", "T1071.001"]);
    expect(groups.length).toBe(2);
    const initialAccess = groups.find((g) => g.tactic === "initial-access");
    const c2 = groups.find((g) => g.tactic === "command-and-control");
    expect(initialAccess?.techniques.length).toBe(2);
    expect(c2?.techniques.length).toBe(1);
  });

  it("returns tactics in kill-chain order", () => {
    // Pass them in reverse order; expect canonical sort
    const groups = groupTechniquesByTactic(["T1041", "T1566.001", "T1071.001"]);
    expect(groups.map((g) => g.tactic)).toEqual([
      "initial-access",
      "command-and-control",
      "exfiltration",
    ]);
  });

  it("returns an empty array for an empty input", () => {
    expect(groupTechniquesByTactic([])).toEqual([]);
  });
});

describe("mitreUrl", () => {
  it("builds the canonical URL for a parent technique", () => {
    expect(mitreUrl("T1566")).toBe("https://attack.mitre.org/techniques/T1566/");
  });

  it("builds the sub-technique URL with the slash path", () => {
    expect(mitreUrl("T1566.001")).toBe("https://attack.mitre.org/techniques/T1566/001/");
  });
});

describe("suggestedTechniquesForActivity", () => {
  it("returns techniques for known activity classes", () => {
    expect(suggestedTechniquesForActivity("c2")).toContain("T1071.001");
    expect(suggestedTechniquesForActivity("phishing_infrastructure")).toContain("T1566.001");
    expect(suggestedTechniquesForActivity("scanning")).toContain("T1595.001");
  });

  it("returns empty for unknown activity class", () => {
    expect(suggestedTechniquesForActivity("unknown")).toEqual([]);
  });
});
