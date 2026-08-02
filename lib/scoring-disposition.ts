/**
 * Disposition axis — the SECOND axis of a verdict, orthogonal to severity.
 *
 * Severity ("how bad, 0..1000 → low/medium/high/critical") answers "how much
 * should I worry." Disposition answers a different question the severity number
 * cannot: "what KIND of thing is this, and why does the evidence read the way it
 * does." A domain can be genuinely low-severity for very different reasons —
 * because it is simply clean, because it was compromised once and has since been
 * remediated, or because scary-looking flags trace to a misattribution — and an
 * analyst's next move differs in each case.
 *
 * This is the "depth without paragraphs" primitive: a single confident class
 * plus a two-or-three-item driver list, not prose. The four hypotheses:
 *
 *   - adversary_controlled          — the indicator IS attacker infrastructure
 *                                     (attacker-operated C2 family, a curated
 *                                     malware/C2 attribution corroborated by a
 *                                     current detection, or a DEDICATED-malice
 *                                     floor — first-party AV/detonation, an
 *                                     authoritative verdict, or a dropper host).
 *                                     A bare IP reputation floor does NOT qualify:
 *                                     reputation/noise agreement is not ownership
 *                                     evidence, so those cases abstain (null) and
 *                                     the severity bucket stands alone.
 *   - compromised_legitimate_host   — a legitimate host CURRENTLY serving
 *                                     malicious artifacts through compromise
 *                                     (a victim-infrastructure family named AND a
 *                                     current detection still present). The host
 *                                     is the casualty; remediation, not blocking,
 *                                     is the move.
 *   - historically_compromised      — a legitimate host associated with a
 *                                     victim-infrastructure family BUT with no
 *                                     current detection (clean now). The scary
 *                                     flag is a stale echo of a past, since-
 *                                     remediated compromise. (The denverite.com
 *                                     class.)
 *   - benign_misattributed          — a malicious pull existed but a
 *                                     detection-grade clean consensus overrode it:
 *                                     the flags trace to misattribution, not to
 *                                     the indicator being bad.
 *
 * Conservative by construction: when none of the four confidently applies the
 * classifier returns null — the severity bucket is the whole story, and we never
 * invent a disposition. There is deliberately NO "unknown"/"indeterminate" class
 * surfaced (mirrors the no-unknown-bucket rule on the severity axis).
 *
 * Purity: this reads the already-assembled signals and the evidence; it NEVER
 * changes the score. Disposition rides on the deterministic severity moat, it
 * does not spend it.
 */

import { classifyAttributionInfra } from "./malware-family-infra";
import { isoDay } from "./scoring-temporal";
import { parseVtAnalysisStatsFromClaim, resolveVtReputationSignal } from "./vt-reputation";
import type {
  DispositionAssessment,
  Evidence,
  IndicatorType,
  RemediationSignal,
  Source,
  TemporalShape,
} from "./types";

export type { DispositionAssessment, DispositionClass } from "./types";

/** Already-assembled signals the classifier reads (never mutates). Passed in so
 *  the classifier re-derives nothing the assembly already computed. */
export interface DispositionInputs {
  indicatorType: IndicatorType;
  scoringEvidence: Evidence[];
  sources: Record<string, Source>;
  score: number;
  curatedMalwareAttribution: boolean;
  benignConsensusCeiling: number | null;
  cleanConsensusCertainty: boolean;
  ipReputationFloor: number | null;
  ipCorroboratedFloor: number | null;
  maliciousEvidenceFloor: number | null;
  authoritativeVerdictFloor: number | null;
  dropperUrlFloor: number | null;
  maliciousStances: number;
  contradictingStances: number;
  /** Temporal shape, when available — grounds the historical-vs-current call. */
  temporal?: TemporalShape | null;
  /** Affirmative remediation signal, when a broad clean panel superseded the last
   *  detection — lets a non-victim host read as historically-compromised too. */
  remediation?: RemediationSignal | null;
}

const MAX_DRIVERS = 3;

/** Push a driver if not already present; keep the list narrowed. */
function addDriver(drivers: string[], fact: string | null | undefined): void {
  if (!fact) return;
  if (drivers.length >= MAX_DRIVERS) return;
  if (drivers.includes(fact)) return;
  drivers.push(fact);
}

interface FamilyRead {
  victim: boolean;
  operator: boolean;
  phaseDependent: boolean;
  /** Display name of the first victim-model family named (for the driver line). */
  victimName: string | null;
  /** Display name of the first operator-model family named. */
  operatorName: string | null;
}

/** Collapse every supporting attribution row into the set of operating models
 *  named across the evidence. */
