// Shared vendor sources + evidence builders for calibration corpus generation.

import type { ClaimType, Evidence, Indicator, IndicatorType, Source } from "../types";
import type { ScoringScope } from "../scoring";

export const CALIBRATION_NOW = "2026-06-15T12:00:00.000Z";

export const CALIBRATION_SOURCES: Record<string, Source> = {
  src_vt: {
    id: "src_vt",
    name: "VirusTotal",
    category: "vendor",
    reliability: 0.7,
    independentDimension: "av_aggregator",
    agreementWith: {},
    description: "AV aggregator",
  },
  src_abuseipdb: {
    id: "src_abuseipdb",
    name: "AbuseIPDB",
    category: "vendor",
    reliability: 0.78,
    independentDimension: "community_reports",
    agreementWith: {},
    description: "Community abuse reports",
  },
  src_greynoise: {
    id: "src_greynoise",
    name: "GreyNoise",
    category: "vendor",
    reliability: 0.94,
    independentDimension: "internet_scanning",
    agreementWith: {},
    description: "Internet noise",
  },
  src_mandiant: {
    id: "src_mandiant",
    name: "Mandiant",
    category: "feed",
    reliability: 0.86,
    independentDimension: "commercial_intel_b",
    agreementWith: {},
    description: "Commercial intel",
  },
  src_recordedfuture: {
    id: "src_recordedfuture",
    name: "Recorded Future",
    category: "feed",
    reliability: 0.81,
    independentDimension: "commercial_intel_a",
    agreementWith: {},
    description: "Commercial intel",
  },
  src_internal_siem: {
    id: "src_internal_siem",
    name: "Internal SIEM",
    category: "internal",
    reliability: 0.95,
    independentDimension: "internal",
    agreementWith: {},
    description: "Tenant SIEM",
  },
  src_internal_edr: {
    id: "src_internal_edr",
    name: "Internal EDR",
    category: "internal",
    reliability: 0.95,
    independentDimension: "internal_edr",
    agreementWith: {},
    description: "Tenant EDR",
  },
  src_analyst: {
    id: "src_analyst",
    name: "Analyst",
    category: "human",
    reliability: 0.9,
    independentDimension: "human_analyst",
    agreementWith: {},
    description: "Human analyst",
  },
};

export function makeCalibrationIndicator(input: {
  id: string;
  type: IndicatorType;
  value: string;
  activityClass?: Indicator["activityClass"];
  internalObservation?: boolean;
  isMassScanner?: boolean;
}): Indicator {
  return {
    id: input.id,
    type: input.type,
    value: input.value,
    state: "published",
    createdAt: CALIBRATION_NOW,
    submittedBy: "calibration",
    sensitivity: "TLP:GREEN",
    activityClass: input.activityClass ?? "unknown",
    tags: [],
    threatGroupIds: [],
    campaignIds: [],
    internalObservation: input.internalObservation ?? false,
    isMassScanner: input.isMassScanner ?? false,
  };
}

export function makeCalibrationEvidence(input: {
  id: string;
  subjectId: string;
  sourceId: string;
  claimType: ClaimType;
  claimValue: string;
  signal: Evidence["signal"];
  sourceConfidence?: number;
  isTransitive?: boolean;
}): Evidence {
  return {
    id: input.id,
    subjectId: input.subjectId,
    subjectKind: "indicator",
    claimType: input.claimType,
    claimValue: input.claimValue,
    sourceId: input.sourceId,
    sourceConfidence: input.sourceConfidence ?? 0.7,
    observedAt: CALIBRATION_NOW,
    assertedAt: CALIBRATION_NOW,
    isTransitive: input.isTransitive ?? false,
    chainOfCustody: [{ at: CALIBRATION_NOW, by: input.sourceId, action: "enriched" }],
    signal: input.signal,
  };
}

export function vtReputationClaim(
  malicious: number,
  suspicious: number,
  harmless: number,
  engines?: number
): string {
  const total = engines ?? malicious + suspicious + harmless;
  return `VirusTotal: ${malicious} malicious · ${suspicious} suspicious · ${harmless} harmless (${total} engines)`;
}

export function abuseipdbClaim(pct: number, reports: number): string {
  return `AbuseIPDB: ${pct}% abuse confidence · ${reports} reports (90d) · US · Hosting`;
}

export function greynoiseClaim(tone: "benign" | "malicious" | "suspicious" | "unknown"): string {
  const labels = {
    benign: "GreyNoise: benign (Google) · RIOT known service · last seen 2026-06-15",
    malicious: "GreyNoise: malicious · targeted activity · last seen 2026-06-15",
    suspicious: "GreyNoise: suspicious · internet noise · last seen 2026-06-15",
    unknown: "GreyNoise: unknown · internet noise · last seen 2026-06-15",
  };
  return labels[tone];
}

export const CALIBRATION_SCOPES: ScoringScope[] = ["external", "full"];
