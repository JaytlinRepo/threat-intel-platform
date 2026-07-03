/**
 * Validate Lookup Attack tab MITRE output for two indicators.
 * Usage: node --env-file=.env.local --import tsx scripts/validate-lookup-mitre.ts [ip1] [ip2]
 */
import { REF } from "../lib/reference-iocs";
import { enrichIndicator } from "../lib/enrichment/orchestrator";
import { inferMitreTechniquesFromEnrichment } from "../lib/ide/mitre-infer";
import { resolveLookupSessionMitre } from "../lib/ide/lookup-mitre";
import { resolveServerCredentialsForKind } from "../lib/server/tenant-credentials";
import { lookupTechnique } from "../lib/mitre";
import type { IndicatorType } from "../lib/types";

const TENANT = "tenant_acme_prod";

const defaultIndicators = [
  { label: "APT29 C2 (tor exit)", type: "ip" as IndicatorType, value: REF.apt29C2 },
  { label: "Censys scanner", type: "ip" as IndicatorType, value: REF.censysScanner },
];

async function validateIndicator(ind: { label: string; type: IndicatorType; value: string }) {
  const creds = new Map<string, Record<string, string>>();
  for (const kind of ["virustotal", "greynoise", "abuseipdb"]) {
    creds.set(kind, await resolveServerCredentialsForKind(TENANT, kind, []));
  }

  const enrichment = await enrichIndicator({
    tenantId: TENANT,
    indicatorType: ind.type,
    indicatorValue: ind.value,
    resolveCredentials: (kind) => creds.get(kind) ?? {},
  });

  const inferred = inferMitreTechniquesFromEnrichment(enrichment);
  const attackTab = resolveLookupSessionMitre({
    id: "test",
    indicatorType: ind.type,
    value: ind.value,
    normalizedValue: ind.value,
    enrichment,
    brief: null,
    mitreTechniqueIds: ["T1071.001", "T1071.004", "T1573.002"],
    inferredActivityClass: "c2",
    notes: null,
    createdAt: new Date().toISOString(),
    lastViewedAt: new Date().toISOString(),
  });

  console.log(`\n=== ${ind.label}: ${ind.value} ===`);
  console.log(`Activity class: ${inferred.activityClass}`);
  console.log(`Techniques (${inferred.techniqueIds.length}):`);
  for (const id of inferred.techniqueIds) {
    const t = lookupTechnique(id);
    console.log(`  ${id} — ${t.name} [${t.tactic}]`);
  }
  if (inferred.techniqueIds.length === 0) console.log("  (none)");
  console.log(`Attack tab IDs: ${attackTab.mitreTechniqueIds.join(", ") || "(none)"}`);
  console.log(
    `Stale stored would have been: T1071.001, T1071.004, T1573.002 (c2) — match: ${
      attackTab.mitreTechniqueIds.join(",") === "T1071.001,T1071.004,T1573.002"
    }`
  );
  const claims = enrichment.sources.flatMap((s) =>
    s.claims.map((c) => `${s.kind}: ${c.claimSummary.slice(0, 100)}`)
  );
  console.log("Vendor claims:");
  for (const line of claims.slice(0, 5)) console.log(`  • ${line}`);
}

async function main() {
  const [a, b] = process.argv.slice(2);
  const indicators =
    a && b
      ? [
          { label: "Indicator A", type: "ip" as IndicatorType, value: a },
          { label: "Indicator B", type: "ip" as IndicatorType, value: b },
        ]
      : defaultIndicators;

  for (const ind of indicators) {
    await validateIndicator(ind);
  }

  if (indicators.length === 2) {
    const results = [];
    for (const ind of indicators) {
      const creds = new Map<string, Record<string, string>>();
      for (const kind of ["virustotal", "greynoise", "abuseipdb"]) {
        creds.set(kind, await resolveServerCredentialsForKind(TENANT, kind, []));
      }
      const enrichment = await enrichIndicator({
        tenantId: TENANT,
        indicatorType: ind.type,
        indicatorValue: ind.value,
        resolveCredentials: (kind) => creds.get(kind) ?? {},
      });
      results.push(inferMitreTechniquesFromEnrichment(enrichment).techniqueIds);
    }
    const same =
      results[0]!.length === results[1]!.length &&
      results[0]!.every((id, i) => id === results[1]![i]);
    console.log(`\n=== Compare ===`);
    console.log(`Same technique list: ${same}`);
    if (same) console.log(`IDs: ${results[0]!.join(", ")}`);
    else console.log(`A: ${results[0]!.join(", ")}`);
    console.log(`B: ${results[1]!.join(", ")}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
