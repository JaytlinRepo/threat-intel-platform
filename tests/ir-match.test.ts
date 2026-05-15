// IR match engine contracts. Asserts that the new data-driven engine matches
// the same indicators the legacy hardcoded heuristic used to match, plus the
// AND/OR combinator semantics and every condition kind.

import { describe, it, expect } from "vitest";
import { evaluateRule, matchingIRs } from "@/lib/ir-match";
import type { IRMatchRule, IntelligenceRequirement } from "@/lib/types";
import { makeIndicator } from "./fixtures";

const aptRule: IRMatchRule = {
  combinator: "OR",
  conditions: [{ kind: "threat_group_in", values: ["tg_apt29", "tg_volt"] }],
};

const ransomwareRule: IRMatchRule = {
  combinator: "OR",
  conditions: [
    {
      kind: "activity_class_in",
      values: [
        "malware_distribution",
        "phishing_infrastructure",
        "credential_harvesting",
        "exploit_kit",
      ],
    },
    { kind: "threat_group_in", values: ["tg_ta505", "tg_fin7"] },
  ],
};

describe("evaluateRule — combinator semantics", () => {
  it("OR matches when any condition matches", () => {
    const indicator = makeIndicator({ threatGroupIds: ["tg_apt29"] });
    expect(evaluateRule(aptRule, indicator)).toBe(true);
  });

  it("OR doesn't match when no condition matches", () => {
    const indicator = makeIndicator({ threatGroupIds: ["tg_unrelated"] });
    expect(evaluateRule(aptRule, indicator)).toBe(false);
  });

  it("AND matches only when every condition matches", () => {
    const rule: IRMatchRule = {
      combinator: "AND",
      conditions: [
        { kind: "threat_group_in", values: ["tg_apt29"] },
        { kind: "internal_observed", value: true },
      ],
    };
    const both = makeIndicator({ threatGroupIds: ["tg_apt29"], internalObservation: true });
    const onlyGroup = makeIndicator({ threatGroupIds: ["tg_apt29"], internalObservation: false });
    expect(evaluateRule(rule, both)).toBe(true);
    expect(evaluateRule(rule, onlyGroup)).toBe(false);
  });

  it("empty conditions list matches nothing (footgun-safe default)", () => {
    const rule: IRMatchRule = { combinator: "OR", conditions: [] };
    const indicator = makeIndicator();
    expect(evaluateRule(rule, indicator)).toBe(false);
  });
});

describe("evaluateRule — condition kinds", () => {
  it("threat_group_in matches intersection of indicator.threatGroupIds and values", () => {
    const indicator = makeIndicator({ threatGroupIds: ["tg_apt29", "tg_other"] });
    expect(
      evaluateRule(
        { combinator: "OR", conditions: [{ kind: "threat_group_in", values: ["tg_apt29"] }] },
        indicator
      )
    ).toBe(true);
  });

  it("activity_class_in matches when indicator.activityClass is in values", () => {
    const phishing = makeIndicator({ activityClass: "phishing_infrastructure" });
    const c2 = makeIndicator({ activityClass: "c2" });
    const rule: IRMatchRule = {
      combinator: "OR",
      conditions: [{ kind: "activity_class_in", values: ["phishing_infrastructure"] }],
    };
    expect(evaluateRule(rule, phishing)).toBe(true);
    expect(evaluateRule(rule, c2)).toBe(false);
  });

  it("technique_in matches when indicator.mitreTechniques intersects values", () => {
    const indicator = makeIndicator({ mitreTechniques: ["T1566.001", "T1071.001"] });
    const rule: IRMatchRule = {
      combinator: "OR",
      conditions: [{ kind: "technique_in", values: ["T1566.001"] }],
    };
    expect(evaluateRule(rule, indicator)).toBe(true);
  });

  it("technique_in returns false when indicator has no techniques", () => {
    const indicator = makeIndicator({ mitreTechniques: undefined });
    const rule: IRMatchRule = {
      combinator: "OR",
      conditions: [{ kind: "technique_in", values: ["T1566.001"] }],
    };
    expect(evaluateRule(rule, indicator)).toBe(false);
  });

  it("tag_in matches when indicator.tags intersects values", () => {
    const indicator = makeIndicator({ tags: ["beacon", "long-haul"] });
    const rule: IRMatchRule = {
      combinator: "OR",
      conditions: [{ kind: "tag_in", values: ["long-haul", "burst"] }],
    };
    expect(evaluateRule(rule, indicator)).toBe(true);
  });

  it("indicator_type_in matches by indicator.type", () => {
    const ip = makeIndicator({ type: "ip" });
    const domain = makeIndicator({ type: "domain" });
    const rule: IRMatchRule = {
      combinator: "OR",
      conditions: [{ kind: "indicator_type_in", values: ["ip"] }],
    };
    expect(evaluateRule(rule, ip)).toBe(true);
    expect(evaluateRule(rule, domain)).toBe(false);
  });

  it("internal_observed compares exact boolean", () => {
    const internal = makeIndicator({ internalObservation: true });
    const external = makeIndicator({ internalObservation: false });
    const trueRule: IRMatchRule = {
      combinator: "OR",
      conditions: [{ kind: "internal_observed", value: true }],
    };
    expect(evaluateRule(trueRule, internal)).toBe(true);
    expect(evaluateRule(trueRule, external)).toBe(false);
  });
});

