// Indicator tag library — seeded from open-source taxonomies (MISP galaxies,
// MITRE ATT&CK motifs, OTX-style community labels) plus tenant vocabulary from
// existing indicator tags. Powers typeahead and click-to-explain glossary cards.

import type { Indicator } from "./types";
import { normalizeIndicatorTag } from "./indicator-curation";
import { VENDOR_TAG_LIBRARY } from "./tag-glossary/vendor-tag-entries";

export type TagLibraryOrigin =
  | "platform"
  | "tenant"
  | "misp"
  | "mitre"
  | "otx"
  | "abuse-ch"
  | "abuseipdb"
  | "greynoise";

export interface TagLibraryEntry {
  tag: string;
  /** Human label when it differs from the normalized slug. */
  label?: string;
  origin: TagLibraryOrigin;
  category?: string;
  /** Short analyst-facing definition for the glossary popover. */
  description?: string;
  /** Optional external reference (MITRE, vendor docs, etc.). */
  referenceUrl?: string;
  referenceLabel?: string;
}

/** Curated open-source–aligned starter set (not fetched live in the prototype). */
export const OPEN_SOURCE_TAG_LIBRARY: TagLibraryEntry[] = [
  // MITRE ATT&CK–style technique motifs
  {
    tag: "initial-access",
    origin: "mitre",
    category: "technique",
    description:
      "ATT&CK tactic: techniques that get an adversary into the environment (phishing, exploit public-facing app, valid accounts).",
    referenceUrl: "https://attack.mitre.org/tactics/TA0001/",
    referenceLabel: "MITRE ATT&CK TA0001",
  },
  {
    tag: "execution",
    origin: "mitre",
    category: "technique",
    description:
      "ATT&CK tactic: running adversary-controlled code on a system (scripting, scheduled task, user execution).",
    referenceUrl: "https://attack.mitre.org/tactics/TA0002/",
    referenceLabel: "MITRE ATT&CK TA0002",
  },
  {
    tag: "persistence",
    origin: "mitre",
    category: "technique",
    description:
      "ATT&CK tactic: maintaining foothold across restarts or credential changes (startup items, accounts, services).",
    referenceUrl: "https://attack.mitre.org/tactics/TA0003/",
    referenceLabel: "MITRE ATT&CK TA0003",
  },
  {
    tag: "privilege-escalation",
    origin: "mitre",
    category: "technique",
    description:
      "ATT&CK tactic: gaining higher-level permissions than initially obtained (token theft, sudo abuse, exploit).",
    referenceUrl: "https://attack.mitre.org/tactics/TA0004/",
    referenceLabel: "MITRE ATT&CK TA0004",
  },
  {
    tag: "defense-evasion",
    origin: "mitre",
    category: "technique",
    description:
      "ATT&CK tactic: avoiding detection or security controls (obfuscation, disable tools, masquerading).",
    referenceUrl: "https://attack.mitre.org/tactics/TA0005/",
    referenceLabel: "MITRE ATT&CK TA0005",
  },
  {
    tag: "credential-access",
    origin: "mitre",
    category: "technique",
    description:
      "ATT&CK tactic: stealing credentials (credential dumping, brute force, keylogging, token theft).",
    referenceUrl: "https://attack.mitre.org/tactics/TA0006/",
    referenceLabel: "MITRE ATT&CK TA0006",
  },
  {
    tag: "discovery",
    origin: "mitre",
    category: "technique",
    description:
      "ATT&CK tactic: learning the environment (system, network, account, and permission discovery).",
    referenceUrl: "https://attack.mitre.org/tactics/TA0007/",
    referenceLabel: "MITRE ATT&CK TA0007",
  },
  {
    tag: "lateral-movement",
    origin: "mitre",
    category: "technique",
    description:
      "ATT&CK tactic: moving through the environment to additional systems (RDP, SMB, remote services).",
    referenceUrl: "https://attack.mitre.org/tactics/TA0008/",
    referenceLabel: "MITRE ATT&CK TA0008",
  },
  {
    tag: "collection",
    origin: "mitre",
    category: "technique",
    description:
      "ATT&CK tactic: gathering data of interest before exfiltration (screenshots, archives, email collection).",
    referenceUrl: "https://attack.mitre.org/tactics/TA0009/",
    referenceLabel: "MITRE ATT&CK TA0009",
  },
  {
    tag: "command-and-control",
    origin: "mitre",
    category: "technique",
    description:
      "ATT&CK tactic: communicating with controlled systems to control compromised hosts (C2 channels, tunnels).",
    referenceUrl: "https://attack.mitre.org/tactics/TA0011/",
    referenceLabel: "MITRE ATT&CK TA0011",
  },
  {
    tag: "exfiltration",
    origin: "mitre",
    category: "technique",
    description:
      "ATT&CK tactic: stealing data from the environment (over C2, cloud storage, physical media).",
    referenceUrl: "https://attack.mitre.org/tactics/TA0010/",
    referenceLabel: "MITRE ATT&CK TA0010",
  },
  {
    tag: "impact",
    origin: "mitre",
    category: "technique",
    description:
      "ATT&CK tactic: disrupting availability or integrity (ransomware, wiper, defacement, resource hijacking).",
    referenceUrl: "https://attack.mitre.org/tactics/TA0040/",
    referenceLabel: "MITRE ATT&CK TA0040",
  },
  {
    tag: "beacon",
    origin: "mitre",
    category: "technique",
    description:
      "Periodic outbound check-ins typical of implant/C2 frameworks. Often paired with command-and-control activity.",
  },
  {
    tag: "phishing",
    origin: "mitre",
    category: "technique",
    description:
      "Social-engineering delivery that tricks a user into opening a lure, link, or attachment (ATT&CK T1566 family).",
    referenceUrl: "https://attack.mitre.org/techniques/T1566/",
    referenceLabel: "MITRE ATT&CK T1566",
  },
  {
    tag: "spearphishing",
    origin: "mitre",
    category: "technique",
    description:
      "Targeted phishing aimed at specific people or roles, often with personalized lures or attachments.",
    referenceUrl: "https://attack.mitre.org/techniques/T1566/001/",
    referenceLabel: "MITRE ATT&CK T1566.001",
  },
  // MISP galaxy–style threat actors
  {
    tag: "apt29",
    label: "APT29",
    origin: "misp",
    category: "threat-actor",
    description:
      "Also tracked as Cozy Bear / Midnight Blizzard. Russian state-linked actor known for stealthy espionage and supply-chain operations.",
  },
  {
    tag: "apt28",
    label: "APT28",
    origin: "misp",
    category: "threat-actor",
    description:
      "Also tracked as Fancy Bear / Forest Blizzard. Russian state-linked actor associated with espionage and influence operations.",
  },
  {
    tag: "lazarus",
    origin: "misp",
    category: "threat-actor",
    description:
      "DPRK-linked cluster associated with financial theft, destructive attacks, and espionage (also tracked under multiple vendor names).",
  },
  {
    tag: "fin7",
    label: "FIN7",
    origin: "misp",
    category: "threat-actor",
    description:
      "Financially motivated group historically targeting retail, hospitality, and restaurants with point-of-sale and ransomware operations.",
  },
  {
    tag: "ta505",
    label: "TA505",
    origin: "misp",
    category: "threat-actor",
    description:
      "Crimeware distributor known for high-volume malware campaigns (Clop, Get2, SDBbot and related loaders).",
  },
  {
    tag: "volt-typhoon",
    origin: "misp",
    category: "threat-actor",
    description:
      "PRC-linked actor noted for living-off-the-land techniques against critical infrastructure and pre-positioning.",
  },
  {
    tag: "nobelium",
    origin: "misp",
    category: "threat-actor",
    description:
      "Microsoft’s name for the actor behind the 2020 SolarWinds campaign (overlaps with APT29 / Midnight Blizzard tracking).",
  },
  {
    tag: "apt41",
    label: "APT41",
    origin: "misp",
    category: "threat-actor",
    description:
      "China-linked group (aka Double Dragon, Barium, Wicked Panda) that blends state-directed espionage with financially motivated intrusions.",
  },
  {
    tag: "apt1",
    label: "APT1",
    origin: "misp",
    category: "threat-actor",
    description:
      "China-linked espionage group (aka Comment Crew), publicly attributed to PLA Unit 61398 in Mandiant’s 2013 report.",
  },
  {
    tag: "sandworm",
    origin: "misp",
    category: "threat-actor",
    description:
      "Russia GRU-linked group (aka Voodoo Bear, TeleBots) known for destructive operations including NotPetya and attacks on Ukraine’s power grid.",
  },
  {
    tag: "turla",
    origin: "misp",
    category: "threat-actor",
    description:
      "Russia-linked espionage group (aka Snake, Venomous Bear, Waterbug) noted for stealthy long-running intrusions against government and diplomatic targets.",
  },
  {
    tag: "kimsuky",
    origin: "misp",
    category: "threat-actor",
    description:
      "DPRK-linked espionage group (aka Velvet Chollima) that targets policy, research, and think-tank organizations through spearphishing.",
  },
  {
    tag: "muddywater",
    origin: "misp",
    category: "threat-actor",
    description:
      "Iran-linked espionage group (aka Static Kitten, Mercury) tied to Iran’s intelligence ministry and campaigns across the Middle East.",
  },
  {
    tag: "charming-kitten",
    label: "Charming Kitten",
    origin: "misp",
    category: "threat-actor",
    description:
      "Iran-linked group (aka APT35, Phosphorus, Mint Sandstorm) focused on credential phishing against journalists, academics, and dissidents.",
  },
  {
    tag: "scattered-spider",
    label: "Scattered Spider",
    origin: "misp",
    category: "threat-actor",
    description:
      "Financially motivated group (aka UNC3944, Octo Tempest, Muddled Libra) known for aggressive social engineering, SIM swaps, and help-desk impersonation.",
  },
  {
    tag: "wizard-spider",
    label: "Wizard Spider",
    origin: "misp",
    category: "threat-actor",
    description:
      "Russia-based crimeware group behind TrickBot, Ryuk, and Conti operations, blending banking malware with big-game ransomware.",
  },
  {
    tag: "conti",
    label: "Conti",
    origin: "misp",
    category: "threat-actor",
    description:
      "Ransomware-as-a-service operation (overlapping Wizard Spider) responsible for high-impact enterprise extortion before its 2022 breakup.",
  },
  {
    tag: "lockbit",
    label: "LockBit",
    origin: "misp",
    category: "threat-actor",
    description:
      "Prolific ransomware-as-a-service operation run as an affiliate program, among the most active extortion brands until 2024 law-enforcement action.",
  },
  {
    tag: "gamaredon",
    origin: "misp",
    category: "threat-actor",
    description:
      "Russia FSB-linked group (aka Primitive Bear, Shuckworm) that runs high-volume espionage campaigns almost exclusively against Ukraine.",
  },
  {
    tag: "mustang-panda",
    label: "Mustang Panda",
    origin: "misp",
    category: "threat-actor",
    description:
      "China-linked espionage group (aka Bronze President, Earth Preta) targeting government, NGO, and diplomatic entities with PlugX and lure documents.",
  },
  {
    tag: "clop",
    label: "Cl0p",
    origin: "misp",
    category: "threat-actor",
    description:
      "Extortion group (linked to TA505) known for mass exploitation of managed-file-transfer flaws such as MOVEit and GoAnywhere for data theft.",
  },
  // OTX / community malware & infra labels
  {
    tag: "c2",
    origin: "otx",
    category: "infrastructure",
    description:
      "Command-and-control infrastructure used to issue instructions to compromised hosts or malware implants.",
  },
  {
    tag: "botnet",
    origin: "otx",
    category: "malware",
    description: "Part of a coordinated network of compromised devices under common control.",
  },
  {
    tag: "ransomware",
    origin: "otx",
    category: "malware",
    description: "Malware or infrastructure associated with encrypting data for extortion.",
  },
  {
    tag: "loader",
    origin: "otx",
    category: "malware",
    description: "First-stage malware that downloads or launches follow-on payloads.",
  },
  {
    tag: "dropper",
    origin: "otx",
    category: "malware",
    description: "Delivery component that writes and executes another payload on disk or in memory.",
  },
  {
    tag: "stealer",
    origin: "otx",
    category: "malware",
    description: "Malware focused on harvesting credentials, cookies, wallets, or other secrets.",
  },
  {
    tag: "rat",
    origin: "otx",
    category: "malware",
    description: "Remote Access Trojan — interactive remote control of a compromised host.",
  },
  {
    tag: "banker",
    origin: "otx",
    category: "malware",
    description: "Malware aimed at banking credentials or financial session hijacking.",
  },
  {
    tag: "icedid",
    origin: "otx",
    category: "malware-family",
    description: "Banking / loader malware family (aka BokBot) often used as an initial foothold.",
  },
  {
    tag: "emotet",
    origin: "otx",
    category: "malware-family",
    description: "Modular malware historically used as a loader and spam botnet.",
  },
  {
    tag: "qakbot",
    origin: "otx",
    category: "malware-family",
    description: "Also QBot — banking trojan / loader frequently used before ransomware.",
  },
  {
    tag: "trickbot",
    origin: "otx",
    category: "malware-family",
    description: "Modular banking trojan / loader historically paired with Conti and related ransomware.",
  },
  {
    tag: "typosquat",
    origin: "otx",
    category: "phishing",
    description: "Domain that mimics a trusted brand via typographical variation to deceive users.",
  },
  {
    tag: "lookalike",
    origin: "otx",
    category: "phishing",
    description: "Domain or host crafted to visually resemble a legitimate brand or service.",
  },
  {
    tag: "smishing",
    origin: "otx",
    category: "phishing",
    description: "Phishing delivered over SMS or similar messaging channels.",
  },
  {
    tag: "fast-flux",
    origin: "otx",
    category: "infrastructure",
    description: "Rapidly changing DNS resolutions used to hide backend infrastructure.",
  },
  {
    tag: "scanning",
    origin: "otx",
    category: "activity",
    description: "Host observed probing networks or services for exposure (recon / opportunistic scan).",
  },
  {
    tag: "mass-scanner",
    origin: "otx",
    category: "activity",
    description:
      "Internet-wide scanner or research probe. High volume does not by itself mean targeted intrusion.",
  },
  {
    tag: "internet-noise",
    origin: "greynoise",
    category: "activity",
    description:
      "Background Internet activity such as mass scanners, crawlers, or non-targeted probes. GreyNoise marks these so analysts can de-emphasize them versus targeted threats.",
    referenceUrl: "https://docs.greynoise.io/docs/understanding-greynoise-tags",
    referenceLabel: "GreyNoise docs",
  },
  // abuse.ch feed motifs
  {
    tag: "urlhaus",
    origin: "abuse-ch",
    category: "feed",
    description: "Associated with abuse.ch URLhaus — community feed of malicious URLs.",
    referenceUrl: "https://urlhaus.abuse.ch/",
    referenceLabel: "URLhaus",
  },
  {
    tag: "malware-bazaar",
    origin: "abuse-ch",
    category: "feed",
    description: "Associated with abuse.ch MalwareBazaar — shared malware sample corpus.",
    referenceUrl: "https://bazaar.abuse.ch/",
    referenceLabel: "MalwareBazaar",
  },
  {
    tag: "feodo",
    origin: "abuse-ch",
    category: "malware-family",
    description: "Associated with Feodo Tracker (abuse.ch) botnet C2 tracking for banking malware families.",
    referenceUrl: "https://feodotracker.abuse.ch/",
    referenceLabel: "Feodo Tracker",
  },
  // Platform operational labels
  {
    tag: "staging",
    origin: "platform",
    category: "infrastructure",
    description: "Infrastructure used to stage tools, payloads, or data before further action.",
  },
  {
    tag: "exfil",
    origin: "platform",
    category: "activity",
    description: "Short label for exfiltration-related infrastructure or activity.",
  },
  {
    tag: "lure",
    origin: "platform",
    category: "phishing",
    description: "Content or host used as bait in a phishing or social-engineering campaign.",
  },
  {
    tag: "macro",
    origin: "platform",
    category: "delivery",
    description: "Office macro–based delivery or related document lure.",
  },
  {
    tag: "false-positive",
    origin: "platform",
    category: "disposition",
    description: "Analyst-marked non-malicious or incorrectly attributed indicator.",
  },
  // Seed / enrichment / community labels (analyst-facing copy; not vendor-verbatim)
  {
    tag: "riot",
    label: "RIOT",
    origin: "greynoise",
    category: "activity",
    description:
      "GreyNoise Business Services (formerly RIOT): IP tied to a common business service such as CDN, public DNS, or SaaS. Usually not an attacker — useful for filtering outbound noise and avoiding blocklist accidents.",
    referenceUrl: "https://docs.greynoise.io/docs/riot-data",
    referenceLabel: "GreyNoise RIOT",
  },
  {
    tag: "greynoise-benign",
    origin: "greynoise",
    category: "activity",
    description:
      "GreyNoise-classified benign or non-targeted activity (research scanners, known good services). De-emphasize versus targeted intrusion signals.",
  },
  {
    tag: "background-noise",
    origin: "greynoise",
    category: "activity",
    description:
      "Internet background chatter — scanners, crawlers, or opportunistic probes not aimed at your organization specifically.",
  },
  {
    tag: "research-scanner",
    origin: "otx",
    category: "activity",
    description:
      "Host associated with security research or internet-wide measurement scanning (Shodan-like). High volume alone is not evidence of a targeted attack.",
  },
  {
    tag: "scanner",
    origin: "otx",
    category: "activity",
    description:
      "Host observed scanning or probing services. May be research, opportunistic recon, or malicious discovery — check context before blocking.",
  },
  {
    tag: "trojan",
    origin: "otx",
    category: "malware",
    description:
      "Malware that appears legitimate or is delivered as a deceptive program, then performs unauthorized actions on the host.",
  },
  {
    tag: "adware",
    origin: "otx",
    category: "malware",
    description: "Unwanted software that injects or displays advertising; often bundled and lower severity than ransomware or stealers.",
  },
  {
    tag: "spyware",
    origin: "otx",
    category: "malware",
    description: "Software that covertly monitors user activity or steals data without clear consent.",
  },
  {
    tag: "worm",
    origin: "otx",
    category: "malware",
    description: "Self-propagating malware that spreads across networks or shares without needing a separate dropper each time.",
  },
  {
    tag: "rootkit",
    origin: "otx",
    category: "malware",
    description: "Tools that hide processes, files, or network activity to maintain stealthy privileged access.",
  },
  {
    tag: "downloader",
    origin: "otx",
    category: "malware",
    description: "Component whose primary job is to fetch and run a secondary payload from remote infrastructure.",
  },
  {
    tag: "exploit",
    origin: "otx",
    category: "technique",
    description: "Code or traffic associated with exploiting a software vulnerability to gain execution or access.",
  },
  {
    tag: "exploit-kit",
    origin: "otx",
    category: "infrastructure",
    description: "Web kit that fingerprints browsers and serves exploits or malware to vulnerable visitors.",
  },
  {
    tag: "ek",
    origin: "otx",
    category: "infrastructure",
    description: "Short for exploit kit — drive-by infrastructure that delivers exploits to browsers.",
  },
  {
    tag: "dga",
    origin: "otx",
    category: "infrastructure",
    description:
      "Domain Generation Algorithm — malware-computed domain names used to locate C2 even when fixed domains are blocked.",
  },
  {
    tag: "dynamic-dns",
    origin: "otx",
    category: "infrastructure",
    description: "Hostname on a dynamic DNS provider; often abused for short-lived C2 or phishing because records change cheaply.",
  },
  {
    tag: "proxy",
    origin: "otx",
    category: "infrastructure",
    description: "Relay used to hide the true source or destination of traffic (adversary or privacy proxy).",
  },
  {
    tag: "vpn",
    origin: "otx",
    category: "infrastructure",
    description: "VPN endpoint. Can be legitimate privacy use or adversary operational security — treat as context, not verdict.",
  },
  {
    tag: "tor",
    origin: "otx",
    category: "infrastructure",
    description:
      "Tor network related (exit, relay, or onion). Anonymity network traffic; maliciousness depends on role and destination.",
  },
  {
    tag: "cdn",
    origin: "platform",
    category: "infrastructure",
    description:
      "Content delivery network edge. Often benign shared hosting; malicious content can still be served from CDN URLs.",
  },
  {
    tag: "shodan",
    origin: "otx",
    category: "activity",
    description: "Associated with Shodan internet scanning or Shodan-indexed exposure of the host.",
  },
  {
    tag: "shodan-vuln",
    origin: "otx",
    category: "activity",
    description: "Shodan reported one or more known vulnerabilities or risky services on this host.",
  },
  {
    tag: "threatfox",
    origin: "abuse-ch",
    category: "feed",
    description: "Associated with abuse.ch ThreatFox — community IOC sharing for malware C2 and related indicators.",
    referenceUrl: "https://threatfox.abuse.ch/",
    referenceLabel: "ThreatFox",
  },
  {
    tag: "malwarebazaar",
    origin: "abuse-ch",
    category: "feed",
    description: "Sample or hash linked via abuse.ch MalwareBazaar (alias of malware-bazaar).",
    referenceUrl: "https://bazaar.abuse.ch/",
    referenceLabel: "MalwareBazaar",
  },
  {
    tag: "malware-download",
    origin: "abuse-ch",
    category: "activity",
    description: "URL or host observed serving malware downloads (payload staging or drop sites).",
  },
  {
    tag: "malware_download",
    origin: "abuse-ch",
    category: "activity",
    description: "URL or host observed serving malware downloads (payload staging or drop sites).",
  },
  {
    tag: "malware",
    origin: "otx",
    category: "malware",
    description: "Generic malicious-software association from a feed or sandbox without a more specific family tag.",
  },
  {
    tag: "phish",
    origin: "otx",
    category: "phishing",
    description: "Short label for phishing — social-engineering lure, link, or page intended to steal credentials or deliver malware.",
  },
  {
    tag: "spam",
    origin: "otx",
    category: "activity",
    description: "Unsolicited bulk messaging infrastructure or content; may overlap with phishing but is not always malicious.",
  },
  {
    tag: "bec",
    label: "BEC",
    origin: "platform",
    category: "phishing",
    description:
      "Business Email Compromise — social engineering that impersonates executives or vendors to redirect payments or steal funds.",
  },
  {
    tag: "invoice-phish",
    origin: "platform",
    category: "phishing",
    description: "Phishing lure themed as an invoice, payment notice, or accounts-payable request.",
  },
  {
    tag: "oauth-phish",
    origin: "platform",
    category: "phishing",
    description:
      "OAuth consent or identity-provider phishing that tricks users into granting app access or entering SSO credentials.",
  },
  {
    tag: "microsoft-identity",
    origin: "platform",
    category: "phishing",
    description: "Activity involving Microsoft identity surfaces (Entra ID / Microsoft account login or consent flows).",
  },
  {
    tag: "o365",
    label: "O365",
    origin: "platform",
    category: "infrastructure",
    description: "Microsoft 365–related infrastructure, lookalike, or abuse targeting Office 365 users.",
  },
  {
    tag: "okta-kit",
    origin: "platform",
    category: "phishing",
    description: "Phishing kit or page mimicking Okta login to harvest SSO credentials.",
  },
  {
    tag: "okta-lookalike-mailer",
    origin: "platform",
    category: "phishing",
    description: "Mailer or domain crafted to look like Okta notifications or login prompts.",
  },
  {
    tag: "docusign-lure",
    origin: "platform",
    category: "phishing",
    description: "Phishing lure impersonating DocuSign or document-signing notifications.",
  },
  {
    tag: "hr-lure",
    origin: "platform",
    category: "phishing",
    description: "Phishing lure themed as HR, payroll, benefits, or employee onboarding.",
  },
  {
    tag: "pdf-lure",
    origin: "platform",
    category: "delivery",
    description: "PDF document used as a phishing or malware delivery lure.",
  },
  {
    tag: "cobalt-strike",
    origin: "otx",
    category: "malware-family",
    description:
      "Commercial adversary simulation / C2 framework frequently abused by threat actors for beacons and post-exploitation.",
  },
  {
    tag: "wannacry",
    origin: "otx",
    category: "malware-family",
    description: "WannaCry ransomware worm (2017) that spread via EternalBlue; often used in test or historical labeling.",
  },
  {
    tag: "cozy-bear",
    origin: "misp",
    category: "threat-actor",
    description: "Public alias overlapping APT29 / Midnight Blizzard — Russian state-linked espionage cluster.",
  },
  {
    tag: "midnight-blizzard",
    origin: "misp",
    category: "threat-actor",
    description: "Microsoft’s current name for the APT29 / Cozy Bear espionage actor.",
  },
  {
    tag: "actor-apt29",
    label: "Actor: APT29",
    origin: "misp",
    category: "threat-actor",
    description: "Vendor attribution tag pointing at APT29 (Cozy Bear / Midnight Blizzard).",
  },
  {
    tag: "apt",
    label: "APT",
    origin: "misp",
    category: "threat-actor",
    description: "Advanced Persistent Threat — typically a capable, long-running actor (often state-linked).",
  },
  {
    tag: "tls-fingerprint-ja3",
    label: "JA3",
    origin: "platform",
    category: "technique",
    description:
      "TLS client fingerprint (JA3/JA3S family) used to cluster implants or tools by cryptographic handshake quirks.",
  },
  {
    tag: "long-haul",
    origin: "platform",
    category: "activity",
    description: "Long-lived or low-and-slow C2 / access pattern rather than a short burst of activity.",
  },
  {
    tag: "internal-hit",
    origin: "platform",
    category: "activity",
    description: "Indicator was observed inside the tenant environment (detection, proxy, or endpoint telemetry).",
  },
  {
    tag: "ssh-probe",
    origin: "platform",
    category: "activity",
    description: "SSH connection attempts or brute-force style probing against exposed SSH services.",
  },
  {
    tag: "ssh-stagepoint",
    origin: "platform",
    category: "infrastructure",
    description: "Host used as an SSH jump / staging point in an intrusion path.",
  },
  {
    tag: "rdp",
    label: "RDP",
    origin: "platform",
    category: "technique",
    description: "Remote Desktop Protocol activity — common for admin access and lateral movement when abused.",
  },
  {
    tag: "lateral",
    origin: "mitre",
    category: "technique",
    description: "Short label for lateral movement — pivoting from one host or account to another inside the environment.",
  },
  {
    tag: "ddos",
    label: "DDoS",
    origin: "otx",
    category: "activity",
    description: "Distributed denial-of-service related infrastructure or traffic (flood, botnet, amplification).",
  },
  {
    tag: "amplification",
    origin: "otx",
    category: "activity",
    description: "Reflection/amplification DDoS technique (e.g. DNS, NTP, SSDP) abusing open services.",
  },
  {
    tag: "dmz-noise",
    origin: "platform",
    category: "activity",
    description: "Noise or low-value hits against DMZ / perimeter assets that rarely warrant deep investigation alone.",
  },
  {
    tag: "sigma-hit",
    origin: "platform",
    category: "detection",
    description: "Matched a Sigma detection rule in the tenant detection stack.",
  },
  {
    tag: "provisional",
    origin: "platform",
    category: "disposition",
    description: "Still under review — not yet promoted to a published / high-confidence operational state.",
  },
  {
    tag: "provisional-c2",
    origin: "platform",
    category: "infrastructure",
    description: "Suspected C2 still marked provisional pending more evidence or analyst confirmation.",
  },
  {
    tag: "false-positive-historic",
    origin: "platform",
    category: "disposition",
    description: "Previously marked false positive; retained for historical context so the same mistake is not repeated.",
  },
  {
    tag: "low-confidence",
    origin: "platform",
    category: "disposition",
    description: "Weak or conflicting evidence — treat as a lead, not a high-confidence block decision.",
  },
  {
    tag: "low-evidence",
    origin: "platform",
    category: "disposition",
    description: "Few supporting claims or sources; completeness is low and the verdict may change with more data.",
  },
  {
    tag: "critical",
    origin: "platform",
    category: "severity",
    description: "Elevated operational priority — high impact if true (active C2, ransomware, or critical asset exposure).",
  },
  {
    tag: "rf-very-critical",
    label: "RF: Very Critical",
    origin: "otx",
    category: "severity",
    description: "Recorded Future risk label: very critical. Vendor risk score — corroborate with your own evidence before acting.",
  },
  {
    tag: "rf-critical",
    label: "RF: Critical",
    origin: "otx",
    category: "severity",
    description: "Recorded Future risk label: critical. Vendor risk score — corroborate with your own evidence before acting.",
  },
  {
    tag: "tlp-amber",
    label: "TLP:AMBER",
    origin: "platform",
    category: "sensitivity",
    description:
      "Traffic Light Protocol Amber — limited disclosure; share only with those who need to know inside the organization and its clients (per TLP rules).",
  },
  {
    tag: "tlp-white",
    label: "TLP:CLEAR / WHITE",
    origin: "platform",
    category: "sensitivity",
    description: "Traffic Light Protocol Clear/White — unlimited disclosure subject to standard copyright rules.",
  },
  {
    tag: "tlp-green",
    label: "TLP:GREEN",
    origin: "platform",
    category: "sensitivity",
    description: "Traffic Light Protocol Green — community disclosure; share with peers and partners as appropriate.",
  },
  {
    tag: "tlp-red",
    label: "TLP:RED",
    origin: "platform",
    category: "sensitivity",
    description: "Traffic Light Protocol Red — not for disclosure outside the specific recipients; highly sensitive.",
  },
  {
    tag: "eicar",
    label: "EICAR",
    origin: "platform",
    category: "test",
    description: "EICAR anti-malware test file — intentionally harmless string used to verify AV/EDR detection pipelines.",
  },
  {
    tag: "test-file",
    origin: "platform",
    category: "test",
    description: "Synthetic or lab test artifact — not a real intrusion indicator.",
  },
  {
    tag: "loader-demo",
    origin: "platform",
    category: "test",
    description: "Demo/loader sample used for product or detection testing, not live adversary activity.",
  },
  {
    tag: "quarantine",
    origin: "platform",
    category: "disposition",
    description: "Held or isolated by a security control (mail quarantine, EDR quarantine, sandbox hold).",
  },
  {
    tag: "partner-share",
    origin: "platform",
    category: "source",
    description: "Received via partner, ISAC, or bilateral intelligence sharing rather than a commercial feed alone.",
  },
  {
    tag: "isac",
    label: "ISAC",
    origin: "platform",
    category: "source",
    description: "Information Sharing and Analysis Center contribution (sector peer sharing).",
  },
  {
    tag: "open-source",
    origin: "platform",
    category: "source",
    description: "Derived from publicly available reporting, blogs, or open feeds rather than closed commercial intel.",
  },
  {
    tag: "advisory",
    origin: "platform",
    category: "source",
    description: "Tied to a vendor or government security advisory rather than a single raw IOC sighting.",
  },
  {
    tag: "cisa",
    label: "CISA",
    origin: "platform",
    category: "source",
    description: "Associated with CISA (U.S. Cybersecurity and Infrastructure Security Agency) reporting or catalogs.",
  },
  {
    tag: "government",
    origin: "platform",
    category: "source",
    description: "Government or public-sector intelligence / advisory source.",
  },
  {
    tag: "news",
    origin: "platform",
    category: "source",
    description: "Mentioned in news or media coverage; treat as lead context, not primary evidence.",
  },
  {
    tag: "blog",
    origin: "platform",
    category: "source",
    description: "From a research blog or public write-up; verify claims against primary telemetry when possible.",
  },
  {
    tag: "investigative",
    origin: "platform",
    category: "source",
    description: "From an investigative report or deep-dive analysis rather than an automated feed hit.",
  },
  {
    tag: "vendor",
    origin: "platform",
    category: "source",
    description: "Vendor-published intelligence (EDR, TI platform, or security product research).",
  },
  {
    tag: "microsoft",
    origin: "platform",
    category: "source",
    description: "Microsoft security research, Defender, or MSRC-related labeling.",
  },
  {
    tag: "google",
    origin: "platform",
    category: "source",
    description: "Google / Mandiant / TAG-style public research labeling (context tag, not a verdict).",
  },
  {
    tag: "patch",
    origin: "platform",
    category: "activity",
    description: "Related to a software patch, update channel, or vulnerability remediation advisory.",
  },
  {
    tag: "intel",
    origin: "platform",
    category: "source",
    description: "Generic intelligence-source label when a more specific feed or vendor tag is not applied.",
  },
  {
    tag: "tag",
    origin: "platform",
    category: "meta",
    description: "Generic meta-label from a feed or parser with no more specific taxonomy value attached.",
  },
];

