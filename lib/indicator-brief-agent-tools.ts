// Agent tools — deterministic lookups the brief agent uses before synthesis.
// MITRE technique resolution + document/evidence review (no live web calls).

import { groupTechniquesByTactic, lookupTechnique, mitreUrl, TACTIC_LABEL } from "./mitre";
import { buildEnrichmentAgentToolContext } from "./enrichment/enrichment-agent-tools";
import type { IndicatorBriefEnrichmentTools } from "./enrichment/enrichment-agent-tools";
import type { Evidence, Indicator, Source, ThreatGroup } from "./types";

const DOCUMENT_CLAIM_TYPES = new Set<Evidence["claimType"]>([
  "sandbox_detonation",
  "human_analyst_assertion",
  "yara_match",
  "sigma_match",
  "malware_association",
  "campaign_association",
  "ttp_observation",
]);

export interface IndicatorBriefMitreTechnique {
  id: string;
  name: string;
  tactic: string;
  tacticLabel: string;
  url: string;
  attributedFrom: "indicator" | "threat_group";
  groupName?: string;
}

export interface IndicatorBriefDocumentEntry {
  claimType: string;
  summary: string;
  sourceName: string;
  observedAt: string;
}

export interface IndicatorBriefAgentTools {
  mitre: {
    techniques: IndicatorBriefMitreTechnique[];
    byTactic: Array<{ tactic: string; tacticLabel: string; techniques: IndicatorBriefMitreTechnique[] }>;
  };
  documents: {
    analystDescription?: string;
    evidenceNotes: IndicatorBriefDocumentEntry[];
  };
  /** Vendor enrichment tools — available vs invoked for this lookup (MCP-style). */
  enrichment: IndicatorBriefEnrichmentTools;
}

function resolveMitreTechnique(
  id: string,
  attributedFrom: "indicator" | "threat_group",
  groupName?: string
): IndicatorBriefMitreTechnique {
  const ref = lookupTechnique(id);
  return {
    id: ref.id,
    name: ref.name,
    tactic: ref.tactic,
    tacticLabel: TACTIC_LABEL[ref.tactic],
    url: mitreUrl(ref.id),
    attributedFrom,
    groupName,
  };
}

export function gatherMitreToolFacts(input: {
  indicator: Pick<Indicator, "mitreTechniques" | "threatGroupIds">;
  threatGroups: ThreatGroup[];
}): IndicatorBriefMitreTechnique[] {
  const { indicator, threatGroups } = input;
  const seen = new Set<string>();
  const techniques: IndicatorBriefMitreTechnique[] = [];

  for (const id of indicator.mitreTechniques ?? []) {
    const trimmed = id.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    techniques.push(resolveMitreTechnique(trimmed, "indicator"));
  }

  for (const groupId of indicator.threatGroupIds) {
    const group = threatGroups.find((g) => g.id === groupId);
    if (!group?.attackTechniques?.length) continue;
    for (const id of group.attackTechniques) {
      const trimmed = id.trim();
      if (!trimmed || seen.has(trimmed)) continue;
      seen.add(trimmed);
      techniques.push(
        resolveMitreTechnique(trimmed, "threat_group", group.canonicalName ?? group.id)
      );
    }
  }

  return techniques;
}

export function gatherDocumentToolEntries(input: {
  indicator: Pick<Indicator, "id" | "description">;
  evidence: Evidence[];
  sources: Record<string, Source>;
  limit?: number;
}): IndicatorBriefDocumentEntry[] {
  const { indicator, evidence, sources, limit = 8 } = input;

  return evidence
    .filter((ev) => ev.subjectId === indicator.id && DOCUMENT_CLAIM_TYPES.has(ev.claimType))
    .sort((a, b) => b.observedAt.localeCompare(a.observedAt))
    .slice(0, limit)
    .map((ev) => ({
      claimType: ev.claimType.replace(/_/g, " "),
      summary: ev.claimValue.trim(),
      sourceName: sources[ev.sourceId]?.name ?? ev.sourceId,
      observedAt: ev.observedAt,
    }))
    .filter((row) => row.summary.length > 0);
}

export function runBriefAgentTools(input: {
  indicator: Indicator;
  threatGroups: ThreatGroup[];
  evidence: Evidence[];
  sources: Record<string, Source>;
  enrichmentTools?: IndicatorBriefEnrichmentTools;
}): IndicatorBriefAgentTools {
  const techniques = gatherMitreToolFacts({
    indicator: input.indicator,
    threatGroups: input.threatGroups,
  });

  const byTacticMap = groupTechniquesByTactic(techniques.map((t) => t.id));
  const byTactic = byTacticMap.map(({ tactic, techniques: refs }) => ({
    tactic,
    tacticLabel: TACTIC_LABEL[tactic],
    techniques: refs.map((ref) => techniques.find((t) => t.id === ref.id)!),
  }));

  const analystDescription = input.indicator.description?.trim() || undefined;
  const evidenceNotes = gatherDocumentToolEntries({
    indicator: input.indicator,
    evidence: input.evidence,
    sources: input.sources,
  });

  return {
    mitre: { techniques, byTactic },
    documents: {
      analystDescription,
      evidenceNotes,
    },
    enrichment:
      input.enrichmentTools ??
      buildEnrichmentAgentToolContext({
        indicatorType: input.indicator.type,
        enrichment: null,
      }),
  };
}
