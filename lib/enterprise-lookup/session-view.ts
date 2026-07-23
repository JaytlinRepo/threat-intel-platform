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
import { formatVerdictGlanceWhyFromEvidence } from "@/lib/verdict-glance";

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
  const glanceWhy = bundle
    ? formatVerdictGlanceWhyFromEvidence(
        bundle.verdict,
        Object.fromEntries(bundle.sources.map((source) => [source.id, source])),
        bundle.evidence
      )
    : null;

  const intelProfile = intel.intelProfile
    ? {
        ...intel.intelProfile,
        assessment: {
          ...intel.intelProfile.assessment,
          glanceWhy: glanceWhy?.line ?? null,
          summary: glanceWhy?.line ?? intel.intelProfile.assessment.summary,
        },
      }
    : null;

  return {
    ...normalized,
    verdict: bundle?.verdict ?? null,
    verdictEvidence: bundle?.evidence ?? [],
    verdictSources: bundle?.sources ?? [],
    verdictChip: bundle?.chip ?? null,
    traits: intel.traits,
    tags: intel.tags,
    intelProfile,
    glanceWhy,
  };
}
