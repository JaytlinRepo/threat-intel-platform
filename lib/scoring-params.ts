// Tunable scoring constants — defaults match production; calibration harness overrides at runtime.

export interface ScoringParams {
  evidenceCoefficient: number;
  internalObservationBonus: number;
  massScannerCeiling: number;
  /** Ceiling for known critical infrastructure (public resolvers, DNS root/NTP,
   *  captive-portal check hosts) when the only malicious pull is SOFT external
   *  chatter — reputation noise / community pulses that sweep shared infra in.
   *  Like the mass-scanner ceiling: a relevance/noise cap, not a benign verdict.
   *  Lifted by tenant telemetry or a hard curated malware/C2 attribution. Kept in
   *  the low band because external chatter on shared infra is usually misattribution. */
  knownInfraCeiling: number;
  /** Ceiling for Tor exit nodes — shared, dual-use infrastructure that carries
   *  both anonymity-seeking users and attack traffic. A Tor exit whose only
   *  malicious signal is reputation/abuse chatter (no HARD dedicated-malice
   *  verdict — curated malware/C2 ≥0.9, GSB, OpenPhish — and no tenant threat)
   *  tops out here instead of reaching a maxed critical score. Independent of
   *  disposition. Sits in the HIGH band: a heavily-abused exit is still serious,
   *  but the maxed critical band stays reserved for confirmed dedicated infra.
   *  Lifted by an authoritative verdict or tenant telemetry (like known-infra). */
  torExitCeiling: number;
  ipExternalCoefficient: number;
  ipStrongVtMultiplier: number;
  /** Multiplier for a STRONG single-vendor reputation row (strong VT, or AbuseIPDB
   *  ≥75%) when it is NOT corroborated by a 2nd independent strong dimension.
   *  Replaces the full strong-vendor multiplier in the lone case so the engine
   *  expresses the rubric's "single strong vendor → LOW; corroboration required for
   *  Medium+" (corpus 1.3.0) by COMPOSITION rather than by a blunt global cut to the
   *  strong multipliers (which also under-scored corroborated cases — 1.7.0 blocker
   *  i). Held at 1 (no amplification — the row still counts at its base reputation
   *  weight) as a principled, non-searched constant: a lone lead is a lead. */
  loneStrongVendorMultiplier: number;
  hashExternalCoefficient: number;
  hashReputationMultiplier: number;
  domainWeakBaseMultiplier: number;
  domainWeakRatioScale: number;
  domainStrongVtMultiplier: number;
  neutralSourceOpposeWeight: number;
  vtStrongMaliciousRatio: number;
  /** Slight additive boost when every directional source agrees the indicator is
   *  malicious (≥2 malicious stances, none contradicting; no-signal sources are
   *  ignored). Unanimous agreement is a real confidence signal. */
  unanimousMaliciousAgreementBoost: number;
  abuseipdb100Multiplier: number;
  abuseipdb75Multiplier: number;
  abuseipdb50Multiplier: number;
  /** Multiplier applied to the evidence-driven raw score when the AbuseIPDB
   *  report comments identify the activity as brute-force/scanning that is
   *  FAILING/BLOCKED (no success markers, no C2/malware/exploit attribution).
   *  Dampens — never caps — severity: the IP stays malicious infra but blocked
   *  low-impact activity shouldn't read as critical. 1 = disabled. */
  dispositionFailedMultiplier: number;
  /** Lower bound the disposition dampener may not push a verdict below — a
   *  genuinely flagged IP stays at least medium, never collapses to benign. */
  dispositionFailedFloor: number;
  /** Milder multiplier for the MID-impact tier — AbuseIPDB reports identify the
   *  activity as web-app / exploit attempts that are FAILING/BLOCKED (no C2 /
   *  malware / DoS attribution). A failed SQLi is a higher severity class than a
   *  bounced brute-force, so it dampens less than `dispositionFailedMultiplier`,
   *  but a maxed critical score for all-blocked reports still overstates it. */
  dispositionFailedMidMultiplier: number;
  /** Higher floor for the MID-impact tier — a failed web-app/exploit IP stays at
   *  least high (not merely medium), pulled off the critical ceiling but no lower. */
  dispositionFailedMidFloor: number;
}

