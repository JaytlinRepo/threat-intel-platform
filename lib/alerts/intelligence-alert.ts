// Intelligence alerting — turns the relevance-ranked priority queue into
// discrete, push-worthy alerts. The decision layer: what's worth reaching out
// to the team about, framed by WHY it matters in THIS environment (not global
// badness). We alert + recommend; the team owns the action. Pure + testable.

import type { IndicatorType } from "@/lib/types";

/** Default relevance floor — below this is noise; no alert. Mirrors the
 *  dashboard's LIVE_RELEVANCE_FLOOR (relevance expressed 0–100). */
export const ALERT_RELEVANCE_FLOOR = 35;

export type IntelligenceAlertKind = "escalate" | "net_new" | "watch";
export type AlertSeverity = "critical" | "high" | "medium";

/** Normalized per-indicator signal the alert engine consumes (UI adapts the
 *  live queue into this — keeps the engine free of store/verdict internals). */
export interface AlertSignal {
  indicatorId: string;
  indicatorValue: string;
  indicatorType: IndicatorType;
  /** Human-readable activity ("C2", "Credential harvesting", …). */
  activityLabel: string;
  /** Relevance total — accepts 0–1 or 0–100; normalized internally. */
  relevance: number;
  /** Verdict/threat score, 0–1000 (global vendor severity). */
  verdictScore: number;
  /** Seen in the tenant's own telemetry. The dominant signal. */
  internalObservation: boolean;
  /** Known-bad that BYPASSED a control in-environment — a real gap, stronger
   *  than a blocked sighting. */
  internalBypassed?: boolean;
  irMatchCount: number;
  assetMatchCount: number;
  attribution?: string;
  kevLinked?: boolean;
  recommendationAction: "block" | "monitor" | "deprioritize" | string;
  recommendationText: string;
  /** 0–1. */
  recommendationConfidence?: number;
}

export interface IntelligenceAlert {
  id: string;
  indicatorId: string;
  indicatorValue: string;
  indicatorType: IndicatorType;
  kind: IntelligenceAlertKind;
  severity: AlertSeverity;
  /** 0–100. */
  relevance: number;
  headline: string;
  reasons: string[];
  recommendedAction: string;
  /** The action verb, for routing: block/investigate = act now, monitor = watch. */
  recommendedActionKind: string;
  /** Known-bad that bypassed a control in-environment — surfaced distinctly. */
  internalBypassed?: boolean;
  recommendationConfidence?: number;
}

function normalizeRelevance(value: number): number {
  const scaled = value <= 1 ? value * 100 : value;
  return Math.max(0, Math.min(100, Math.round(scaled)));
}

function severityFor(
  relevance: number,
  verdictScore: number,
  internalObservation: boolean,
  internalBypassed = false
): AlertSeverity {
  // A known-bad that bypassed a control is a real gap — always critical,
  // regardless of vendor score or relevance.
  if (internalBypassed) return "critical";
  // Critical vendor severity, OR "seen in our environment + highly relevant" —
  // internal observation is the dominant signal, so it can drive critical even
  // when the raw vendor score is modest.
  if (verdictScore >= 800) return "critical";
  if (internalObservation && relevance >= 70) return "critical";
  if (relevance >= 50 || verdictScore >= 500) return "high";
  return "medium";
}

function classify(signal: AlertSignal, relevance: number): IntelligenceAlertKind {
  // A control bypass is an escalation of a known-bad, not new intel — surface
  // it as an escalation so it reads distinctly from a net-new catch.
  if (signal.internalBypassed) return "escalate";
  // Observed in the environment but vendors underrate it → our decision
  // escalates beyond global severity. This is the "net-new" catch.
  if (signal.internalObservation && signal.verdictScore < 500) return "net_new";
  // High relevance and/or critical + seen here → escalate.
  if (relevance >= 60 || (signal.internalObservation && signal.verdictScore >= 800)) {
    return "escalate";
  }
  return "watch";
}

function buildReasons(signal: AlertSignal): string[] {
  const reasons: string[] = [];
  if (signal.internalBypassed) {
    reasons.push(
      "Bypassed a control in your environment — a confirmed gap, not just a global reputation."
    );
  } else if (signal.internalObservation) {
    reasons.push("Observed in your environment — tenant telemetry outweighs vendor-only context.");
  }
  if (signal.assetMatchCount > 0) {
    reasons.push(
      `Maps to ${signal.assetMatchCount} asset${signal.assetMatchCount === 1 ? "" : "s"} in your inventory.`
    );
  }
  if (signal.irMatchCount > 0) {
    reasons.push(
      `Matches ${signal.irMatchCount} intelligence requirement${signal.irMatchCount === 1 ? "" : "s"}.`
    );
  }
  if (signal.attribution) reasons.push(`Attributed to ${signal.attribution}.`);
  if (signal.kevLinked) reasons.push("KEV-linked — associated with active exploitation.");
  reasons.push(`Threat score ${Math.round(signal.verdictScore)} / 1000.`);
  return reasons;
}

/** One alert, or null when the signal is below the relevance floor (noise). */
export function deriveIntelligenceAlert(
  signal: AlertSignal,
  floor = ALERT_RELEVANCE_FLOOR
): IntelligenceAlert | null {
  const relevance = normalizeRelevance(signal.relevance);
  if (relevance < floor) return null;

  const kind = classify(signal, relevance);
  const attributionPrefix = signal.attribution ? `${signal.attribution} — ` : "";
  return {
    id: `alert_${signal.indicatorId}`,
    indicatorId: signal.indicatorId,
    indicatorValue: signal.indicatorValue,
    indicatorType: signal.indicatorType,
    kind,
    severity: severityFor(
      relevance,
      signal.verdictScore,
      signal.internalObservation,
      signal.internalBypassed
    ),
    relevance,
    headline: `${attributionPrefix}${signal.activityLabel} — ${signal.indicatorValue}`,
    reasons: buildReasons(signal),
    recommendedAction: signal.recommendationText,
    recommendedActionKind: signal.recommendationAction,
    internalBypassed: signal.internalBypassed,
    recommendationConfidence: signal.recommendationConfidence,
  };
}

const SEVERITY_RANK: Record<AlertSeverity, number> = { critical: 0, high: 1, medium: 2 };

/** Derive all alerts from the ranked queue, most urgent first. */
export function deriveIntelligenceAlerts(
  signals: AlertSignal[],
  floor = ALERT_RELEVANCE_FLOOR
): IntelligenceAlert[] {
  return signals
    .map((s) => deriveIntelligenceAlert(s, floor))
    .filter((a): a is IntelligenceAlert => a !== null)
    .sort(
      (a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || b.relevance - a.relevance
    );
}

/** Alerts worth proactively pushing to the team (vs. left in the queue). */
export function isPushWorthy(alert: IntelligenceAlert): boolean {
  return alert.kind === "escalate" || alert.kind === "net_new";
}

export function pushWorthyAlerts(alerts: IntelligenceAlert[]): IntelligenceAlert[] {
  return alerts.filter(isPushWorthy);
}

/** Actions that demand a decision now (vs. monitor = keep watching). Drives the
 *  "act now" inbox; monitor-tier priorities flow to the brief instead so the
 *  two surfaces never show the same indicator. */
export const ACT_NOW_ACTIONS = new Set(["block", "investigate"]);

export function isActNow(alert: IntelligenceAlert): boolean {
  return ACT_NOW_ACTIONS.has(alert.recommendedActionKind);
}

export function actNowAlerts(alerts: IntelligenceAlert[]): IntelligenceAlert[] {
  return alerts.filter(isActNow);
}
