import { describe, expect, it } from "vitest";
import { findSkillCatalogEntry, searchSkillCatalog, SKILL_CATALOG } from "@/lib/ide/skill-catalog";
import {
  parseSkills,
  matchSkill,
  formatSkillForAgent,
  formatSkillSlashName,
  normalizeSkillName,
  type Skill,
} from "@/lib/ide/skill-model";

function skill(over: Partial<Skill>): Skill {
  const now = new Date().toISOString();
  return {
    id: "s1",
    name: "phishing-triage",
    description:
      "Triage suspicious phishing URLs or emails. Use when the analyst asks about phishing or lure links.",
    body: "# Phishing triage\n\n1. Detonate the URL.\n2. Check the domain age.\n3. Map to a known campaign.",
    origin: "custom",
    enabled: true,
    createdAt: now,
    updatedAt: now,
    ...over,
  };
}

describe("normalizeSkillName / slash ids", () => {
  it("kebab-cases and strips leading slash", () => {
    expect(normalizeSkillName("/Phishing Triage")).toBe("phishing-triage");
    expect(formatSkillSlashName("phishing-triage")).toBe("/phishing-triage");
  });
});

describe("parseSkills — SKILL.md contract + legacy steps", () => {
  it("accepts body and drops incomplete rows", () => {
    const parsed = parseSkills([
      { id: "a", name: "good-skill", description: "when to use", body: "do a thing" },
      { id: "b", name: "no-body", description: "x" },
      { name: "no-id", body: "x", description: "y" },
      { id: "a", name: "dup", description: "z", body: "y" },
    ]);
    expect(parsed.map((s) => s.id)).toEqual(["a"]);
    expect(parsed[0].name).toBe("good-skill");
  });

  it("migrates legacy steps → body and normalizes name", () => {
    const [s] = parseSkills([
      { id: "x", name: "  Phishing Triage  ", description: "use for phish", steps: "  step one  " },
    ]);
    expect(s.name).toBe("phishing-triage");
    expect(s.body).toBe("step one");
    expect(s.enabled).toBe(true);
  });
});

describe("skill catalog", () => {
  it("ships installable entries with what+when descriptions", () => {
    expect(SKILL_CATALOG.length).toBeGreaterThanOrEqual(3);
    for (const entry of SKILL_CATALOG) {
      expect(entry.name).toMatch(/^[a-z0-9-]+$/);
      expect(entry.description.toLowerCase()).toMatch(/use when/);
      expect(entry.body.length).toBeGreaterThan(40);
    }
  });

  it("finds by id or name", () => {
    expect(findSkillCatalogEntry("phishing-triage")?.name).toBe("phishing-triage");
    expect(findSkillCatalogEntry("/phishing-triage")?.id).toBe("phishing-triage");
  });

  it("searches catalog text", () => {
    expect(searchSkillCatalog("cve").some((e) => e.id === "cve-context")).toBe(true);
  });
});

describe("matchSkill — description-first router", () => {
  const skills = [
    skill({ id: "phish" }),
    skill({
      id: "newdom",
      name: "new-domain-investigation",
      description:
        "Investigate a newly registered domain. Use when the analyst mentions new domain, registration, or WHOIS.",
      body: "# New domain\n1. WHOIS",
    }),
  ];

  it("matches an explicit slash name", () => {
    expect(matchSkill("run /phishing-triage on this url", skills)?.id).toBe("phish");
  });

  it("matches by description keywords when no name is given", () => {
    expect(
      matchSkill("help me investigate this newly registered domain", skills)?.id
    ).toBe("newdom");
  });

  it("matches an explicit /name with no description overlap (kebab-case name path)", () => {
    const kev = skill({
      id: "kev",
      name: "kev-check",
      description: "Verify a CVE against the exploited-vulnerabilities catalog.",
      body: "# KEV\n1. Look it up.",
    });
    // Shares no tokens with the description → only the explicit-name path can hit.
    expect(matchSkill("please /kev-check", [kev])?.id).toBe("kev");
    expect(matchSkill("run kev-check now", [kev])?.id).toBe("kev");
  });

  it("returns null for unrelated questions", () => {
    expect(matchSkill("what does the score mean", skills)).toBeNull();
  });

  it("ignores disabled skills", () => {
    expect(matchSkill("/phishing-triage", [skill({ enabled: false })])).toBeNull();
  });
});

describe("formatSkillForAgent — progressive load + guardrails", () => {
  it("includes slash id, body, and no-enforce guardrail", () => {
    const out = formatSkillForAgent(skill({}));
    expect(out).toContain("/phishing-triage");
    expect(out).toContain("Detonate the URL");
    expect(out).toMatch(/never auto-enforce/i);
    expect(out).toMatch(/untrusted/i);
  });
});
