import type { NormalizedClaim } from "./connectors/types";
import type { Indicator, IndicatorType } from "./types";
import { refreshVtReputationSignal } from "./vt-reputation";

/**
 * Canonical indicator value for dedup, cache keys, and external API requests.
 * Apply at every boundary before vendor enrichment, push adapters, and SIEM queries.
 */
export function refangIndicatorValue(value: string): string {
  let v = value.trim();
  v = v.replace(/\(\.\)/g, ".");
  v = v.replace(/\[\.\]/g, ".");
  v = v.replace(/\[dot\]/gi, ".");
  v = v.replace(/\[@\]/g, "@");
  v = v.replace(/\[at\]/gi, "@");
  v = v.replace(/\(at\)/gi, "@");
  v = v.replace(/^hxxps\[:\]\/\//i, "https://");
  v = v.replace(/^hxxp\[:\]\/\//i, "http://");
  v = v.replace(/^hxxps:\/\//i, "https://");
  v = v.replace(/^hxxp:\/\//i, "http://");
  return v;
}

export function normalizeIndicatorValue(type: IndicatorType, value: string): string {
  const trimmed = refangIndicatorValue(value);
  if (!trimmed) return trimmed;

  switch (type) {
    case "domain":
      return normalizeDomain(trimmed);
    case "url":
      return normalizeUrl(trimmed);
    case "hash_sha256":
    case "hash_md5":
      return normalizeHash(trimmed);
    case "email":
      return normalizeEmail(trimmed);
    case "ip":
      return normalizeIp(trimmed);
    default:
      return trimmed;
  }
}

/** Stable key for dedup — type + canonical value. */
export function indicatorLookupKey(type: IndicatorType, value: string): string {
  return `${type}:${normalizeIndicatorValue(type, value)}`;
}

export function indicatorValuesMatch(
  leftType: IndicatorType,
  leftValue: string,
  rightType: IndicatorType,
  rightValue: string
): boolean {
  if (leftType !== rightType) return false;
  return (
    normalizeIndicatorValue(leftType, leftValue) === normalizeIndicatorValue(rightType, rightValue)
  );
}

function normalizeDomain(value: string): string {
  return value.toLowerCase().replace(/\.+$/, "");
}

function normalizeEmail(value: string): string {
  return value.toLowerCase();
}

function normalizeHash(value: string): string {
  return value.replace(/\s+/g, "").toLowerCase();
}

function normalizeIp(value: string): string {
  return value.replace(/\s+/g, "");
}

function normalizeUrl(value: string): string {
  try {
    const parsed = new URL(value);
    parsed.hostname = parsed.hostname.toLowerCase();
    return parsed.toString();
  } catch {
    return value.toLowerCase();
  }
}

/** Canonical indicator row — normalize value before store, read, or downstream handoff. */
export function canonicalizeIndicator(indicator: Indicator): Indicator {
  return {
    ...indicator,
    value: normalizeIndicatorValue(indicator.type, indicator.value),
  };
}

/** Canonical vendor claim — value and linked IOC hints use platform casing rules. */
export function canonicalizeNormalizedClaim(claim: NormalizedClaim): NormalizedClaim {
  const indicatorValue = normalizeIndicatorValue(claim.indicatorType, claim.indicatorValue);
  const hints = claim.hints;
  const withValue =
    !hints?.associatedIndicators?.length
      ? { ...claim, indicatorValue }
      : {
          ...claim,
          indicatorValue,
          hints: {
            ...hints,
            associatedIndicators: hints.associatedIndicators.map((linked) => ({
              ...linked,
              value: normalizeIndicatorValue(linked.type, linked.value),
            })),
          },
        };

  return refreshVtReputationSignal(withValue);
}

/** Stable key for workspace observation dedup (per integration + indicator). */
export function workspaceObservationLookupKey(
  workspaceId: string,
  integrationId: string | undefined,
  indicatorType: IndicatorType,
  indicatorValue: string
): string {
  return `${workspaceId}:${integrationId ?? "legacy"}:${indicatorType}:${normalizeIndicatorValue(indicatorType, indicatorValue)}`;
}

/** Canonical workspace observation row before ingest or scoring. */
export function canonicalizeWorkspaceObservation<
  T extends { indicatorType: IndicatorType; indicatorValue: string },
>(obs: T): T {
  return {
    ...obs,
    indicatorValue: normalizeIndicatorValue(obs.indicatorType, obs.indicatorValue),
  };
}
