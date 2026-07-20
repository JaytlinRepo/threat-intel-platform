/**
 * Pure special-use / infrastructure classifier — no Node/DNS imports, safe on
 * client and server.
 *
 * DESIGN RULE (see also lib/ip-classification.ts):
 *   This module answers "WHAT IS THIS?" — it recognizes the full semantic set of
 *   special-use address space and well-known infrastructure, INCLUDING the RFC 5737
 *   documentation blocks and RFC 2544 benchmarking range. It is consumed by
 *   PRESENTATION (pills) and RECOMMENDATIONS (enforcement posture).
 *
 *   It is deliberately SEPARATE from the scoring predicate
 *   isExternallyUnobservableForScoring (ip-classification.ts), which answers "does
 *   external evidence apply?" and excludes documentation/benchmarking blocks because
 *   the calibration corpus uses those ranges as stand-ins for real routable IPs.
 *   Classification is safe everywhere; only the scoring predicate must lie-proof.
 *
 * Three roles, per the scoring-roles model (none is an allowlist / hard score=0):
 *   - "special_use"          Role 1 — non-routable / reserved; external evidence
 *                            is misattribution. Completeness & floors, not guilt.
 *   - "known_infrastructure" Role 2 — public resolvers, root servers, NTP pools,
 *                            captive-portal check hosts. Benign prior + ceiling
 *                            (like RIOT), lifted by tenant telemetry or hard curated
 *                            malware/C2. Default posture: monitor/allow.
 *   - "shared_hosting_apex"  Role 3 — CDN / update / CA roots. High benign prior for
 *                            reputation noise on the registered apex; a specific
 *                            malicious host/path underneath can still score high.
 *                            "Never block the apex" is a recommendation, not math.
 */

import { isPrivateOrReservedIp } from "./ip-classification";

export type SpecialUseRole =
  | "special_use"
  | "known_infrastructure"
  | "shared_hosting_apex";

export interface SpecialUseClassification {
  role: SpecialUseRole;
  /** Short pill text for presentation. */
  label: string;
  /** One-line rationale for tooltips / brief. */
  reason: string;
}

// ---------------------------------------------------------------------------
// Role 1 — special-use IPs (full semantic set, incl. documentation/benchmark)
// ---------------------------------------------------------------------------

/**
 * True for the FULL special-use IPv4/IPv6 set: everything isPrivateOrReservedIp
 * covers PLUS RFC 5737 documentation (192.0.2/24, 198.51.100/24, 203.0.113/24),
 * RFC 2544 benchmarking (198.18/15), multicast (224/4), reserved (240/4), limited
 * broadcast, and IPv6 documentation (2001:db8::/32) / multicast (ff00::/8).
 *
 * NOTE: this is the CLASSIFIER predicate. Do NOT use it for scoring completeness /
 * floor-skip — use isExternallyUnobservableForScoring, which excludes the
 * documentation/benchmarking blocks the corpus reuses as real-IP stand-ins.
 */
export function specialUseIp(ip: string): boolean {
  if (isPrivateOrReservedIp(ip)) return true;
  const n = ip.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (n.includes(":")) {
    if (n.startsWith("ff")) return true; // IPv6 multicast ff00::/8
    if (/^fe[89ab]/.test(n)) return true; // link-local fe80::/10
    if (n.startsWith("2001:db8")) return true; // IPv6 documentation
    return false;
  }
  return (
    /^192\.0\.2\./.test(n) || // TEST-NET-1 (docs)
    /^198\.51\.100\./.test(n) || // TEST-NET-2 (docs)
    /^203\.0\.113\./.test(n) || // TEST-NET-3 (docs)
    /^198\.1[89]\./.test(n) || // benchmarking 198.18/15
    /^(22[4-9]|23\d)\./.test(n) || // multicast 224/4
    /^(24\d|25[0-5])\./.test(n) || // reserved 240/4 (incl. 255/8)
    n === "255.255.255.255" // limited broadcast
  );
}

// ---------------------------------------------------------------------------
// Role 1 — special-use / reserved hostnames (RFC 2606 & 6761)
// ---------------------------------------------------------------------------

/**
 * True for reserved / documentation / infrastructure-only TLDs and special names:
 * .test .example .invalid .localhost .local (mDNS) .arpa (reverse-DNS/infra), and
 * the reserved example.{com,net,org} second-level domains.
 */
