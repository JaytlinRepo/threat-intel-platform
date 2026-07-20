/**
 * Pure IP classification — no Node/DNS imports, safe on client and server.
 *
 * Recognizes non-routable / reserved address space (RFC 1918 private, loopback,
 * link-local, CGNAT, IPv6 ULA/link-local). External threat-intel vendors cannot
 * observe these, so any external "signal" on them is misattribution, not
 * evidence — used by scoring to treat the absence of external data as COMPLETE
 * knowledge (high confidence in a low score) rather than a coverage gap.
 */

/** Normalize an IP literal for classification (trim, lower, strip IPv6 brackets). */
export function normalizeIpLiteral(ip: string): string {
  return ip.trim().toLowerCase().replace(/^\[|\]$/g, "");
}

/** True for RFC 1918 private, loopback, link-local, CGNAT, and IPv6 ULA/link-local. */
export function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = normalizeIpLiteral(ip);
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

/**
 * Scoring-side predicate — "does external threat-intel evidence apply to this IP?"
 *
 * DESIGN RULE (do not merge with the semantic classifier):
 *   - The CLASSIFIER (lib/special-use-classification.ts) answers "what is this?" —
 *     it recognizes the FULL special-use set, including RFC 5737 documentation
 *     blocks (192.0.2/24, 198.51.100/24, 203.0.113/24) and RFC 2544 benchmarking
 *     (198.18/15). Presentation and recommendations read the classifier.
 *   - THIS predicate answers "is the IP externally unobservable, so absence of
 *     vendor signal is COMPLETE knowledge rather than a coverage gap?" It drives
 *     completeness=1 and skips authoritative floors in scoring.
 *
 * The two are deliberately NOT the same set. Documentation and benchmarking blocks
 * are excluded here even though they are semantically special-use, because the
 * calibration corpus (lib/calibration/research-anchors.ts, synthetic-corpus.ts) and
 * dozens of fixtures use those exact ranges as stand-ins for REAL routable IPs
 * (weak-malicious, mass-scanner, threat anchors). Routing them through completeness
 * / floor-skip would make the corpus's malicious anchors read as "external evidence
 * doesn't apply" — the opposite of their labels. They join this predicate only once
 * a thin calibration-only migration moves those anchors off documentation ranges.
 *
 * Starts as isPrivateOrReservedIp plus the corpus-safe non-routable ranges that no
 * corpus anchor or fixture uses: multicast (224/4), limited broadcast, IPv4 reserved
 * (240/4), IPv6 multicast (ff00::/8), and the fuller link-local block (fe80::/10).
 */
export function isExternallyUnobservableForScoring(ip: string): boolean {
  if (isPrivateOrReservedIp(ip)) return true;
  const normalized = normalizeIpLiteral(ip);
  if (normalized.includes(":")) {
    // IPv6 multicast ff00::/8 and the full link-local block fe80::/10 (fe80–febf).
    if (normalized.startsWith("ff")) return true;
    if (/^fe[89ab]/.test(normalized)) return true;
    return false;
  }
  return (
    /^(22[4-9]|23\d)\./.test(normalized) || // multicast 224.0.0.0/4
    /^(24\d|25[0-5])\./.test(normalized) || // reserved 240.0.0.0/4 (incl. 255/8)
    normalized === "255.255.255.255" // limited broadcast
  );
}
