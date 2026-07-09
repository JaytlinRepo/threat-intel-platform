/**
 * Observation-aware web-query replanning for the research loop (PLAN step).
 */

import type { ResearchGoalVerification } from "./types";
import {
  buildTermDefinitionWebSearchQuery,
  isLookupTermDefinitionQuestion,
  resolveLookupTermDefinitionLabel,
} from "../term-definition-question";

const BROADEN_SUFFIXES = [
  "threat intelligence report",
  "security advisory analysis",
  "MITRE ATT&CK reference",
];

function normalizeQuery(query: string): string {
  return query.trim().toLowerCase().replace(/\s+/g, " ");
}

export function replanWebSearchQuery(input: {
  question: string;
  currentQuery: string;
  verification: ResearchGoalVerification;
  priorQueries: string[];
}): string | null {
  const needsWeb = input.verification.missing.some((label) =>
    label.toLowerCase().includes("open-web")
  );
  if (!needsWeb) return null;

  const seen = new Set(input.priorQueries.map(normalizeQuery));
  const base = input.currentQuery.trim();

  if (isLookupTermDefinitionQuestion(input.question)) {
    const term = resolveLookupTermDefinitionLabel(input.question);
    if (term) {
      const termSuffixes = [
        buildTermDefinitionWebSearchQuery(term),
        `${term} security explained`,
        `${term} what is`,
      ];
      for (const candidate of termSuffixes) {
        if (!seen.has(normalizeQuery(candidate))) return candidate;
      }
    }
  }

  for (const suffix of BROADEN_SUFFIXES) {
    const candidate = `${base} ${suffix}`.replace(/\s+/g, " ").trim();
    if (!seen.has(normalizeQuery(candidate))) {
      return candidate;
    }
  }

  const fallback = `${input.question.trim()} threat intelligence`.replace(/\s+/g, " ").trim();
  if (!seen.has(normalizeQuery(fallback))) {
    return fallback;
  }

  return null;
}
