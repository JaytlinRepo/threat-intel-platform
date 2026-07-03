import type { LookupSessionRecord } from "./lookup-repository";
import { inferMitreTechniquesFromEnrichment } from "./mitre-infer";
import type { ActivityClass } from "@/lib/types";

/**
 * Resolve ATT&CK mapping for a lookup. Techniques are a deterministic function
 * of enrichment, so we always re-derive from the indicator's own enrichment
 * (derive, don't store) — this avoids stale, identical lists persisted by an
 * earlier inference version. Stored values are a fallback only when a session
 * has no enrichment to derive from.
 */
export function resolveLookupSessionMitre(record: LookupSessionRecord): {
  mitreTechniqueIds: string[];
  inferredActivityClass: ActivityClass | null;
} {
  if (!record.enrichment) {
    return {
      mitreTechniqueIds: record.mitreTechniqueIds,
      inferredActivityClass: record.inferredActivityClass,
    };
  }

  const inferred = inferMitreTechniquesFromEnrichment(record.enrichment);
  return {
    mitreTechniqueIds: inferred.techniqueIds,
    inferredActivityClass: inferred.activityClass,
  };
}
