// Official ATT&CK glossary lookup from the bundled STIX-derived JSON.

import { mitreGlossaryKeys } from "@/lib/tag-glossary/mitre-keys";
import type { TagLibraryEntry } from "@/lib/tag-library";
import mitreAttackEntries from "@/lib/tag-glossary/mitre-attack-entries.json";

const MITRE_BY_TAG: Map<string, TagLibraryEntry> = new Map(
  (mitreAttackEntries as TagLibraryEntry[]).map((entry) => [entry.tag, entry])
);

export function explainMitreFromBundle(raw: string): TagLibraryEntry | null {
  for (const key of mitreGlossaryKeys(raw)) {
    const hit = MITRE_BY_TAG.get(key);
    if (hit?.description) {
      return {
        ...hit,
        tag: key,
        label: hit.label ?? hit.tag,
      };
    }
  }
  return null;
}
