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

  /** Per-independent-dimension multiplicative GAIN on the IP external evidence
   *  coefficient, applied ONLY to malicious corroboration depth BEYOND the first
   *  dimension (see ipExternalCoefficientGain / ipCorroborationDepth in scoring-ip.ts).
   *  gain(depth) = 1 + this × max(0, depth − 1): depth ≤ 1 (a lone lead, or a benign
   *  indicator with no malicious dimension) → 1.0 (no gain); each corroborating
   *  independent dimension raises it linearly.
   *
   *  THIS IS THE CORROBORATION-CONDITIONAL LEVER the age/composition re-fit proved was
   *  missing. The base ipExternalCoefficient is corroboration-BLIND — raising it to make
   *  a 2-dimension case compose additively ALSO lifts lone 1-dimension cases, and the
   *  compensating abuseipdb100 cut the search then makes drops lone-MAXIMAL AbuseIPDB
   *  below the oracle floor (mal_strong maliciousRecall 0.5→0 — the rejected candidate).
   *  This gain lets a search lift CORROBORATED composition (depth > 1) WITHOUT touching
   *  lone-vendor or benign cases, so it can restore the 1→2→3-dimension gradient AND hold
   *  oracle recall — the trade the flat coefficient could not escape. Composable by
   *  construction: LINEAR in depth, no threshold step (a step would relocate the band
   *  flatness the corroboration work exists to remove, not eliminate it).
   *
   *  STRUCTURAL DEFAULT = 0 → gain is 1.0 at every depth = the flat pre-fix coefficient,
   *  so the engine is byte-identical and the calibration gate is unmoved until a re-fit
   *  tunes it up. SEARCHED. */
  ipCorroborationCoefficientGain: number;

  /** Multiplicative stretch on the REPUTATION-family recency half-lives
   *  (reputation_assertion 21d, community_reputation 14d). >1 slows decay, <1 speeds it.
   *  The load-bearing decay lever for the IP path — defect #4 (over-scoring fresh
   *  reputation) lives here. Default 1 = the RECENCY_HALF_LIFE table verbatim (no-op).
   *  SEARCHED, but a MASKING HAZARD: a low value hides a fresh (0d) over-score from 0.5d
   *  onward, which is how the last re-fit's 0d min-bucket crater (83→69%) went unseen. Any
   *  search that moves this MUST report the per-age breakdown so the 0d column stays visible. */
  reputationHalfLifeScale: number;
  /** Multiplicative stretch on the TELEMETRY-family half-lives (network_telemetry 14d,
   *  greynoise_classification 30d, passive_dns / resolution / tls_observation 30d).
   *  Default 1 (no-op). SEARCHED. */
  telemetryHalfLifeScale: number;
  /** Multiplicative stretch on the sandbox_detonation half-life (60d) — behavior, not an
   *  opinion; the hash-path tail lever. Default 1 (no-op). SEARCHED. */
  detonationHalfLifeScale: number;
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

  ipCorroborationCoefficientGain: 0, // no-op — flat IP external coefficient until a re-fit tunes it up.

  reputationHalfLifeScale: 1, // no-op — reputation-family half-lives verbatim until a re-fit tunes it.
  telemetryHalfLifeScale: 1, // no-op — telemetry-family half-lives verbatim until a re-fit tunes it.
  detonationHalfLifeScale: 1, // no-op — sandbox_detonation half-life verbatim until a re-fit tunes it.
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
