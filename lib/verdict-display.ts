// Analyst-facing labels for verdict math — plain language, rounded numbers.

import { isInterestingDnsPivot } from "./dns-pivot-signal";
import type { ClaimType, Evidence, Source } from "./types";

const CLAIM_TYPE_LABELS: Record<ClaimType, string> = {
  network_telemetry: "Network activity in your environment",
  human_analyst_assertion: "Analyst assessment",
  document_reference: "Source report",
  sigma_match: "SIEM detection rule match",
  sandbox_detonation: "Malware sandbox analysis",
  yara_match: "YARA rule match",
  reputation_assertion: "Reputation feed assessment",
  community_reputation: "Community reputation sentiment",
  greynoise_classification: "GreyNoise classification",
  passive_dns: "Passive DNS observation",
  whois_record: "WHOIS registration data",
  tls_observation: "TLS certificate observation",
  resolution: "DNS resolution",
  ttp_observation: "ATT&CK technique mapping",
  campaign_association: "Campaign linkage",
  malware_association: "Malware family linkage",
  infrastructure_overlap: "Shared infrastructure overlap",
  victimology: "Victimology context",
  vulnerability_metadata: "Vulnerability metadata (NVD)",
  known_exploited: "CISA Known Exploited Vulnerability",
  exploit_probability: "Exploit prediction (EPSS)",
  corpus_membership: "Public corpus membership",
  corpus_absence: "Not listed in public corpus",
};

export function claimTypeLabel(claimType: ClaimType): string {
  return CLAIM_TYPE_LABELS[claimType] ?? claimType.replace(/_/g, " ");
}

/** Whole-number score for UI (0–1000). */
export function formatVerdictScore(score: number): number {
  return Math.round(Math.min(1000, Math.max(0, score)));
}

/** Rounded contribution points for compact display. */
export function formatContributionPoints(contribution: number): string {
  const pts = Math.round(Math.abs(contribution));
  if (contribution > 0) return `+${pts}`;
  if (contribution < 0) return `−${pts}`;
  return "0";
}

export function contributionImpactLabel(contribution: number): string {
  const abs = Math.abs(contribution);
  if (abs >= 18) {
    return contribution > 0 ? "Strong pull toward malicious" : "Strong pull toward benign";
  }
  if (abs >= 10) {
    return contribution > 0 ? "Moderate pull toward malicious" : "Moderate pull toward benign";
  }
  if (abs >= 4) {
    return contribution > 0 ? "Slight increase in confidence" : "Slight decrease in confidence";
  }
  return "Minor effect on score";
}

/** One-line explanation of how a single evidence row affected the verdict. */
export function describeEvidenceContribution(
  ev: Evidence,
  source: Source,
  contribution: number
): string {
  const label = claimTypeLabel(ev.claimType);
  const via = ev.isTransitive ? " (related infrastructure)" : "";

  if (contribution > 0) {
    return `${source.name}${via}: ${label} supports a malicious assessment`;
  }
  if (contribution < 0) {
    return `${source.name}${via}: ${label} argues against malicious intent`;
  }
  if (
    (ev.claimType === "passive_dns" || ev.claimType === "resolution") &&
    isInterestingDnsPivot(ev.claimValue)
  ) {
    return `${source.name}${via}: ${label} — score-neutral pivot (investigate the hostname)`;
  }
  return `${source.name}${via}: ${label} — neutral context only`;
}

export function formatEvidenceCoverage(completeness: number): string {
  const pct = Math.round(completeness * 100);
  if (pct >= 80) return `Strong evidence coverage (${pct}%)`;
  if (pct >= 50) return `Moderate evidence coverage (${pct}%)`;
  return `Limited evidence coverage (${pct}%) — treat score with extra caution`;
}
