/**
 * Threat-actor dossier — the "search by threat actor" result, the actor analogue
 * of the malware and CVE dossiers. A typed name / alias / G-code resolves via the
 * MITRE ATT&CK group index (comprehensive, alias-rich) and, when present, the
 * tenant's own curated ThreatGroup records (motivation / origin / active). The
 * result is CONTEXT, not a verdict — actors are never scored.
 *
 * Pivots hang off `software` (families the actor uses → malware dossier),
 * `techniques` (ATT&CK), and `linkedIndicators` (tenant IOCs tagged with the
 * group). Narrative comes from the AI assessment (web-search grounded), mirroring
 * the malware/CVE dossiers.
 */

import {
  getMitreGroupIndex,
  resolveMitreGroup,
  type MitreGroup,
  type MitreGroupIndex,
} from "@/lib/enrichment/mitre-attack-groups";
import { normalizeMalwareName } from "@/lib/enrichment/malware-catalog";
import type { IndicatorType, ThreatGroup } from "@/lib/types";

export interface ThreatActorLinkedIndicator {
  indicatorId: string;
  type: IndicatorType;
  value: string;
}

export interface ThreatActorDossierGroup {
  /** MITRE G-code when the actor is tracked in ATT&CK. */
  attackId?: string;
  url?: string;
  name: string;
  aliases: string[];
  description?: string;
  /** Local curation, when the tenant tracks this actor. */
  motivation?: string;
  origin?: string;
  active?: boolean;
}

export interface ThreatActorDossier {
  query: string;
  found: boolean;
  group: ThreatActorDossierGroup | null;
  /** Malware/tool names the actor uses — each pivots to a malware dossier. */
  software: string[];
  /** ATT&CK technique names the actor employs. */
  techniques: string[];
  /** Tenant indicators tagged with this actor (empty for standalone Lookup). */
  linkedIndicators: ThreatActorLinkedIndicator[];
}

function mergeAliases(primary: string, ...lists: string[][]): string[] {
  const seen = new Set<string>([normalizeMalwareName(primary)]);
  const out: string[] = [];
  for (const value of lists.flat()) {
    const norm = normalizeMalwareName(value);
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    out.push(value);
  }
  return out;
}

/** Find a tenant-curated group whose canonical name or an alias matches the query. */
export function resolveLocalThreatGroup(
  query: string,
  groups: ThreatGroup[]
): ThreatGroup | null {
  const q = normalizeMalwareName(query);
  if (!q) return null;
  for (const group of groups) {
    if (normalizeMalwareName(group.canonicalName) === q) return group;
    if (group.aliases.some((a) => normalizeMalwareName(a) === q)) return group;
  }
  return null;
}

export async function buildThreatActorDossier(
  query: string,
  opts: {
    fetch?: typeof fetch;
    mitreIndex?: MitreGroupIndex;
    /** Tenant-curated actors, for motivation/origin overlay. Empty for standalone. */
    localGroups?: ThreatGroup[];
    /** Tenant IOCs tagged with the resolved group id. Injectable for tests / RLS. */
    loadLinkedIndicators?: (groupId: string) => Promise<ThreatActorLinkedIndicator[]>;
  } = {}
): Promise<ThreatActorDossier> {
  const localGroups = opts.localGroups ?? [];
  const localByQuery = resolveLocalThreatGroup(query, localGroups);
  const index = opts.mitreIndex ?? (await getMitreGroupIndex({ fetch: opts.fetch }).catch(() => new Map()));
  // Resolve MITRE by the query plus any local aliases (so a tenant nickname still
  // finds the ATT&CK record).
  const mitreNames = [query, ...(localByQuery ? [localByQuery.canonicalName, ...localByQuery.aliases] : [])];
  const mitre: MitreGroup | null = resolveMitreGroup(mitreNames, index);

  // Back-resolve local curation via MITRE's canonical name / aliases too, so a
  // search for "APT29" still overlays a tenant record named "Cozy Bear".
  const local =
    localByQuery ??
    (mitre
      ? localGroups.find(
          (g) =>
            [mitre.name, ...mitre.aliases].some(
              (n) => resolveLocalThreatGroup(n, [g]) !== null
            )
        ) ?? null
      : null);

  if (!mitre && !local) {
    return { query, found: false, group: null, software: [], techniques: [], linkedIndicators: [] };
  }

  const name = mitre?.name ?? local?.canonicalName ?? query;
  const group: ThreatActorDossierGroup = {
    attackId: mitre?.attackId,
    url: mitre?.url,
    name,
    aliases: mergeAliases(name, mitre?.aliases ?? [], local?.aliases ?? [], local ? [local.canonicalName] : []),
    description: mitre?.description || undefined,
    motivation: local?.motivation,
    origin: local?.origin,
    active: local?.active,
  };

  const linkedIndicators = local && opts.loadLinkedIndicators
    ? await opts.loadLinkedIndicators(local.id).catch(() => [] as ThreatActorLinkedIndicator[])
    : [];

  return {
    query,
    found: true,
    group,
    software: mitre?.software ?? [],
    techniques: mitre?.techniques ?? [],
    linkedIndicators,
  };
}
