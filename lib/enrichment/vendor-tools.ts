// Vendor enrichment as situational tools — MCP-style metadata + planning.
// Tools are invoked on demand by plan mode, not always fan-out all adapters.

import { applicableEnrichmentKinds } from "./applicable-kinds";
import type { IndicatorType, IntegrationKind, ClaimType } from "../types";

export type EnrichmentToolPlanMode = "standard" | "comprehensive" | "targeted";

export type EnrichmentToolRole =
  | "reputation"
  | "community_intel"
  | "infrastructure"
  | "malware_intel"
  | "premium_intel";

export interface VendorEnrichmentToolDef {
  kind: IntegrationKind;
  toolName: string;
  description: string;
  indicatorTypes: readonly IndicatorType[];
  roles: readonly EnrichmentToolRole[];
  provides: readonly ClaimType[];
  /** Omitted from standard plans — opt-in via comprehensive or explicit target. */
  comprehensiveOnly?: boolean;
}

export const VENDOR_ENRICHMENT_TOOLS: readonly VendorEnrichmentToolDef[] = [
  {
    kind: "virustotal",
    toolName: "virustotal_lookup",
    description:
      "Multi-engine AV reputation, passive DNS, and network metadata for IPs, domains, URLs, and file hashes.",
    indicatorTypes: ["ip", "domain", "url", "hash_sha256", "hash_md5"],
    roles: ["reputation", "community_intel"],
    provides: ["reputation_assertion", "passive_dns", "network_telemetry", "resolution"],
  },
  {
    kind: "abuseipdb",
    toolName: "abuseipdb_check",
    description:
      "Community abuse confidence score and categorized reports for IPv4/IPv6 addresses.",
    indicatorTypes: ["ip"],
    roles: ["reputation"],
    provides: ["reputation_assertion", "network_telemetry", "human_analyst_assertion"],
  },
  {
    kind: "greynoise",
    toolName: "greynoise_classify",
    description:
      "Internet noise vs targeted activity classification and RIOT benign context for IPs.",
    indicatorTypes: ["ip"],
    roles: ["reputation", "community_intel"],
    provides: ["reputation_assertion", "greynoise_classification"],
  },
  {
    kind: "alienvault_otx",
    toolName: "otx_pulse_lookup",
    description:
      "Community pulse membership, malware families, and ATT&CK tags from AlienVault OTX.",
    indicatorTypes: ["ip", "domain", "url", "hash_sha256", "hash_md5"],
    roles: ["community_intel", "malware_intel"],
    provides: ["reputation_assertion", "malware_association", "campaign_association"],
  },
  {
    kind: "abuse_ch",
    toolName: "abusech_lookup",
    description:
      "ThreatFox IOC search (IP/domain), MalwareBazaar (hash), and URLhaus (URL) from abuse.ch.",
    indicatorTypes: ["ip", "domain", "url", "hash_sha256", "hash_md5"],
    roles: ["malware_intel", "community_intel"],
    provides: ["malware_association", "reputation_assertion", "sandbox_detonation"],
  },
  {
    kind: "shodan",
    toolName: "shodan_host_profile",
    description:
      "Internet exposure — open ports, banners, and CVE observations on IP hosts. Infrastructure context only.",
    indicatorTypes: ["ip"],
    roles: ["infrastructure"],
    provides: ["network_telemetry"],
    comprehensiveOnly: true,
  },
  {
    kind: "mandiant",
    toolName: "mandiant_lookup",
    description: "Commercial Mandiant Advantage threat intelligence for the indicator.",
    indicatorTypes: ["ip", "domain", "url", "hash_sha256", "hash_md5"],
    roles: ["premium_intel"],
    provides: ["reputation_assertion", "malware_association", "campaign_association"],
    comprehensiveOnly: true,
  },
  {
    kind: "recorded_future",
    toolName: "recorded_future_lookup",
    description: "Commercial Recorded Future risk intelligence for the indicator.",
    indicatorTypes: ["ip", "domain", "url", "hash_sha256", "hash_md5"],
    roles: ["premium_intel"],
    provides: ["reputation_assertion"],
    comprehensiveOnly: true,
  },
  {
    kind: "misp",
    toolName: "misp_attribute_lookup",
    description: "Tenant MISP instance attribute search for shared community indicators.",
    indicatorTypes: ["ip", "domain", "url", "hash_sha256", "hash_md5", "email"],
    roles: ["premium_intel", "community_intel"],
    provides: ["reputation_assertion", "malware_association"],
    comprehensiveOnly: true,
  },
  {
    kind: "rdap",
    toolName: "rdap_domain_age",
    description:
      "Keyless domain registration lookup (RDAP) — surfaces domain age, a high-signal phishing tell (newly-registered domains).",
    indicatorTypes: ["domain"],
    roles: ["infrastructure"],
    provides: ["whois_record"],
  },
  {
    kind: "crt_sh",
    toolName: "crtsh_certificate_transparency",
    description:
      "Keyless Certificate Transparency lookup (crt.sh) — CT footprint and sibling hostnames sharing the domain's certificates.",
    indicatorTypes: ["domain"],
    roles: ["infrastructure"],
    provides: ["tls_observation"],
  },
  {
    kind: "openphish",
    toolName: "openphish_phishing_feed",
    description:
      "Keyless phishing verdict (OpenPhish) — checks a domain/URL against OpenPhish's feed of active phishing sites. A hit is a determination, not an association.",
    indicatorTypes: ["domain", "url"],
    roles: ["reputation"],
    provides: ["reputation_assertion", "corpus_membership", "corpus_absence"],
  },
  {
    kind: "tor_exit",
    toolName: "tor_exit_list",
    description:
      "Tor Project bulk exit-node membership — resolved from a local Class A corpus when fresh; live list refresh only as fallback.",
    indicatorTypes: ["ip"],
    roles: ["infrastructure"],
    provides: ["corpus_membership", "corpus_absence"],
  },
  {
    kind: "google_safe_browsing",
    toolName: "google_safe_browsing_lookup",
    description:
      "Google Safe Browsing verdict — the list browsers block on. Flags a domain/URL as malware, phishing (social engineering), or unwanted software. A match is an authoritative determination.",
    indicatorTypes: ["domain", "url"],
    roles: ["reputation"],
    provides: ["reputation_assertion"],
  },
  {
    kind: "circl_hashlookup",
    toolName: "circl_hashlookup",
    description:
      "Keyless known-good file-hash reference (CIRCL hashlookup) — checks a SHA256/MD5 against NIST NSRL and distro hash sets. A hit is a known-good software reference (argues against malicious), not a benign verdict on its own; never a code-signing assertion.",
    indicatorTypes: ["hash_sha256", "hash_md5"],
    roles: ["reputation"],
    provides: ["reputation_assertion"],
  },
  {
    kind: "hatching_triage",
    toolName: "hatching_triage_detonation",
    description:
      "Automated malware-sandbox detonation report (Hatching Triage / tria.ge) for a file hash — first-party behavioral verdict from what the sample DID when executed (signatures, extracted C2 config, ATT&CK), not borrowed AV consensus. A hit carries detonation behaviors; a miss is silence.",
    indicatorTypes: ["hash_sha256", "hash_md5"],
    roles: ["malware_intel"],
    provides: ["sandbox_detonation"],
  },
] as const;

