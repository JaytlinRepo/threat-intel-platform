// Documents expected vendor HTTP calls, raw response shapes, and the
// NormalizedClaim / display / storage outputs our adapters produce.

import {
  abuseChApiResponses,
  FIXTURE_OBSERVED_AT,
  greynoiseCommunityResponses,
  greynoiseApiResponses,
  mandiantApiResponses,
  recordedFutureApiResponses,
  virustotalApiResponses,
} from "../connectors/fixtures/vendor-api-responses";
import { REF } from "../reference-iocs";
import { getAdapter } from "../connectors/registry";
import type { AdapterResult, NormalizedClaim } from "../connectors/types";
import type { IndicatorType, IntegrationKind } from "../types";
import type { EnrichmentClaimDisplay, StoredEnrichmentEvidence } from "./format";
import { formatClaimForDisplay, formatClaimForStorage } from "./format";

export interface VendorHttpStep {
  method: string;
  /** Substring or regex matched against request URL. */
  urlMatch: string | RegExp;
  status?: number;
  responseBody: unknown;
  responseHeaders?: Record<string, string>;
}

export interface VendorPipelineExpectation {
  claim: Partial<NormalizedClaim> & Pick<NormalizedClaim, "indicatorType" | "indicatorValue" | "claimSummary" | "signal" | "sourceConfidence">;
  display: Partial<EnrichmentClaimDisplay>;
  storage: Partial<StoredEnrichmentEvidence>;
}

/** One vendor scenario: mock HTTP → adapter.pull → expected platform shapes. */
export interface VendorEnrichmentContract {
  kind: IntegrationKind;
  scenario: string;
  indicatorType: IndicatorType;
  indicatorValue: string;
  config: Record<string, unknown>;
  httpSteps: VendorHttpStep[];
  /** GreyNoise maps reputation_assertion → greynoise_classification on submit. */
  enrichmentClaimType?: NormalizedClaim["claimType"];
  expected: VendorPipelineExpectation;
}

const INDICATOR_ID = "ind_contract_test";

function gnContract(
  scenario: string,
  ip: string,
  responseBody:
    | (typeof greynoiseCommunityResponses)[keyof typeof greynoiseCommunityResponses]
    | (typeof greynoiseApiResponses)[keyof typeof greynoiseApiResponses],
  expected: VendorPipelineExpectation,
  options?: { apiTier?: "community" | "enterprise"; urlMatch?: string | RegExp }
): VendorEnrichmentContract {
  const apiTier = options?.apiTier ?? "community";
  const urlMatch =
    options?.urlMatch ??
    (apiTier === "enterprise"
      ? `/v2/noise/context/${encodeURIComponent(ip)}`
      : `/v3/community/${encodeURIComponent(ip)}`);

  return {
    kind: "greynoise",
    scenario,
    indicatorType: "ip",
    indicatorValue: ip,
    config: {
      apiKey: "gn_test_key",
      watchlistIps: [ip],
      ...(apiTier === "enterprise" ? { apiTier: "enterprise" } : {}),
    },
    httpSteps: [
      {
        method: "GET",
        urlMatch,
        status: 200,
        responseBody,
        responseHeaders: { "x-quota-used-pct": "18" },
      },
    ],
    enrichmentClaimType: "greynoise_classification",
    expected,
  };
}

function vtContract(
  scenario: string,
  indicatorType: IndicatorType,
  value: string,
  route: string,
  responseBody: (typeof virustotalApiResponses)[keyof typeof virustotalApiResponses],
  expected: VendorPipelineExpectation
): VendorEnrichmentContract {
  return {
    kind: "virustotal",
    scenario,
    indicatorType,
    indicatorValue: value,
    config: { apiKey: "vt_test_key", watchlist: [value] },
    httpSteps: [
      {
        method: "GET",
        urlMatch: `/api/v3/${route}`,
        status: 200,
        responseBody,
        responseHeaders: {
          "x-apihub-quota-remaining": "440",
          "x-apihub-quota-max": "500",
        },
      },
    ],
    expected,
  };
}

