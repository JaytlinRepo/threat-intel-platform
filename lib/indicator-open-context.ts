// Contextual narrative when an analyst opens an indicator — synthesizes verdict
// math, vendor enrichment, and in-platform links. Deterministic (no LLM).

import type { ComputedCluster } from "./clusters";
import { formatClusterGroupId } from "./clusters";
import { isEnrichmentEvidence } from "./source-contributions";
import type { RelatedIndicators } from "./indicator-relations";
import { matchingIRs } from "./ir-match";
import { indicatorDescription } from "./indicator-description";
import {
  bucketFromScore,
  bucketLabel,
  SCORE_MAX,
} from "./scoring";
import type { SourceAgreement } from "./source-agreement";
import type {
  Campaign,
  Case,
  Evidence,
  Indicator,
  IntelligenceRequirement,
  Source,
  ThreatGroup,
  Verdict,
} from "./types";

export type ContextLinkKind =
  | "case"
  | "cluster"
  | "threat_group"
  | "campaign"
  | "ir"
  | "indicator";

export interface ContextLink {
  kind: ContextLinkKind;
  id: string;
  label: string;
  detail?: string;
}

export interface IndicatorOpenContext {
  headline: string;
  summary: string;
  verdictLine: string;
  reasoning: string[];
  enrichmentLines: string[];
  links: ContextLink[];
  suggestedActions: string[];
}

export interface IndicatorOpenContextInput {
  indicator: Indicator;
  verdict: Verdict;
  evidence: Evidence[];
  sources: Record<string, Source>;
  threatGroups: ThreatGroup[];
  campaigns: Campaign[];
  cases: Case[];
  memberClusters: ComputedCluster[];
  discoveredAssociations: ComputedCluster[];
  intelligenceRequirements: IntelligenceRequirement[];
  related: RelatedIndicators | null;
  sourceAgreement: SourceAgreement;
}

function humanizeClaimType(claimType: string): string {
  return claimType.replace(/_/g, " ");
}

function activityHeadlineLabel(activityClass: string): string {
  switch (activityClass) {
    case "c2":
      return "C2";
    case "ddos":
      return "DDoS";
    default:
      return activityClass
        .replace(/_/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

function topVerdictReasons(
  verdict: Verdict,
  sources: Record<string, Source>,
  indicator: Indicator
): string[] {
  const lines: string[] = [];
  const { assembly, aggregation, decomposition } = verdict;

  const internalLine = indicatorInternalObservationLine(indicator);
  if (internalLine) lines.push(internalLine);
  if (assembly.massScannerCeiling != null) {
    lines.push(
      `Mass-scanner classification capped the score at ${assembly.massScannerCeiling} — treat relevance separately from maliciousness.`
    );
  }

  const sorted = [...decomposition].sort(
    (a, b) => Math.abs(b.contribution) - Math.abs(a.contribution)
  );
  for (const factor of sorted.slice(0, 3)) {
    const src = sources[factor.sourceId]?.name ?? factor.sourceId;
    const sign = factor.contribution >= 0 ? "raises" : "lowers";
    lines.push(
      `${src} ${sign} confidence via ${humanizeClaimType(factor.claimType)} (${factor.explanation})`
    );
  }

  if (aggregation.disagreement > 0.35) {
    lines.push(
      `Sources disagree (${Math.round(aggregation.disagreement * 100)}% disagreement) — widen uncertainty band.`
    );
  } else if (aggregation.effectiveN >= 2) {
    lines.push(
      `${aggregation.effectiveN.toFixed(1)} effective independent observations after correlation discounting.`
    );
  }

  return lines.slice(0, 5);
}

function indicatorInternalObservationLine(indicator: Indicator): string | null {
  if (!indicator.internalObservation) return null;
  // Internal observation is tenant context shown alongside — not folded into
  // the community score, which stays identical to what the IDE and the shared
  // enrichment library compute from the same vendor data.
  return `Internal observation: your environment has seen this IOC — tracked as context, separate from the community score.`;
}

function enrichmentSummaries(
  indicatorId: string,
  evidence: Evidence[],
  sources: Record<string, Source>
): string[] {
  const latestBySource = new Map<string, Evidence>();
  for (const ev of evidence) {
    if (ev.subjectId !== indicatorId) continue;
    if (!isEnrichmentEvidence(ev) && sources[ev.sourceId]?.category !== "vendor") continue;
    const prev = latestBySource.get(ev.sourceId);
    if (!prev || new Date(ev.assertedAt).getTime() > new Date(prev.assertedAt).getTime()) {
      latestBySource.set(ev.sourceId, ev);
    }
  }

  return [...latestBySource.entries()]
    .map(([sourceId, ev]) => {
      const name = sources[sourceId]?.name ?? sourceId;
      return `${name}: ${ev.claimValue}`;
    })
    .slice(0, 4);
}

function buildLinks(input: IndicatorOpenContextInput): ContextLink[] {
  const { indicator, threatGroups, campaigns, cases, memberClusters, intelligenceRequirements } =
    input;
  const links: ContextLink[] = [];

  for (const gid of indicator.threatGroupIds) {
    const g = threatGroups.find((x) => x.id === gid);
    if (g) links.push({ kind: "threat_group", id: g.id, label: g.canonicalName });
  }
  for (const cid of indicator.campaignIds) {
    const c = campaigns.find((x) => x.id === cid);
    if (c) links.push({ kind: "campaign", id: c.id, label: c.name });
  }
  for (const c of cases) {
    links.push({ kind: "case", id: c.id, label: c.title, detail: c.status.replace(/_/g, " ") });
  }
  for (const cluster of memberClusters.slice(0, 3)) {
    links.push({
      kind: "cluster",
      id: cluster.id,
      label: `Group #${formatClusterGroupId(cluster.groupId)}`,
      detail: cluster.label,
    });
  }
  for (const ir of matchingIRs(indicator, intelligenceRequirements)) {
    links.push({ kind: "ir", id: ir.id, label: ir.pir, detail: ir.description });
  }

  return links;
}

export function buildIndicatorOpenContext(input: IndicatorOpenContextInput): IndicatorOpenContext {
  const {
    indicator,
    verdict,
    evidence,
    sources,
    threatGroups,
    campaigns,
    sourceAgreement,
  } = input;

  const bucket = bucketFromScore(verdict.score);
  const activity = activityHeadlineLabel(indicator.activityClass);
  const enrichmentLines = enrichmentSummaries(indicator.id, evidence, sources);

  const headline = `${bucketLabel(bucket)} · ${activity} ${indicator.type.toUpperCase()}`;

  const summary = indicatorDescription(indicator, threatGroups, campaigns);

  const uncertainty =
    verdict.uncertaintyHigh - verdict.uncertaintyLow > 80
      ? ` (±${Math.round((verdict.uncertaintyHigh - verdict.uncertaintyLow) / 2)} uncertainty)`
      : "";

  const agreementNote =
    sourceAgreement.total > 0
      ? ` · ${sourceAgreement.supporting} supporting source${sourceAgreement.supporting === 1 ? "" : "s"}`
      : "";

  const verdictLine = `Score ${Math.round(verdict.score)}/${SCORE_MAX}${uncertainty}${agreementNote}.`;

  const reasoning = topVerdictReasons(verdict, sources, indicator);
  if (reasoning.length === 0 && evidence.length === 0) {
    reasoning.push("No evidence claims yet — score reflects the neutral baseline until enrichment lands.");
  }

  const links = buildLinks(input);

  return {
    headline,
    summary,
    verdictLine,
    reasoning,
    enrichmentLines,
    links,
    suggestedActions: [],
  };
}