const TOOL_BY_KIND = new Map(VENDOR_ENRICHMENT_TOOLS.map((tool) => [tool.kind, tool]));

export function vendorEnrichmentToolForKind(
  kind: IntegrationKind
): VendorEnrichmentToolDef | undefined {
  return TOOL_BY_KIND.get(kind);
}

export function vendorEnrichmentToolsForType(
  indicatorType: IndicatorType
): VendorEnrichmentToolDef[] {
  return VENDOR_ENRICHMENT_TOOLS.filter((tool) => tool.indicatorTypes.includes(indicatorType));
}

export interface EnrichmentToolPlan {
  mode: EnrichmentToolPlanMode;
  selectedKinds: IntegrationKind[];
  rationale: string;
}

export function planVendorEnrichmentTools(input: {
  indicatorType: IndicatorType;
  mode?: EnrichmentToolPlanMode;
  targetKinds?: IntegrationKind[];
}): EnrichmentToolPlan {
  const mode = input.mode ?? "standard";
  const applicable = new Set(applicableEnrichmentKinds(input.indicatorType));
  const tools = vendorEnrichmentToolsForType(input.indicatorType).filter((tool) =>
    applicable.has(tool.kind)
  );

  if (mode === "targeted" && input.targetKinds?.length) {
    const selected = input.targetKinds.filter((kind) => applicable.has(kind));
    return {
      mode,
      selectedKinds: selected,
      rationale: `Explicit tool selection: ${selected.join(", ") || "none"}`,
    };
  }

  if (mode === "comprehensive") {
    const selected = tools.map((tool) => tool.kind);
    return {
      mode,
      selectedKinds: selected,
      rationale: "Comprehensive refresh — all applicable vendor tools for this indicator type.",
    };
  }

  if (input.indicatorType === "email") {
    const misp = tools.find((tool) => tool.kind === "misp");
    return {
      mode: "standard",
      selectedKinds: misp ? [misp.kind] : [],
      rationale: "Email lookup — tenant MISP attribute search.",
    };
  }

  const selected = tools.filter((tool) => !tool.comprehensiveOnly).map((tool) => tool.kind);
  const deferred = tools.filter((tool) => tool.comprehensiveOnly).map((tool) => tool.toolName);
  return {
    mode: "standard",
    selectedKinds: selected,
    rationale:
      deferred.length > 0
        ? `Standard lookup — reputation and community tools first; deferred unless comprehensive: ${deferred.join(", ")}`
        : "Standard lookup — reputation and community intelligence tools.",
  };
}
