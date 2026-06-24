// Decision outcome metrics — measures what customers buy (fewer surprises),
// not activity volume (reports ingested, feeds connected).

import type { Case, Disposition, Indicator, PlatformEvent } from "./types";
import { SCORE_FLOOR_HIGH } from "./scoring";
import { countFalsePositivesInWindow } from "./demo-metrics";

const DAY_MS = 86_400_000;
const CHALLENGE_NOTE_PREFIX = "Challenged platform recommendation";

export interface OutcomeMetrics {
  windowDays: number;
  /** High-confidence threats blocked in the window (verdict ≥ high floor at deploy). */
  risksCaughtPreExploit: number;
  risksCaughtDelta: number;
  /** False-positive dispositions returned from controls in the window. */
  falsePositivesCaught: number;
  falsePositivesDelta: number;
  /** Mass scanners in inventory excluded from enforcement recommendations. */
  noiseSuppressed: number;
  /** Analyst challenges logged against platform recommendations. */
  recommendationChallenges: number;
  /** Median hours from indicator creation to disposition deploy (window only). */
  meanTimeToDecisionHours: number | null;
  meanTimeDeltaHours: number | null;
  /** Heuristic hours saved from automated triage, suppression, and structured challenges. */
  analystHoursSaved: number;
  /** Blocked / (blocked + bypassed) from disposition events in the window. */
  blockEffectivenessPct: number | null;
}

function inWindow(iso: string, windowDays: number, now: number): boolean {
  return new Date(iso).getTime() >= now - windowDays * DAY_MS;
}

function dispositionEventsInWindow(
  events: PlatformEvent[],
  windowDays: number,
  now: number
): Array<{ at: string; outcome: string; score: number; indicatorId: string }> {
  const rows: Array<{ at: string; outcome: string; score: number; indicatorId: string }> = [];
  for (const event of events) {
    if (event.kind !== "disposition.received") continue;
    if (!inWindow(event.at, windowDays, now)) continue;
    rows.push({
      at: event.at,
      outcome: event.payload.outcome,
      score: event.payload.verdictScoreAtTime ?? 0,
      indicatorId: event.payload.indicatorId,
    });
  }
  return rows;
}

function countRisksCaught(
  events: PlatformEvent[],
  windowDays: number,
  now: number
): number {
  return dispositionEventsInWindow(events, windowDays, now).filter(
    (d) => d.outcome === "blocked" && d.score >= SCORE_FLOOR_HIGH
  ).length;
}

function countChallenges(cases: Case[], windowDays: number, now: number): number {
  let count = 0;
  for (const c of cases) {
    for (const note of c.notes ?? []) {
      if (!note.body.includes(CHALLENGE_NOTE_PREFIX)) continue;
      if (!inWindow(note.at, windowDays, now)) continue;
      count += 1;
    }
  }
  return count;
}

function medianDecisionHours(
  dispositions: Disposition[],
  indicatorsById: Map<string, Indicator>,
  windowDays: number,
  now: number
): number | null {
  const hours: number[] = [];
  for (const d of dispositions) {
    if (!inWindow(d.deployedAt, windowDays, now)) continue;
    const indicator = indicatorsById.get(d.indicatorId);
    if (!indicator) continue;
    const deltaMs =
      new Date(d.deployedAt).getTime() - new Date(indicator.createdAt).getTime();
    if (deltaMs >= 0) hours.push(deltaMs / 3_600_000);
  }
  if (hours.length === 0) return null;
  hours.sort((a, b) => a - b);
  const mid = Math.floor(hours.length / 2);
  return hours.length % 2 === 0 ? (hours[mid - 1] + hours[mid]) / 2 : hours[mid];
}

function blockEffectiveness(
  events: PlatformEvent[],
  windowDays: number,
  now: number
): number | null {
  const rows = dispositionEventsInWindow(events, windowDays, now);
  const blocked = rows.filter((d) => d.outcome === "blocked").length;
  const bypassed = rows.filter((d) => d.outcome === "bypassed").length;
  const denom = blocked + bypassed;
  if (denom === 0) return null;
  return Math.round((blocked / denom) * 100);
}

function estimateAnalystHoursSaved(input: {
  noiseSuppressed: number;
  risksCaught: number;
  challenges: number;
}): number {
  const minutes =
    input.noiseSuppressed * 8 + input.risksCaught * 15 + input.challenges * 20;
  return Math.round((minutes / 60) * 10) / 10;
}

export function computeOutcomeMetrics(input: {
  events: PlatformEvent[];
  dispositions: Disposition[];
  indicators: Indicator[];
  cases: Case[];
  windowDays?: number;
  now?: number;
}): OutcomeMetrics {
  const windowDays = input.windowDays ?? 7;
  const now = input.now ?? Date.now();
  const indicatorsById = new Map(input.indicators.map((i) => [i.id, i]));

  const risksCaughtPreExploit = countRisksCaught(input.events, windowDays, now);
  const priorRisks = countRisksCaught(input.events, windowDays, now - windowDays * DAY_MS);

  const falsePositivesCaught = countFalsePositivesInWindow(
    input.dispositions,
    windowDays,
    now
  );
  const priorFalsePositives = countFalsePositivesInWindow(
    input.dispositions,
    windowDays,
    now - windowDays * DAY_MS
  );

  const noiseSuppressed = input.indicators.filter(
    (i) => i.isMassScanner && !i.internalObservation && i.state !== "deprecated"
  ).length;

  const recommendationChallenges = countChallenges(input.cases, windowDays, now);

  const meanTimeToDecisionHours = medianDecisionHours(
    input.dispositions,
    indicatorsById,
    windowDays,
    now
  );
  const priorMean = medianDecisionHours(
    input.dispositions,
    indicatorsById,
    windowDays,
    now - windowDays * DAY_MS
  );

  const meanTimeDeltaHours =
    meanTimeToDecisionHours != null && priorMean != null
      ? Math.round((meanTimeToDecisionHours - priorMean) * 10) / 10
      : null;

  return {
    windowDays,
    risksCaughtPreExploit,
    risksCaughtDelta: risksCaughtPreExploit - priorRisks,
    falsePositivesCaught,
    falsePositivesDelta: falsePositivesCaught - priorFalsePositives,
    noiseSuppressed,
    recommendationChallenges,
    meanTimeToDecisionHours,
    meanTimeDeltaHours,
    analystHoursSaved: estimateAnalystHoursSaved({
      noiseSuppressed,
      risksCaught: risksCaughtPreExploit,
      challenges: recommendationChallenges,
    }),
    blockEffectivenessPct: blockEffectiveness(input.events, windowDays, now),
  };
}
