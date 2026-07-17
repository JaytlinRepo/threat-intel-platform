/**
 * MITRE ATT&CK "Software" (malware/tool) index — authoritative descriptions,
 * S-codes, aliases, the groups that use a family, and the techniques it employs.
 * Built once from the enterprise-attack STIX bundle, cached in-process (families
 * change slowly), best-effort. Empty on fetch failure so the dossier is unaffected.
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

export interface MitreSoftware {
  attackId: string; // S####
  url: string;
  name: string;
  description: string;
  aliases: string[];
  techniques: string[];
  groups: string[];
}

export type MitreSoftwareIndex = Map<string, MitreSoftware>;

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

/** Build the name→software index from a parsed enterprise-attack STIX bundle. */
export function buildMitreSoftwareIndex(objects: StixObject[]): MitreSoftwareIndex {
  const byId = new Map<string, StixObject>();
  for (const o of objects) byId.set(o.id, o);

  const softwareById = new Map<string, MitreSoftware>();
  for (const o of objects) {
    if ((o.type !== "malware" && o.type !== "tool") || o.x_mitre_deprecated || o.revoked) continue;
    const ext = (o.external_references ?? []).find((r) => r.source_name === "mitre-attack");
    if (!ext?.external_id) continue;
    softwareById.set(o.id, {
      attackId: ext.external_id,
      url: ext.url ?? `https://attack.mitre.org/software/${ext.external_id}/`,
      name: o.name ?? ext.external_id,
      description: cleanAttackDescription(o.description ?? ""),
      aliases: (o.x_mitre_aliases ?? []).filter((a) => a && a !== o.name),
      techniques: [],
      groups: [],
    });
  }

  for (const o of objects) {
    if (o.type !== "relationship" || o.relationship_type !== "uses") continue;
    // group uses software → attribution
    const asTarget = o.target_ref ? softwareById.get(o.target_ref) : undefined;
    if (asTarget && o.source_ref) {
      const src = byId.get(o.source_ref);
      if (src?.type === "intrusion-set" && src.name) asTarget.groups.push(src.name);
    }
    // software uses technique
    const asSource = o.source_ref ? softwareById.get(o.source_ref) : undefined;
    if (asSource && o.target_ref) {
      const tgt = byId.get(o.target_ref);
      if (tgt?.type === "attack-pattern" && tgt.name) asSource.techniques.push(tgt.name);
    }
  }

  const index: MitreSoftwareIndex = new Map();
  for (const sw of softwareById.values()) {
    sw.groups = [...new Set(sw.groups)];
    sw.techniques = [...new Set(sw.techniques)];
    for (const key of [sw.name, ...sw.aliases]) {
      const norm = normalizeMalwareName(key);
      if (norm && !index.has(norm)) index.set(norm, sw);
    }
  }
  return index;
}

let cache: { index: MitreSoftwareIndex; at: number } | null = null;

export async function getMitreSoftwareIndex(opts: {
  fetch?: typeof fetch;
} = {}): Promise<MitreSoftwareIndex> {
  if (cache && Date.now() - cache.at < INDEX_TTL_MS) return cache.index;
  try {
    const http = opts.fetch ?? fetch;
    const res = await http(ATTACK_STIX_URL, { signal: AbortSignal.timeout(25_000) });
    if (!res.ok) return cache?.index ?? new Map();
    const bundle = (await res.json()) as { objects?: StixObject[] };
    const index = buildMitreSoftwareIndex(bundle.objects ?? []);
    cache = { index, at: Date.now() };
    return index;
  } catch {
    return cache?.index ?? new Map();
  }
}

export function resolveMitreSoftware(
  names: string[],
  index: MitreSoftwareIndex
): MitreSoftware | null {
  for (const n of names) {
    const hit = index.get(normalizeMalwareName(n));
    if (hit) return hit;
  }
  return null;
}

export function resetMitreSoftwareCache(): void {
  cache = null;
}
