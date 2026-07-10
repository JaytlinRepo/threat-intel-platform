// Vendor taxonomy glossary — AbuseIPDB categories/usage types + common OTX pulse labels.
// Sources: https://docs.abuseipdb.com/#categories and AbuseIPDB usageType enum.
// No external reference links — only MITRE glossary cards surface attack.mitre.org URLs.

import { normalizeIndicatorTag } from "@/lib/indicator-curation";
import { ABUSEIPDB_CATEGORIES } from "@/lib/connectors/abuseipdb-categories";
import type { TagLibraryEntry } from "@/lib/tag-library";

const ABUSEIPDB_CATEGORY_DESCRIPTIONS: Record<number, string> = {
  1: "AbuseIPDB category: DNS compromise — unauthorized changes to DNS records or zone control.",
  2: "AbuseIPDB category: DNS poisoning — attempts to inject false DNS answers or corrupt resolver caches.",
  3: "AbuseIPDB category: fraud orders — fraudulent e-commerce or payment orders attributed to this IP.",
  4: "AbuseIPDB category: DDoS attack — IP reported as participating in distributed denial-of-service traffic.",
  5: "AbuseIPDB category: FTP brute-force — repeated failed FTP authentication attempts.",
  6: "AbuseIPDB category: ping of death — malformed or oversized ICMP/ping traffic intended to crash a host.",
  7: "AbuseIPDB category: phishing — IP linked to phishing pages, mailers, or credential-harvest infrastructure.",
  8: "AbuseIPDB category: fraud VoIP — abusive or fraudulent VoIP / telephony activity.",
  9: "AbuseIPDB category: open proxy — open or misconfigured proxy usable by third parties.",
  10: "AbuseIPDB category: web spam — spam comments, form abuse, or similar web spam behavior.",
  11: "AbuseIPDB category: email spam — IP reported for sending unsolicited bulk email.",
  12: "AbuseIPDB category: blog spam — spam posted to blogs, forums, or CMS comment systems.",
  13: "AbuseIPDB category: VPN IP — address associated with a VPN exit (context tag, not automatically malicious).",
  14: "AbuseIPDB category: port scan — host observed probing many ports or services for exposure.",
  15: "AbuseIPDB category: hacking — general unauthorized access attempts or exploit activity against systems.",
  16: "AbuseIPDB category: SQL injection — attempts to inject SQL into web applications or APIs.",
  17: "AbuseIPDB category: spoofing — IP spoofing or identity/header spoofing activity.",
  18: "AbuseIPDB category: brute-force — repeated authentication guessing (SSH, web login, RDP, etc.).",
  19: "AbuseIPDB category: bad web bot — aggressive or abusive web crawler / bot behavior.",
  20: "AbuseIPDB category: exploited host — machine believed compromised and used to attack others.",
  21: "AbuseIPDB category: web app attack — attacks against web applications (XSS, RCE probes, path abuse, etc.).",
  22: "AbuseIPDB category: SSH — abusive SSH activity such as brute-force or unauthorized login attempts.",
  23: "AbuseIPDB category: IoT targeted — scanning or exploitation aimed at Internet-of-Things devices.",
};

const ABUSEIPDB_USAGE_TYPES: Array<{ label: string; description: string }> = [
  {
    label: "Commercial",
    description:
      "AbuseIPDB usage type: IP allocated to a commercial / business network rather than a residential ISP.",
  },
  {
    label: "Organization",
    description: "AbuseIPDB usage type: IP assigned to a general organization (not specifically commercial).",
  },
  {
    label: "Government",
    description: "AbuseIPDB usage type: IP associated with a government network.",
  },
  {
    label: "Military",
    description: "AbuseIPDB usage type: IP associated with a military network.",
  },
  {
    label: "University/College/School",
    description: "AbuseIPDB usage type: IP on an education network (university, college, or school).",
  },
  {
    label: "Library",
    description: "AbuseIPDB usage type: IP associated with a library network.",
  },
  {
    label: "Content Delivery Network",
    description:
      "AbuseIPDB usage type: CDN edge address. Often shared infrastructure — treat content, not the CDN IP alone, as the signal.",
  },
  {
    label: "Fixed Line ISP",
    description:
      "AbuseIPDB usage type: fixed-line / residential-style ISP allocation (broadband, fiber, cable).",
  },
  {
    label: "Mobile ISP",
    description: "AbuseIPDB usage type: mobile / cellular carrier address space.",
  },
  {
    label: "Data Center/Web Hosting/Transit",
    description:
      "AbuseIPDB usage type: data-center, hosting, or transit provider space — common for servers, scanners, and cloud workloads.",
  },
  {
    label: "Search Engine Spider",
    description: "AbuseIPDB usage type: search-engine crawler infrastructure.",
  },
  {
    label: "Reserved",
    description: "AbuseIPDB usage type: reserved or special-use address classification.",
  },
];

const OTX_PULSE_TAGS: TagLibraryEntry[] = [
  {
    tag: "blocklist",
    label: "Blocklist",
    origin: "otx",
    category: "community",
    description:
      "AlienVault OTX / community pulse label: indicator appears on one or more shared blocklists. Corroborate before blocking — list quality varies.",
  },
  {
    tag: "malicious-ip",
    label: "Malicious-IP",
    origin: "otx",
    category: "community",
    description:
      "OTX community label marking the IP as malicious in one or more pulses. Treat as a lead; check report volume and freshness.",
  },
  {
    tag: "threat-intel",
    label: "Threat-Intel",
    origin: "otx",
    category: "community",
    description:
      "OTX pulse tag indicating the indicator was shared as threat-intelligence content (feed or research pulse).",
  },
  {
    tag: "digital-ocean",
    label: "Digital Ocean",
    origin: "otx",
    category: "infrastructure",
    description:
      "Community / pulse label associating the host with DigitalOcean address space or DigitalOcean-hosted infrastructure.",
  },
  {
    tag: "portscan",
    origin: "otx",
    category: "activity",
    description:
      "OTX community shorthand for port-scanning activity — probing services for open or vulnerable ports.",
  },
  {
    tag: "scanners",
    origin: "otx",
    category: "activity",
    description:
      "OTX community label for scanning hosts. May be research, opportunistic recon, or malicious discovery.",
  },
  {
    tag: "honeypot",
    origin: "otx",
    category: "activity",
    description:
      "Seen interacting with a honeypot or decoy service — strong signal the host is actively probing or attacking.",
  },
];

function abuseipdbCategoryEntries(): TagLibraryEntry[] {
  return Object.entries(ABUSEIPDB_CATEGORIES).map(([idRaw, label]) => {
    const id = Number(idRaw);
    const tag = normalizeIndicatorTag(label);
    return {
      tag,
      label,
      origin: "abuseipdb" as const,
      category: "abuse-category",
      description:
        ABUSEIPDB_CATEGORY_DESCRIPTIONS[id] ??
        `AbuseIPDB report category: ${label}.`,
    };
  });
}

function abuseipdbUsageEntries(): TagLibraryEntry[] {
  return ABUSEIPDB_USAGE_TYPES.map((row) => ({
    tag: normalizeIndicatorTag(row.label),
    label: row.label,
    origin: "abuseipdb" as const,
    category: "usage-type",
    description: row.description,
  }));
}

/** Vendor-sourced glossary rows for enrichment tags (AbuseIPDB + common OTX). */
export const VENDOR_TAG_LIBRARY: TagLibraryEntry[] = [
  ...abuseipdbCategoryEntries(),
  ...abuseipdbUsageEntries(),
  ...OTX_PULSE_TAGS,
];