function readFamilies(evidence: Evidence[]): FamilyRead {
  const read: FamilyRead = {
    victim: false,
    operator: false,
    phaseDependent: false,
    victimName: null,
    operatorName: null,
  };
  for (const ev of evidence) {
    if (ev.signal === "contradicting") continue;
    const { families } = classifyAttributionInfra(ev.claimValue);
    for (const fam of families) {
      if (fam.operatingModel === "victim") {
        read.victim = true;
        read.victimName ??= fam.name;
      } else if (fam.operatingModel === "operator") {
        read.operator = true;
        read.operatorName ??= fam.name;
      } else if (fam.operatingModel === "phase_dependent") {
        read.phaseDependent = true;
      }
    }
  }
  return read;
}

interface DetectionRead {
  /** A meaningful CURRENT malicious vendor detection is present. */
  currentlyDetected: boolean;
  /** A detection-grade source reports CLEAN now (0 flagged out of a real panel). */
  currentlyClean: boolean;
  /** Strongest VT panel seen, for the "N/total current detections" driver. */
  vtFlagged: number | null;
  vtTotal: number | null;
}

/** Read the current-detection state from the (already time-scoped) evidence. All
 *  rows here are active as of `now`, so "current" = present in this set. */
function readDetection(evidence: Evidence[]): DetectionRead {
  const read: DetectionRead = {
    currentlyDetected: false,
    currentlyClean: false,
    vtFlagged: null,
    vtTotal: null,
  };
  for (const ev of evidence) {
    const stats = parseVtAnalysisStatsFromClaim(ev.claimValue);
    if (!stats) continue;
    const resolution = resolveVtReputationSignal(stats);
    // Track the largest panel we have seen (most authoritative "N/total").
    if (read.vtTotal === null || resolution.total > read.vtTotal) {
      read.vtFlagged = resolution.flagged;
      read.vtTotal = resolution.total;
    }
    if (resolution.consensusBand === "strong") read.currentlyDetected = true;
    if (resolution.consensusBand === "clean") read.currentlyClean = true;
  }
  return read;
}

/** A "N/total current detections" driver phrased for whichever side it supports. */
function vtDetectionDriver(det: DetectionRead): string | null {
  if (det.vtTotal === null || det.vtFlagged === null) return null;
  return `${det.vtFlagged}/${det.vtTotal} current vendor detections`;
}

/** An affirmative-remediation driver: a broad clean panel that strictly post-dates
 *  the last detection is evidence the host was cleaned, not merely quiet. */
function remediationDriver(remediation: RemediationSignal): string {
  return `${remediation.clearingPanel}-engine clean scan ${isoDay(remediation.clearedAt)} supersedes a detection ${isoDay(remediation.supersededDetectionAt)}`;
}

/**
 * Classify the disposition of a verdict — the orthogonal "what kind of thing is
 * this" axis. Returns null when no hypothesis confidently applies (the severity
 * bucket stands on its own); never guesses.
 */
