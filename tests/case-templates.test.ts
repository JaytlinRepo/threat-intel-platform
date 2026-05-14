// Case templates (§9.8). Five patterns that give the analyst a structured
// starting point without locking them in.

import { describe, it, expect } from "vitest";
import { CASE_TEMPLATES, getTemplate } from "@/lib/case-templates";
import type { CaseTemplateKind } from "@/lib/types";

describe("Case templates", () => {
  it("ships five templates covering the §9.8 patterns", () => {
    expect(CASE_TEMPLATES).toHaveLength(5);
    const kinds = CASE_TEMPLATES.map((t) => t.kind);
    const expected: CaseTemplateKind[] = [
      "phishing_infrastructure",
      "ransomware_indicator",
      "nation_state_activity",
      "supply_chain_compromise",
      "insider_threat",
    ];
    for (const k of expected) {
      expect(kinds).toContain(k);
    }
  });

  it("each template carries the required fields", () => {
    for (const t of CASE_TEMPLATES) {
      expect(typeof t.name).toBe("string");
      expect(typeof t.tagline).toBe("string");
      expect(typeof t.description).toBe("string");
      expect(t.analyticalQuestions.length).toBeGreaterThan(0);
      expect(t.typicalActions.length).toBeGreaterThan(0);
      expect(["routine", "elevated", "critical"]).toContain(t.defaultSeverity);
    }
  });

  it("ransomware + nation-state default to critical", () => {
    expect(getTemplate("ransomware_indicator")!.defaultSeverity).toBe("critical");
    expect(getTemplate("nation_state_activity")!.defaultSeverity).toBe("critical");
  });

  it("getTemplate() returns undefined for an unknown kind", () => {
    expect(getTemplate("nope" as CaseTemplateKind)).toBeUndefined();
  });

  it("attaches at least one MITRE ATT&CK technique to each template", () => {
    for (const t of CASE_TEMPLATES) {
      expect(t.attackTechniques.length).toBeGreaterThan(0);
      for (const tech of t.attackTechniques) {
        expect(tech).toMatch(/T\d+/);
      }
    }
  });
});