/** Synonyms → canonical glossary slug (after normalizeIndicatorTag). */
const TAG_ALIASES: Record<string, string> = {
  phish: "phishing",
  scanner: "scanning",
  scanners: "scanners",
  portscan: "port-scan",
  bruteforce: "brute-force",
  "background-noise": "internet-noise",
  malwarebazaar: "malware-bazaar",
  malware_download: "malware-download",
  lateral: "lateral-movement",
  "cozy-bear": "apt29",
  "midnight-blizzard": "apt29",
  "actor-apt29": "apt29",
  "fancy-bear": "apt28",
  "forest-blizzard": "apt28",
  "wicked-panda": "apt41",
  "double-dragon": "apt41",
  barium: "apt41",
  "comment-crew": "apt1",
  "voodoo-bear": "sandworm",
  telebots: "sandworm",
  "venomous-bear": "turla",
  "velvet-chollima": "kimsuky",
  "static-kitten": "muddywater",
  apt35: "charming-kitten",
  phosphorus: "charming-kitten",
  "mint-sandstorm": "charming-kitten",
  unc3944: "scattered-spider",
  "octo-tempest": "scattered-spider",
  "muddled-libra": "scattered-spider",
  "bronze-president": "mustang-panda",
  "earth-preta": "mustang-panda",
  "primitive-bear": "gamaredon",
  shuckworm: "gamaredon",
  cl0p: "clop",
  exfil: "exfiltration",
  ek: "exploit-kit",
};

