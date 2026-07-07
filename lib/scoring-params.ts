// Tunable scoring constants — defaults match production; calibration harness overrides at runtime.

export interface ScoringParams {
  evidenceCoefficient: number;
  internalObservationBonus: number;
  massScannerCeiling: number;
  ipExternalCoefficient: number;
  ipStrongVtMultiplier: number;
  hashExternalCoefficient: number;
  hashReputationMultiplier: number;
  domainWeakBaseMultiplier: number;
  domainWeakRatioScale: number;
  domainStrongVtMultiplier: number;
  neutralSourceOpposeWeight: number;
  vtStrongMaliciousRatio: number;
  abuseipdb100Multiplier: number;
  abuseipdb75Multiplier: number;
  abuseipdb50Multiplier: number;
}

export const DEFAULT_SCORING_PARAMS: ScoringParams = {
  evidenceCoefficient: 12,
  internalObservationBonus: 520,
  massScannerCeiling: 350,
  ipExternalCoefficient: 16,
  ipStrongVtMultiplier: 4.6,
  hashExternalCoefficient: 9,
  hashReputationMultiplier: 2,
  domainWeakBaseMultiplier: 2,
  domainWeakRatioScale: 6,
  domainStrongVtMultiplier: 6.2,
  neutralSourceOpposeWeight: 0.35,
  vtStrongMaliciousRatio: 0.15,
  abuseipdb100Multiplier: 5,
  abuseipdb75Multiplier: 3.75,
  abuseipdb50Multiplier: 1.8,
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
