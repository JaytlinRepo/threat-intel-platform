/**
 * Attach derived (non-persisted) verdict/traits to a research LookupSession.
 * Shared scoring path with the IDE lookup product — inventory is never touched.
 */

import { buildLookupIntel } from "@/lib/ide/intel";
import { resolveLookupSessionMitre } from "@/lib/ide/lookup-mitre";
import type {
  LookupSessionRecord,
  LookupSessionWithVerdict,
} from "@/lib/ide/lookup-repository";
import { buildLookupVerdict } from "@/lib/ide/verdict";

export function withEnterpriseLookupView(
  record: LookupSessionRecord
): LookupSessionWithVerdict {
  const mitre = resolveLookupSessionMitre(record);
  const normalized: LookupSessionRecord = {
    ...record,
    mitreTechniqueIds: mitre.mitreTechniqueIds,
    inferredActivityClass: mitre.inferredActivityClass,
  };
  const bundle = buildLookupVerdict(normalized);
  const intel = buildLookupIntel(normalized);
  return {
    ...normalized,
    verdict: bundle?.verdict ?? null,
    verdictEvidence: bundle?.evidence ?? [],
    verdictSources: bundle?.sources ?? [],
    verdictChip: bundle?.chip ?? null,
    traits: intel.traits,
    tags: intel.tags,
    intelProfile: intel.intelProfile,
  };
}
