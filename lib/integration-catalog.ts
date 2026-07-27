// Connector catalog — every IntegrationKind the product knows about.
// Connected rows live in the store; this module is the "available" universe.

import type { AdapterAuthField } from "./connectors/types";
import { envVarToFieldKey } from "./integration-catalog-env";
import type { Integration, IntegrationCategory, IntegrationKind } from "./types";

/** Kinds with a server-side adapter in lib/connectors/registry.ts (no registry import here — keeps client bundles lean). */
const WIRED_ADAPTER_KINDS = new Set<IntegrationKind>([
  "greynoise",
  "abuseipdb",
  "shodan",
  "mandiant",
  "alienvault_otx",
  "misp",
  "virustotal",
  "recorded_future",
  "abuse_ch",
  "rdap",
  "crt_sh",
  "openphish",
  "google_safe_browsing",
  "splunk_es",
  "defender_xdr",
  "crowdstrike_falcon",
  "microsoft_sentinel",
  "servicenow_cmdb",
]);

export interface CatalogEntry {
  kind: IntegrationKind;
  category: IntegrationCategory;
  displayName: string;
  vendor: string;
  blurb: string;
  /** Suggested env var names (docs / add-connector form hints). */
  envVars: string[];
  /** Shown in the first-integration wizard as the recommended starting point. */
  recommendedFirst?: boolean;
}

