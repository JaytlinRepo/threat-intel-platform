// VirusTotal reputation signal bands — strong consensus, weak dissent, or clean.

import type { NormalizedClaim } from "./connectors/types";
import { getScoringParams } from "./scoring-params";
import type { Evidence } from "./types";

export interface VtAnalysisStats {
  malicious: number;
  suspicious: number;
  harmless: number;
  undetected: number;
}

export type VtReputationConsensusBand = "strong" | "weak" | "clean" | "none";

export interface VtReputationResolution {
  signal: NormalizedClaim["signal"];
  flagged: number;
  total: number;
  ratio: number;
  sourceConfidence: number;
  consensusBand: VtReputationConsensusBand;
}

export function getVtStrongMaliciousRatio(): number {
  return getScoringParams().vtStrongMaliciousRatio;
}

/** @deprecated Use getVtStrongMaliciousRatio */
export const VT_STRONG_MALICIOUS_RATIO = getScoringParams().vtStrongMaliciousRatio;

const REPUTATION_CONSENSUS_DECAY = 0.75;

function reputationConfidence(
  signal: NormalizedClaim["signal"],
  malicious: number,
  harmless: number,
  undetected: number
): number {
  if (signal === "neutral") return 0.35;
  const decidingCount =
    signal === "contradicting"
      ? malicious === 0
        ? harmless + undetected
        : harmless
      : malicious;
  const consensus = 1 - Math.pow(REPUTATION_CONSENSUS_DECAY, decidingCount);
  const confidence = Math.max(0.5, Math.min(0.95, 0.5 + 0.45 * consensus));
  return Math.round(confidence * 100) / 100;
}

function weakReputationConfidence(flagged: number, ratio: number): number {
  const engineFactor = 1 - Math.pow(REPUTATION_CONSENSUS_DECAY, flagged);
  const ratioFactor = Math.min(1, ratio / getVtStrongMaliciousRatio());
  const confidence = Math.max(0.28, Math.min(0.55, 0.25 + engineFactor * 0.18 + ratioFactor * 0.12));
  return Math.round(confidence * 100) / 100;
}

export function resolveVtReputationSignal(stats: VtAnalysisStats): VtReputationResolution {
  const flagged = stats.malicious + stats.suspicious;
  const total = flagged + stats.harmless + stats.undetected;
  const ratio = total > 0 ? flagged / total : 0;

  if (flagged === 0) {
    return {
      signal: total > 0 ? "contradicting" : "neutral",
      flagged,
      total,
      ratio,
      sourceConfidence: reputationConfidence(
        total > 0 ? "contradicting" : "neutral",
        flagged,
        stats.harmless,
        stats.undetected
      ),
      consensusBand: total > 0 ? "clean" : "none",
    };
  }

  if (ratio >= getVtStrongMaliciousRatio()) {
    return {
      signal: "supporting",
      flagged,
      total,
      ratio,
      sourceConfidence: reputationConfidence(
        "supporting",
        flagged,
        stats.harmless,
        stats.undetected
      ),
      consensusBand: "strong",
    };
  }

  return {
    signal: "supporting",
    flagged,
    total,
    ratio,
    sourceConfidence: weakReputationConfidence(flagged, ratio),
    consensusBand: "weak",
  };
}

/** Parse VT engine stats from stored claim summaries (enrichment or evidence). */
export function parseVtAnalysisStatsFromClaim(text: string): VtAnalysisStats | null {
  const engineMatch = text.match(
    /VirusTotal:\s*(\d+)\s*malicious\s*·\s*(\d+)\s*suspicious\s*·\s*(\d+)\s*harmless\s*\((\d+)\s*engines\)/i
  );
  if (engineMatch) {
    const malicious = Number(engineMatch[1]);
    const suspicious = Number(engineMatch[2]);
    const harmless = Number(engineMatch[3]);
    const total = Number(engineMatch[4]);
    const undetected = Math.max(0, total - malicious - suspicious - harmless);
    return { malicious, suspicious, harmless, undetected };
  }

  const slashMatch = text.match(/VirusTotal:\s*(\d+)\/(\d+)\s*malicious/i);
  if (slashMatch) {
    const malicious = Number(slashMatch[1]);
    const total = Number(slashMatch[2]);
    return {
      malicious,
      suspicious: 0,
      harmless: Math.max(0, total - malicious),
      undetected: 0,
    };
  }

  return null;
}

type VtReputationRefreshable = {
  claimType: string;
  signal?: NormalizedClaim["signal"];
  sourceConfidence: number;
  claimSummary?: string;
  claimValue?: string;
};

/**
 * Re-derive VT reputation direction from engine counts — stored enrichment may
 * still carry a stale neutral signal from before weak-dissent scoring shipped.
 */
export function refreshVtReputationSignal<T extends VtReputationRefreshable>(item: T): T {
  if (item.claimType !== "reputation_assertion") return item;
  const text = item.claimSummary ?? item.claimValue ?? "";
  if (!/VirusTotal:/i.test(text)) return item;

  const stats = parseVtAnalysisStatsFromClaim(text);
  if (!stats) return item;

  const resolution = resolveVtReputationSignal(stats);
  if (
    resolution.signal === item.signal &&
    resolution.sourceConfidence === item.sourceConfidence
  ) {
    return item;
  }

  return {
    ...item,
    signal: resolution.signal,
    sourceConfidence: resolution.sourceConfidence,
  };
}

export function refreshVtReputationEvidence(evidence: Evidence): Evidence {
  return refreshVtReputationSignal(evidence);
}
