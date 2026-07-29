// Single-source-of-truth invariant for the Lookup brief.
//
// The verdict (chip/score) is always derived fresh from `session.enrichment`.
// The brief (the assessment narrative) is LLM prose that gets cached — on the
// session (`briefJson`) AND in the cross-tenant shared IDE brief cache, which is
// keyed on indicator VALUE only, not on the enrichment snapshot it was
// synthesized from. That mismatch let a brief written from a richer snapshot
// (e.g. "38 of 59 VirusTotal engines, block recommended") render next to a
// verdict freshly scored from a thinner one (VirusTotal throttled → OTX-only →
// 0/low). Same indicator, two snapshots, a verdict contradicting its own
// narrative — a display glitch today, an enforcement incident in a world where
// the verdict drives the control without a ticket.
//
// The fix is a fingerprint of the narrative-material facts of an enrichment
// snapshot. A brief may be reused only when its stamped fingerprint matches the
// current snapshot's; otherwise it is regenerated from the current facts. This
// keeps the LLM brief feature while pinning it to the exact snapshot the verdict
// scores — the case is the verdict.

import type { EnrichmentResult } from "@/lib/enrichment/types";

/** Stable, order-independent hash (djb2 → base36) of a set of fact strings. */
function hashFacts(facts: string[]): string {
  const joined = facts.slice().sort().join("\n");
  let h = 5381;
  for (let i = 0; i < joined.length; i += 1) {
    h = (h * 33) ^ joined.charCodeAt(i);
  }
  // >>> 0 coerces to unsigned 32-bit so the value is stable across runs.
  return (h >>> 0).toString(36);
}

/**
 * Fingerprint the facts that materially drive the brief narrative: which vendors
 * ran and how they resolved (kind + status), plus each claim's identity and
 * human-readable summary. Ordering is normalized away (sort) so a vendor-race
 * reorder of the same facts is the same snapshot; content changes (a vendor
 * flipping success→error, a detection count changing) produce a new fingerprint.
 */
export function enrichmentBriefFingerprint(enrichment: EnrichmentResult): string {
  const facts: string[] = [];
  for (const source of enrichment.sources) {
    facts.push(`s:${source.kind}:${source.status}:${source.claims.length}`);
    for (const claim of source.claims) {
      facts.push(`c:${claim.externalId}|${claim.claimSummary}`);
    }
  }
  return hashFacts(facts);
}

/**
 * True when a cached brief was synthesized from the same enrichment snapshot the
 * verdict is now being scored against. A brief with no stamped fingerprint
 * (pre-invariant cache rows) never matches, so it is regenerated once and heals.
 */
export function briefMatchesEnrichment(
  briefFingerprint: string | undefined,
  enrichment: EnrichmentResult
): boolean {
  if (!briefFingerprint) return false;
  return briefFingerprint === enrichmentBriefFingerprint(enrichment);
}
