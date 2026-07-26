/**
 * Build an OEM verdict product — sandbox synthetic OR live enrich+score.
 * Live path must never call the sandbox builder (no fake data on real indicators).
 */

import { runLookupEnrichment } from "@/lib/ide/lookup-ops";
import { buildLookupVerdict } from "@/lib/ide/verdict";
import type { LookupSessionRecord } from "@/lib/ide/lookup-repository";
import type { IndicatorType } from "@/lib/types";
import { buildOemVerdictProduct, type OemVerdictProduct } from "./verdict-product";
import { buildSandboxOemVerdict } from "./sandbox";
import { canonicalizeOemObservable, oemStableVerdictId } from "./canonicalize";

export async function computeOemVerdictProduct(input: {
  tenantId: string;
  type: string;
  value: string;
  attributionRequired: boolean;
  sandbox: boolean;
}): Promise<OemVerdictProduct> {
  const canonical = canonicalizeOemObservable(input.type, input.value);
  if (!canonical) {
    throw new Error("Invalid observable type or value");
  }

  if (input.sandbox) {
    const product = buildSandboxOemVerdict({
      type: canonical.type,
      value: canonical.value,
      attributionRequired: input.attributionRequired,
    });
    product.id = oemStableVerdictId(input.tenantId, canonical.observableKey);
    product.observable = { type: canonical.type, value: canonical.value };
    return product;
  }

  const enrichment = await runLookupEnrichment(
    input.tenantId,
    canonical.type,
    canonical.value
  );
  const now = new Date().toISOString();
  const session: LookupSessionRecord = {
    id: "oem_adhoc",
    indicatorType: canonical.type,
    value: canonical.value,
    normalizedValue: enrichment.indicatorValue || canonical.value,
    enrichment,
    brief: null,
    mitreTechniqueIds: [],
    inferredActivityClass: "unknown",
    notes: null,
    analystOutcome: null,
    lastManualEnrichmentAt: null,
    createdAt: now,
    lastViewedAt: now,
  };
  const bundle = buildLookupVerdict(session);
  if (!bundle) {
    throw new Error("Enrichment produced no scorable evidence");
  }

  const sourceNameById: Record<string, string> = {};
  for (const source of bundle.sources) {
    sourceNameById[source.id] = source.name;
  }
  for (const source of enrichment.sources) {
    // Map integration kind → display name when seed source id is absent.
    if (source.displayName) {
      sourceNameById[source.kind] = source.displayName;
    }
  }

  const retrievedAt =
    enrichment.sources
      .map((s) => s.libraryFetchedAt)
      .filter((v): v is string => Boolean(v))
      .sort()
      .at(-1) ?? now;

  return buildOemVerdictProduct({
    id: oemStableVerdictId(input.tenantId, canonical.observableKey),
    type: canonical.type,
    value: canonical.value,
    verdict: bundle.verdict,
    evidence: bundle.evidence,
    sourceNameById,
    retrievedAt,
    attributionRequired: input.attributionRequired,
  });
}

export function assertIndicatorType(type: string): boolean {
  return canonicalizeOemObservable(type, "placeholder") !== null;
}
