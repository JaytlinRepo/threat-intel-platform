import { describe, expect, it } from "vitest";
import {
  briefMatchesEnrichment,
  enrichmentBriefFingerprint,
} from "@/lib/ide/brief-snapshot";
import type { EnrichmentResult, EnrichmentSourceResult } from "@/lib/enrichment/types";
import type { NormalizedClaim } from "@/lib/connectors/types";

const HASH = "f7a8990967451895c005989eb9d865b1527b280fee281277e6febdd360e66297";

function claim(externalId: string, claimSummary: string): NormalizedClaim {
  return {
    externalId,
    indicatorType: "hash_sha256",
    indicatorValue: HASH,
    claimType: "reputation_assertion",
    claimSummary,
    sourceConfidence: 0.9,
    observedAt: "2026-07-28T00:00:00.000Z",
    assertedAt: "2026-07-28T00:00:00.000Z",
    signal: "supporting",
  };
}

function source(
  kind: EnrichmentSourceResult["kind"],
  status: EnrichmentSourceResult["status"],
  claims: NormalizedClaim[]
): EnrichmentSourceResult {
  return { kind, displayName: kind, vendor: kind, status, claims };
}

function enrichment(sources: EnrichmentSourceResult[]): EnrichmentResult {
  return {
    indicatorType: "hash_sha256",
    indicatorValue: HASH,
    sources,
    claims: sources.flatMap((s) => s.claims),
    filledClaimTypes: [],
    durationMs: 0,
  };
}

// The anchor snapshots: the exact divergence observed on the EICAR-adjacent hash.
const richSnapshot = enrichment([
  source("virustotal", "success", [
    claim(`vt:file:${HASH}:reputation`, "VT: 38 malicious · 0 suspicious · 21 harmless (59 engines)"),
  ]),
  source("alienvault_otx", "success", [claim(`otx:lookup:${HASH}`, "OTX: 4 community pulses")]),
]);

const thinSnapshot = enrichment([
  source("virustotal", "error", []),
  source("alienvault_otx", "success", [claim(`otx:lookup:${HASH}`, "OTX: 4 community pulses")]),
]);

describe("enrichmentBriefFingerprint", () => {
  it("is stable across source/claim reordering (same facts → same fingerprint)", () => {
    const reordered = enrichment([...richSnapshot.sources].reverse());
    expect(enrichmentBriefFingerprint(reordered)).toBe(
      enrichmentBriefFingerprint(richSnapshot)
    );
  });

  it("changes when a vendor flips success→error (the divergence that mislabels)", () => {
    // Rich (VT 38/59, block-worthy narrative) vs thin (VT throttled → OTX-only, 0/low).
    // Different fingerprints is what forces the brief to regenerate instead of
    // rendering the block narrative next to a 0/low verdict.
    expect(enrichmentBriefFingerprint(richSnapshot)).not.toBe(
      enrichmentBriefFingerprint(thinSnapshot)
    );
  });

  it("changes when a detection count changes but the vendor set is identical", () => {
    const bumped = enrichment([
      source("virustotal", "success", [
        claim(`vt:file:${HASH}:reputation`, "VT: 41 malicious · 0 suspicious · 18 harmless (59 engines)"),
      ]),
      source("alienvault_otx", "success", [claim(`otx:lookup:${HASH}`, "OTX: 4 community pulses")]),
    ]);
    expect(enrichmentBriefFingerprint(bumped)).not.toBe(
      enrichmentBriefFingerprint(richSnapshot)
    );
  });
});

describe("briefMatchesEnrichment", () => {
  it("treats a brief with no stamped fingerprint as a mismatch (pre-invariant heals once)", () => {
    expect(briefMatchesEnrichment(undefined, richSnapshot)).toBe(false);
  });

  it("reuses a brief only against the snapshot it was stamped from", () => {
    const stamped = enrichmentBriefFingerprint(richSnapshot);
    expect(briefMatchesEnrichment(stamped, richSnapshot)).toBe(true);
    // The bug: the rich-snapshot brief must NOT be reused for the thin snapshot.
    expect(briefMatchesEnrichment(stamped, thinSnapshot)).toBe(false);
  });
});
