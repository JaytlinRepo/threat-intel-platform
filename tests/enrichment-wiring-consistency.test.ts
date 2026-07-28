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
import {
  CLAIM_EXTERNAL_ID_PREFIX_TO_KIND,
  kindFromClaimExternalId,
} from "@/lib/enrichment/evidence";
import { vendorClaimsFromEnrichment } from "@/lib/enrichment/apply";
import { CORPUS_ID_TO_KIND } from "@/lib/platform-corpus/types";
import { seedSources } from "@/lib/seed";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { IndicatorType, IntegrationKind } from "@/lib/types";

// Every kind an externalId can resolve to becoming evidence — the union of the
// leading-prefix map AND the platform-corpus namespace, which carries its kind in
// the SECOND segment (`corpus:<id>:...`). tor_exit is corpus-ONLY (no direct
// prefix), so before corpus was wired here it was the one kind with no path to
// evidence at all. Nothing is excluded from the round-trip anymore.
const RESOLVABLE_KINDS: ReadonlySet<IntegrationKind> = new Set<IntegrationKind>([
  ...Object.values(CLAIM_EXTERNAL_ID_PREFIX_TO_KIND),
  ...Object.values(CORPUS_ID_TO_KIND),
]);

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

  it("every vendor enrichment kind has an externalId that resolves back to it", () => {
    // The MISSING sibling of the sourceIdForKind guard. A connector's claim only
    // becomes evidence if its externalId round-trips through kindFromClaimExternalId
    // (vendorClaimsFromEnrichment drops the rest). This is the exact gap that
    // silently dropped every hatching_triage detonation AND every Class-A corpus
    // claim (tor_exit had NO path to evidence at all — corpus-only, unmapped).
    for (const kind of PLATFORM_ENRICHMENT_KINDS) {
      expect(
        RESOLVABLE_KINDS.has(kind),
        `${kind} is a vendor enrichment kind but nothing (prefix map or corpus namespace) resolves an externalId to it — vendorClaimsFromEnrichment will drop its claims before they become evidence`
      ).toBe(true);
    }
  });

  it("every mapped externalId prefix resolves to a real seeded Source (full chain)", () => {
    // Close the whole chain the way a real claim travels:
    //   externalId prefix → kindFromClaimExternalId → sourceIdForKind → seed.
    // A representative claim per prefix must (a) survive vendorClaimsFromEnrichment
    // and (b) attribute to a seeded source with reliability/independentDimension.
    const seededIds = new Set(seedSources.map((s) => s.id));
    for (const [prefix, kind] of Object.entries(CLAIM_EXTERNAL_ID_PREFIX_TO_KIND)) {
      expect(kindFromClaimExternalId(`${prefix}:sample:value`)).toBe(kind);

      const claim = {
        externalId: `${prefix}:sample:value`,
        indicatorType: "ip" as IndicatorType,
        indicatorValue: "203.0.113.50",
        claimType: "reputation_assertion",
        claimSummary: `${prefix} sample`,
        sourceConfidence: 0.9,
        observedAt: new Date().toISOString(),
        assertedAt: new Date().toISOString(),
        signal: "supporting" as const,
        hints: {},
      };
      const enrichment = {
        sources: [{ kind, displayName: kind, vendor: kind, status: "success", claims: [claim] }],
        claims: [claim],
      } as unknown as EnrichmentResult;

      const survived = vendorClaimsFromEnrichment(enrichment);
      expect(
        survived.some((c) => c.externalId === claim.externalId),
        `a ${prefix} claim did not survive vendorClaimsFromEnrichment`
      ).toBe(true);
      expect(
        seededIds.has(sourceIdForKind(kind)),
        `sourceIdForKind(${kind}) = ${sourceIdForKind(kind)} is not seeded`
      ).toBe(true);
    }
  });

  it("every corpus namespace id resolves to a real seeded Source (full chain)", () => {
    // Same round-trip for the `corpus:<id>:...` namespace, using the REAL shape
    // corpus claims emit (kind in the 2nd segment). This is the guard that would
    // have caught the Class-A corpus drop: feodo/urlhaus/threatfox/malwarebazaar/
    // openphish/tor_exit claims must survive vendorClaimsFromEnrichment and
    // attribute to a seeded source. abuse.ch's four feeds collapse onto
    // src_abuse_ch (an ORACLE_SOURCE_ID) on purpose.
    const seededIds = new Set(seedSources.map((s) => s.id));
    for (const [corpusId, kind] of Object.entries(CORPUS_ID_TO_KIND)) {
      const externalId = `corpus:${corpusId}:hit:ip:203.0.113.50`;
      expect(
        kindFromClaimExternalId(externalId),
        `corpus:${corpusId} externalId did not resolve to its kind`
      ).toBe(kind);

      const claim = {
        externalId,
        indicatorType: "ip" as IndicatorType,
        indicatorValue: "203.0.113.50",
        claimType: "reputation_assertion",
        claimSummary: `${corpusId} corpus sample`,
        sourceConfidence: 0.9,
        observedAt: new Date().toISOString(),
        assertedAt: new Date().toISOString(),
        signal: "supporting" as const,
        hints: {},
      };
      const enrichment = {
        sources: [{ kind, displayName: kind, vendor: kind, status: "success", claims: [claim] }],
        claims: [claim],
      } as unknown as EnrichmentResult;

      const survived = vendorClaimsFromEnrichment(enrichment);
      expect(
        survived.some((c) => c.externalId === externalId),
        `a corpus:${corpusId} claim did not survive vendorClaimsFromEnrichment`
      ).toBe(true);
      expect(
        seededIds.has(sourceIdForKind(kind)),
        `sourceIdForKind(${kind}) = ${sourceIdForKind(kind)} is not seeded`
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