export function specialUseName(host: string): boolean {
  const h = host.trim().toLowerCase().replace(/\.$/, "");
  if (!h) return false;
  if (h === "localhost") return true;
  if (/\.(test|example|invalid|localhost|local|arpa)$/.test(h)) return true;
  return /(^|\.)example\.(com|net|org)$/.test(h);
}

// ---------------------------------------------------------------------------
// Role 2 — known critical infrastructure (public resolvers, root/NTP, portals)
// ---------------------------------------------------------------------------

/** Well-known public DNS resolver IPs (anycast). */
const PUBLIC_RESOLVER_IPS = new Set([
  "1.1.1.1",
  "1.0.0.1",
  "8.8.8.8",
  "8.8.4.4",
  "9.9.9.9",
  "149.112.112.112",
  "208.67.222.222",
  "208.67.220.220",
  "94.140.14.14",
  "94.140.15.15",
]);

/** Exact public-resolver hostnames. */
const RESOLVER_HOSTS = new Set([
  "dns.google",
  "one.one.one.one",
  "quad9.net",
  "dns.quad9.net",
  "dns9.quad9.net",
  "dns.opendns.com",
]);

/** Exact NTP time-service hostnames (in addition to the *.pool.ntp.org suffix). */
const NTP_HOSTS = new Set([
  "pool.ntp.org",
  "time.windows.com",
  "time.apple.com",
  "time.google.com",
  "time.cloudflare.com",
  "time.nist.gov",
  "time.euro.apple.com",
]);

/** Exact captive-portal / connectivity-check endpoints. */
const CAPTIVE_PORTAL_HOSTS = new Set([
  "connectivitycheck.gstatic.com",
  "connectivitycheck.android.com",
  "captive.apple.com",
  "www.msftconnecttest.com",
  "msftconnecttest.com",
  "www.msftncsi.com",
  "detectportal.firefox.com",
  "connectivity-check.ubuntu.com",
  "nmcheck.gnome.org",
]);

/** Host suffixes for root DNS servers and NTP pools. */
const KNOWN_INFRA_SUFFIXES = [
  ".root-servers.net", // a.root-servers.net … m.root-servers.net
  ".pool.ntp.org", // 0.pool.ntp.org, <cc>.pool.ntp.org
];

/**
 * Recognizes an IP or hostname as known critical infrastructure (Role 2).
 * Returns a label when matched, else null.
 */
