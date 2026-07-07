import { getAdapter } from "@/lib/connectors/registry";
import { hasAdapterCredentials } from "@/lib/enrichment/credentials";
import { buildEnrichmentPullConfig } from "@/lib/enrichment/pull-config";
import type { TestConnectionResult } from "@/lib/integrations/test-connection";
import { REF } from "@/lib/reference-iocs";
import type { IndicatorType, IntegrationKind } from "@/lib/types";

const PLATFORM_TEST_IOC: Partial<
  Record<IntegrationKind, { indicatorType: IndicatorType; indicatorValue: string }>
> = {
  virustotal: { indicatorType: "ip", indicatorValue: REF.apt29C2 },
  greynoise: { indicatorType: "ip", indicatorValue: REF.apt29C2 },
  abuseipdb: { indicatorType: "ip", indicatorValue: REF.apt29C2 },
  shodan: { indicatorType: "ip", indicatorValue: REF.apt29C2 },
  alienvault_otx: { indicatorType: "ip", indicatorValue: REF.apt29C2 },
  abuse_ch: { indicatorType: "hash_sha256", indicatorValue: REF.eicarSha256 },
  mandiant: { indicatorType: "ip", indicatorValue: REF.apt29C2 },
  recorded_future: { indicatorType: "ip", indicatorValue: REF.apt29C2 },
  misp: { indicatorType: "ip", indicatorValue: REF.apt29C2 },
};

export async function testPlatformEnrichmentConnection(
  kind: IntegrationKind,
  config: Record<string, string>,
  signal?: AbortSignal
): Promise<TestConnectionResult> {
  const adapter = getAdapter(kind);
  if (!adapter) {
    return { ok: false, message: "This vendor adapter is not wired yet." };
  }
  if (!hasAdapterCredentials(kind, config)) {
    return { ok: false, message: "Enter the required credentials before testing." };
  }

  const probe = PLATFORM_TEST_IOC[kind];
  if (!probe) {
    return { ok: false, message: "No probe IOC configured for this vendor." };
  }

  try {
    const pullConfig = buildEnrichmentPullConfig(
      kind,
      probe.indicatorType,
      probe.indicatorValue,
      config
    );
    const result = await adapter.pull({
      tenantId: "platform-integration-test",
      config: pullConfig,
      signal,
      bypassVendorCache: true,
    });

    if (result.claims.length > 0) {
      return {
        ok: true,
        message: `Connected — ${result.claims.length} claim(s) on probe ${probe.indicatorValue}.`,
      };
    }

    return {
      ok: true,
      message: `Authenticated — vendor returned no records for the probe IOC (key is valid).`,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, message };
  }
}
