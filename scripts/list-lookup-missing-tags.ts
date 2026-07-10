import { prisma } from "../lib/db/client";
import { normalizeIndicatorTag } from "../lib/indicator-curation";
import { enrichmentTagsFromResult } from "../lib/enrichment/format";
import { OPEN_SOURCE_TAG_LIBRARY, explainTag } from "../lib/tag-library";
import { VENDOR_TAG_LIBRARY } from "../lib/tag-glossary/vendor-tag-entries";
import { mitreGlossaryKeys } from "../lib/tag-glossary/mitre-keys";
import mitre from "../lib/tag-glossary/mitre-attack-entries.json";
import type { EnrichmentResult } from "../lib/enrichment/orchestrator";

const known = new Set([
  ...OPEN_SOURCE_TAG_LIBRARY.map((e) => e.tag),
  ...VENDOR_TAG_LIBRARY.map((e) => e.tag),
  ...(mitre as Array<{ tag: string }>).map((e) => e.tag),
]);

function hasExplanation(raw: string): boolean {
  const tag = normalizeIndicatorTag(raw);
  if (known.has(tag)) return true;
  for (const key of mitreGlossaryKeys(raw)) {
    if (known.has(key)) return true;
  }
  const entry = explainTag(raw);
  return !(
    entry.origin === "tenant" &&
    entry.description?.includes("No shared taxonomy")
  );
}

function collectTags(session: {
  enrichmentJson: unknown;
  reportJson: unknown;
}): string[] {
  const tags = new Set<string>();
  const push = (value: unknown) => {
    if (typeof value === "string" && value.trim()) tags.add(value.trim());
    else if (Array.isArray(value)) value.forEach(push);
  };

  const enrichment = session.enrichmentJson as EnrichmentResult | null;
  if (enrichment) {
    try {
      enrichmentTagsFromResult(enrichment).forEach((t) => tags.add(t));
    } catch {
      /* ignore shape drift */
    }
  }

  const report = session.reportJson as Record<string, unknown> | null;
  if (report) {
    push(report.tags);
    const indicator = report.indicator as { tags?: unknown } | undefined;
    push(indicator?.tags);
  }

  return [...tags].sort();
}

async function main() {
  const sessions = await prisma.lookupSession.findMany({
    orderBy: { lastViewedAt: "desc" },
    take: 25,
    select: {
      indicatorType: true,
      value: true,
      lastViewedAt: true,
      createdAt: true,
      enrichmentJson: true,
      mitreTechniqueIds: true,
      inferredActivityClass: true,
    },
  });

  for (const session of sessions) {
    const tags = collectTags({
      enrichmentJson: session.enrichmentJson,
      reportJson: null,
    });
    const missing = tags.filter((tag) => !hasExplanation(tag));
    if (tags.length === 0 && !(session.mitreTechniqueIds?.length)) continue;
    console.log(
      JSON.stringify(
        {
          value: session.value,
          type: session.indicatorType,
          activity: session.inferredActivityClass,
          mitre: session.mitreTechniqueIds,
          viewed: session.lastViewedAt ?? session.createdAt,
          tags,
          missing,
        },
        null,
        2
      )
    );
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
