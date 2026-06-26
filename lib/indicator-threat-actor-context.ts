// Threat-actor context for an indicator — merges catalog attribution, evidence
// claims, techniques, and malware into one analyst-facing profile.

import { KNOWN_MALWARE_FAMILIES } from "./coach";
import { lookupTechnique } from "./mitre";
import type { Campaign, Evidence, Indicator, Source, ThreatGroup } from "./types";

const TECHNIQUE_ID_RE = /T\d{4}(?:\.\d{3})?/gi;

export interface ObservedMalware {
  name: string;
  sourceName: string;
  detail: string;
}

export interface ObservedTechnique {
  id: string;
  name: string;
  tacticLabel: string;
  provenance: "indicator" | "group" | "evidence";
  sourceName?: string;
}

export interface ThreatActorAttribution {
  group: ThreatGroup;
  campaigns: Campaign[];
  attributingSources: string[];
  peerIndicatorCount: number;
}

export interface IndicatorThreatActorContext {
  hasContext: boolean;
  attributions: ThreatActorAttribution[];
  techniques: ObservedTechnique[];
  malware: ObservedMalware[];
  nationStates: string[];
  /** One-line summary for compact surfaces (queue, list tooltips). */
  summaryLine: string;
}

function uniqueStrings(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

function groupMatchesText(group: ThreatGroup, text: string): boolean {
  const hay = text.toLowerCase();
  if (hay.includes(group.canonicalName.toLowerCase())) return true;
  return group.aliases.some((alias) => hay.includes(alias.toLowerCase()));
}

export function resolveThreatGroupsForIndicator(
  indicator: Indicator,
  evidence: Evidence[],
  groups: ThreatGroup[]
): ThreatGroup[] {
  const byId = new Map(groups.map((g) => [g.id, g]));
  const resolved = new Map<string, ThreatGroup>();

  for (const id of indicator.threatGroupIds) {
    const g = byId.get(id);
    if (g) resolved.set(g.id, g);
  }

  for (const tag of indicator.tags) {
    if (!tag.startsWith("actor:")) continue;
    const name = tag.slice("actor:".length).trim();
    const match = groups.find(
      (g) =>
        g.canonicalName.toLowerCase() === name.toLowerCase() ||
        g.aliases.some((a) => a.toLowerCase() === name.toLowerCase())
    );
    if (match) resolved.set(match.id, match);
  }

  for (const ev of evidence) {
    if (ev.claimType !== "campaign_association" && ev.claimType !== "malware_association") {
      continue;
    }
    for (const group of groups) {
      if (groupMatchesText(group, ev.claimValue)) {
        resolved.set(group.id, group);
      }
    }
  }

  return [...resolved.values()];
}

function extractTechniqueIds(text: string): string[] {
  const matches = text.match(TECHNIQUE_ID_RE);
  if (!matches) return [];
  return uniqueStrings(matches.map((m) => m.toUpperCase()));
}

function extractMalwareNames(text: string): string[] {
  const found: string[] = [];
  const hay = text.toLowerCase();
  for (const family of KNOWN_MALWARE_FAMILIES) {
    if (hay.includes(family.toLowerCase())) {
      found.push(family);
    }
  }
  return found;
}

function buildTechniques(
  indicator: Indicator,
  groups: ThreatGroup[],
  evidence: Evidence[],
  sources: Record<string, Source>
): ObservedTechnique[] {
  const seen = new Set<string>();
  const out: ObservedTechnique[] = [];

  const add = (
    id: string,
    provenance: ObservedTechnique["provenance"],
    sourceName?: string
  ) => {
    const key = id.toUpperCase();
    if (seen.has(key)) return;
    seen.add(key);
    const ref = lookupTechnique(key);
    out.push({
      id: ref.id,
      name: ref.name,
      tacticLabel: ref.tactic.replace(/-/g, " "),
      provenance,
      sourceName,
    });
  };

  for (const id of indicator.mitreTechniques ?? []) {
    add(id, "indicator");
  }

  for (const group of groups) {
    for (const id of group.attackTechniques ?? []) {
      add(id, "group");
    }
  }

  for (const ev of evidence) {
    if (ev.claimType !== "ttp_observation") continue;
    const src = sources[ev.sourceId]?.name ?? ev.sourceId;
    for (const id of extractTechniqueIds(ev.claimValue)) {
      add(id, "evidence", src);
    }
  }

  return out;
}

function buildMalware(
  evidence: Evidence[],
  sources: Record<string, Source>
): ObservedMalware[] {
  const seen = new Set<string>();
  const out: ObservedMalware[] = [];

  for (const ev of evidence) {
    if (ev.claimType !== "malware_association") continue;
    const src = sources[ev.sourceId]?.name ?? ev.sourceId;
    const names = extractMalwareNames(ev.claimValue);
    if (names.length === 0) {
      const key = ev.claimValue.slice(0, 80);
      if (!seen.has(key)) {
        seen.add(key);
        out.push({ name: ev.claimValue.slice(0, 48), sourceName: src, detail: ev.claimValue });
      }
      continue;
    }
    for (const name of names) {
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ name, sourceName: src, detail: ev.claimValue });
    }
  }

  return out;
}