export function classifyDisposition(input: DispositionInputs): DispositionAssessment | null {
  const {
    indicatorType,
    scoringEvidence,
    score,
    curatedMalwareAttribution,
    benignConsensusCeiling,
    cleanConsensusCertainty,
    ipReputationFloor,
    maliciousEvidenceFloor,
    authoritativeVerdictFloor,
    dropperUrlFloor,
    maliciousStances,
    temporal,
    remediation,
  } = input;

  const fam = readFamilies(scoringEvidence);
  const det = readDetection(scoringEvidence);

  // A DEDICATED-malice determination fired — a first-party AV/detonation floor, an
  // authoritative verdict source, or a dropper-serving host. These assert the
  // indicator IS attacker infrastructure, which is what licenses an
  // "adversary-controlled" disposition. The IP reputation floor is deliberately
  // EXCLUDED: it fires on reputation/noise agreement (AbuseIPDB + VT + GreyNoise
  // concurring the host is noisy), which does not distinguish dedicated attacker
  // infrastructure from an opportunistic scanner or a compromised box. Reputation
  // agreement raises severity; it is not ownership evidence.
  const dedicatedMaliceFloor =
    maliciousEvidenceFloor !== null ||
    authoritativeVerdictFloor !== null ||
    dropperUrlFloor !== null;

  // A hard floor of any kind establishes "currently malicious" for the
  // victim-vs-operator branches (a reputationally-bad host is still current), but
  // does NOT by itself license the adversary_controlled call above.
  const hardMaliciousFloor = dedicatedMaliceFloor || ipReputationFloor !== null;

  const currentlyClean =
    cleanConsensusCertainty || benignConsensusCeiling !== null || det.currentlyClean;
  const currentlyMalicious = det.currentlyDetected || hardMaliciousFloor;

  const isHostSubject = indicatorType === "domain" || indicatorType === "url";

  // ─── Victim-vs-operator reasoning is domain/url-only (matches Phase 1 scope) ───
  if (isHostSubject && fam.victim && !fam.operator) {
    if (currentlyClean && !currentlyMalicious) {
      // Named to a victim-infra family, but clean NOW → the compromise is
      // historical and appears remediated. The denverite.com class.
      const drivers: string[] = [];
      addDriver(
        drivers,
        `${fam.victimName ?? "This family"} operates on compromised victim hosts, not attacker-owned infrastructure`
      );
      addDriver(drivers, vtDetectionDriver(det) ?? "no current vendor detections");
      // Ground the "historical" claim in real timestamps when we have them. Prefer
      // the affirmative-panel remediation phrasing (a broad clean scan that
      // superseded the detection); fall back to the temporal-shape supersession,
      // then to the generic page-level-compromise note.
      const temporalDriver = remediation
        ? remediationDriver(remediation)
        : temporal?.cleanSupersedesMalicious && temporal.lastMaliciousAt && temporal.lastCleanAt
          ? `last malicious observation ${isoDay(temporal.lastMaliciousAt)}, superseded by a clean read ${isoDay(temporal.lastCleanAt)}`
          : "association traces to a past page-level compromise, since cleared";
      addDriver(drivers, temporalDriver);
      return {
        class: "historically_compromised",
        headline: "Previously compromised — likely remediated",
        drivers,
      };
    }
    if (currentlyMalicious) {
      // Victim-infra family AND a live detection → the legitimate host is
      // currently compromised and serving artifacts.
      const drivers: string[] = [];
      addDriver(
        drivers,
        `${fam.victimName ?? "This family"} injects artifacts into compromised legitimate hosts`
      );
      addDriver(drivers, vtDetectionDriver(det));
      addDriver(drivers, "remediate the host; the domain is the casualty, not the operator");
      return {
        class: "compromised_legitimate_host",
        headline: "Compromised legitimate host",
        drivers,
      };
    }
  }

  // ─── Adversary-controlled: affirmative attacker-ownership evidence ───
  // An operator-model C2 family, or a curated malware/C2 attribution backed by a
  // current detection, or a DEDICATED-malice floor. NOT a merely-noisy reputation
  // score — a bare IP reputation floor (reputation/noise agreement) does NOT reach
  // this branch; it falls through to abstain so the severity bucket stands alone
  // rather than overstating a scanner/compromised box as attacker infrastructure.
  if (fam.operator || dedicatedMaliceFloor || (curatedMalwareAttribution && currentlyMalicious)) {
    const drivers: string[] = [];
    if (fam.operator) {
      addDriver(
        drivers,
        `${fam.operatorName ?? "Attacker-operated C2"} runs on attacker-controlled infrastructure`
      );
    }
    if (curatedMalwareAttribution) {
      addDriver(drivers, "curated feed attributes dedicated malicious infrastructure");
    }
    if (authoritativeVerdictFloor !== null) {
      addDriver(drivers, "an authoritative verdict source named this indicator");
    }
    if (maliciousEvidenceFloor !== null) {
      addDriver(drivers, "first-party malicious evidence (AV consensus / detonation)");
    }
    if (ipReputationFloor !== null) {
      addDriver(drivers, "independent reputation dimensions agree the host is actively malicious");
    }
    if (dropperUrlFloor !== null) {
      addDriver(drivers, "raw host serving a dropper / arch-named binary");
    }
    addDriver(drivers, vtDetectionDriver(det));
    return {
      class: "adversary_controlled",
      headline: "Adversary-controlled infrastructure",
      drivers,
    };
  }

  // ─── Historically-compromised (generalized): a host with NO victim-family name
  // and NO operator/hard-floor evidence, but an affirmative remediation signal —
  // a broad clean panel that strictly post-dates the last detection. The scary
  // flag is a stale echo of a past compromise, now cleared. This catches the
  // denverite class even when no malware family named the host, so long as a real
  // detection once fired and a superseding clean scan followed. ───
  if (isHostSubject && remediation && !currentlyMalicious) {
    const drivers: string[] = [];
    addDriver(drivers, remediationDriver(remediation));
    addDriver(drivers, vtDetectionDriver(det) ?? "no current vendor detections");
    addDriver(
      drivers,
      `clean for ${remediation.cleanForDays} day${remediation.cleanForDays === 1 ? "" : "s"} since the superseding scan`
    );
    return {
      class: "historically_compromised",
      headline: "Previously compromised — likely remediated",
      drivers,
    };
  }

  // ─── Benign-misattributed: a malicious pull existed but a detection-grade clean
  // consensus overrode it. The flags trace to misattribution, not to badness. ───
  const hadMaliciousPull = maliciousStances >= 1 || scoringEvidence.some((e) => e.signal === "supporting");
  if (benignConsensusCeiling !== null && hadMaliciousPull && score < 300) {
    const drivers: string[] = [];
    addDriver(drivers, "detection-grade sources report clean; the malicious pull is soft noise");
    addDriver(drivers, vtDetectionDriver(det) ?? "no meaningful vendor detection");
    return {
      class: "benign_misattributed",
      headline: "Benign — flags trace to misattribution",
      drivers,
    };
  }

  // No hypothesis confidently applies — the severity bucket is the whole story.
  return null;
}
