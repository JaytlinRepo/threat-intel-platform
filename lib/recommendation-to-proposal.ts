// Bridge: turn an act-now IndicatorRecommendation (block / monitor / allow) into
// a supervised-autonomy ActionProposal — the "next move" the operator can approve
// or delegate. Pure; the caller runs it through resolveDelegation + describeProposedAction.

import type { Indicator, IndicatorType } from "./types";
import type {
  IndicatorRecommendation,
  RecommendationAction,
} from "./indicator-recommendation";
import type { IntelligenceAlert } from "./alerts/intelligence-alert";
import type { ActionKind, ActionProposal } from "./supervised-autonomy";

/** Which concrete action a recommendation maps to for this indicator type.
 *  "allow" proposes nothing (benign). A network-blockable indicator goes to the
 *  firewall; a hash/email is pushed to your controls (EDR / gateway). */
export function proposalKindFor(
  action: RecommendationAction,
  indicatorType: IndicatorType
): ActionKind | null {
  if (action === "allow") return null;
  if (action === "monitor") return "add_watchlist";
  const networkBlockable =
    indicatorType === "ip" || indicatorType === "domain" || indicatorType === "url";
  return networkBlockable ? "block_network" : "push_indicator";
}

/** Build an ActionProposal from a recommendation, or null when nothing is
 *  proposed (an "allow" verdict). Confidence carries straight through. */
export function buildProposalFromRecommendation(
  recommendation: IndicatorRecommendation,
  indicator: Indicator,
  now: Date = new Date()
): ActionProposal | null {
  const kind = proposalKindFor(recommendation.action, indicator.type);
  if (!kind) return null;

  const rationale =
    recommendation.reasons.map((reason) => reason.text).join(" ").trim() ||
    recommendation.actionLabel;

  return {
    id: `prop_${indicator.id}_${recommendation.action}`,
    indicatorId: indicator.id,
    kind,
    summary: recommendation.actionLabel,
    rationale,
    confidence: Math.max(0, Math.min(1, recommendation.confidencePct / 100)),
    recommendedAt: now.toISOString(),
  };
}

/** Map an act-now alert's action verb to a concrete action kind. Unlike the
 *  decision-record mapping, the inbox can also carry "investigate" — the honest
 *  next move there is to open a case and confirm scope, never an enforcement
 *  push. "block" goes to the firewall for network indicators, to your controls
 *  for a hash/email. Anything else (monitor, etc.) proposes nothing here. */
export function proposalKindForAlert(
  actionKind: string,
  indicatorType: IndicatorType
): ActionKind | null {
  if (actionKind === "investigate") return "open_case";
  if (actionKind === "block") {
    const networkBlockable =
      indicatorType === "ip" || indicatorType === "domain" || indicatorType === "url";
    return networkBlockable ? "block_network" : "push_indicator";
  }
  return null;
}

/** Build the "next move" proposal for an act-now inbox alert, or null when the
 *  alert doesn't map to a concrete action. Confidence carries through from the
 *  alert's recommendation; absent confidence is treated as neutral (0.5) since
 *  the default policy brings every move for approval regardless. */
export function buildProposalFromAlert(
  alert: IntelligenceAlert,
  now: Date = new Date()
): ActionProposal | null {
  const kind = proposalKindForAlert(alert.recommendedActionKind, alert.indicatorType);
  if (!kind) return null;

  return {
    id: `prop_${alert.indicatorId}_${alert.recommendedActionKind}`,
    indicatorId: alert.indicatorId,
    kind,
    summary: alert.recommendedAction,
    rationale: alert.reasons.join(" ").trim() || alert.recommendedAction,
    confidence: Math.max(0, Math.min(1, alert.recommendationConfidence ?? 0.5)),
    recommendedAt: now.toISOString(),
  };
}
