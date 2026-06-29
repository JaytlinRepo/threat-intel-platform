// Adapter registry — maps IntegrationKind → concrete Adapter. Lookup point
// for the runner and the UI ("Configure" flow renders auth fields from the
// descriptor). New adapters register here.

import type { IntegrationKind } from "../types";
import type { Adapter } from "./types";
import { abuseipdbAdapter } from "./abuseipdb";
import { greynoiseAdapter } from "./greynoise";
import { mandiantAdapter } from "./mandiant";
import { alienvaultOtxAdapter } from "./alienvault-otx";
import { mispAdapter } from "./misp";
import { defenderAdapter } from "./defender";
import { recordedFutureAdapter } from "./recorded-future";
import { virustotalAdapter } from "./virustotal";
import { abuseChAdapter } from "./abuse-ch";
import { crowdstrikeFalconAdapter } from "./crowdstrike-falcon";
import { splunkEsAdapter } from "./splunk-es";
import { servicenowCmdbAdapter } from "./servicenow-cmdb";
import { microsoftSentinelAdapter } from "./microsoft-sentinel";
import { shodanAdapter } from "./shodan";
import { panoramaAdapter } from "./panorama";
import { proofpointTapAdapter } from "./proofpoint-tap";
import { zscalerZiaAdapter } from "./zscaler-zia";
import { ciscoUmbrellaAdapter } from "./cisco-umbrella";
import { sentineloneAdapter } from "./sentinelone";
import { qradarAdapter } from "./qradar";
import { elasticSecurityAdapter } from "./elastic-security";

const REGISTRY: Partial<Record<IntegrationKind, Adapter>> = {
  // Pull (threat-intel → platform)
  greynoise: greynoiseAdapter,
  abuseipdb: abuseipdbAdapter,
  shodan: shodanAdapter,
  mandiant: mandiantAdapter,
  alienvault_otx: alienvaultOtxAdapter,
  misp: mispAdapter,
  virustotal: virustotalAdapter,
  recorded_future: recordedFutureAdapter,
  abuse_ch: abuseChAdapter,
  // D&R — outbound push + partner observation pull
  splunk_es: splunkEsAdapter,
  defender_xdr: defenderAdapter,
  crowdstrike_falcon: crowdstrikeFalconAdapter,
  microsoft_sentinel: microsoftSentinelAdapter,
  servicenow_cmdb: servicenowCmdbAdapter,
  panorama: panoramaAdapter,
  proofpoint_tap: proofpointTapAdapter,
  zscaler_zia: zscalerZiaAdapter,
  cisco_umbrella: ciscoUmbrellaAdapter,
  sentinelone: sentineloneAdapter,
  qradar: qradarAdapter,
  elastic_security: elasticSecurityAdapter,
};

/** Returns the adapter for an IntegrationKind, or null if no adapter is
 *  registered yet (e.g. the kind is in the catalog but not yet wired). */
export function getAdapter(kind: IntegrationKind): Adapter | null {
  return REGISTRY[kind] ?? null;
}

/** Returns every registered kind. Used by the UI to disable "Run sync" on
 *  integrations whose adapter isn't built yet. */
export function registeredKinds(): IntegrationKind[] {
  return Object.keys(REGISTRY) as IntegrationKind[];
}