/**
 * Alias-resolved, normalized slug for a raw tag. Folds case/format variants
 * (BRUTE-FORCE, brute-force, bruteforce) and known synonyms (cozy-bear → apt29)
 * onto one canonical key so the display path can dedupe honestly.
 */
export function canonicalTag(rawTag: string): string {
  const tag = normalizeIndicatorTag(rawTag);
  return TAG_ALIASES[tag] ?? tag;
}

const ORIGIN_RANK: Record<TagLibraryOrigin, number> = {
  tenant: 0,
  platform: 1,
  greynoise: 2,
  abuseipdb: 3,
  misp: 4,
  mitre: 5,
  otx: 6,
  "abuse-ch": 7,
};

const GLOSSARY_BY_TAG: Map<string, TagLibraryEntry> = new Map(
  [...VENDOR_TAG_LIBRARY, ...OPEN_SOURCE_TAG_LIBRARY].map((entry) => [entry.tag, entry])
);

/** Tags already used on tenant indicators — surfaced first in predictions. */
export function tenantTagsFromIndicators(indicators: Indicator[]): TagLibraryEntry[] {
  const seen = new Set<string>();
  const out: TagLibraryEntry[] = [];
  for (const ind of indicators) {
    for (const raw of ind.tags) {
      const tag = normalizeIndicatorTag(raw);
      if (!tag || seen.has(tag)) continue;
      seen.add(tag);
      out.push({ tag, origin: "tenant", category: "tenant" });
    }
  }
  return out;
}

