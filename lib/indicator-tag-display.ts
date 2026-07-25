// Tag-rail narrowing for the read-only indicator display. A lookup can pull in
// a dozen-plus raw tags from every source, most of which repeat one fact
// ("SSH brute-force caught by a honeypot"). Rendering them verbatim is a data
// dump: the analyst has to read fifteen chips to extract one signal. This
// collapses format/alias variants onto one canonical chip, ranks by what
// changes the analyst's next action (what the thing IS > what it DID >
// provenance/housekeeping), and splits the tail behind progressive disclosure.

import { canonicalTag, explainTag } from "./tag-library";

// Lower = surfaced first. Ordered by decision value: identity of the threat
// (actor / malware / infrastructure) outranks behavior (technique / activity),
// which outranks bookkeeping (source / feed / severity / sensitivity / meta).
const CATEGORY_PRIORITY: Record<string, number> = {
  "threat-actor": 0,
  "malware-family": 1,
  malware: 2,
  infrastructure: 3,
  phishing: 3,
  technique: 4,
  delivery: 4,
  activity: 5,
  detection: 5,
  disposition: 6,
  severity: 6,
  test: 7,
  source: 8,
  feed: 8,
  sensitivity: 8,
  meta: 9,
};

// Unknown / tenant-custom tags land mid-pack: they can carry real analyst
// meaning, so they rank above pure housekeeping but below confirmed threat facts.
const DEFAULT_PRIORITY = 6.5;

export interface NarrowedTags {
  /** Canonical slugs to show up front, most decision-relevant first. */
  visible: string[];
  /** The de-duplicated tail, revealed on demand. */
  hidden: string[];
}

/**
 * Dedupe → rank → cap a raw tag list for display. Order within the same
 * priority band is preserved from the source list (stable), so equally-ranked
 * tags keep their natural sequence rather than being alphabetized.
 */
export function narrowIndicatorTags(rawTags: string[], limit = 6): NarrowedTags {
  const seen = new Set<string>();
  const ranked: { tag: string; priority: number; order: number }[] = [];

  rawTags.forEach((raw, order) => {
    const tag = canonicalTag(raw);
    if (!tag || seen.has(tag)) return;
    seen.add(tag);
    const category = explainTag(tag).category;
    const priority =
      category && category in CATEGORY_PRIORITY
        ? CATEGORY_PRIORITY[category]
        : DEFAULT_PRIORITY;
    ranked.push({ tag, priority, order });
  });

  const ordered = ranked
    .sort((a, b) => a.priority - b.priority || a.order - b.order)
    .map((r) => r.tag);

  return { visible: ordered.slice(0, limit), hidden: ordered.slice(limit) };
}