export const INTEGRATION_CATALOG: CatalogEntry[] = [
  {
    kind: "splunk_es",
    category: "detection_response",
    displayName: "Splunk Enterprise Security",
    vendor: "Splunk",
    blurb: "HEC for pushing indicators; Search API for pulling block telemetry.",
    envVars: ["SPLUNK_HEC_URL", "SPLUNK_HEC_TOKEN", "SPLUNK_SEARCH_API_URL"],
    recommendedFirst: true,
  },
  {
    kind: "defender_xdr",
    category: "detection_response",
    displayName: "Microsoft Defender XDR",
    vendor: "Microsoft",
    blurb: "Push custom indicators; pull SecurityAlert telemetry via Graph.",
    envVars: ["DEFENDER_TENANT_ID", "DEFENDER_CLIENT_ID", "DEFENDER_CLIENT_SECRET"],
  },
  {
    kind: "panorama",
    category: "detection_response",
    displayName: "Palo Alto Panorama",
    vendor: "Palo Alto Networks",
    blurb: "Push to an External Dynamic List; pull block events via syslog.",
    envVars: ["PANORAMA_API_URL", "PANORAMA_API_KEY", "PANORAMA_EDL_NAME"],
  },
  {
    kind: "proofpoint_tap",
    category: "detection_response",
    displayName: "Proofpoint TAP",
    vendor: "Proofpoint",
    blurb: "Email indicator push + threat insight pulls.",
    envVars: ["PROOFPOINT_API_BASE_URL", "PROOFPOINT_API_USER", "PROOFPOINT_API_KEY"],
  },
  {
    kind: "zscaler_zia",
    category: "detection_response",
    displayName: "Zscaler Internet Access",
    vendor: "Zscaler",
    blurb: "URL/IP block list push; encounter logs via NSS.",
    envVars: ["ZSCALER_API_URL", "ZSCALER_API_USER", "ZSCALER_API_KEY"],
  },
  {
    kind: "cisco_umbrella",
    category: "detection_response",
    displayName: "Cisco Umbrella",
    vendor: "Cisco",
    blurb: "Destination list push; Investigate API enrichment pulls.",
    envVars: ["UMBRELLA_MGMT_KEY", "UMBRELLA_MGMT_SECRET", "UMBRELLA_INVESTIGATE_TOKEN"],
  },
  {
    kind: "crowdstrike_falcon",
    category: "detection_response",
    displayName: "CrowdStrike Falcon",
    vendor: "CrowdStrike",
    blurb: "IOC indicator push to Falcon Intelligence; detection pulls.",
    envVars: ["CROWDSTRIKE_FALCON_CLIENT_ID", "CROWDSTRIKE_FALCON_CLIENT_SECRET"],
  },
  {
    kind: "sentinelone",
    category: "detection_response",
    displayName: "SentinelOne",
    vendor: "SentinelOne",
    blurb: "Blocklist push; threat event pull.",
    envVars: ["SENTINELONE_API_URL", "SENTINELONE_API_TOKEN"],
  },
  {
    kind: "qradar",
    category: "detection_response",
    displayName: "IBM QRadar",
    vendor: "IBM",
    blurb: "Reference set push; offense telemetry pull.",
    envVars: ["QRADAR_API_URL", "QRADAR_API_TOKEN"],
  },
  {
    kind: "elastic_security",
    category: "detection_response",
    displayName: "Elastic Security",
    vendor: "Elastic",
    blurb: "Indicator index push; alert pull.",
    envVars: ["ELASTIC_SECURITY_URL", "ELASTIC_SECURITY_API_KEY"],
  },
  {
    kind: "microsoft_sentinel",
    category: "detection_response",
    displayName: "Microsoft Sentinel",
    vendor: "Microsoft",
    blurb: "Pull threat intelligence indicator encounters via Log Analytics.",
    envVars: [
      "SENTINEL_TENANT_ID",
      "SENTINEL_CLIENT_ID",
      "SENTINEL_CLIENT_SECRET",
      "SENTINEL_WORKSPACE_ID",
    ],
  },
  {
    kind: "servicenow_cmdb",
    category: "organizational_context",
    displayName: "ServiceNow CMDB",
    vendor: "ServiceNow",
    blurb: "Sync configuration items into your asset inventory for threat-to-asset correlation.",
    envVars: ["SERVICENOW_INSTANCE_URL", "SERVICENOW_USERNAME", "SERVICENOW_PASSWORD"],
  },
  {
    kind: "mandiant",
    category: "threat_intel",
    displayName: "Mandiant Advantage",
    vendor: "Mandiant (Google)",
    blurb: "Commercial finished intel + indicator/actor feeds.",
    envVars: ["MANDIANT_API_KEY", "MANDIANT_API_SECRET"],
  },
  {
    kind: "recorded_future",
    category: "threat_intel",
    displayName: "Recorded Future",
    vendor: "Recorded Future",
    blurb: "Risk-list claim ingestion + actor / vuln context.",
    envVars: ["RECORDED_FUTURE_API_TOKEN"],
  },
  {
    kind: "alienvault_otx",
    category: "threat_intel",
    displayName: "AlienVault OTX",
    vendor: "AT&T Cybersecurity",
    blurb: "Community pulses, OSINT claim ingestion.",
    envVars: ["ALIENVAULT_OTX_API_KEY"],
  },
  {
    kind: "virustotal",
    category: "threat_intel",
    displayName: "VirusTotal",
    vendor: "Google",
    blurb: "File/URL/IP reputation; public tier has hard daily quota.",
    envVars: ["VIRUSTOTAL_API_KEY"],
  },
  {
    kind: "greynoise",
    category: "threat_intel",
    displayName: "GreyNoise",
    vendor: "GreyNoise Intelligence",
    blurb: "Community API v3 — internet noise + RIOT classification (~50 free lookups/week).",
    envVars: ["GREYNOISE_API_KEY"],
  },
  {
    kind: "abuseipdb",
    category: "threat_intel",
    displayName: "AbuseIPDB",
    vendor: "AbuseIPDB",
    blurb: "Community-reported IP abuse confidence scores and report counts.",
    envVars: ["ABUSEIPDB_API_KEY"],
  },
  {
    kind: "rdap",
    category: "threat_intel",
    displayName: "RDAP (domain age)",
    vendor: "RDAP",
    blurb: "Keyless domain registration lookup — surfaces domain age, a high-signal phishing tell.",
    envVars: [],
  },
  {
    kind: "crt_sh",
    category: "threat_intel",
    displayName: "crt.sh (certificate transparency)",
    vendor: "crt.sh",
    blurb: "Keyless Certificate Transparency lookup — CT footprint and sibling hostnames on a domain's certs.",
    envVars: [],
  },
  {
    kind: "openphish",
    category: "threat_intel",
    displayName: "OpenPhish (phishing feed)",
    vendor: "OpenPhish",
    blurb: "Keyless phishing verdict — flags domains/URLs OpenPhish has classified as active phishing sites.",
    envVars: [],
  },
  {
    kind: "tor_exit",
    category: "threat_intel",
    displayName: "Tor exit list",
    vendor: "Tor Project",
    blurb: "Corpus membership on the Tor Project bulk exit list — local index, no per-lookup disclosure.",
    envVars: [],
  },
  {
    kind: "google_safe_browsing",
    category: "threat_intel",
    displayName: "Google Safe Browsing",
    vendor: "Google",
    blurb: "The verdict browsers block on — flags URLs/domains as malware, phishing, or unwanted software.",
    envVars: ["GOOGLE_SAFE_BROWSING_API_KEY"],
  },
  {
    kind: "shodan",
    category: "threat_intel",
    displayName: "Shodan",
    vendor: "Shodan",
    blurb: "Internet host profile — open ports, banners, CVEs, and ASN context for IPs.",
    envVars: ["SHODAN_API_KEY"],
  },
  {
    kind: "hatching_triage",
    category: "threat_intel",
    displayName: "Hatching Triage",
    vendor: "Hatching",
    blurb: "Automated sandbox detonation — claim_type=sandbox_detonation.",
    envVars: ["HATCHING_TRIAGE_API_KEY"],
  },
  {
    kind: "sector_isac",
    category: "threat_intel",
    displayName: "Sector ISAC",
    vendor: "FS-ISAC / similar",
    blurb: "TLP:AMBER+STRICT partner share for your sector.",
    envVars: ["SECTOR_ISAC_TOKEN", "SECTOR_ISAC_BASE_URL"],
  },
  {
    kind: "abuse_ch",
    category: "threat_intel",
    displayName: "Abuse.ch (URLhaus · ThreatFox · MalwareBazaar)",
    vendor: "abuse.ch",
    blurb: "URLhaus malware URLs, ThreatFox IOC search, and MalwareBazaar hash intelligence.",
    envVars: ["ABUSE_CH_API_KEY"],
  },
  {
    kind: "misp",
    category: "threat_intel",
    displayName: "MISP",
    vendor: "MISP Project",
    blurb: "Open-source threat sharing platform; STIX/MISP attribute pull.",
    envVars: ["MISP_BASE_URL", "MISP_API_KEY"],
  },
  {
    kind: "circl_hashlookup",
    category: "threat_intel",
    displayName: "CIRCL hashlookup (NSRL known-good)",
    vendor: "CIRCL",
    blurb: "Keyless known-good file-hash reference — flags SHA256/MD5 hashes present in NIST NSRL and distro hash sets as recognized software, not a benign verdict on its own.",
    envVars: [],
  },
];

