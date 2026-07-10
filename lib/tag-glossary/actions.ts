"use server";

import { ensureTagGlossarySeeded } from "@/lib/tag-glossary/seed";
import { explainMitreFromBundle } from "@/lib/tag-glossary/mitre-lookup";
import { mitreGlossaryKeys } from "@/lib/tag-glossary/mitre-keys";
import { getTagGlossaryEntry } from "@/lib/tag-glossary/repository";
import { explainTag, type TagLibraryEntry } from "@/lib/tag-library";

async function explainFromDb(rawTag: string): Promise<TagLibraryEntry | null> {
  for (const key of mitreGlossaryKeys(rawTag)) {
    const row = await getTagGlossaryEntry(key);
    if (row?.description) {
      return {
        ...row,
        label: row.label ?? row.tag,
        description: row.description,
      };
    }
  }
  // Non-MITRE tags: single normalized lookup
  const row = await getTagGlossaryEntry(rawTag);
  if (!row?.description) return null;
  return {
    ...row,
    label: row.label ?? row.tag,
    description: row.description,
  };
}

/**
 * Resolve a tag / ATT&CK technique explanation from Postgres, then the
 * official ATT&CK bundle, then the in-code library.
 */
export async function explainTagAction(rawTag: string): Promise<TagLibraryEntry> {
  try {
    await ensureTagGlossarySeeded();
    const fromDb = await explainFromDb(rawTag);
    if (fromDb) return fromDb;
  } catch {
    // Fall through to bundle / in-code glossary.
  }

  const fromMitre = explainMitreFromBundle(rawTag);
  if (fromMitre) return fromMitre;

  return explainTag(rawTag);
}
