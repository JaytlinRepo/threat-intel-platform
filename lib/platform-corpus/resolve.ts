import { normalizeIndicatorValue } from "@/lib/indicator-normalize";
import type { NormalizedClaim } from "@/lib/connectors/types";
import type { EnrichmentSourceResult } from "@/lib/enrichment/types";
import type { IndicatorType, IntegrationKind } from "@/lib/types";
import { buildCorpusHitClaim, buildCorpusMissClaim } from "./claims";
import { isCorpusFresh, lookupCorpusMember } from "./repository";
import {
  corporaForEnrichmentKind,
  isCorpusBackedEnrichmentKind,
  type PlatformCorpusId,
} from "./types";

function lookupValues(
  indicatorType: IndicatorType,
  indicatorValue: string
): Array<{ valueKind: string; value: string }> {
  const normalized = normalizeIndicatorValue(indicatorType, indicatorValue);
  const out: Array<{ valueKind: string; value: string }> = [
    { valueKind: indicatorType, value: normalized },
  ];
  if (indicatorType === "url") {
    try {
      const host = new URL(
        normalized.includes("://") ? normalized : `http://${normalized}`
      ).hostname.toLowerCase();
      if (host) out.push({ valueKind: "domain", value: host });
    } catch {
      /* ignore */
    }
  }
  return out;
}

/**
 * Corpus-first resolution for Class A kinds. Returns null when no applicable
 * corpus is fresh — caller falls through to the live adapter.
 */
export async function tryResolveCorpusEnrichment(input: {
  kind: IntegrationKind;
  indicatorType: IndicatorType;
  indicatorValue: string;
}): Promise<EnrichmentSourceResult | null> {
  if (!isCorpusBackedEnrichmentKind(input.kind)) return null;

  try {
    return await resolveCorpusEnrichmentInner(input);
  } catch {
    // No DATABASE_URL in unit tests, or transient DB errors — fall through
    // to the live adapter rather than failing the enrichment fan-out.
    return null;
  }
}

async function resolveCorpusEnrichmentInner(input: {
  kind: IntegrationKind;
  indicatorType: IndicatorType;
  indicatorValue: string;
}): Promise<EnrichmentSourceResult | null> {
  const corpora = corporaForEnrichmentKind(input.kind, input.indicatorType);
  if (corpora.length === 0) return null;

  const fresh: PlatformCorpusId[] = [];
  for (const corpusId of corpora) {
    if (await isCorpusFresh(corpusId)) fresh.push(corpusId);
  }
  if (fresh.length === 0) return null;

  const values = lookupValues(input.indicatorType, input.indicatorValue);
  const claims: NormalizedClaim[] = [];
  let anyHit = false;

  for (const corpusId of fresh) {
    let hit: Awaited<ReturnType<typeof lookupCorpusMember>> = null;
    for (const candidate of values) {
      hit = await lookupCorpusMember({
        corpusId,
        valueKind: candidate.valueKind,
        value: candidate.value,
      });
      if (hit?.present) break;
    }
    if (!hit) continue;
    if (hit.present) anyHit = true;
    claims.push(
      hit.present
        ? buildCorpusHitClaim({
            corpusId,
            indicatorType: input.indicatorType,
            indicatorValue: normalizeIndicatorValue(
              input.indicatorType,
              input.indicatorValue
            ),
            snapshottedAt: hit.snapshottedAt,
            memberCount: hit.memberCount,
            firstSeen: hit.firstSeen,
            metadata: hit.metadata,
          })
        : buildCorpusMissClaim({
            corpusId,
            indicatorType: input.indicatorType,
            indicatorValue: normalizeIndicatorValue(
              input.indicatorType,
              input.indicatorValue
            ),
            snapshottedAt: hit.snapshottedAt,
            memberCount: hit.memberCount,
          })
    );
  }

  if (claims.length === 0) return null;

  const displayName =
    input.kind === "openphish"
      ? "OpenPhish"
      : input.kind === "tor_exit"
        ? "Tor exit list"
        : "abuse.ch";
  const vendor =
    input.kind === "openphish"
      ? "OpenPhish"
      : input.kind === "tor_exit"
        ? "Tor Project"
        : "abuse.ch";

  return {
    kind: input.kind,
    displayName,
    vendor,
    // Miss-only results stay in the payload for scoring completeness, but
    // status "empty" keeps them out of vendor UI cards (no data to show).
    status: anyHit ? "success" : "empty",
    claims,
    message: anyHit
      ? "Resolved from local corpus snapshot."
      : "Not present in local corpus snapshot(s).",
    libraryFetchedAt: claims[0]?.assertedAt,
  };
}
