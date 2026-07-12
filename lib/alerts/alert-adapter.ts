// Adapts the live priority queue (LiveRankedIndicator[]) into the normalized
// AlertSignal[] the intelligence-alert engine consumes. Keeps the engine free
// of store/verdict internals.

import type { Indicator, ThreatGroup, TenantAsset, Verdict } from "@/lib/types";
import { correlateIndicatorToAssets } from "@/lib/org-context";
import type { RecommendationAction } from "@/lib/indicator-recommendation";
import {
  actNowAlerts,
  deriveIntelligenceAlerts,
  type AlertSignal,
  type IntelligenceAlert,
} from "./intelligence-alert";

/** The authoritative recommendation from the decision record (the same engine
 *  the queue row + morning brief use). When supplied, the alert uses it verbatim
 *  so the inbox and the queue can never disagree about the same indicator. */
export interface AlertRecommendationInput {
  action: RecommendationAction;
  actionLabel: string;
  confidencePct: number;
}

/** Minimal shape from useLiveDashboardQueue's ranked items. */
export interface RankedForAlert {
  i: Indicator;
  verdict: Pick<Verdict, "score">;
  relevance: { total: number; irAlignment: number };
  cveSignal?: { kevLinked?: boolean } | null;
  recommendation?: AlertRecommendationInput;
}

function humanActivity(activity: string): string {
  return activity.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function indicatorNoun(type: Indicator["type"]): string {
  if (type === "ip") return "IP";
  if (type === "domain") return "domain";
  if (type === "url") return "URL";
  if (type.startsWith("hash")) return "file";
  return "indicator";
}

/** Action-oriented recommendation for an alert. These are all above-floor,
 *  push-worthy items — so the recommendation is always an action, never
 *  "deprioritize", and it respects internal observation (seen in our env). */
function recommendation(
  type: Indicator["type"],
  score: number,
  internalObservation: boolean,
  internalBypassed: boolean,
  decisionRec?: AlertRecommendationInput
): { action: string; text: string; confidence?: number } {
  const noun = indicatorNoun(type);
  // A control bypass is the strongest call to act — recommend containment. This
  // is an alert-specific escalation the decision record doesn't model, so it
  // overrides even the authoritative recommendation.
  if (internalBypassed) {
    return {
      action: "block",
      text: `Contain — this ${noun} bypassed your controls`,
      confidence: decisionRec ? decisionRec.confidencePct / 100 : undefined,
    };
  }
  // Prefer the authoritative decision-record recommendation so the inbox and the
  // queue row never disagree about the same indicator (block/monitor/allow).
  if (decisionRec) {
    return {
      action: decisionRec.action,
      text: decisionRec.actionLabel,
      confidence: decisionRec.confidencePct / 100,
    };
  }
  // Fallback heuristic — only when no decision record is supplied.
  if (score >= 800) return { action: "block", text: `Block this ${noun}` };
  if (internalObservation) {
    return { action: "investigate", text: "Investigate — confirm scope in your environment" };
  }
  if (score >= 500) return { action: "monitor", text: "Monitor before enforcing" };
  return { action: "monitor", text: "Monitor for escalation" };
}

/** The "act now" alert set (block/investigate) from the ranked queue. Single
 *  source of truth shared by the inbox (renders them) and the dashboard (routes
 *  the monitor-tier remainder to the brief, and marks featured rows in the queue). */
export function deriveActNowAlerts(
  ranked: RankedForAlert[],
  ctx: { threatGroups: ThreatGroup[]; tenantAssets: TenantAsset[] }
): IntelligenceAlert[] {
  return actNowAlerts(deriveIntelligenceAlerts(rankedToAlertSignals(ranked, ctx)));
}

export function rankedToAlertSignals(
  ranked: RankedForAlert[],
  ctx: { threatGroups: ThreatGroup[]; tenantAssets: TenantAsset[] }
): AlertSignal[] {
  return ranked.map((r) => {
    const ind = r.i;
    const group = ctx.threatGroups.find((g) => ind.threatGroupIds.includes(g.id));
    const assetMatchCount = correlateIndicatorToAssets(ind, ctx.tenantAssets).matchedAssets.length;
    const internalBypassed = Boolean(ind.internalBypassed);
    const rec = recommendation(
      ind.type,
      r.verdict.score,
      Boolean(ind.internalObservation),
      internalBypassed,
      r.recommendation
    );
    return {
      indicatorId: ind.id,
      indicatorValue: ind.value,
      indicatorType: ind.type,
      activityLabel: humanActivity(ind.activityClass),
      relevance: r.relevance.total,
      verdictScore: r.verdict.score,
      internalObservation: Boolean(ind.internalObservation),
      internalBypassed,
      irMatchCount: r.relevance.irAlignment > 0 ? 1 : 0,
      assetMatchCount,
      attribution: group?.canonicalName,
      kevLinked: Boolean(r.cveSignal?.kevLinked),
      recommendationAction: rec.action,
      recommendationText: rec.text,
      recommendationConfidence: rec.confidence,
    };
  });
}