/** Merge open-source seed library with tenant vocabulary (keep glossary text on overlap). */
export function buildTagLibrary(indicators: Indicator[] = []): TagLibraryEntry[] {
  const byTag = new Map<string, TagLibraryEntry>();
  for (const entry of VENDOR_TAG_LIBRARY) {
    byTag.set(entry.tag, entry);
  }
  for (const entry of OPEN_SOURCE_TAG_LIBRARY) {
    byTag.set(entry.tag, entry);
  }
  for (const entry of tenantTagsFromIndicators(indicators)) {
    const existing = byTag.get(entry.tag);
    if (existing) {
      byTag.set(entry.tag, {
        ...existing,
        origin: "tenant",
        category: existing.category ?? "tenant",
      });
    } else {
      byTag.set(entry.tag, entry);
    }
  }
  return [...byTag.values()];
}

/** True when the tag has curated glossary copy (not the unknown-tenant fallback). */
export function hasTagExplanation(rawTag: string): boolean {
  const tag = normalizeIndicatorTag(rawTag);
  if (!tag) return false;
  const known = GLOSSARY_BY_TAG.get(tag) ?? GLOSSARY_BY_TAG.get(TAG_ALIASES[tag] ?? "");
  if (known?.description?.trim()) return true;
  // ATT&CK technique IDs live in the DB / MITRE bundle (not the client library).
  return /^t\d{4}(\d{3})?$/.test(tag);
}

