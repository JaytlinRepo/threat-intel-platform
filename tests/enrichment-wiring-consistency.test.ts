// Structural guard for the enrichment fan-out wiring chain.
//
// An adapter can be registered, unit-tested, and STILL never run, because being
// reachable through a lookup requires FOUR independent things to agree:
//   1. registry.ts             — getAdapter(kind) returns the adapter
//   2. integration-catalog.ts  — kind ∈ PLATFORM_ENRICHMENT_KINDS (the isPlatform
//                                 filter in applicableEnrichmentKinds)
//   3. applicable-kinds.ts     — kind ∈ ENRICHMENT_BY_TYPE[type] for its types
//   4. vendor-tools.ts         — a VendorEnrichmentToolDef whose indicatorTypes
//                                 include the type (planVendorEnrichmentTools only
//                                 ever selects from tool defs)
//   + pull-config.ts           — buildEnrichmentPullConfig carries the indicator
//                                 value (the default case silently drops it)
//
// hatching_triage was registered + tested but dead on all of 2/3/4/pull-config;
// recorded_future was live on hash_sha256 but dead on hash_md5. Both are exactly
// the class of break these assertions make loud instead of silent.

import { describe, expect, it } from "vitest";
import { getAdapter } from "@/lib/connectors/registry";
import {
  PLATFORM_ENRICHMENT_KINDS,
  isPlatformEnrichmentKind,
  sourceIdForKind,
} from "@/lib/integration-catalog";
import { applicableEnrichmentKinds } from "@/lib/enrichment/applicable-kinds";
import {
  vendorEnrichmentToolForKind,
  vendorEnrichmentToolsForType,
} from "@/lib/enrichment/vendor-tools";
import { buildEnrichmentPullConfig } from "@/lib/enrichment/pull-config";
import { seedSources } from "@/lib/seed";
import type { IndicatorType } from "@/lib/types";

// The indicator types the platform actually enriches. `email` is deliberately
// deferred (ENRICHMENT_BY_TYPE.email = []) until non-MISP coverage exists, even
// though the MISP tool def declares it — so it's excluded from the live-wiring
// invariants and asserted separately as an intentional no-op.
const ENRICHMENT_TYPES: IndicatorType[] = ["ip", "domain", "url", "hash_sha256", "hash_md5"];

const SAMPLE_VALUE: Record<IndicatorType, string> = {
  ip: "203.0.113.50",
  domain: "example-malware.test",
  url: "http://example-malware.test/payload",
  hash_sha256: "a".repeat(64),
  hash_md5: "b".repeat(32),
  email: "abuse@example-malware.test",
};

describe("enrichment fan-out wiring consistency", () => {
  it("every platform enrichment kind has a registered adapter", () => {
    for (const kind of PLATFORM_ENRICHMENT_KINDS) {
      expect(getAdapter(kind), `no adapter registered for platform kind ${kind}`).not.toBeNull();
    }
  });

  it("every platform enrichment kind has a vendor tool def", () => {
    for (const kind of PLATFORM_ENRICHMENT_KINDS) {
      expect(
        vendorEnrichmentToolForKind(kind),
        `${kind} is a platform enrichment kind but has no VendorEnrichmentToolDef — planVendorEnrichmentTools can never select it`
      ).toBeDefined();
    }
  });

  it("every platform enrichment kind is reachable for at least one indicator type", () => {
    for (const kind of PLATFORM_ENRICHMENT_KINDS) {
      const reachable = ENRICHMENT_TYPES.some((type) =>
        applicableEnrichmentKinds(type).includes(kind)
      );
      expect(
        reachable,
        `${kind} is in PLATFORM_ENRICHMENT_KINDS but absent from ENRICHMENT_BY_TYPE for every type — registered but dead`
      ).toBe(true);
    }
  });

  it("tool-def indicator types and ENRICHMENT_BY_TYPE agree bidirectionally", () => {
    for (const type of ENRICHMENT_TYPES) {
      const applicable = new Set(applicableEnrichmentKinds(type));
      const toolKinds = new Set(
        vendorEnrichmentToolsForType(type)
          .map((t) => t.kind)
          .filter(isPlatformEnrichmentKind)
      );

      // A tool def claims this type → the type's applicable list must include it
      // (else the tool is dead for that type, e.g. recorded_future/hash_md5).
      for (const kind of toolKinds) {
        expect(
          applicable.has(kind),
          `${kind} tool def declares ${type} but ENRICHMENT_BY_TYPE.${type} omits it — dead on ${type}`
        ).toBe(true);
      }
      // A kind is applicable for this type → it must have a tool def for the type
      // (else applicableEnrichmentKinds offers it but planVendorEnrichmentTools
      // never selects it).
      for (const kind of applicable) {
        expect(
          toolKinds.has(kind),
          `ENRICHMENT_BY_TYPE.${type} includes ${kind} but no tool def supports ${type} — never selected`
        ).toBe(true);
      }
    }
  });

  it("pull config carries the indicator value for every applicable (type, kind) pair", () => {
    for (const type of ENRICHMENT_TYPES) {
      const value = SAMPLE_VALUE[type];
      for (const kind of applicableEnrichmentKinds(type)) {
        const config = buildEnrichmentPullConfig(kind, type, value, {});
        // The default switch case drops lookupValue/watchlist entirely — if the
        // indicator value appears nowhere in the config, the adapter cannot
        // possibly look it up (this is the last gap hatching_triage would've hit).
        expect(
          JSON.stringify(config).includes(value),
          `buildEnrichmentPullConfig(${kind}, ${type}) does not carry the indicator value — adapter has nothing to look up`
        ).toBe(true);
      }
    }
  });

  it("sourceIdForKind resolves to a real seeded Source for every platform kind", () => {
    // Evidence attribution runs through sourceIdForKind (evidence.ts), and the
    // laundering/first-party classification + scorer both look the resulting id up
    // in seedSources. The src_<kind> fall-through dangles when the seed source is
    // named semantically (hatching_triage → src_sandbox, not src_hatching_triage) —
    // which silently drops detonation evidence from the oracle strict bound.
    const seededIds = new Set(seedSources.map((s) => s.id));
    for (const kind of PLATFORM_ENRICHMENT_KINDS) {
      const sourceId = sourceIdForKind(kind);
      expect(
        seededIds.has(sourceId),
        `sourceIdForKind(${kind}) = ${sourceId}, which is not a seeded Source — its evidence attributes to a source with no reliability/independentDimension`
      ).toBe(true);
    }
  });

  it("email enrichment is intentionally deferred (no applicable kinds)", () => {
    // Guard the deferral: MISP's tool def declares email, but ENRICHMENT_BY_TYPE
    // keeps it empty on purpose. If this ever becomes non-empty, the deferral note
    // in applicable-kinds.ts is stale and this test should be updated deliberately.
    expect(applicableEnrichmentKinds("email")).toEqual([]);
  });
});