export function knownInfrastructure(
  type: string,
  value: string
): { label: string; kind: "resolver" | "root_dns" | "ntp" | "captive_portal" } | null {
  if (type === "ip") {
    if (PUBLIC_RESOLVER_IPS.has(value.trim())) {
      return { label: "Public DNS resolver", kind: "resolver" };
    }
    return null;
  }
  if (type !== "domain" && type !== "url") return null;
  const host = hostOf(type, value);
  if (!host) return null;
  if (RESOLVER_HOSTS.has(host)) {
    return { label: "Public DNS resolver", kind: "resolver" };
  }
  if (CAPTIVE_PORTAL_HOSTS.has(host)) {
    return { label: "Captive-portal check host", kind: "captive_portal" };
  }
  if (host.endsWith(".root-servers.net")) {
    return { label: "DNS root server", kind: "root_dns" };
  }
  if (NTP_HOSTS.has(host) || host.endsWith(".pool.ntp.org")) {
    return { label: "NTP time host", kind: "ntp" };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Role 3 — shared hosting apex (CDN / update / CA roots)
// ---------------------------------------------------------------------------

/** Registrable-suffix families whose subdomains are SHARED tenant hosting — a
 *  malicious tenant doesn't taint the apex or sibling tenants. */
const SHARED_HOSTING_SUFFIXES = [
  "cloudfront.net",
  "amazonaws.com",
  "s3.amazonaws.com",
  "azureedge.net",
  "blob.core.windows.net",
  "web.core.windows.net",
  "akamaized.net",
  "akamai.net",
  "akamaihd.net",
  "fastly.net",
  "fastlylb.net",
  "cloudflare.net",
  "cdn.cloudflare.net",
  "googleusercontent.com",
  "appspot.com",
  "herokuapp.com",
  "github.io",
  "githubusercontent.com",
  "pages.dev",
  "workers.dev",
  "netlify.app",
  "vercel.app",
  "web.app",
  "firebaseapp.com",
];

/** Registered apexes that are software-update / CA / trust roots — reputation
 *  noise on the apex is almost always shared-infra misattribution. */
const UPDATE_CA_ROOTS = new Set([
  "microsoft.com",
  "windowsupdate.com",
  "windows.com",
  "apple.com",
  "mzstatic.com",
  "mozilla.org",
  "mozilla.net",
  "ubuntu.com",
  "debian.org",
  "digicert.com",
  "letsencrypt.org",
  "sectigo.com",
  "globalsign.com",
  "verisign.com",
  "google.com",
  "gstatic.com",
  "googleapis.com",
]);

/**
 * Recognizes a domain/URL as shared infrastructure (Role 3): either a subdomain on
 * a shared-hosting/CDN suffix, or the registered apex of an update/CA/trust root.
 * `apexOnly` is true when the value IS the registered apex (or a bare product host)
 * — the "never block the apex" case; false for a specific host/path underneath a
 * CDN, which can still score high on its own evidence.
 */
export function sharedHostingApex(
  type: string,
  value: string
): { label: string; kind: "cdn_shared" | "update_ca_root"; apexOnly: boolean } | null {
  if (type !== "domain" && type !== "url") return null;
  const host = hostOf(type, value);
  if (!host) return null;

  for (const suffix of SHARED_HOSTING_SUFFIXES) {
    if (host === suffix) {
      return { label: "Shared hosting root", kind: "cdn_shared", apexOnly: true };
    }
    if (host.endsWith(`.${suffix}`)) {
      return { label: "Shared CDN host", kind: "cdn_shared", apexOnly: false };
    }
  }

  const apex = registeredApex(host);
  if (UPDATE_CA_ROOTS.has(apex)) {
    return { label: "Update / CA root", kind: "update_ca_root", apexOnly: host === apex };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Top-level classifier
// ---------------------------------------------------------------------------

/**
 * Single entry point — returns the highest-priority special-use role for an
 * indicator, or null. Priority: special-use (evidence doesn't apply) > known
 * infrastructure (chatter is noise) > shared hosting (don't break enforcement).
 */
export function classifySpecialUse(
  type: string,
  value: string
): SpecialUseClassification | null {
  if (type === "ip") {
    if (specialUseIp(value)) {
      return {
        role: "special_use",
        label: "Private / reserved",
        reason:
          "Non-routable or reserved address space — external vendors can't observe it, so external signals are misattribution.",
      };
    }
    const infra = knownInfrastructure(type, value);
    if (infra) {
      return {
        role: "known_infrastructure",
        label: infra.label,
        reason:
          "Known shared infrastructure — external chatter is usually noise unless your own telemetry or a hard curated attribution says otherwise.",
      };
    }
    return null;
  }

  if (type === "domain" || type === "url") {
    const host = hostOf(type, value);
    if (host && specialUseName(host)) {
      return {
        role: "special_use",
        label: "Reserved / test name",
        reason:
          "Reserved, documentation, or infrastructure-only name (RFC 2606/6761) — it can't be real routable infrastructure.",
      };
    }
    const infra = knownInfrastructure(type, value);
    if (infra) {
      return {
        role: "known_infrastructure",
        label: infra.label,
        reason:
          "Known shared infrastructure — external chatter is usually noise unless your own telemetry or a hard curated attribution says otherwise.",
      };
    }
    const shared = sharedHostingApex(type, value);
    if (shared) {
      return {
        role: "shared_hosting_apex",
        label: shared.label,
        reason: shared.apexOnly
          ? "Shared-infrastructure root — reputation noise here is misattribution; never block the apex in enforcement."
          : "A specific host on shared infrastructure — score this host on its own evidence, but don't block the shared root.",
      };
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function hostOf(type: string, value: string): string | null {
  const raw = value.trim().toLowerCase();
  if (type === "domain") return raw.replace(/\.$/, "") || null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `http://${raw}`);
    return url.hostname.replace(/\.$/, "") || null;
  } catch {
    return null;
  }
}

/** Two common multi-label public suffixes so `foo.co.uk` → `foo.co.uk`, not `co.uk`. */
const MULTI_LABEL_SUFFIXES = new Set([
  "co.uk",
  "org.uk",
  "gov.uk",
  "ac.uk",
  "com.au",
  "co.jp",
  "co.nz",
  "com.br",
]);

function registeredApex(host: string): string {
  const parts = host.split(".").filter(Boolean);
  if (parts.length <= 2) return host;
  const lastTwo = parts.slice(-2).join(".");
  if (MULTI_LABEL_SUFFIXES.has(lastTwo) && parts.length >= 3) {
    return parts.slice(-3).join(".");
  }
  return lastTwo;
}
