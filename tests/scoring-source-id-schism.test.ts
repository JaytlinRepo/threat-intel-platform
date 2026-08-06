// Tenant source-ID schism regression — the read-time normalization (Direction A)
// in computeVerdict (toBareSourceCatalog + toBareEvidenceSourceIds).
//
// Enterprise tenants store Source PKs PREFIXED (`${tenantId}__src_x`,
// lib/ops/customer-enrollment.ts) but connectors write evidence under the BARE
// `src_x` and the correlation matrix (lib/seed.ts agreementWith /
// independentDimension) is keyed BARE. Before the fix, a prefixed tenant's bare
// evidence never resolved against its prefixed catalog: every row fell into the
// raw-sourceId fallback dimension (scoring.ts `?? f.sourceId`), so BOTH the
// within-dimension geometric discount AND the cross-source correlation discount
// silently read 0 → the correlation model was effectively OFF → systemic
// over-scoring in every non-acme tenant. Lookup was never affected (it scores off
// the bare seed catalog directly). The strip re-keys catalog + evidence to bare
// so enterprise resolves the SAME way Lookup already does.
//
// These tests reproduce the exact 185.220.101.42 decomposition shape (abuseipdb
// echo + a shared-upstream commercial pair) on a domain subject, so the
// dimension-grouping mechanism is isolated from IP-specific ceilings.

import { describe, expect, it } from "vitest";
import type { Evidence, Source } from "@/lib/types";
import { computeVerdict } from "@/lib/scoring";
import { makeEvidence, makeIndicator, makeSource, NOW } from "./fixtures";

const TENANT = "tenant_intellescope_enterprise_dev_prod";

// Bare catalog slice lifted from lib/seed.ts (the shared correlation matrix).
// Recorded Future ⇄ Mandiant declare mutual agreementWith 0.4 — two feeds that
// trace to the same upstream reporting (the §4.2 correlation matrix).
const BARE_SOURCES: Record<string, Source> = {
  src_abuseipdb: makeSource({
    id: "src_abuseipdb",
    name: "AbuseIPDB",
    category: "vendor",
    reliability: 0.78,
    independentDimension: "community_reports",
  }),
  src_recordedfuture: makeSource({
    id: "src_recordedfuture",
    name: "Recorded Future",
    category: "feed",
    reliability: 0.81,
    independentDimension: "commercial_intel_a",
    agreementWith: { src_mandiant: 0.4 },
  }),
  src_mandiant: makeSource({
    id: "src_mandiant",
    name: "Mandiant",
    category: "feed",
    reliability: 0.86,
    independentDimension: "commercial_intel_b",
    agreementWith: { src_recordedfuture: 0.4 },
  }),
};

// Reproduce the enrollment rewrite: prefix ONLY the Source `id` (and the map key),
// leaving each payload's `agreementWith` bare — exactly what
// customer-enrollment.ts does. `sep` lets a test defeat the strip (a separator
// other than "__") to reproduce the pre-fix, unresolved state.
function prefixedCatalog(
  sep: string,
  opts: { stripAgreement?: boolean } = {}
): Record<string, Source> {
  const out: Record<string, Source> = {};
  for (const bareId in BARE_SOURCES) {
    const src = BARE_SOURCES[bareId];
    const pid = `${TENANT}${sep}${bareId}`;
    out[pid] = {
      ...src,
      id: pid,
      ...(opts.stripAgreement ? { agreementWith: {} } : {}),
    };
  }
  return out;
}

function malEv(id: string, sourceId: string): Evidence {
  return makeEvidence({
    id,
    sourceId,
    subjectId: "ind_schism",
    claimType: "reputation_assertion",
    signal: "supporting",
    sourceConfidence: 0.85,
    claimValue: "flagged malicious",
    observedAt: "2026-05-10T00:00:00.000Z",
    assertedAt: "2026-05-10T00:00:00.000Z",
  });
}

// The real DB state: the SAME vendor claim persisted twice — once under the
// prefixed sourceId, once bare — because the composite key is
// (tenantId, sourceId, externalId). `sep` prefixes the "stored" copy; a `sep`
// other than "__" defeats the strip and reproduces the pre-fix state.
function splitEvidence(sep: string): Evidence[] {
  return [
    malEv("ev_a_pfx", `${TENANT}${sep}src_abuseipdb`),
    malEv("ev_a_bare", "src_abuseipdb"),
    malEv("ev_rf_pfx", `${TENANT}${sep}src_recordedfuture`),
    malEv("ev_rf_bare", "src_recordedfuture"),
    malEv("ev_m_pfx", `${TENANT}${sep}src_mandiant`),
    malEv("ev_m_bare", "src_mandiant"),
  ];
}

const indicator = makeIndicator({ id: "ind_schism", type: "domain", value: "schism-corr.com" });

