// Score-vs-disposition calibration — surfaces systematic disagreement between
// analyst dispositions and verdict scores at deploy time (design doc §4.4).

import type { DispositionOutcome, Indicator, PlatformEvent } from "./types";
import { SCORE_FLOOR_CRITICAL, SCORE_FLOOR_HIGH } from "./scoring";

const DAY_MS = 86_400_000;

export type ScoreDispositionDisagreementKind =
  | "false_positive_high_score"
  | "bypassed_critical_score";

export interface ScoreDispositionDisagreement {
  kind: ScoreDispositionDisagreementKind;
  indicatorId: string;
  indicatorLabel: string;
  outcome: DispositionOutcome;
  verdictScoreAtTime: number;
  recordedAt: string;
  summary: string;
}

function displayScore(score: number): number {
  return Math.round(score / 10);
}

function indicatorLabel(indicator: Indicator): string {
  return `${indicator.type.replace(/_/g, " ")} · ${indicator.value}`;
}

export function computeScoreDispositionDisagreements(
  events: PlatformEvent[],
  indicators: Indicator[],
  windowDays = 30,
  now = Date.now()
): ScoreDispositionDisagreement[] {
  const cutoff = now - windowDays * DAY_MS;
  const byId = new Map(indicators.map((indicator) => [indicator.id, indicator]));
  const out: ScoreDispositionDisagreement[] = [];

  for (const event of events) {
    if (event.kind !== "disposition.received") continue;
    if (new Date(event.at).getTime() < cutoff) continue;

    const { indicatorId, outcome, verdictScoreAtTime } = event.payload;
    const indicator = byId.get(indicatorId);
    if (!indicator) continue;

    const label = indicatorLabel(indicator);
    const scoreDisplay = displayScore(verdictScoreAtTime);

    if (outcome === "false_positive" && verdictScoreAtTime >= SCORE_FLOOR_HIGH) {
      out.push({
        kind: "false_positive_high_score",
        indicatorId,
        indicatorLabel: label,
        outcome,
        verdictScoreAtTime,
        recordedAt: event.at,
        summary: `Marked false positive — model scored ${scoreDisplay}`,
      });
      continue;
    }

    if (outcome === "bypassed" && verdictScoreAtTime >= SCORE_FLOOR_CRITICAL) {
      out.push({
        kind: "bypassed_critical_score",
        indicatorId,
        indicatorLabel: label,
        outcome,
        verdictScoreAtTime,
        recordedAt: event.at,
        summary: `Critical verdict (${scoreDisplay}) bypassed in environment`,
      });
    }
  }

  return out.sort(
    (a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime()
  );
}
