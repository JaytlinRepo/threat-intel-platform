// IR match engine — evaluates an IRMatchRule against an indicator. Data-driven
// replacement for the hardcoded heuristic that previously lived in
// triage-row.tsx. The rule lives on the IR (lib/types.ts) and is editable per
// company; this file just evaluates whatever the customer authored.
//
// No store reads, no side effects. Tested by tests/ir-match.test.ts.

import type {
  IRCondition,
  IRMatchRule,
  Indicator,
  IntelligenceRequirement,
} from "./types";

/**
 * Evaluate a single condition against an indicator. Each kind has its own
 * intersection / equality semantics; unknown kinds return false rather than
 * throwing so a stale UI rule doesn't crash the matcher.
 */
function evaluateCondition(condition: IRCondition, indicator: Indicator): boolean {
  switch (condition.kind) {
    case "threat_group_in":
      return indicator.threatGroupIds.some((g) => condition.values.includes(g));
    case "activity_class_in":
      return condition.values.includes(indicator.activityClass);
    case "technique_in": {
      const techniques = indicator.mitreTechniques ?? [];
      return techniques.some((t) => condition.values.includes(t));
    }
    case "tag_in":
      return indicator.tags.some((t) => condition.values.includes(t));
    case "indicator_type_in":
      return condition.values.includes(indicator.type);
  }
}

/**
 * Evaluate a rule against an indicator. Empty conditions list returns false
 * for both combinators — a rule that matches nothing is not the same as
 * "matches everything" (which would be a silent footgun).
 */
export function evaluateRule(rule: IRMatchRule, indicator: Indicator): boolean {
  if (rule.conditions.length === 0) return false;
  if (rule.combinator === "AND") {
    return rule.conditions.every((c) => evaluateCondition(c, indicator));
  }
  return rule.conditions.some((c) => evaluateCondition(c, indicator));
}

/**
 * Return the IRs an indicator matches. Only considers active IRs. IRs without
 * a `matchRule` fall through to the legacy hardcoded heuristic so unmigrated
 * seeds still resolve matches.
 */
export function computeIRMatches(
  indicator: Indicator,
  irs: IntelligenceRequirement[],
  _groups: { id: string; canonicalName: string }[]
): string[] {
  const matches: string[] = [];
  for (const ir of irs.filter((i) => i.active)) {
    if (ir.matchRule) {
      if (evaluateRule(ir.matchRule, indicator)) matches.push(ir.id);
      continue;
    }
    if (ir.id === "ir_apt_targeting_us") {
      if (indicator.threatGroupIds.some((g) => ["tg_apt29", "tg_volt"].includes(g))) {
        matches.push(ir.id);
      }
    }
    if (ir.id === "ir_ransomware_initial_access") {
      if (
        ["malware_distribution", "phishing_infrastructure", "credential_harvesting", "exploit_kit"].includes(
          indicator.activityClass
        ) || indicator.threatGroupIds.some((g) => ["tg_ta505", "tg_fin7"].includes(g))
      ) {
        matches.push(ir.id);
      }
    }
  }
  return matches;
}

/**
 * Return the IRs an indicator matches. Only considers active IRs with authored
 * match rules — use `computeIRMatches` when legacy heuristics are needed.
 */
export function matchingIRs(
  indicator: Indicator,
  irs: IntelligenceRequirement[]
): IntelligenceRequirement[] {
  const out: IntelligenceRequirement[] = [];
  for (const ir of irs) {
    if (!ir.active) continue;
    if (!ir.matchRule) continue;
    if (evaluateRule(ir.matchRule, indicator)) out.push(ir);
  }
  return out;
}
