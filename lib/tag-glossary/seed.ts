// Seed / refresh TagGlossary from curated library + vendor taxonomies + ATT&CK.

import {
  countTagGlossaryEntries,
  getTagGlossaryEntry,
  upsertTagGlossaryEntries,
} from "@/lib/tag-glossary/repository";
import { VENDOR_TAG_LIBRARY } from "@/lib/tag-glossary/vendor-tag-entries";
import { OPEN_SOURCE_TAG_LIBRARY, type TagLibraryEntry } from "@/lib/tag-library";
import mitreAttackEntries from "@/lib/tag-glossary/mitre-attack-entries.json";

function curatedEntries(): TagLibraryEntry[] {
  return [
    ...OPEN_SOURCE_TAG_LIBRARY,
    ...VENDOR_TAG_LIBRARY,
  ].filter((entry) => Boolean(entry.description?.trim()));
}

function mitreEntries(): TagLibraryEntry[] {
  return mitreAttackEntries as TagLibraryEntry[];
}

/** Upsert curated + vendor + official ATT&CK glossary rows. */
export async function seedTagGlossaryFromLibrary(): Promise<number> {
  // Curated/vendor first, then MITRE so official tactic/technique copy wins on overlap.
  const curated = await upsertTagGlossaryEntries(curatedEntries());
  const mitre = await upsertTagGlossaryEntries(mitreEntries());
  return curated + mitre;
}

/**
 * Ensure the table has rows including MITRE + vendor taxonomies.
 * Call seedTagGlossaryFromLibrary from prisma seed for a full refresh.
 */
export async function ensureTagGlossarySeeded(): Promise<void> {
  const count = await countTagGlossaryEntries();
  if (count === 0) {
    await seedTagGlossaryFromLibrary();
    return;
  }
  const phishing = await getTagGlossaryEntry("t1566");
  if (!phishing) {
    await upsertTagGlossaryEntries(mitreEntries());
  }
  const portScan = await getTagGlossaryEntry("port-scan");
  if (!portScan) {
    await upsertTagGlossaryEntries(VENDOR_TAG_LIBRARY);
  }
}
