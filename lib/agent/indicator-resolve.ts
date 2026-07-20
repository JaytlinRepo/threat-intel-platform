import {
  indicatorLookupKey,
  normalizeIndicatorValue,
  refangIndicatorValue,
} from "@/lib/indicator-normalize";
import { isHashIndicatorType } from "@/lib/scoring-hash";
import type { Indicator } from "@/lib/types";

const INDICATOR_ID_RE = /\bind_[a-z0-9_]+\b/i;
const IP_RE = /\b(?:\d{1,3}\.){3}\d{1,3}\b/;
const HASH_RE = /\b[a-fA-F0-9]{32,64}\b/;
const DOMAIN_RE = /\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}\b/i;

export { INDICATOR_ID_RE, IP_RE, HASH_RE, DOMAIN_RE };

export function resolveIndicatorFromText(
  text: string,
  indicators: Array<Pick<Indicator, "id" | "type" | "value">>
): Pick<Indicator, "id" | "type" | "value"> | null {
  const idMatch = text.match(INDICATOR_ID_RE);
  if (idMatch) {
    const id = idMatch[0];
    const byId = indicators.find((i) => i.id.toLowerCase() === id.toLowerCase());
    if (byId) return byId;
  }

  const refanged = refangIndicatorValue(text);

  const ipMatch = refanged.match(IP_RE);
  if (ipMatch) {
    const ip = normalizeIndicatorValue("ip", ipMatch[0]);
    const found = indicators.find(
      (i) => i.type === "ip" && indicatorLookupKey(i.type, i.value) === indicatorLookupKey("ip", ip)
    );
    if (found) return found;
  }

  const hashMatch = refanged.match(HASH_RE);
  if (hashMatch) {
    const hash = hashMatch[0].toLowerCase();
    const found = indicators.find(
      (i) =>
        isHashIndicatorType(i.type) &&
        normalizeIndicatorValue(i.type, i.value).toLowerCase() === hash
    );
    if (found) return found;
    const anyHash = indicators.find((i) =>
      normalizeIndicatorValue(i.type, i.value).toLowerCase().includes(hash)
    );
    if (anyHash) return anyHash;
  }

  const domainMatch = refanged.match(DOMAIN_RE);
  if (domainMatch) {
    const domain = normalizeIndicatorValue("domain", domainMatch[0]);
    const found = indicators.find(
      (i) =>
        i.type === "domain" &&
        indicatorLookupKey(i.type, i.value) === indicatorLookupKey("domain", domain)
    );
    if (found) return found;
  }

  for (const indicator of indicators) {
    const normalized = normalizeIndicatorValue(indicator.type, indicator.value);
    if (normalized.length < 4) continue;
    if (refanged.toLowerCase().includes(normalized.toLowerCase())) {
      return indicator;
    }
  }

  return null;
}

/** Raw IOC string in text (IP / hash / domain) — does not require a tenant record. */
export function extractRawIocCandidate(text: string): string | null {
  const refanged = refangIndicatorValue(text);
  const ipMatch = refanged.match(IP_RE);
  if (ipMatch) return ipMatch[0];
  const hashMatch = refanged.match(HASH_RE);
  if (hashMatch) return hashMatch[0];
  const domainMatch = refanged.match(DOMAIN_RE);
  if (domainMatch) return domainMatch[0];
  return null;
}