/** Resolve a glossary card for a tag slug (curated copy; unknown tags get a tenant fallback). */
export function explainTag(rawTag: string): TagLibraryEntry {
  const tag = normalizeIndicatorTag(rawTag);
  const known = GLOSSARY_BY_TAG.get(tag) ?? GLOSSARY_BY_TAG.get(TAG_ALIASES[tag] ?? "");
  if (known) {
    return {
      ...known,
      tag,
      label: known.label ?? tag,
      description:
        known.description ??
        "Recognized taxonomy label. No longer description is stored for this entry yet.",
    };
  }
  return {
    tag,
    label: tag,
    origin: "tenant",
    category: "tenant",
    description:
      "Custom or vendor tag used in your workspace. No shared taxonomy definition is available for this slug.",
  };
}

/** Active token when input may contain comma-separated pending tags. */
export function activeTagToken(input: string): string {
  const parts = input.split(/[,;]/);
  return normalizeIndicatorTag(parts[parts.length - 1] ?? "");
}

function matchScore(tag: string, query: string): number {
  if (!query) return -1;
  if (tag === query) return 100;
  if (tag.startsWith(query)) return 80 - (tag.length - query.length) * 0.1;
  const idx = tag.indexOf(query);
  if (idx >= 0) return 50 - idx * 0.5;
  return -1;
}

