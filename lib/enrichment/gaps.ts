// Layer 3 completeness — runs after auto-enrichment so gap questions only
// target slots vendors did not fill and the analyst has not already answered.

import { EXPECTED_EVIDENCE } from "../scoring";
import type { ClaimType, GapQuestion, SubmissionDraft } from "../types";
import type { EnrichmentResult } from "./types";
import { gapQuestionForClaim } from "../validation";

const ANALYST_GAP_CLAIMS: ClaimType[] = [
  "malware_association",
  "campaign_association",
  "human_analyst_assertion",
  "victimology",
];

const INTERNAL_ONLY: ClaimType[] = ["network_telemetry"];

export function detectGapsAfterEnrichment(
  draft: SubmissionDraft,
  enrichment: EnrichmentResult | null
): GapQuestion[] {
  const expected = EXPECTED_EVIDENCE[draft.indicatorType] ?? [];
  const filled = filledClaimTypes(draft, enrichment);

  const gaps: GapQuestion[] = [];
  for (const claim of expected) {
    if (INTERNAL_ONLY.includes(claim)) continue;
    if (filled.has(claim)) continue;
    if (!ANALYST_GAP_CLAIMS.includes(claim)) continue;
    const q = gapQuestionForClaim(claim, draft);
    if (q) gaps.push(q);
  }
  return gaps;
}

function filledClaimTypes(
  draft: SubmissionDraft,
  enrichment: EnrichmentResult | null
): Set<ClaimType> {
  const filled = new Set<ClaimType>(enrichment?.filledClaimTypes ?? []);

  const ctx = (draft.contextOfObservation || "").trim();
  if (ctx.length >= 40) {
    filled.add("human_analyst_assertion");
  }

  if (["siem_alert", "edr_detection"].includes(draft.sourceOfObservation)) {
    filled.add("network_telemetry");
  }

  for (const claim of enrichment?.claims ?? []) {
    filled.add(claim.claimType);
    if (claim.hints?.threatGroupIds?.length) {
      filled.add("campaign_association");
    }
  }

  return filled;
}

/** Technical claim types vendors could not populate — shown as context, not questions. */
export function unfilledTechnicalClaims(
  draft: SubmissionDraft,
  enrichment: EnrichmentResult | null
): ClaimType[] {
  const expected = EXPECTED_EVIDENCE[draft.indicatorType] ?? [];
  const filled = filledClaimTypes(draft, enrichment);
  return expected.filter(
    (c) => !ANALYST_GAP_CLAIMS.includes(c) && !INTERNAL_ONLY.includes(c) && !filled.has(c)
  );
}