function buildAttributions(
  groups: ThreatGroup[],
  indicator: Indicator,
  campaigns: Campaign[],
  evidence: Evidence[],
  sources: Record<string, Source>,
  allIndicators: Indicator[]
): ThreatActorAttribution[] {
  return groups.map((group) => {
    const linkedCampaigns = campaigns.filter(
      (c) => indicator.campaignIds.includes(c.id) && c.threatGroupId === group.id
    );

    const attributingSources = uniqueStrings(
      evidence
        .filter(
          (ev) =>
            (ev.claimType === "campaign_association" || ev.claimType === "malware_association") &&
            groupMatchesText(group, ev.claimValue)
        )
        .map((ev) => sources[ev.sourceId]?.name ?? ev.sourceId)
    );

    const peerIndicatorCount = allIndicators.filter(
      (i) => i.id !== indicator.id && i.threatGroupIds.includes(group.id)
    ).length;

    return {
      group,
      campaigns: linkedCampaigns,
      attributingSources,
      peerIndicatorCount,
    };
  });
}

function buildSummaryLine(
  attributions: ThreatActorAttribution[],
  techniques: ObservedTechnique[],
  malware: ObservedMalware[]
): string {
  const parts: string[] = [];

  if (attributions.length > 0) {
    const primary = attributions[0]!;
    parts.push(primary.group.canonicalName);
    if (primary.group.origin) {
      parts.push(primary.group.origin);
    }
  }

  if (malware.length > 0) {
    parts.push(`malware: ${malware.slice(0, 2).map((m) => m.name).join(", ")}`);
  }

  const observed = techniques.filter((t) => t.provenance === "indicator" || t.provenance === "evidence");
  if (attributions.length > 0 && observed.length > 0) {
    parts.push(observed.slice(0, 2).map((t) => t.id).join(", "));
  }

  return parts.join(" · ");
}

export function buildIndicatorThreatActorContext(
  indicator: Indicator,
  evidence: Evidence[],
  sources: Record<string, Source>,
  groups: ThreatGroup[],
  campaigns: Campaign[],
  allIndicators: Indicator[] = []
): IndicatorThreatActorContext {
  const resolvedGroups = resolveThreatGroupsForIndicator(indicator, evidence, groups);
  const techniques = buildTechniques(indicator, resolvedGroups, evidence, sources);
  const malware = buildMalware(evidence, sources);
  const attributions = buildAttributions(
    resolvedGroups,
    indicator,
    campaigns,
    evidence,
    sources,
    allIndicators
  );
  const nationStates = uniqueStrings(resolvedGroups.map((g) => g.origin));
  // Techniques alone are behavior labels (e.g. T1595.001 scanning), not threat actors.
  const hasContext = attributions.length > 0 || malware.length > 0;

  return {
    hasContext,
    attributions,
    techniques,
    malware,
    nationStates,
    summaryLine: buildSummaryLine(attributions, techniques, malware),
  };
}