/** Active on-submit enrichment vendors (GreyNoise + VirusTotal). */
export const ENRICHMENT_VENDOR_CONTRACTS: VendorEnrichmentContract[] = [
  gnContract(
    "malicious internet noise",
    "203.0.113.50",
    greynoiseCommunityResponses.maliciousNoise,
    {
    claim: {
      indicatorType: "ip",
      indicatorValue: "203.0.113.50",
      claimSummary: "GreyNoise: malicious · internet noise · last seen 2026-06-01",
      signal: "supporting",
      sourceConfidence: 0.85,
      hints: { isMassScanner: false, tags: ["internet-noise"] },
    },
    display: {
      summary: "GreyNoise: malicious · internet noise · last seen 2026-06-01",
      claimTypeLabel: "greynoise classification",
      confidencePct: 85,
      tags: ["internet-noise"],
    },
    storage: {
      sourceId: "src_greynoise",
      claimValue: "GreyNoise: malicious · internet noise · last seen 2026-06-01",
    },
  }
  ),
  gnContract("RIOT benign service", "8.8.8.8", greynoiseCommunityResponses.riotBenign, {
    claim: {
      indicatorType: "ip",
      indicatorValue: "8.8.8.8",
      claimSummary: "GreyNoise: benign (Google) · RIOT known service · last seen 2026-06-01",
      signal: "contradicting",
      sourceConfidence: 0.9,
      hints: { isMassScanner: false, tags: ["riot"] },
    },
    display: {
      signal: "contradicting",
      summary: "GreyNoise: benign (Google) · RIOT known service · last seen 2026-06-01",
      confidencePct: 90,
      tags: ["riot"],
    },
    storage: { sourceId: "src_greynoise" },
  }),
  gnContract("unknown internet noise", "104.131.10.5", greynoiseCommunityResponses.unknownNoise, {
    claim: {
      indicatorType: "ip",
      indicatorValue: "104.131.10.5",
      claimSummary: "GreyNoise: unknown · internet noise · last seen 2026-06-01",
      signal: "contradicting",
      sourceConfidence: 0.5,
      hints: { isMassScanner: false, tags: ["internet-noise"] },
    },
    display: {
      signal: "contradicting",
      confidencePct: 50,
      tags: ["internet-noise"],
    },
    storage: { sourceId: "src_greynoise" },
  }),
  vtContract(
    "IP reputation",
    "ip",
    "203.0.113.50",
    "ip_addresses/203.0.113.50",
    virustotalApiResponses.ipAddress,
    {
      claim: {
        indicatorType: "ip",
        indicatorValue: "203.0.113.50",
        claimSummary: "VirusTotal: 12 malicious · 3 suspicious · 45 harmless (74 engines)",
        signal: "supporting",
        sourceConfidence: 0.94,
        hints: { tags: ["c2", "beacon"] },
      },
      display: {
        summary: "VirusTotal: 12 malicious · 3 suspicious · 45 harmless (74 engines)",
        claimTypeLabel: "reputation assertion",
        confidencePct: 94,
        tags: ["c2", "beacon"],
      },
      storage: {
        sourceId: "src_vt",
        claimValue: "VirusTotal: 12 malicious · 3 suspicious · 45 harmless (74 engines)",
      },
    }
  ),
  vtContract(
    "domain reputation",
    "domain",
    REF.provisionalDomain,
    `domains/${REF.provisionalDomain}`,
    virustotalApiResponses.domain,
    {
      claim: {
        indicatorType: "domain",
        indicatorValue: REF.provisionalDomain,
        claimSummary: "VirusTotal: 0 malicious · 1 suspicious · 12 harmless (13 engines)",
        signal: "supporting",
        sourceConfidence: 0.36,
        hints: { tags: ["phishing"] },
      },
      display: { signal: "supporting", confidencePct: 36 },
      storage: { sourceId: "src_vt" },
    }
  ),
];