export function predictTags(
  input: string,
  options: {
    library: TagLibraryEntry[];
    exclude?: string[];
    limit?: number;
  }
): TagLibraryEntry[] {
  const query = activeTagToken(input);
  if (!query) return [];

  const exclude = new Set((options.exclude ?? []).map(normalizeIndicatorTag));
  const limit = options.limit ?? 8;

  return options.library
    .filter((entry) => !exclude.has(entry.tag))
    .map((entry) => ({ entry, score: matchScore(entry.tag, query) }))
    .filter((row) => row.score >= 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const rankA = ORIGIN_RANK[a.entry.origin];
      const rankB = ORIGIN_RANK[b.entry.origin];
      if (rankA !== rankB) return rankA - rankB;
      return a.entry.tag.localeCompare(b.entry.tag);
    })
    .slice(0, limit)
    .map((row) => row.entry);
}

export function originLabel(origin: TagLibraryOrigin): string {
  switch (origin) {
    case "tenant":
      return "Your org";
    case "misp":
      return "MISP";
    case "mitre":
      return "MITRE";
    case "otx":
      return "OTX";
    case "abuse-ch":
      return "abuse.ch";
    case "abuseipdb":
      return "AbuseIPDB";
    case "greynoise":
      return "GreyNoise";
    default:
      return "Platform";
  }
}
