/**
 * Private per-session outcome capture — "what did this turn out to be?"
 * Not community remarks; not the internal calibration ledger.
 */

export const LOOKUP_ANALYST_OUTCOMES = [
  "malicious",
  "benign",
  "false_positive",
  "inconclusive",
] as const;

export type LookupAnalystOutcome = (typeof LOOKUP_ANALYST_OUTCOMES)[number];

export const LOOKUP_ANALYST_OUTCOME_LABEL: Record<LookupAnalystOutcome, string> = {
  malicious: "Malicious",
  benign: "Benign",
  false_positive: "False positive",
  inconclusive: "Inconclusive",
};

export function isLookupAnalystOutcome(value: string): value is LookupAnalystOutcome {
  return (LOOKUP_ANALYST_OUTCOMES as readonly string[]).includes(value);
}

export function normalizeLookupAnalystOutcome(
  value: string | null | undefined
): LookupAnalystOutcome | null {
  if (!value) return null;
  return isLookupAnalystOutcome(value) ? value : null;
}