/** External vendor feeds enriched by the platform — not customer self-serve connectors. */
export const PLATFORM_ENRICHMENT_KINDS: readonly IntegrationKind[] = [
  "virustotal",
  "greynoise",
  "abuseipdb",
  "shodan",
  "alienvault_otx",
  "abuse_ch",
  "mandiant",
  "recorded_future",
  "misp",
  "rdap",
  "crt_sh",
  "openphish",
  "tor_exit",
  "google_safe_browsing",
  "circl_hashlookup",
  "hatching_triage",
];

export function isPlatformEnrichmentKind(kind: IntegrationKind): boolean {
  return PLATFORM_ENRICHMENT_KINDS.includes(kind);
}

/** Environment connectors customers configure (SIEM, EDR, etc.) — not vendor enrichment feeds. */
export const CUSTOMER_CONNECTOR_KINDS: readonly IntegrationKind[] = [
  "splunk_es",
  "defender_xdr",
  "crowdstrike_falcon",
  "microsoft_sentinel",
  "servicenow_cmdb",
];

export function isCustomerConnectorKind(kind: IntegrationKind): boolean {
  return CUSTOMER_CONNECTOR_KINDS.includes(kind);
}

/** What a customer connector lights up — drives the capability-tagged gallery.
 *  "detections" = emits environment observations (the thing that turns on
 *  detect-and-alert); "push" = accepts outbound block commands; "assets" =
 *  feeds the asset inventory / business-relevance layer. Static metadata so the
 *  client gallery needs no server-adapter import. */
export type ConnectorCapability = "detections" | "push" | "assets";

const CONNECTOR_CAPABILITIES: Partial<Record<IntegrationKind, ConnectorCapability[]>> = {
  splunk_es: ["detections", "push"],
  defender_xdr: ["detections", "push"],
  crowdstrike_falcon: ["detections", "push"],
  microsoft_sentinel: ["detections"],
  servicenow_cmdb: ["assets"],
};

export function connectorCapabilities(kind: IntegrationKind): ConnectorCapability[] {
  return CONNECTOR_CAPABILITIES[kind] ?? [];
}

/** True when connecting this source turns on the detect-and-alert experience. */
export function connectorLightsUpAlerting(kind: IntegrationKind): boolean {
  return connectorCapabilities(kind).includes("detections");
}

export const CONNECTOR_CAPABILITY_LABEL: Record<ConnectorCapability, string> = {
  detections: "Detections",
  push: "Block push",
  assets: "Asset inventory",
};

export function customerConnectorCatalogEntries(): CatalogEntry[] {
  return INTEGRATION_CATALOG.filter(
    (e) => isCustomerConnectorKind(e.kind) && isKindAdapterWired(e.kind)
  );
}

export function getCatalogEntry(kind: IntegrationKind): CatalogEntry | undefined {
  return INTEGRATION_CATALOG.find((e) => e.kind === kind);
}

export function isKindAdapterWired(kind: IntegrationKind): boolean {
  return WIRED_ADAPTER_KINDS.has(kind);
}

export function recommendedFirstConnector(): CatalogEntry {
  return (
    INTEGRATION_CATALOG.find(
      (e) => e.recommendedFirst && isCustomerConnectorKind(e.kind) && isKindAdapterWired(e.kind)
    ) ??
    customerConnectorCatalogEntries()[0] ??
    INTEGRATION_CATALOG.find((e) => e.kind === "splunk_es")!
  );
}

let integrationCounter = 0;

