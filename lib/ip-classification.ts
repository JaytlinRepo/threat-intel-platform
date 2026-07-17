/**
 * Pure IP classification — no Node/DNS imports, safe on client and server.
 *
 * Recognizes non-routable / reserved address space (RFC 1918 private, loopback,
 * link-local, CGNAT, IPv6 ULA/link-local). External threat-intel vendors cannot
 * observe these, so any external "signal" on them is misattribution, not
 * evidence — used by scoring to treat the absence of external data as COMPLETE
 * knowledge (high confidence in a low score) rather than a coverage gap.
 */

/** True for RFC 1918 private, loopback, link-local, CGNAT, and IPv6 ULA/link-local. */
export function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (normalized === "::1" || normalized === "0.0.0.0") return true;
  if (normalized.includes(":")) {
    // IPv6 unique-local (fc00::/7) / link-local (fe80::/10)
    if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true;
    if (normalized.startsWith("fe80")) return true;
    return false;
  }
  return (
    /^127\./.test(normalized) || // loopback
    /^10\./.test(normalized) || // RFC 1918
    /^192\.168\./.test(normalized) || // RFC 1918
    /^169\.254\./.test(normalized) || // link-local
    /^172\.(1[6-9]|2\d|3[01])\./.test(normalized) || // RFC 1918
    /^0\./.test(normalized) || // "this" network
    /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(normalized) // CGNAT 100.64/10
  );
}
