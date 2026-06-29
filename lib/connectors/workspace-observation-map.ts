// Vendor field → platform WorkspaceObservation mapping helpers.
// Adapters translate native SIEM columns here; ingest persists the result.

import type { DispositionOutcome, IndicatorType } from "../types";

/** Splunk ES / notable field names we recognise when normalizing search rows. */
export const SPLUNK_IOC_FIELDS = [
  "indicator",
  "ioc",
  "src_ip",
  "dest_ip",
  "url",
  "domain",
  "file_hash",
  "sha256",
] as const;

const SPLUNK_TYPE_ALIASES: Record<string, IndicatorType> = {
  ip: "ip",
  ipv4: "ip",
  ipv6: "ip",
  domain: "domain",
  hostname: "domain",
  url: "url",
  sha256: "hash_sha256",
  file_hash: "hash_sha256",
  md5: "hash_md5",
  email: "email",
};

/** Map Splunk `action` / `disposition` / `status` strings to platform outcomes. */
export function mapSplunkDispositionOutcome(
  native: string | undefined
): DispositionOutcome | undefined {
  if (!native) return undefined;
  const key = native.toLowerCase().replace(/\s+/g, "_");
  if (["blocked", "block", "denied", "prevented"].includes(key)) return "blocked";
  if (["bypassed", "bypass", "allowed", "permitted"].includes(key)) return "bypassed";
  if (["no_encounter", "not_seen", "no_match", "none"].includes(key)) return "no_encounter";
  if (["pending", "in_progress", "open"].includes(key)) return "pending";
  if (["false_positive", "fp", "benign"].includes(key)) return "false_positive";
  return undefined;
}

export function mapSplunkIndicatorType(
  nativeType: string | undefined,
  value: string
): IndicatorType {
  if (nativeType) {
    const mapped = SPLUNK_TYPE_ALIASES[nativeType.toLowerCase()];
    if (mapped) return mapped;
  }
  return inferIndicatorTypeFromValue(value);
}

export function inferIndicatorTypeFromValue(value: string): IndicatorType {
  const v = value.trim();
  if (/^https?:\/\//i.test(v)) return "url";
  if (/^[a-f0-9]{64}$/i.test(v)) return "hash_sha256";
  if (/^[a-f0-9]{32}$/i.test(v)) return "hash_md5";
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return "email";
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(v)) return "ip";
  return "domain";
}

/** Read the first non-empty IOC field from a Splunk search result row. */
export function extractSplunkIoc(row: Record<string, string>): {
  value: string;
  nativeType?: string;
} | null {
  const explicitType = row.indicator_type ?? row.ioc_type;
  const explicitValue = row.indicator ?? row.ioc;
  if (explicitValue) {
    return { value: explicitValue.trim(), nativeType: explicitType };
  }
  for (const field of SPLUNK_IOC_FIELDS) {
    const val = row[field];
    if (val && val.trim()) {
      return {
        value: val.trim(),
        nativeType: field === "src_ip" || field === "dest_ip" ? "ip" : field,
      };
    }
  }
  return null;
}

export function parseSplunkCount(raw: string | undefined): number {
  if (!raw) return 0;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? n : 0;
}

const DEFAULT_BYPASS_MAP: Record<string, import("../types").BypassCause> = {
  timeout: "timing_gap",
  timed_out: "timing_gap",
  no_match: "coverage_gap",
  not_deployed: "deployment_failure",
  deployment_failure: "deployment_failure",
  policy_override: "policy_override",
  policy_exception: "policy_override",
  control_failure: "control_failure",
  misconfiguration: "control_failure",
};

/** Map vendor-native bypass / failure strings to platform bypass causes. */
export function mapNativeBypassCause(
  native: string | undefined,
  mapping?: Record<string, import("../types").BypassCause>
): import("../types").BypassCause | undefined {
  if (!native?.trim()) return undefined;
  const key = native.trim().toLowerCase().replace(/\s+/g, "_");
  return mapping?.[key] ?? DEFAULT_BYPASS_MAP[key];
}