// Re-fit 2026-07-27 (corpus 1.7.0) via scripts/calibrate-scoring.ts — the FIRST
// genuine coordinate search on this corpus. The prior "2026-07-16 retune to 91.2%"
// was FICTION: the harness reset the param override before scoring every candidate
// (evaluateCalibrationCorpus resets on entry, harness didn't pass params through),
// so its search was inert and those multipliers were hand-edited, not searched.
// See corpus-version.ts 1.7.0 for the git proof.
//
// These values are fit against ZERO-DECAY evidence (pinned clock) and close the
// defect-#4 over-scoring asymmetry (234-over/29-under → 11/40; bucket acc 0.476 →
// 0.896; 0 hard-constraint violations). DEV CHECKPOINT ONLY — NOT prod-ready: they
// lean on applyIpMaliciousReputationFloor for 20 corroborated IP cases (ipExternalCoeff
// halving), under-score at realistic evidence ages (0.896@0d → 0.729@30d), and drop
// syn_split_3v1 to a false-negative low. The corroboration gate + an age-distribution
// re-fit (with half-lives as search params) are the sequenced fixes. Changed lines
// carry the prior value in-comment.
export const DEFAULT_SCORING_PARAMS: ScoringParams = {
  evidenceCoefficient: 10, // was 12
  internalObservationBonus: 520,
  massScannerCeiling: 350,
  knownInfraCeiling: 150,
  torExitCeiling: 780,
  ipExternalCoefficient: 8, // was 16
  ipStrongVtMultiplier: 1.5, // was 6
  loneStrongVendorMultiplier: 1, // corroboration gate — lone strong vendor is not amplified

  hashExternalCoefficient: 9,
  hashReputationMultiplier: 2,
  domainWeakBaseMultiplier: 3.5,
  domainWeakRatioScale: 6,
  domainStrongVtMultiplier: 2, // was 8
  neutralSourceOpposeWeight: 0.35, // search moved to 0.15 but it was inert slack; kept at default
  vtStrongMaliciousRatio: 0.15,
  unanimousMaliciousAgreementBoost: 30,
  abuseipdb100Multiplier: 4, // was 7
  abuseipdb75Multiplier: 2, // was 5
  abuseipdb50Multiplier: 2.6, // was 2.4
  dispositionFailedMultiplier: 0.5,
  dispositionFailedFloor: 200,
  dispositionFailedMidMultiplier: 0.75,
  dispositionFailedMidFloor: 500,
};

let activeParams: ScoringParams = { ...DEFAULT_SCORING_PARAMS };

export function getScoringParams(): Readonly<ScoringParams> {
  return activeParams;
}

export function setScoringParams(overrides: Partial<ScoringParams>): void {
  activeParams = { ...activeParams, ...overrides };
}

export function resetScoringParams(): void {
  activeParams = { ...DEFAULT_SCORING_PARAMS };
}

/** Immutable copy of the params in effect right now — pin this into a Verdict so
 *  the score can be re-derived byte-identically later (reproducible verdict). */
export function snapshotScoringParams(): ScoringParams {
  return { ...activeParams };
}

/**
 * Run `fn` with `overrides` layered onto the active params, then restore the
 * previous params. Save/restore (not reset-to-default) so nested calls compose.
 *
 * SAFETY: `fn` MUST be synchronous. Node runs a synchronous callback to
 * completion without yielding the event loop, so no other scoring call can
 * observe the temporarily-swapped globals — this is what makes per-call param
 * overrides concurrency-safe without threading params through every helper.
 * Do not `await` inside `fn`; an await would leak the override across turns.
 */
export function withScoringParams<T>(
  overrides: Partial<ScoringParams> | undefined,
  fn: () => T
): T {
  if (!overrides) return fn();
  const saved = activeParams;
  activeParams = { ...activeParams, ...overrides };
  try {
    return fn();
  } finally {
    activeParams = saved;
  }
}