describe("tenant source-ID schism — read-time normalization (Direction A)", () => {
  it("prefix-invariance: a prefixed tenant scores byte-identically to bare (Lookup)", () => {
    // Same logical evidence + catalog, once all-bare (Lookup's shape) and once
    // fully `__`-prefixed (an enterprise tenant's stored shape). The strip must
    // make them indistinguishable — that IS 'the strip took'.
    const bareEvidence = [
      malEv("ev_a", "src_abuseipdb"),
      malEv("ev_rf", "src_recordedfuture"),
      malEv("ev_m", "src_mandiant"),
    ];
    const prefixedEvidence = [
      malEv("ev_a", `${TENANT}__src_abuseipdb`),
      malEv("ev_rf", `${TENANT}__src_recordedfuture`),
      malEv("ev_m", `${TENANT}__src_mandiant`),
    ];

    const vBare = computeVerdict(indicator, bareEvidence, BARE_SOURCES, NOW, {
      scoringScope: "external",
    });
    const vPrefixed = computeVerdict(indicator, prefixedEvidence, prefixedCatalog("__"), NOW, {
      scoringScope: "external",
    });

    expect(vPrefixed.score).toBe(vBare.score);
    expect(vPrefixed.aggregation.weightedTotal).toBe(vBare.aggregation.weightedTotal);
    expect(vPrefixed.aggregation.effectiveN).toBe(vBare.aggregation.effectiveN);
    expect(vPrefixed.aggregation.dimensions).toEqual(vBare.aggregation.dimensions);
  });

  it("collapses the split-evidence echo — no raw-id fallback dimension survives", () => {
    // BUG (strip defeated by a non-"__" separator): the bare copy of each vendor
    // claim can't resolve against the prefixed catalog, so it (a) escapes the
    // per-(source, claimType) collapse in selectScoringEvidence — the prefixed and
    // bare copies look like two different sources — and (b) lands in a raw-sourceId
    // fallback dimension. AbuseIPDB therefore splits into TWO dimensions
    // (community_reports AND the raw `src_abuseipdb`) — the exact original tell.
    const broken = computeVerdict(
      indicator,
      splitEvidence("-LEGACY-"),
      prefixedCatalog("-LEGACY-"),
      NOW,
      { scoringScope: "external" }
    );
    const brokenDims = broken.aggregation.dimensions.map((d) => d.dimension);
    expect(brokenDims).toContain("community_reports");
    expect(brokenDims).toContain("src_abuseipdb"); // raw-id fallback — the split

    // FIX (real "__" prefix): the strip re-keys catalog + evidence to bare, so the
    // two copies collapse to one factor per vendor and resolve to their real
    // dimensions. No raw-id fallback survives.
    const fixed = computeVerdict(indicator, splitEvidence("__"), prefixedCatalog("__"), NOW, {
      scoringScope: "external",
    });
    const fixedDims = fixed.aggregation.dimensions.map((d) => d.dimension);
    expect(new Set(fixedDims)).toEqual(
      new Set(["community_reports", "commercial_intel_a", "commercial_intel_b"])
    );
    expect(fixedDims).not.toContain("src_abuseipdb");
    expect(fixedDims).not.toContain(`${TENANT}__src_abuseipdb`);

    // The abuseipdb echo collapses to a single vote.
    const abuse = fixed.aggregation.dimensions.find((d) => d.dimension === "community_reports")!;
    expect(abuse.factors).toBe(1);

    // The split over-counts independent observations; the strip removes the phantom
    // votes. (effectiveN is count/discount-based, so this comparison is free of the
    // unresolved-source reliability confound.)
    expect(fixed.aggregation.effectiveN).toBeLessThan(broken.aggregation.effectiveN);
  });

  it("re-enables the cross-source correlation discount for a prefixed tenant (measured delta)", () => {
    // Both arms fully resolve after the strip (same reliabilities, same factors);
    // they differ ONLY in whether the shared-upstream agreementWith is present.
    // This isolates the discount the schism had disabled and quantifies the
    // over-scoring it produced — a measured before/after, not a new baseline.
    const evidence = [malEv("ev_rf", "src_recordedfuture"), malEv("ev_m", "src_mandiant")];

    // FIX: the correlation matrix survives the strip → the weaker same-direction
    // dimension is discounted by (1 − 0.4).
    const withDiscount = computeVerdict(indicator, evidence, prefixedCatalog("__"), NOW, {
      scoringScope: "external",
    });
    // BUG: the disabled model — the two feeds counted as fully independent votes.
    const withoutDiscount = computeVerdict(
      indicator,
      evidence,
      prefixedCatalog("__", { stripAgreement: true }),
      NOW,
      { scoringScope: "external" }
    );

    // Enabling the discount only ever LOWERS the score (safe direction).
    expect(withDiscount.score).toBeLessThanOrEqual(withoutDiscount.score);
    expect(withDiscount.aggregation.effectiveN).toBeLessThan(
      withoutDiscount.aggregation.effectiveN
    );

    // Exactly one of the correlated pair is discounted (~0.4); the disabled model
    // discounts nothing.
    const discounted = withDiscount.aggregation.dimensions.filter(
      (d) => (d.correlationDiscount ?? 0) > 0
    );
    expect(discounted).toHaveLength(1);
    expect(discounted[0].correlationDiscount).toBeCloseTo(0.4, 5);
    expect(
      withoutDiscount.aggregation.dimensions.every((d) => (d.correlationDiscount ?? 0) === 0)
    ).toBe(true);

    // Record the magnitude in the gate output (the point of the exercise: how much
    // over-scoring the disabled discount produced on this shape).
    // eslint-disable-next-line no-console
    console.info(
      `[schism] measured over-score delta: disabled=${withoutDiscount.score} ` +
        `enabled=${withDiscount.score} (Δ=${withoutDiscount.score - withDiscount.score}), ` +
        `effectiveN ${withoutDiscount.aggregation.effectiveN.toFixed(2)}→` +
        `${withDiscount.aggregation.effectiveN.toFixed(2)}`
    );
  });

  it("is deterministic on a prefixed tenant", () => {
    const evidence = [malEv("ev_rf", "src_recordedfuture"), malEv("ev_m", "src_mandiant")];
    const a = computeVerdict(indicator, evidence, prefixedCatalog("__"), NOW, {
      scoringScope: "external",
    });
    const b = computeVerdict(indicator, evidence, prefixedCatalog("__"), NOW, {
      scoringScope: "external",
    });
    expect(a.score).toBe(b.score);
    expect(a.aggregation.weightedTotal).toBe(b.aggregation.weightedTotal);
    expect(a.aggregation.dimensions).toEqual(b.aggregation.dimensions);
  });
});
