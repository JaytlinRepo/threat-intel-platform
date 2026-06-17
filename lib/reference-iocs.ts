// Canonical demo IOCs — shared by seed data and connector fixtures so sync
// without API credentials ingests values that match the workbench narrative.

export const REF = {
  apt29C2: "185.220.101.42",
  nobeliumPhishDomain: "msft-onedrive-share.com",
  censysScanner: "104.131.10.5",
  icedIdLoaderSha256:
    "9c8af3cce5d3b6bd6f8f9b1c3e7a4d2f1a8b5c9e0d4f7a2b6c9e1d3f5a7b9c1e",
  fin7SmishGateway: "178.128.228.93",
  provisionalDomain: "update-tenant-prod.net",
  voltStaging: "45.155.205.18",
  pdfLureUrl: "https://cdn-deliv.xyz/pay/lure.pdf",
  pdfLureDomain: "cdn-deliv.xyz",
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
