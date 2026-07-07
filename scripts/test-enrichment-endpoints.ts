/**
 * Live enrichment endpoint matrix — IP, domain, URL, hash probes against configured
 * vendors, plus LLM brief-fact wiring.
 *
 * Usage:
 *   npm run integrations:merge -- --to .env.local
 *   npm run test:enrichment-endpoints
 */
import { config } from "dotenv";
import { resolve } from "node:path";

config({ path: resolve(process.cwd(), ".env.local") });
config({ path: resolve(process.cwd(), ".env.integrations.local") });

import { applicableEnrichmentKinds, enrichIndicator } from "../lib/enrichment/orchestrator";
import { hasAdapterCredentials } from "../lib/enrichment/credentials";
import { buildIdeBriefToolContext } from "../lib/ide/brief-context";
import { buildLookupIntel } from "../lib/ide/intel";
import { bootstrapTenantId } from "../lib/persistence/config";
import { REF } from "../lib/reference-iocs";
import { resolveServerCredentialsForKind } from "../lib/server/tenant-credentials";
import { buildVendorEnrichmentBriefFacts } from "../lib/vendor-enrichment-brief";
import type { IndicatorType, IntegrationKind } from "../lib/types";

const PROBES: Array<{ type: IndicatorType; value: string; label: string }> = [
  { type: "ip", value: REF.apt29C2, label: "ip" },
  { type: "domain", value: REF.nobeliumPhishDomain, label: "domain" },
  { type: "url", value: REF.pdfLureUrl, label: "url" },
  { type: "hash_sha256", value: REF.eicarSha256, label: "hash-eicar" },
  {
    type: "hash_sha256",
    value: "8cbd47119356081e70fc023d3ac78af560651e7932636adeca7bec96b09e0e95",
    label: "hash-malicious",
  },
];

type SourceFlag = "OK" | "EMPTY" | "SKIP" | "ERR" | "NO_KEY";

function flagForStatus(status: string): SourceFlag {
  if (status === "success") return "OK";
  if (status === "empty") return "EMPTY";
  if (status === "skipped") return "SKIP";
  return "ERR";
}

async function main() {
  const tenantId = bootstrapTenantId();
  console.log(`Enrichment endpoint matrix (tenant: ${tenantId})\n`);

  let failures = 0;

  for (const probe of PROBES) {
    const kinds = applicableEnrichmentKinds(probe.type);
    const credentialMap = new Map<IntegrationKind, Record<string, string>>(
      await Promise.all(
        kinds.map(async (kind) => [kind, await resolveServerCredentialsForKind(tenantId, kind, [])] as const)
      )
    );

    const configuredKinds = kinds.filter((kind) => hasAdapterCredentials(kind, credentialMap.get(kind) ?? {}));

    console.log(`── ${probe.label} (${probe.type}) ${probe.value.slice(0, 64)}`);
    console.log(`   plan: ${probe.type} standard — reputation/community tools (comprehensive on manual refresh)`);
    console.log(`   applicable: ${kinds.join(", ")}`);
    console.log(`   configured: ${configuredKinds.length ? configuredKinds.join(", ") : "(none)"}`);

    const enrichment = await enrichIndicator({
      tenantId,
      indicatorType: probe.type,
      indicatorValue: probe.value,
      bypassCache: true,
      resolveCredentials: (kind) => credentialMap.get(kind) ?? {},
      toolPlanMode: "standard",
    });

    if (enrichment.toolPlan) {
      console.log(`   tool plan: ${enrichment.toolPlan.selectedKinds.join(", ")}`);
    }

    for (const source of enrichment.sources) {
      const hasKey = hasAdapterCredentials(source.kind, credentialMap.get(source.kind) ?? {});
      const flag = !hasKey && source.status === "skipped" ? "NO_KEY" : flagForStatus(source.status);
      const summary = source.claims[0]?.claimSummary?.slice(0, 90) ?? source.message?.slice(0, 90) ?? "";
      console.log(
        `   [${flag.padEnd(6)}] ${source.kind.padEnd(16)} claims=${source.claims.length}${summary ? ` — ${summary}` : ""}`
      );

      if (hasKey && source.status === "error") {
        const msg = source.message ?? "";
        const optionalVendorFailure =
          source.kind === "shodan" &&
          /membership|query credits|rejected the credentials|rejected the API key/i.test(msg);
        const transientFailure = /didn't respond|rate limit|try again/i.test(msg);
        if (!optionalVendorFailure && !transientFailure) failures += 1;
        else if (transientFailure) {
          console.log(`   WARN  transient ${source.kind} error — re-run to confirm`);
        }
      }
    }

    const briefFacts = buildVendorEnrichmentBriefFacts(enrichment, probe.type, probe.value);
    const session = {
      id: `probe-${probe.label}`,
      indicatorType: probe.type,
      value: probe.value,
      normalizedValue: probe.value,
      enrichment,
      brief: null,
      mitreTechniqueIds: [],
      inferredActivityClass: "unknown" as const,
      notes: null,
      createdAt: "",
      lastViewedAt: "",
    };
    const { intelProfile } = buildLookupIntel(session);
    const llmContext = intelProfile
      ? buildIdeBriefToolContext({
          sessionId: session.id,
          indicatorType: probe.type,
          indicatorValue: probe.value,
          activityClass: "unknown",
          intelProfile,
        })
      : null;

    const successSources = enrichment.sources.filter((s) => s.status === "success");
    console.log(
      `   totals: ${enrichment.claims.length} claims · ${successSources.length} vendors with data · ${briefFacts.length} LLM vendor facts`
    );

    if (briefFacts.length > 0) {
      for (const fact of briefFacts.slice(0, 4)) {
        console.log(`   LLM  → ${fact.vendor}: ${fact.summary.slice(0, 100)}`);
      }
    } else if (successSources.length > 0) {
      console.log("   WARN LLM brief facts empty despite successful vendor claims");
      failures += 1;
    }

    if (configuredKinds.length > 0 && successSources.length === 0) {
      console.log("   FAIL no configured vendor returned claims");
      failures += 1;
    }

    if (llmContext && briefFacts.length > 0 && llmContext.vendorEnrichmentFacts.length === 0) {
      console.log("   FAIL IDE brief context missing vendorEnrichmentFacts");
      failures += 1;
    }

    console.log();
  }

  if (failures > 0) {
    console.error(`FAILED — ${failures} issue(s) in enrichment / LLM wiring`);
    process.exit(1);
  }
  console.log("PASS — all probes returned vendor data and LLM brief facts where expected");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
