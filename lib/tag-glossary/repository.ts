// Tag glossary persistence — platform-wide, no tenant RLS (like IdeBriefCache).

import { prisma } from "@/lib/db/client";
import { normalizeIndicatorTag } from "@/lib/indicator-curation";
import type { TagLibraryEntry, TagLibraryOrigin } from "@/lib/tag-library";

const ORIGINS = new Set<TagLibraryOrigin>([
  "platform",
  "tenant",
  "misp",
  "mitre",
  "otx",
  "abuse-ch",
  "abuseipdb",
  "greynoise",
]);

function asOrigin(value: string): TagLibraryOrigin {
  return ORIGINS.has(value as TagLibraryOrigin)
    ? (value as TagLibraryOrigin)
    : "platform";
}

export function rowToTagLibraryEntry(row: {
  tag: string;
  label: string | null;
  origin: string;
  category: string | null;
  description: string;
  referenceUrl: string | null;
  referenceLabel: string | null;
}): TagLibraryEntry {
  return {
    tag: row.tag,
    label: row.label ?? undefined,
    origin: asOrigin(row.origin),
    category: row.category ?? undefined,
    description: row.description,
    referenceUrl: row.referenceUrl ?? undefined,
    referenceLabel: row.referenceLabel ?? undefined,
  };
}

export async function getTagGlossaryEntry(
  rawTag: string
): Promise<TagLibraryEntry | null> {
  const tag = normalizeIndicatorTag(rawTag);
  if (!tag) return null;
  const row = await prisma.tagGlossary.findUnique({ where: { tag } });
  return row ? rowToTagLibraryEntry(row) : null;
}

export async function listTagGlossaryEntries(): Promise<TagLibraryEntry[]> {
  const rows = await prisma.tagGlossary.findMany({ orderBy: { tag: "asc" } });
  return rows.map(rowToTagLibraryEntry);
}

export async function countTagGlossaryEntries(): Promise<number> {
  return prisma.tagGlossary.count();
}

/** Upsert curated entries (seed / refresh). Idempotent on tag PK. */
export async function upsertTagGlossaryEntries(
  entries: TagLibraryEntry[]
): Promise<number> {
  const rows = entries
    .map((entry) => {
      const tag = normalizeIndicatorTag(entry.tag);
      if (!tag || !entry.description?.trim()) return null;
      return {
        tag,
        label: entry.label ?? null,
        origin: entry.origin,
        category: entry.category ?? null,
        description: entry.description.trim(),
        referenceUrl: entry.referenceUrl ?? null,
        referenceLabel: entry.referenceLabel ?? null,
      };
    })
    .filter((row): row is NonNullable<typeof row> => Boolean(row));

  const CHUNK = 75;
  let written = 0;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const chunk = rows.slice(i, i + CHUNK);
    await prisma.$transaction(
      chunk.map((row) =>
        prisma.tagGlossary.upsert({
          where: { tag: row.tag },
          create: row,
          update: {
            label: row.label,
            origin: row.origin,
            category: row.category,
            description: row.description,
            referenceUrl: row.referenceUrl,
            referenceLabel: row.referenceLabel,
          },
        })
      )
    );
    written += chunk.length;
  }
  return written;
}