export function newIntegrationId(kind: IntegrationKind): string {
  integrationCounter += 1;
  return `int_${kind}_${integrationCounter.toString(36)}`;
}

/** Build a store Integration row from a catalog entry (connected, not yet synced). */
export function createIntegrationFromCatalog(
  entry: CatalogEntry,
  createdBy: string,
  opts?: { displayName?: string; authConfigured?: boolean }
): Integration {
  const now = new Date().toISOString();
  const authConfigured = opts?.authConfigured ?? false;
  const isTi = entry.category === "threat_intel";
  // Push settings only apply to connectors that actually accept block commands —
  // not asset-inventory (CMDB) or pull-only detection sources (e.g. Sentinel).
  const canPush = connectorCapabilities(entry.kind).includes("push");
  const wired = isKindAdapterWired(entry.kind);

  return {
    id: newIntegrationId(entry.kind),
    kind: entry.kind,
    category: entry.category,
    displayName: opts?.displayName ?? entry.displayName,
    vendor: entry.vendor,
    status: !wired
      ? "never_configured"
      : authConfigured
        ? "healthy"
        : "never_configured",
    authConfigured: wired && authConfigured,
    pushIntervalSeconds: canPush ? 120 : undefined,
    pullIntervalSeconds: isTi ? 900 : 300,
    pushCount24h: 0,
    pullCount24h: 0,
    errorCount24h: 0,
    pollIntervalMinutes: isTi ? 15 : undefined,
    pushSeverityThreshold: canPush ? "medium" : undefined,
    pushTlpCeiling: canPush ? "TLP:AMBER" : undefined,
    pushAction: canPush ? "block" : undefined,
    bypassCauseMapping:
      entry.kind === "splunk_es"
        ? {
            timeout: "timing_gap",
            no_match: "coverage_gap",
            policy_override: "policy_override",
          }
        : undefined,
    createdAt: now,
    updatedAt: now,
    createdBy,
  };
}

export const INTEGRATION_CONFIG_LS_PREFIX = "tip:integration-config:";

export function integrationConfigKey(integrationId: string): string {
  return `${INTEGRATION_CONFIG_LS_PREFIX}${integrationId}`;
}

export function saveIntegrationConfig(
  integrationId: string,
  config: Record<string, string>
): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(integrationConfigKey(integrationId), JSON.stringify(config));
}

export function loadIntegrationConfig(integrationId: string): Record<string, string> {
  if (typeof window === "undefined") return {};
  const raw = window.localStorage.getItem(integrationConfigKey(integrationId));
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Record<string, string>;
  } catch {
    return {};
  }
}

/** Auth fields for environment connector setup — derived from catalog env vars (no adapter import). */
export function credentialFieldsForEntry(entry: CatalogEntry): AdapterAuthField[] {
  return entry.envVars.map((env) => ({
    key: envVarToFieldKey(env),
    label: env.replace(/_/g, " "),
    kind: /KEY|TOKEN|SECRET|PASSWORD/i.test(env) ? ("secret" as const) : ("text" as const),
    helper: env,
  }));
}

export function catalogByCategory(category: CatalogEntry["category"]): CatalogEntry[] {
  return customerConnectorCatalogEntries().filter((e) => e.category === category);
}

/** Maps integration kind → seeded Source.id for evidence attribution. */
const KIND_SOURCE_ID: Partial<Record<IntegrationKind, string>> = {
  virustotal: "src_vt",
  recorded_future: "src_recordedfuture",
  alienvault_otx: "src_alienvault_otx",
  mandiant: "src_mandiant",
  greynoise: "src_greynoise",
  abuseipdb: "src_abuseipdb",
  shodan: "src_shodan",
  misp: "src_misp",
  abuse_ch: "src_abuse_ch",
  openphish: "src_openphish",
  tor_exit: "src_tor_exit",
  // The seeded detonation source is named semantically (src_sandbox, dimension
  // "sandbox"), NOT src_hatching_triage — so the src_<kind> fall-through would
  // dangle. An explicit map is what makes live detonation evidence attribute to a
  // first-party sandbox source (and thus count toward the oracle strict bound).
  hatching_triage: "src_sandbox",
  defender_xdr: "src_internal_edr",
  crowdstrike_falcon: "src_internal_edr",
  splunk_es: "src_internal_siem",
  microsoft_sentinel: "src_internal_siem",
};

export function sourceIdForKind(kind: IntegrationKind): string {
  return KIND_SOURCE_ID[kind] ?? `src_${kind}`;
}

export function kindForSourceId(sourceId: string): IntegrationKind | null {
  for (const [kind, id] of Object.entries(KIND_SOURCE_ID) as [IntegrationKind, string][]) {
    if (id === sourceId) return kind;
  }
  if (sourceId.startsWith("src_")) {
    return sourceId.slice(4) as IntegrationKind;
  }
  return null;
}
