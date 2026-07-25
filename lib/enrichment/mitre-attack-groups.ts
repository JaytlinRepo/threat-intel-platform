/**
 * MITRE ATT&CK "Group" (intrusion-set / threat actor) index — the actor analogue
 * of the Software index. Built once from the same enterprise-attack STIX bundle,
 * cached in-process (groups change slowly), best-effort. Empty on fetch failure
 * so the threat-actor dossier degrades to whatever local curation exists.
 *
 * Each group carries its G-code, aliases (the many names one actor is tracked
 * under — APT29 / Cozy Bear / Midnight Blizzard), a plain-text description, the
 * software it is known to use, and the techniques it employs. This is what lets
 * "search a threat actor" resolve a typed name/alias to a real dossier without a
 * hand-kept actor list.
 */

import { normalizeMalwareName } from "./malware-catalog";

/** MITRE descriptions embed markdown links + (Citation: …) — strip to plain text. */
function cleanAttackDescription(s: string): string {
  return s
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\(Citation:[^)]*\)/g, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

const ATTACK_STIX_URL =
  "https://raw.githubusercontent.com/mitre-attack/attack-stix-data/master/enterprise-attack/enterprise-attack.json";
const INDEX_TTL_MS = 7 * 24 * 60 * 60 * 1000; // weekly

export interface MitreGroup {
  attackId: string; // G####
  url: string;
  name: string;
  aliases: string[];
  description: string;
  /** Malware/tool names the group is known to use (from "uses" relationships). */
  software: string[];
  /** ATT&CK technique names the group employs. */
  techniques: string[];
}

/** normalizedName -> group; covers the canonical name and every alias. */
export type MitreGroupIndex = Map<string, MitreGroup>;

interface StixObject {
  id: string;
  type: string;
  name?: string;
  description?: string;
  x_mitre_aliases?: string[];
  x_mitre_deprecated?: boolean;
  revoked?: boolean;
  relationship_type?: string;
  source_ref?: string;
  target_ref?: string;
  external_references?: Array<{ source_name?: string; external_id?: string; url?: string }>;
}

/** Build the name→group index from a parsed enterprise-attack STIX bundle. */
export function buildMitreGroupIndex(objects: StixObject[]): MitreGroupIndex {
  const byId = new Map<string, StixObject>();
  for (const o of objects) byId.set(o.id, o);

  const groupById = new Map<string, MitreGroup>();
  for (const o of objects) {
    if (o.type !== "intrusion-set" || o.x_mitre_deprecated || o.revoked) continue;
    const ext = (o.external_references ?? []).find((r) => r.source_name === "mitre-attack");
    if (!ext?.external_id) continue;
    groupById.set(o.id, {
      attackId: ext.external_id,
      url: ext.url ?? `https://attack.mitre.org/groups/${ext.external_id}/`,
      name: o.name ?? ext.external_id,
      aliases: (o.x_mitre_aliases ?? []).filter((a) => a && a !== o.name),
      description: cleanAttackDescription(o.description ?? ""),
      software: [],
      techniques: [],
    });
  }

  for (const o of objects) {
    if (o.type !== "relationship" || o.relationship_type !== "uses") continue;
    // group uses software / technique → source_ref is the group.
    const group = o.source_ref ? groupById.get(o.source_ref) : undefined;
    if (!group || !o.target_ref) continue;
    const target = byId.get(o.target_ref);
    if (!target?.name) continue;
    if (target.type === "malware" || target.type === "tool") {
      group.software.push(target.name);
    } else if (target.type === "attack-pattern") {
      group.techniques.push(target.name);
    }
  }

  const index: MitreGroupIndex = new Map();
  for (const group of groupById.values()) {
    group.software = [...new Set(group.software)];
    group.techniques = [...new Set(group.techniques)];
    for (const key of [group.name, ...group.aliases]) {
      const norm = normalizeMalwareName(key);
      if (norm && !index.has(norm)) index.set(norm, group);
    }
  }
  return index;
}

let cache: { index: MitreGroupIndex; at: number } | null = null;

export async function getMitreGroupIndex(opts: { fetch?: typeof fetch } = {}): Promise<MitreGroupIndex> {
  if (cache && Date.now() - cache.at < INDEX_TTL_MS) return cache.index;
  try {
    const http = opts.fetch ?? fetch;
    const res = await http(ATTACK_STIX_URL, { signal: AbortSignal.timeout(25_000) });
    if (!res.ok) return cache?.index ?? new Map();
    const bundle = (await res.json()) as { objects?: StixObject[] };
    const index = buildMitreGroupIndex(bundle.objects ?? []);
    cache = { index, at: Date.now() };
    return index;
  } catch {
    return cache?.index ?? new Map();
  }
}

/** Resolve a query (name / alias) to a known group, or null. */
export function resolveMitreGroup(names: string[], index: MitreGroupIndex): MitreGroup | null {
  for (const n of names) {
    const hit = index.get(normalizeMalwareName(n));
    if (hit) return hit;
  }
  return null;
}

export function resetMitreGroupCache(): void {
  cache = null;
}
