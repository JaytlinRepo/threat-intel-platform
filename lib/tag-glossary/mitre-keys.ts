// Official ATT&CK glossary key helpers (shared by DB + bundle lookup).

import { normalizeIndicatorTag } from "@/lib/indicator-curation";

/** Lookup keys for an ATT&CK technique id or name (T1595.001, t1595-001, …). */
export function mitreGlossaryKeys(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const keys = new Set<string>();
  const normalized = normalizeIndicatorTag(trimmed);
  if (normalized) keys.add(normalized);

  // Preserve sub-technique separators: T1595.001 → t1595-001
  const dotted = trimmed.toLowerCase().replace(/\./g, "-");
  const dottedNorm = normalizeIndicatorTag(dotted);
  if (dottedNorm) keys.add(dottedNorm);

  // Legacy seed key that stripped the dot: T1595.001 → t1595001
  const stripped = normalizeIndicatorTag(trimmed.replace(/\./g, ""));
  if (stripped) keys.add(stripped);

  return [...keys];
}
