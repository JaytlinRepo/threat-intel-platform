import { DEMO_ANALYST_SOURCE_ID } from "@/lib/demo-session";
import { claimsToEvidence, kindFromClaimExternalId } from "@/lib/enrichment/evidence";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import { normalizeIndicatorValue } from "@/lib/indicator-normalize";
import {
  formatSourceDocumentClaim,
  sourceDocumentArtifactRef,
} from "@/lib/source-document";
import {
  activityTagsForDraft,
  resolveActivityClassFromTags,
} from "@/lib/submission/activity-tags";
import type {
  Evidence,
  GapQuestion,
  Indicator,
  SourceDocument,
  SubmissionDraft,
  User,
} from "@/lib/types";

export function buildIndicatorFromSubmission(input: {
  draft: SubmissionDraft;
  user: User;
  gaps: GapQuestion[];
  enrichment: EnrichmentResult | null;
  indicatorId?: string;
  sourceDocument?: SourceDocument | null;
}): { indicator: Indicator; evidence: Evidence[] } {
  const { draft, user, gaps, enrichment } = input;
  const sourceDocument = input.sourceDocument ?? null;
  const sourceDocumentId = sourceDocument?.id ?? draft.sourceDocumentId;
  const id = input.indicatorId ?? `ind_${Math.random().toString(36).slice(2, 8)}`;
  const now = new Date().toISOString();
  const massScanner = enrichment?.claims.some((c) => c.hints?.isMassScanner) ?? false;
  const enrichmentTags = Array.from(
    new Set(enrichment?.claims.flatMap((c) => c.hints?.tags ?? []) ?? [])
  );

  const analystTags = activityTagsForDraft(draft.activityTags);
  const indicator: Indicator = {
    id,
    type: draft.indicatorType,
    value: normalizeIndicatorValue(draft.indicatorType, draft.value),
    state: "provisional",
    createdAt: now,
    submittedBy: user.id,
    sensitivity: draft.sensitivity,
    activityClass: resolveActivityClassFromTags(analystTags),
    tags: Array.from(new Set([...analystTags, ...enrichmentTags])),
    threatGroupIds: Array.from(
      new Set(enrichment?.claims.flatMap((c) => c.hints?.threatGroupIds ?? []) ?? [])
    ),
    campaignIds: [],
    internalObservation: ["siem_alert", "edr_detection"].includes(draft.sourceOfObservation),
    internalObservationCount: ["siem_alert", "edr_detection"].includes(draft.sourceOfObservation)
      ? 1
      : undefined,
    isMassScanner: massScanner,
    ...(sourceDocumentId ? { sourceDocumentId } : {}),
  };

  const evidenceList: Evidence[] = [
    {
      id: `ev_${Math.random().toString(36).slice(2, 8)}`,
      subjectId: id,
      subjectKind: "indicator",
      claimType: "human_analyst_assertion",
      claimValue: draft.contextOfObservation,
      sourceId: DEMO_ANALYST_SOURCE_ID,
      sourceConfidence: user.qualityScore ?? 0.7,
      observedAt: now,
      assertedAt: now,
      isTransitive: false,
      chainOfCustody: [{ at: now, by: user.id, action: "submitted" }],
      signal: "supporting",
      ...(sourceDocumentId
        ? { rawArtifactRef: sourceDocumentArtifactRef(sourceDocumentId) }
        : {}),
    },
  ];

  if (sourceDocument) {
    evidenceList.push({
      id: `ev_${Math.random().toString(36).slice(2, 8)}`,
      subjectId: id,
      subjectKind: "indicator",
      claimType: "document_reference",
      claimValue: formatSourceDocumentClaim(sourceDocument),
      sourceId: DEMO_ANALYST_SOURCE_ID,
      sourceConfidence: 1,
      observedAt: now,
      assertedAt: now,
      isTransitive: false,
      rawArtifactRef: sourceDocumentArtifactRef(sourceDocument.id),
      chainOfCustody: [{ at: now, by: user.id, action: "imported_from_document" }],
      signal: "neutral",
    });
  }

  for (const g of gaps) {
    if (g.answer && !g.markedUnknown) {
      evidenceList.push({
        id: `ev_${Math.random().toString(36).slice(2, 8)}`,
        subjectId: id,
        subjectKind: "indicator",
        claimType:
          g.field === "malware_family"
            ? "malware_association"
            : g.field === "campaign"
              ? "campaign_association"
              : g.field === "victimology"
                ? "victimology"
                : "human_analyst_assertion",
        claimValue: g.answer,
        sourceId: DEMO_ANALYST_SOURCE_ID,
        sourceConfidence: (user.qualityScore ?? 0.7) * 0.9,
        observedAt: now,
        assertedAt: now,
        isTransitive: false,
        chainOfCustody: [{ at: now, by: user.id, action: "gap_answer" }],
        signal: "supporting",
      });
    }
  }

  if (draft.corroboratingEvidence) {
    evidenceList.push({
      id: `ev_${Math.random().toString(36).slice(2, 8)}`,
      subjectId: id,
      subjectKind: "indicator",
      claimType: "human_analyst_assertion",
      claimValue: `Corroborating: ${draft.corroboratingEvidence}`,
      sourceId: DEMO_ANALYST_SOURCE_ID,
      sourceConfidence: user.qualityScore ?? 0.7,
      observedAt: now,
      assertedAt: now,
      isTransitive: false,
      chainOfCustody: [{ at: now, by: user.id, action: "corroborated" }],
      signal: "supporting",
    });
  }

  if (enrichment && enrichment.claims.length > 0) {
    const vendorClaims = enrichment.claims.filter((c) => kindFromClaimExternalId(c.externalId));
    if (vendorClaims.length > 0) {
      evidenceList.push(
        ...claimsToEvidence(vendorClaims, id, (claim) => kindFromClaimExternalId(claim.externalId)!)
      );
    }
  }

  return { indicator, evidence: evidenceList };
}
