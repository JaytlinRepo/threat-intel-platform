// Canonical demo IOCs — shared by seed data and connector fixtures.
// Values are real, public indicators so live VirusTotal / AbuseIPDB / GreyNoise
// enrichment returns data (verified via scripts/probe-demo-iocs.ts).
//
// Store canonical form only (no [.] defanging) — defang for display via redactIocValue().

export const REF = {
  /** Tor exit — GreyNoise + AbuseIPDB + VirusTotal (APT29 C2 narrative). */
  apt29C2: "185.220.101.42",
  /** Microsoft identity endpoint — common NOBELIUM/OAuth phishing target; rich VT file. */
  nobeliumPhishDomain: "login.microsoftonline.com",
  /** Internet-wide scanner / benign noise — AbuseIPDB + VT (mass-scanner narrative). */
  censysScanner: "104.131.10.5",
  /** EICAR test file SHA-256 — safe AV test artifact; use for hash enrichment demos. */
  eicarSha256: "edb6991d68ba5c7ed43f198c3d2593c770f2634beeb8c83afe3138279e5e81f3",
  /** @deprecated alias — prefer eicarSha256 */
  icedIdLoaderSha256: "edb6991d68ba5c7ed43f198c3d2593c770f2634beeb8c83afe3138279e5e81f3",
  /** Smishing / abuse-reported IP — AbuseIPDB + VT. */
  fin7SmishGateway: "178.128.228.93",
  /** Provisional partner submission — reserved example domain (VT). */
  provisionalDomain: "example.com",
  /** Staging / scan target IP — AbuseIPDB + VT. */
  voltStaging: "45.155.205.18",
  /** Safe malware test URL — VirusTotal URL object. */
  pdfLureUrl: "https://secure.eicar.org/eicar.com.txt",
  pdfLureDomain: "secure.eicar.org",
  /** Known benign resolver — false-positive / bootstrap narrative. */
  falsePositiveDns: "8.8.8.8",
} as const;

/** Redact an IOC for activity-feed display (IPs, hashes). */
export function redactIocValue(type: string, value: string): string {
  if (type === "ip") {
    const parts = value.split(".");
    if (parts.length === 4) return `${parts[0]}.x.x.${parts[3]}`;
  }
  if (type === "hash_sha256" && value.length >= 16) {
    return `${value.slice(0, 8)}…${value.slice(-6)}`;
  }
  if (type === "domain") return value.replace(/\./g, "[.]");
  return value;
}
