import { isCustomerConnectorKind } from "@/lib/integration-catalog";
import { bucketFromScore } from "@/lib/scoring";
import type { Bucket, Indicator, Integration, PushAction, Sensitivity } from "@/lib/types";

const BUCKET_RANK: Record<Bucket, number> = {
  critical: 5,
  high: 4,
  medium: 3,
  low: 2,
  benign: 1,
  unknown: 0,
};

const TLP_RANK: Record<Sensitivity, number> = {
  "TLP:CLEAR": 0,
  "TLP:GREEN": 1,
  "TLP:AMBER": 2,
  "TLP:AMBER+STRICT": 3,
  "TLP:RED": 4,
};

/** Customer D&R connectors that implement adapter.push today. */
export const PUSH_CAPABLE_KINDS = [
  "splunk_es",
  "defender_xdr",
  "crowdstrike_falcon",
  "panorama",
  "proofpoint_tap",
  "zscaler_zia",
  "cisco_umbrella",
  "sentinelone",
  "qradar",
  "elastic_security",
] as const;

export function integrationSupportsPush(integration: Integration): boolean {
  if (!isCustomerConnectorKind(integration.kind)) return false;
  return (PUSH_CAPABLE_KINDS as readonly string[]).includes(integration.kind);
}

export function integrationReadyForPush(integration: Integration): boolean {
  return (
    integrationSupportsPush(integration) &&
    integration.authConfigured &&
    integration.status !== "paused" &&
    (integration.pushAction ?? "block") !== "none"
  );
}

export function meetsSeverityThreshold(score: number, threshold?: Bucket): boolean {
  if (!threshold) return true;
  const bucket = bucketFromScore(score);
  return BUCKET_RANK[bucket] >= BUCKET_RANK[threshold];
}

export function meetsTlpCeiling(sensitivity: Sensitivity, ceiling?: Sensitivity): boolean {
  if (!ceiling) return true;
  return TLP_RANK[sensitivity] <= TLP_RANK[ceiling];
}

export function pushActionForIntegration(integration: Integration): PushAction {
  return integration.pushAction ?? "block";
}

export function integrationEligibleForIndicatorPush(
  integration: Integration,
  indicator: Indicator,
  verdictScore: number
): boolean {
  if (!integrationReadyForPush(integration)) return false;
  if (indicator.state !== "published") return false;
  if (!meetsSeverityThreshold(verdictScore, integration.pushSeverityThreshold)) return false;
  if (!meetsTlpCeiling(indicator.sensitivity, integration.pushTlpCeiling)) return false;
  return true;
}
