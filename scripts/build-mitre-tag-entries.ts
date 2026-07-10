/**
 * Build slim MITRE ATT&CK glossary entries from official STIX 2.1 data.
 * Source: https://github.com/mitre-attack/attack-stix-data
 *
 * Usage:
 *   npx tsx scripts/build-mitre-tag-entries.ts
 *   # or with a local STIX file:
 *   npx tsx scripts/build-mitre-tag-entries.ts tmp/enterprise-attack.json
 */

import { writeFileSync, readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { normalizeIndicatorTag } from "../lib/indicator-curation";
import type { TagLibraryEntry } from "../lib/tag-library";

const STIX_URL =
  "https://raw.githubusercontent.com/mitre-attack/attack-stix-data/master/enterprise-attack/enterprise-attack.json";
const OUT_PATH = resolve("lib/tag-glossary/mitre-attack-entries.json");
const MAX_DESC = 420;

type StixObject = {
  type: string;
  name?: string;
  description?: string;
  revoked?: boolean;
  x_mitre_deprecated?: boolean;
  x_mitre_is_subtechnique?: boolean;
  x_mitre_shortname?: string;
  external_references?: Array<{
    source_name?: string;
    external_id?: string;
    url?: string;
  }>;
};

function firstParagraph(raw: string): string {
  const cleaned = raw
    .replace(/\r\n/g, "\n")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const para = cleaned.split(/\n\n/)[0] ?? cleaned;
  if (para.length <= MAX_DESC) return para;
  const cut = para.slice(0, MAX_DESC - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > 80 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

function attackRef(obj: StixObject) {
  return obj.external_references?.find((r) => r.source_name === "mitre-attack");
}

function techniqueEntry(obj: StixObject): TagLibraryEntry | null {
  if (obj.revoked || obj.x_mitre_deprecated || !obj.description || !obj.name) return null;
  const ref = attackRef(obj);
  const externalId = ref?.external_id;
  if (!externalId?.startsWith("T")) return null;
  const tag = normalizeIndicatorTag(externalId);
  return {
    tag,
    label: `${externalId} ${obj.name}`,
    origin: "mitre",
    category: obj.x_mitre_is_subtechnique ? "subtechnique" : "technique",
    description: firstParagraph(obj.description),
    referenceUrl: ref?.url ?? `https://attack.mitre.org/techniques/${externalId.replace(".", "/")}`,
    referenceLabel: `MITRE ATT&CK ${externalId}`,
  };
}

function tacticEntry(obj: StixObject): TagLibraryEntry | null {
  if (obj.revoked || obj.x_mitre_deprecated || !obj.description || !obj.x_mitre_shortname) {
    return null;
  }
  const ref = attackRef(obj);
  const tag = normalizeIndicatorTag(obj.x_mitre_shortname);
  const tacticId = ref?.external_id;
  return {
    tag,
    label: obj.name,
    origin: "mitre",
    category: "tactic",
    description: firstParagraph(obj.description),
    referenceUrl: ref?.url ?? `https://attack.mitre.org/tactics/${tacticId ?? ""}`,
    referenceLabel: tacticId ? `MITRE ATT&CK ${tacticId}` : "MITRE ATT&CK",
  };
}

/** Also index common name slugs (e.g. phishing) when unique to one technique. */
function nameSlugEntries(techniques: TagLibraryEntry[], objects: StixObject[]): TagLibraryEntry[] {
  const bySlug = new Map<string, StixObject[]>();
  for (const obj of objects) {
    if (obj.type !== "attack-pattern" || obj.revoked || obj.x_mitre_deprecated) continue;
    if (!obj.name) continue;
    const slug = normalizeIndicatorTag(obj.name);
    if (!slug || slug.length < 4) continue;
    const list = bySlug.get(slug) ?? [];
    list.push(obj);
    bySlug.set(slug, list);
  }

  const taken = new Set(techniques.map((e) => e.tag));
  const extras: TagLibraryEntry[] = [];
  for (const [slug, objs] of bySlug) {
    if (objs.length !== 1 || taken.has(slug)) continue;
    const obj = objs[0]!;
    const base = techniqueEntry(obj);
    if (!base) continue;
    extras.push({
      ...base,
      tag: slug,
      label: base.label,
    });
    taken.add(slug);
  }
  return extras;
}

async function loadStix(pathArg?: string): Promise<StixObject[]> {
  if (pathArg && existsSync(pathArg)) {
    const raw = JSON.parse(readFileSync(pathArg, "utf8")) as { objects?: StixObject[] } | StixObject[];
    return Array.isArray(raw) ? raw : (raw.objects ?? []);
  }
  const local = resolve("tmp/enterprise-attack.json");
  if (existsSync(local)) {
    const raw = JSON.parse(readFileSync(local, "utf8")) as { objects?: StixObject[] };
    return raw.objects ?? [];
  }
  const res = await fetch(STIX_URL);
  if (!res.ok) throw new Error(`Failed to download ATT&CK STIX: ${res.status}`);
  const raw = (await res.json()) as { objects?: StixObject[] };
  return raw.objects ?? [];
}

async function main() {
  const pathArg = process.argv[2];
  const objects = await loadStix(pathArg);

  const tactics = objects
    .filter((o) => o.type === "x-mitre-tactic")
    .map(tacticEntry)
    .filter((e): e is TagLibraryEntry => Boolean(e));

  const techniques = objects
    .filter((o) => o.type === "attack-pattern")
    .map(techniqueEntry)
    .filter((e): e is TagLibraryEntry => Boolean(e));

  const nameSlugs = nameSlugEntries(techniques, objects);
  const byTag = new Map<string, TagLibraryEntry>();
  for (const entry of [...tactics, ...techniques, ...nameSlugs]) {
    byTag.set(entry.tag, entry);
  }
  const entries = [...byTag.values()].sort((a, b) => a.tag.localeCompare(b.tag));

  writeFileSync(OUT_PATH, `${JSON.stringify(entries, null, 2)}\n`);
  console.log(
    JSON.stringify(
      {
        out: OUT_PATH,
        tactics: tactics.length,
        techniques: techniques.length,
        nameSlugs: nameSlugs.length,
        total: entries.length,
        sample: entries.find((e) => e.tag === "t1566") ?? entries[0],
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