/** Polling adapters — documented for connector sync, not on-submit enrichment yet. */
export const POLLING_VENDOR_CONTRACTS: VendorEnrichmentContract[] = [
  {
    kind: "mandiant",
    scenario: "high mscore IPv4 with attribution",
    indicatorType: "ip",
    indicatorValue: "185.220.101.42",
    config: { clientId: "md_client", clientSecret: "md_secret" },
    httpSteps: [
      {
        method: "POST",
        urlMatch: "/token",
        status: 200,
        responseBody: mandiantApiResponses.oauthToken,
      },
      {
        method: "GET",
        urlMatch: "/v4/indicator",
        status: 200,
        responseBody: mandiantApiResponses.indicatorPage,
      },
    ],
    expected: {
      claim: {
        indicatorType: "ip",
        indicatorValue: "185.220.101.42",
        claimSummary: "Mandiant: mscore 92 — high confidence malicious",
        signal: "supporting",
        sourceConfidence: 0.92,
        hints: {
          tags: ["actor:APT29"],
          mitreTechniques: ["T1071.001", "T1573.002"],
        },
      },
      display: { confidencePct: 92, tags: ["actor:APT29"] },
      storage: { sourceId: "src_mandiant" },
    },
  },
  {
    kind: "recorded_future",
    scenario: "risk list IP entity",
    indicatorType: "ip",
    indicatorValue: "203.0.113.50",
    config: { apiToken: "rf_test_token", list: "default" },
    httpSteps: [
      {
        method: "GET",
        urlMatch: "/v2/risklist",
        status: 200,
        responseBody: recordedFutureApiResponses.riskList,
      },
    ],
    expected: {
      claim: {
        indicatorType: "ip",
        indicatorValue: "203.0.113.50",
        claimSummary: "Recorded Future: risk 88 (Very Critical) — C2 infrastructure",
        signal: "supporting",
        sourceConfidence: 0.89,
        hints: { tags: ["rf:very-critical"] },
      },
      display: {
        summary: "Recorded Future: risk 88 (Very Critical) — C2 infrastructure",
        confidencePct: 89,
      },
      storage: { sourceId: "src_recordedfuture" },
    },
  },
  {
    kind: "abuse_ch",
    scenario: "URLhaus recent malware URL",
    indicatorType: "url",
    indicatorValue: REF.pdfLureUrl,
    config: { apiKey: "abusech_test_key", limit: 10 },
    httpSteps: [
      {
        method: "POST",
        urlMatch: "/urls/recent/",
        status: 200,
        responseBody: abuseChApiResponses.recentUrls,
      },
    ],
    expected: {
      claim: {
        indicatorType: "url",
        indicatorValue: REF.pdfLureUrl,
        claimSummary: `URLhaus: malware_download (online) — ${REF.pdfLureDomain}`,
        signal: "supporting",
        sourceConfidence: 0.8,
        hints: { tags: ["phishing", "malware_download", "urlhaus"] },
      },
      display: { confidencePct: 80 },
      storage: { sourceId: "src_abuse_ch" },
    },
  },
];

export async function pullWithMockedVendorHttp(
  contract: VendorEnrichmentContract
): Promise<AdapterResult> {
  const adapter = getAdapter(contract.kind);
  if (!adapter) throw new Error(`No adapter for ${contract.kind}`);

  let stepIndex = 0;
  const fetchMock = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    const step = contract.httpSteps[stepIndex];
    if (!step) {
      throw new Error(`Unexpected fetch #${stepIndex + 1}: ${method} ${url}`);
    }

    const urlMatches =
      typeof step.urlMatch === "string" ? url.includes(step.urlMatch) : step.urlMatch.test(url);
    if (method !== step.method.toUpperCase() || !urlMatches) {
      throw new Error(
        `Fetch mismatch at step ${stepIndex + 1}: expected ${step.method} ${String(step.urlMatch)}, got ${method} ${url}`
      );
    }

    stepIndex += 1;
    return new Response(JSON.stringify(step.responseBody), {
      status: step.status ?? 200,
      headers: {
        "content-type": "application/json",
        ...step.responseHeaders,
      },
    });
  };

  return adapter.pull({
    tenantId: "tenant_contract",
    config: contract.config,
    fetch: fetchMock as typeof fetch,
  });
}

/** Run adapter → display → storage for one contract; returns shapes for assertions. */
export async function runVendorContractPipeline(contract: VendorEnrichmentContract) {
  const adapter = getAdapter(contract.kind)!;
  const result = await pullWithMockedVendorHttp(contract);
  const claim = result.claims.find((c) => c.indicatorValue === contract.indicatorValue);
  if (!claim) {
    throw new Error(
      `No claim for ${contract.indicatorValue} in ${contract.kind} / ${contract.scenario}`
    );
  }

  const enrichmentClaim =
    contract.enrichmentClaimType && claim.claimType === "reputation_assertion"
      ? { ...claim, claimType: contract.enrichmentClaimType }
      : claim;

  const display = formatClaimForDisplay(enrichmentClaim, {
    kind: contract.kind,
    displayName: adapter.descriptor.displayName,
    vendor: adapter.descriptor.vendor,
  });

  const storage = formatClaimForStorage(enrichmentClaim, INDICATOR_ID, contract.kind);

  return { result, claim: enrichmentClaim, display, storage };
}

export { FIXTURE_OBSERVED_AT };
