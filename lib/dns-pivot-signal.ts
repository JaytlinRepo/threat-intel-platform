/**
 * Detect passive-DNS / hostname pivots that are analytically interesting even
 * when they contribute 0 to the score (neutral resolution context).
 *
 * Dynamic-DNS providers + high-entropy labels are the classic C2 / staging
 * pivot shape — worth surfacing as "investigate this hostname", never as a
 * malicious verdict by themselves.
 */

const DDNS_PROVIDER_SUFFIXES = [
  "ddnsgeek.com",
  "ddns.net",
  "ddns.org",
  "duckdns.org",
  "no-ip.com",
  "no-ip.org",
  "noip.com",
  "dyndns.org",
  "dyndns.com",
  "dynu.com",
  "dynu.net",
  "changeip.com",
  "hopto.org",
  "zapto.org",
  "sytes.net",
  "servehttp.com",
  "servebeer.com",
  "serveftp.com",
  "myftp.org",
  "redirectme.net",
  "bounceme.net",
  "freedns.afraid.org",
  "ns01.us",
  "ns02.us",
] as const;

function normalizeHostname(value: string): string {
  return value.trim().toLowerCase().replace(/\.$/, "");
}

/** True when the hostname sits on a known dynamic-DNS provider apex. */
export function isDynamicDnsHostname(hostname: string): boolean {
  const host = normalizeHostname(hostname);
  if (!host.includes(".")) return false;
  return DDNS_PROVIDER_SUFFIXES.some(
    (suffix) => host === suffix || host.endsWith(`.${suffix}`)
  );
}

/**
 * True when the leftmost label looks machine-generated (long, mixed alphabet
 * with few vowels) — the `nsrsetfde` shape on a DDNS apex.
 */
export function hasHighEntropyDnsLabel(hostname: string): boolean {
  const host = normalizeHostname(hostname);
  const label = host.split(".")[0] ?? "";
  if (label.length < 8 || !/^[a-z0-9-]+$/i.test(label)) return false;
  const letters = label.replace(/[^a-z]/gi, "");
  if (letters.length < 8) return false;
  const vowels = (letters.match(/[aeiou]/gi) ?? []).length;
  const vowelRatio = vowels / letters.length;
  const unique = new Set(letters.toLowerCase()).size;
  return vowelRatio <= 0.28 && unique >= Math.min(8, Math.floor(letters.length * 0.55));
}

/** Hostname (or claim text containing one) worth elevating as a pivot. */
export function isInterestingDnsPivot(hostnameOrClaim: string): boolean {
  const hostMatch = hostnameOrClaim.match(
    /\b((?:[a-z0-9-]+\.)+[a-z]{2,})\b/i
  );
  const host = hostMatch?.[1] ?? hostnameOrClaim;
  if (isDynamicDnsHostname(host)) return true;
  return hasHighEntropyDnsLabel(host) && host.includes(".");
}

/** Annotate a VT resolution claim so the pivot stays visible in decomposition. */
export function annotatePassiveDnsClaimSummary(summary: string): string {
  if (/\bdynamic DNS\b/i.test(summary)) return summary;
  if (!isInterestingDnsPivot(summary)) return summary;
  if (/↔/.test(summary)) {
    return summary.replace(/\s*$/, " (dynamic DNS — pivot)");
  }
  return `${summary} (dynamic DNS — pivot)`;
}