describe("matchingIRs", () => {
  const apt: IntelligenceRequirement = {
    id: "ir_apt",
    pir: "APT",
    description: "",
    priority: "p0",
    owner: "u",
    active: true,
    matchRule: aptRule,
  };
  const ransomware: IntelligenceRequirement = {
    id: "ir_ransom",
    pir: "Ransomware",
    description: "",
    priority: "p0",
    owner: "u",
    active: true,
    matchRule: ransomwareRule,
  };
  const inactive: IntelligenceRequirement = { ...apt, id: "ir_inactive", active: false };
  const ruleless: IntelligenceRequirement = {
    id: "ir_noRule",
    pir: "Empty",
    description: "",
    priority: "p1",
    owner: "u",
    active: true,
  };

  it("returns only IRs whose rule matches", () => {
    const indicator = makeIndicator({ threatGroupIds: ["tg_apt29"] });
    const matches = matchingIRs(indicator, [apt, ransomware, inactive]);
    expect(matches.map((m) => m.id)).toEqual(["ir_apt"]);
  });

  it("skips inactive IRs even if their rule would match", () => {
    const indicator = makeIndicator({ threatGroupIds: ["tg_apt29"] });
    const matches = matchingIRs(indicator, [inactive]);
    expect(matches).toEqual([]);
  });

  it("skips ruleless IRs (callers handle the legacy fallback separately)", () => {
    const indicator = makeIndicator();
    const matches = matchingIRs(indicator, [ruleless]);
    expect(matches).toEqual([]);
  });
});

describe("legacy-equivalence — engine matches the hardcoded heuristic", () => {
  // Indicators that the original triage-row heuristic matched, and the IRs
  // they should resolve to. If these break we've regressed the migration.
  it("indicator with threatGroupIds=[tg_apt29] still matches PIR-1", () => {
    const indicator = makeIndicator({ threatGroupIds: ["tg_apt29"] });
    expect(evaluateRule(aptRule, indicator)).toBe(true);
  });

  it("indicator with activityClass=phishing_infrastructure still matches PIR-2", () => {
    const indicator = makeIndicator({ activityClass: "phishing_infrastructure" });
    expect(evaluateRule(ransomwareRule, indicator)).toBe(true);
  });

  it("indicator with threatGroupIds=[tg_fin7] still matches PIR-2", () => {
    const indicator = makeIndicator({ threatGroupIds: ["tg_fin7"] });
    expect(evaluateRule(ransomwareRule, indicator)).toBe(true);
  });

  it("indicator that previously matched nothing still matches nothing", () => {
    const indicator = makeIndicator({
      threatGroupIds: [],
      activityClass: "scanning",
    });
    expect(evaluateRule(aptRule, indicator)).toBe(false);
    expect(evaluateRule(ransomwareRule, indicator)).toBe(false);
  });
});
