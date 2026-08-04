// Seeded dataset — gives the platform a realistic look without a backend.
// IOC values come from lib/reference-iocs.ts so connector fixtures ingest the
// same indicators customers see in the workbench after a sync.

import type {
  AuditEntry,
  Campaign,
  Case,
  Disposition,
  Evidence,
  Indicator,
  IntelligenceRequirement,
  PersonalApiKey,
  SavedSearch,
  ClusterDefinition,
  Source,
  SourceDocument,
  ThreatGroup,
  User,
  Watchlist,
} from "./types";
import { REF, redactIocValue } from "./reference-iocs";
import { makeSourceDocument } from "./source-document";
import { vulnerabilityIdForCve } from "./vulnerabilities/indicator-cve";

const now = new Date();
const daysAgo = (d: number): string => new Date(now.getTime() - d * 86400000).toISOString();
const hoursAgo = (h: number): string => new Date(now.getTime() - h * 3600000).toISOString();

// ---------- Users ----------
// Public demo: one analyst (user) and one platform admin.
export const TENANT_PRODUCTION_WORKSPACE_ID = "9f2c7b34-1e8a-4f0d-b9c1-3e1a8f2c7b34";

export const seedUsers: User[] = [
  {
    id: "u_priya",
    fullName: "Priya Iyer",
    email: "priya.iyer@acmefinancial.com",
    role: "user",
    positionTitle: "Senior Threat Intelligence Analyst",
    team: "CTI",
    canRead: true,
    canEdit: true,
    canSubmitIndicators: true,
    qualityScore: 0.88,
    overrideRate: 0.06,
    isHubOperator: true,
    workspaceId: TENANT_PRODUCTION_WORKSPACE_ID,
  },
  {
    id: "u_alex",
    fullName: "Alex Chen",
    email: "alex.chen@acmefinancial.com",
    role: "developer",
    positionTitle: "Detection Engineering",
    team: "Detection Engineering",
    canRead: true,
    canEdit: true,
    canSubmitIndicators: true,
    qualityScore: 0.9,
    overrideRate: 0.04,
    workspaceId: TENANT_PRODUCTION_WORKSPACE_ID,
  },
  {
    id: "u_kira",
    fullName: "Kira Volkov",
    email: "kira.volkov@acmefinancial.com",
    role: "admin",
    positionTitle: "Director, Security Platform",
    team: "Security Platform",
    isHubOperator: true,
    workspaceId: TENANT_PRODUCTION_WORKSPACE_ID,
  },
];

// ---------- Sources ----------
export const seedSources: Source[] = [
  { id: "src_greynoise", name: "GreyNoise", category: "vendor", reliability: 0.94, independentDimension: "internet_scanning", agreementWith: {}, description: "Internet-wide background noise classification." },
  { id: "src_abuseipdb", name: "AbuseIPDB", category: "vendor", reliability: 0.78, independentDimension: "community_reports", agreementWith: {}, description: "Community-reported IP abuse confidence scores." },
  { id: "src_shodan", name: "Shodan", category: "vendor", reliability: 0.7, independentDimension: "internet_scanning", agreementWith: {}, description: "Internet host exposure — ports, banners, and CVE observations." },
  { id: "src_misp_partner", name: "Sector ISAC", category: "partner", reliability: 0.82, independentDimension: "sector_sharing", agreementWith: { src_alienvault_otx: 0.6 }, description: "Sector-specific ISAC partner share." },
  { id: "src_recordedfuture", name: "Recorded Future", category: "feed", reliability: 0.81, independentDimension: "commercial_intel_a", agreementWith: { src_mandiant: 0.4 }, description: "Commercial intelligence feed." },
  { id: "src_mandiant", name: "Mandiant", category: "feed", reliability: 0.86, independentDimension: "commercial_intel_b", agreementWith: { src_recordedfuture: 0.4 }, description: "Commercial intelligence feed." },
  { id: "src_alienvault_otx", name: "AlienVault OTX", category: "open_source", reliability: 0.55, independentDimension: "open_community", agreementWith: { src_misp_partner: 0.6 }, description: "Open community threat intel." },
  { id: "src_internal_siem", name: "Internal SIEM", category: "internal", reliability: 0.95, independentDimension: "internal", agreementWith: {}, description: "Customer's own SIEM telemetry." },
  { id: "src_internal_edr", name: "Internal EDR", category: "internal", reliability: 0.95, independentDimension: "internal", agreementWith: {}, description: "Customer's own EDR telemetry." },
  { id: "src_vt", name: "VirusTotal", category: "vendor", reliability: 0.7, independentDimension: "av_aggregator", agreementWith: {}, description: "AV aggregator and community comments." },
  { id: "src_sandbox", name: "Hatching Triage", category: "vendor", reliability: 0.83, independentDimension: "sandbox", agreementWith: {}, description: "Automated sandbox detonation." },
  { id: "src_analyst_priya", name: "Priya Iyer (analyst)", category: "human", reliability: 0.9, independentDimension: "human_analyst_priya", agreementWith: {}, description: "Internal Senior Analyst." },
  { id: "src_analyst_dani", name: "Daniel Okonkwo (analyst)", category: "human", reliability: 0.76, independentDimension: "human_analyst_dani", agreementWith: {}, description: "Internal Analyst." },
  { id: "src_misp", name: "MISP (internal)", category: "partner", reliability: 0.88, independentDimension: "misp_sharing", agreementWith: { src_misp_partner: 0.7 }, description: "Tenant MISP instance — STIX events from sector partners." },
  { id: "src_abuse_ch", name: "URLhaus (abuse.ch)", category: "open_source", reliability: 0.72, independentDimension: "urlhaus", agreementWith: {}, description: "abuse.ch URLhaus malware URL feed." },
  { id: "src_rdap", name: "RDAP", category: "open_source", reliability: 0.8, independentDimension: "domain_registration", agreementWith: {}, description: "RDAP registry data — domain age / registrar (factual, not a verdict)." },
  { id: "src_crt_sh", name: "crt.sh", category: "open_source", reliability: 0.8, independentDimension: "certificate_transparency", agreementWith: {}, description: "Certificate Transparency logs — cert footprint and sibling hostnames." },
  { id: "src_openphish", name: "OpenPhish", category: "open_source", reliability: 0.82, independentDimension: "phishing_feed", agreementWith: {}, description: "OpenPhish active-phishing feed — a hit is a phishing determination." },
  { id: "src_tor_exit", name: "Tor exit list", category: "open_source", reliability: 0.95, independentDimension: "tor_exit", agreementWith: {}, description: "Tor Project bulk exit-node list — membership is infrastructure context, not a malice verdict." },
  { id: "src_google_safe_browsing", name: "Google Safe Browsing", category: "vendor", reliability: 0.9, independentDimension: "safe_browsing", agreementWith: {}, description: "Google Safe Browsing — malware / phishing / unwanted-software verdict (browser-grade)." },
  { id: "src_circl_hashlookup", name: "CIRCL hashlookup", category: "open_source", reliability: 0.9, independentDimension: "known_good_hashset", agreementWith: {}, description: "CIRCL hashlookup — NSRL + distro known-good file-hash reference (a hit argues against malicious, not a benign verdict on its own)." },
  { id: "src_nvd", name: "NVD", category: "open_source", reliability: 0.88, independentDimension: "nvd_metadata", agreementWith: {}, description: "NIST National Vulnerability Database metadata." },
  { id: "src_cisa_kev", name: "CISA KEV", category: "feed", reliability: 0.95, independentDimension: "cisa_kev", agreementWith: {}, description: "CISA Known Exploited Vulnerabilities catalog." },
  { id: "src_epss", name: "FIRST EPSS", category: "open_source", reliability: 0.75, independentDimension: "epss", agreementWith: {}, description: "Exploit Prediction Scoring System." },
];

// ---------- Threat Groups & Campaigns ----------
// attackTechniques map each group to the techniques MITRE attributes to them
// in the public ATT&CK Groups catalogue. Production replaces this with the
// STIX bundle (Group → uses → Technique relationships).
export const seedThreatGroups: ThreatGroup[] = [
  {
    id: "tg_apt29",
    canonicalName: "APT29",
    aliases: ["Cozy Bear", "Midnight Blizzard", "NOBELIUM"],
    motivation: "Espionage",
    origin: "Russia (SVR)",
    active: true,
    attackTechniques: ["T1566.002", "T1566.001", "T1071.001", "T1573.002", "T1539"],
  },
  {
    id: "tg_volt",
    canonicalName: "Volt Typhoon",
    aliases: ["BRONZE SILHOUETTE"],
    motivation: "Espionage / pre-positioning",
    origin: "China",
    active: true,
    attackTechniques: ["T1190", "T1021.001", "T1021.002", "T1041"],
  },
  {
    id: "tg_ta505",
    canonicalName: "TA505",
    aliases: ["GraceWire", "Hive0065"],
    motivation: "Financial crime",
    origin: "Russia-aligned",
    active: true,
    attackTechniques: ["T1566.001", "T1204.002", "T1189"],
  },
  {
    id: "tg_fin7",
    canonicalName: "FIN7",
    aliases: ["Carbon Spider", "Sangria Tempest"],
    motivation: "Financial crime",
    origin: "Russia-aligned",
    active: true,
    attackTechniques: ["T1566.003", "T1539", "T1110", "T1204.001"],
  },
];

export const seedCampaigns: Campaign[] = [
  { id: "camp_2025_q4_nobelium_phish", name: "Q4 NOBELIUM diplomatic phish wave", threatGroupId: "tg_apt29", startedAt: daysAgo(45), summary: "Spear-phishing targeting US/EU foreign ministries with malicious OneDrive lures." },
  { id: "camp_volt_infra_2025", name: "Volt Typhoon NA infrastructure pre-positioning", threatGroupId: "tg_volt", startedAt: daysAgo(120), summary: "Living-off-the-land + edge device compromise across NA critical infra." },
];

// ---------- Intelligence Requirements (§3.1) ----------
// Match rules are first-class on the IR — replaces the prior hardcoded
// heuristic in triage-row.tsx with declarative conditions an admin can edit.
// PIR-3 and PIR-4 ship with no rule yet; they fall through to the legacy
// heuristic, which returns false for both, so they read as "coverage gaps"
// on the IR dashboard until a CTI lead authors a rule.
export const seedIRs: IntelligenceRequirement[] = [
  {
    id: "ir_apt_targeting_us",
    pir: "PIR-1: APT targeting our sector",
    description:
      "State-sponsored activity targeting financial services, with focus on espionage, pre-positioning, or destructive intent.",
    priority: "p0",
    owner: "u_kira",
    active: true,
    matchRule: {
      combinator: "OR",
      conditions: [{ kind: "threat_group_in", values: ["tg_apt29", "tg_volt"] }],
    },
  },
  {
    id: "ir_ransomware_initial_access",
    pir: "PIR-2: Ransomware initial access brokers",
    description:
      "Initial access brokers selling access to financial services, including phishing kits, exploit kits, and credential markets.",
    priority: "p0",
    owner: "u_kira",
    active: true,
    matchRule: {
      combinator: "OR",
      conditions: [
        {
          kind: "activity_class_in",
          values: [
            "malware_distribution",
            "phishing_infrastructure",
            "credential_harvesting",
            "exploit_kit",
          ],
        },
        { kind: "threat_group_in", values: ["tg_ta505", "tg_fin7"] },
      ],
    },
  },
  {
    id: "ir_supply_chain",
    pir: "PIR-3: Supply chain compromise indicators",
    description: "Vendor and service-provider compromises with potential downstream impact.",
    priority: "p1",
    owner: "u_kira",
    active: true,
  },
  {
    id: "ir_insider_recruit",
    pir: "PIR-4: Insider recruitment / dark forum mentions",
    description: "Mentions of our brand, employees, or systems in cybercriminal forums.",
    priority: "p2",
    owner: "u_kira",
    active: true,
  },
];

// ---------- Indicators ----------
export const seedIndicators: Indicator[] = [
  {
    id: "ind_001",
    type: "ip",
    value: REF.apt29C2,
    state: "published",
    createdAt: hoursAgo(6),
    submittedBy: "u_priya",
    sensitivity: "TLP:AMBER",
    activityClass: "c2",
    description:
      "APT29-attributed C2 endpoint observed beaconing from finance workstations. EDR and SIEM telemetry show 14 outbound sessions with 600-second jitter; TLS JA3 matches known NOBELIUM SSL profiles. Mandiant links the IP to UNC2452 infrastructure active in Q4 2025.",
    tags: ["beacon", "tls-fingerprint-ja3", "long-haul"],
    threatGroupIds: ["tg_apt29"],
    campaignIds: ["camp_2025_q4_nobelium_phish"],
    internalObservation: true,
    internalObservationCount: 14,
    isMassScanner: false,
    mitreTechniques: ["T1071.001", "T1573.002"],
    sourceDocumentId: "sdoc_nobelium_report",
  },
  {
    id: "ind_002",
    type: "domain",
    value: REF.nobeliumPhishDomain,
    state: "published",
    createdAt: hoursAgo(20),
    submittedBy: "u_priya",
    sensitivity: "TLP:AMBER",
    activityClass: "phishing_infrastructure",
    description:
      "OAuth phishing lure redirecting to Microsoft identity (login.microsoftonline.com) in the Q4 2025 NOBELIUM wave. Observed in three internal click-through events before block.",
    tags: ["oauth-phish", "microsoft-identity", "lure"],
    threatGroupIds: ["tg_apt29"],
    campaignIds: ["camp_2025_q4_nobelium_phish"],
    internalObservation: true,
    internalObservationCount: 3,
    isMassScanner: false,
    mitreTechniques: ["T1566.002"],
    sourceDocumentId: "sdoc_nobelium_report",
  },
  {
    id: "ind_003",
    type: "ip",
    value: REF.censysScanner,
    state: "published",
    createdAt: daysAgo(2),
    submittedBy: "u_priya",
    sensitivity: "TLP:GREEN",
    activityClass: "scanning",
    description:
      "Internet-wide research scanner classified by GreyNoise as benign background noise. High encounter volume internally reflects perimeter exposure, not targeted threat activity.",
    tags: ["greynoise-benign", "research-scanner"],
    threatGroupIds: [],
    campaignIds: [],
    internalObservation: true,
    internalObservationCount: 47,
    isMassScanner: true,
    mitreTechniques: ["T1595.001"],
  },
  {
    id: "ind_004",
    type: "hash_sha256",
    value: REF.eicarSha256,
    state: "published",
    createdAt: daysAgo(1),
    submittedBy: "u_priya",
    sensitivity: "TLP:AMBER",
    activityClass: "malware_distribution",
    description:
      "EICAR anti-malware test file (standard AV validation artifact). Used for connector and enrichment demos; sandbox detonation narrative maps to TA505-style loader campaigns.",
    tags: ["eicar", "test-file", "loader-demo"],
    threatGroupIds: ["tg_ta505"],
    campaignIds: [],
    internalObservation: false,
    isMassScanner: false,
    mitreTechniques: ["T1204.002", "T1189"],
    sourceDocumentId: "sdoc_bulk_partner",
  },
  {
    id: "ind_005",
    type: "ip",
    value: REF.fin7SmishGateway,
    state: "published",
    createdAt: daysAgo(5),
    submittedBy: "u_priya",
    sensitivity: "TLP:AMBER",
    activityClass: "credential_harvesting",
    description:
      "Smishing gateway IP tied to FIN7 Okta-lookalike campaigns. Used to relay one-time codes and harvest credentials from mobile phishing flows.",
    tags: ["okta-lookalike-mailer", "smishing"],
    threatGroupIds: ["tg_fin7"],
    campaignIds: [],
    internalObservation: false,
    isMassScanner: false,
    mitreTechniques: ["T1566.003", "T1539", "T1110"],
    sourceDocumentId: "sdoc_bulk_partner",
  },
  {
    id: "ind_006",
    type: "domain",
    value: REF.provisionalDomain,
    state: "provisional",
    createdAt: hoursAgo(1),
    submittedBy: "u_priya",
    sensitivity: "TLP:GREEN",
    activityClass: "unknown",
    description:
      "Provisional domain submitted by a partner share with no corroborating vendor or internal telemetry yet. Awaiting enrichment before promotion.",
    tags: [],
    threatGroupIds: [],
    campaignIds: [],
    internalObservation: false,
    isMassScanner: false,
  },
  {
    id: "ind_007",
    type: "ip",
    value: REF.voltStaging,
    state: "published",
    createdAt: daysAgo(9),
    submittedBy: "u_priya",
    sensitivity: "TLP:AMBER",
    activityClass: "exfiltration",
    description:
      "Volt Typhoon staging IP associated with SSH pivot and data exfiltration patterns. Partner ISAC reporting aligns with long-dwell espionage infrastructure.",
    tags: ["volt-typhoon", "ssh-stagepoint"],
    threatGroupIds: ["tg_volt"],
    campaignIds: ["camp_volt_infra_2025"],
    internalObservation: false,
    isMassScanner: false,
    mitreTechniques: ["T1041", "T1021.001"],
    sourceDocumentId: "sdoc_volt_isac",
  },
  {
    id: "ind_008",
    type: "url",
    value: REF.pdfLureUrl,
    state: "published",
    createdAt: daysAgo(3),
    submittedBy: "u_priya",
    sensitivity: "TLP:GREEN",
    activityClass: "phishing_infrastructure",
    description:
      "PDF lure URL hosting fake payment documents. Part of a broader phishing kit; no actor attribution on record.",
    tags: ["pdf-lure"],
    threatGroupIds: [],
    campaignIds: [],
    internalObservation: false,
    isMassScanner: false,
    mitreTechniques: ["T1566.001", "T1204.002"],
    sourceDocumentId: "sdoc_bulk_partner",
  },
  {
    id: "ind_009",
    type: "ip",
    value: REF.falsePositiveDns,
    state: "deprecated",
    createdAt: daysAgo(30),
    submittedBy: "u_priya",
    sensitivity: "TLP:CLEAR",
    activityClass: "unknown",
    description:
      "Historic false positive — DNS sinkhole overlap with a legitimate CDN edge. Deprecated after closed-loop disposition confirmed no malicious activity.",
    tags: ["false-positive-historic"],
    threatGroupIds: [],
    campaignIds: [],
    internalObservation: false,
    isMassScanner: false,
  },
  // CVE materialization runs when indicators reference CVE tags (see indicator-cve.ts).
  // Expanded demo volume lives in seed-expanded and is merged only by createDemoTenantData.
];

// ---------- Source documents (Workbench Groups — co-arrival batches) ----------
export const seedSourceDocuments: SourceDocument[] = [
  makeSourceDocument({
    id: "sdoc_nobelium_report",
    filename: "mandiant-nobelium-ioc-q4.txt",
    text: `${REF.apt29C2}\n${REF.nobeliumPhishDomain}\n`,
    uploadedBy: "u_priya",
    uploadedAt: hoursAgo(20),
    arrivalKind: "report",
    sourceOfObservation: "external_report",
    mimeType: "text/plain",
    indicatorIds: ["ind_001", "ind_002"],
  }),
  makeSourceDocument({
    id: "sdoc_bulk_partner",
    filename: "bulk-paste-partner-share",
    text: `${REF.eicarSha256}\n${REF.fin7SmishGateway}\n${REF.pdfLureUrl}\n`,
    uploadedBy: "u_priya",
    uploadedAt: daysAgo(3),
    arrivalKind: "bulk",
    sourceOfObservation: "partner_share",
    indicatorIds: ["ind_004", "ind_005", "ind_008"],
  }),
  makeSourceDocument({
    id: "sdoc_volt_isac",
    filename: "sector-isac-volt-bulletin.pdf",
    text: `${REF.voltStaging}\n`,
    uploadedBy: "u_alex",
    uploadedAt: daysAgo(9),
    arrivalKind: "report",
    sourceOfObservation: "partner_share",
    mimeType: "application/pdf",
    indicatorIds: ["ind_007"],
  }),
];

// ---------- Evidence ----------
// Crafted so the scoring layers exercise: independence weighting, transitive penalty,
// contradicting signals (GreyNoise), recency decay, analyst assertion weight.
// Association-discovery demo: vendor-shaped claims (RF/Mandiant passive DNS pools,
// transitive infrastructure_overlap, TLS templates) surface non-obvious links in
// Intelligence → Clusters without real customer telemetry.
export const seedEvidence: Evidence[] = [
  // ind_001 — APT29 C2 IP, internally observed beaconing
  ev("ev_001a", "ind_001", "network_telemetry", "src_internal_edr", 0.96, hoursAgo(6), "supporting", false, "EDR observed 14 outbound beacons in 24h with 600s jitter to TCP/443. JA3 fingerprint matches APT29 SSL profile."),
  ev("ev_001b", "ind_001", "sigma_match", "src_internal_siem", 0.9, hoursAgo(7), "supporting", false, "Sigma rule sigma_apt29_jitter_beacon fired 14 times across 3 hosts."),
  ev("ev_001c", "ind_001", "campaign_association", "src_mandiant", 0.85, daysAgo(2), "supporting", false, "Mandiant attributes infra to UNC2452 sub-cluster active Q4 2025."),
  ev("ev_001d", "ind_001", "campaign_association", "src_recordedfuture", 0.8, daysAgo(3), "supporting", false, "RF attributes to same NOBELIUM cluster (corroborating Mandiant — same dimension)."),
  ev("ev_001e", "ind_001", "human_analyst_assertion", "src_analyst_priya", 0.92, hoursAgo(5), "supporting", false, "Priya: confirmed lateral movement off this beacon to two privileged workstations."),
  ev("ev_001f", "ind_001", "tls_observation", "src_internal_siem", 0.7, hoursAgo(8), "supporting", false, "TLS cert CN matches NOBELIUM template, valid 90d, issued by R3."),
  ev("ev_001g", "ind_001", "passive_dns", "src_recordedfuture", 0.7, daysAgo(7), "supporting", false, "Passive DNS pool ff_nobelium_q4 — fast-flux, 14 hostnames in 7d."),

  // ind_002 — phishing domain
  ev("ev_002a", "ind_002", "human_analyst_assertion", "src_analyst_priya", 0.9, hoursAgo(20), "supporting", false, "Priya: OAuth lure to login.microsoftonline.com, delivered to 11 finance employees."),
  ev("ev_002b", "ind_002", "network_telemetry", "src_internal_siem", 0.92, hoursAgo(20), "supporting", false, "Email gateway captured 11 deliveries, 3 clicks before block."),
  ev("ev_002c", "ind_002", "whois_record", "src_recordedfuture", 0.7, hoursAgo(22), "supporting", false, "Registered 36h ago via Namecheap, privacy WHOIS."),
  ev("ev_002d", "ind_002", "reputation_assertion", "src_alienvault_otx", 0.5, hoursAgo(18), "supporting", false, "Community: tagged as MSFT-phish by 3 contributors."),
  ev("ev_002e", "ind_002", "campaign_association", "src_mandiant", 0.8, hoursAgo(20), "supporting", false, "Mandiant: matches Q4 NOBELIUM phish wave infrastructure pattern."),
  ev("ev_002f", "ind_002", "tls_observation", "src_internal_siem", 0.72, hoursAgo(19), "supporting", false, "TLS cert CN matches NOBELIUM template, valid 90d, issued by R3."),
  ev("ev_002g", "ind_002", "passive_dns", "src_recordedfuture", 0.68, hoursAgo(21), "supporting", false, "Passive DNS pool ff_nobelium_q4 — 9 hostnames rotated in 72h."),

  // ind_003 — internet-wide scanner — heavy contradicting signal from GreyNoise
  ev("ev_003a", "ind_003", "greynoise_classification", "src_greynoise", 0.97, daysAgo(2), "contradicting", false, "GreyNoise classifies as 'benign — Censys research scanner', confirmed mass-scanner."),
  ev("ev_003b", "ind_003", "reputation_assertion", "src_alienvault_otx", 0.5, daysAgo(2), "supporting", false, "OTX community: flagged by 6 contributors as 'scanner'."),
  ev("ev_003c", "ind_003", "network_telemetry", "src_internal_siem", 0.85, daysAgo(2), "supporting", false, "Internal SIEM saw 47 SYN probes against DMZ. Characteristic scanning pattern."),

  // ind_004 — IcedID loader hash
  ev("ev_004a", "ind_004", "sandbox_detonation", "src_sandbox", 0.91, daysAgo(1), "supporting", false, "Triage: Office macro → curl → IcedID loader. Family: IcedID."),
  ev("ev_004b", "ind_004", "yara_match", "src_internal_edr", 0.93, daysAgo(1), "supporting", false, "YARA rule yara_icedid_loader_v3 matched 4 sections."),
  ev("ev_004c", "ind_004", "reputation_assertion", "src_vt", 0.7, daysAgo(1), "supporting", false, "VT: EICAR test file — standard AV validation artifact."),
  ev("ev_004d", "ind_004", "malware_association", "src_mandiant", 0.84, daysAgo(2), "supporting", false, "Mandiant: TA505 IcedID variant active across financial services."),
  ev("ev_004e", "ind_004", "infrastructure_overlap", "src_recordedfuture", 0.75, daysAgo(2), "supporting", true, "Bridges via shared C2 with prior TA505 sample.", "ind_001"),

  // ind_005 — credential harvesting
  ev("ev_005a", "ind_005", "human_analyst_assertion", "src_analyst_dani", 0.78, daysAgo(5), "supporting", false, "Priya: Okta-lookalike phishing kit, sent to ~200 emails internally."),
  ev("ev_005b", "ind_005", "reputation_assertion", "src_recordedfuture", 0.78, daysAgo(5), "supporting", false, "RF: tracked as FIN7 infrastructure cluster."),
  ev("ev_005c", "ind_005", "campaign_association", "src_mandiant", 0.82, daysAgo(5), "supporting", false, "Mandiant: matches FIN7 cred-harvesting cluster active in financial services."),
  ev("ev_005d", "ind_005", "network_telemetry", "src_internal_siem", 0.85, daysAgo(5), "neutral", false, "Email gateway: 200 deliveries, 0 clicks. Blocked by content rule."),
  ev("ev_005e", "ind_005", "passive_dns", "src_mandiant", 0.7, daysAgo(5), "supporting", false, "Passive DNS pool ff_fin7_kit_2025 — credential kit hostname rotation."),

  // ind_006 — provisional, low evidence
  ev("ev_006a", "ind_006", "human_analyst_assertion", "src_analyst_dani", 0.6, hoursAgo(1), "supporting", false, "Priya: 'looks suspicious'. Low specificity submission, queued for peer review."),

  // ind_007 — Volt Typhoon exfil IP
  ev("ev_007a", "ind_007", "campaign_association", "src_mandiant", 0.88, daysAgo(9), "supporting", false, "Mandiant: confirmed Volt Typhoon staging server, used Q3-Q4 2025."),
  ev("ev_007b", "ind_007", "ttp_observation", "src_recordedfuture", 0.82, daysAgo(9), "supporting", false, "Reported as SSH stagepoint, T1071.004."),
  ev("ev_007c", "ind_007", "reputation_assertion", "src_misp_partner", 0.82, daysAgo(8), "supporting", false, "Sector ISAC distributed under TLP:AMBER, 4 confirmed peer encounters."),
  ev("ev_007d", "ind_007", "human_analyst_assertion", "src_analyst_priya", 0.9, daysAgo(8), "supporting", false, "Priya: matches our Volt Typhoon watchlist; no internal observation yet."),

  // ind_008 — pdf lure
  ev("ev_008a", "ind_008", "sandbox_detonation", "src_sandbox", 0.78, daysAgo(3), "supporting", false, "Triage: PDF redirects to credential harvester, no payload."),
  ev("ev_008b", "ind_008", "reputation_assertion", "src_vt", 0.65, daysAgo(3), "supporting", false, "VT: 12/72 detections, phishing category."),
  ev("ev_008c", "ind_008", "infrastructure_overlap", "src_recordedfuture", 0.7, daysAgo(3), "supporting", true, "PDF lure host shares CDN fingerprint with login.microsoftonline.com lure chain.", "ind_002"),
  ev("ev_008d", "ind_008", "passive_dns", "src_mandiant", 0.66, daysAgo(3), "supporting", false, "Passive DNS pool ff_fin7_kit_2025 — overlaps credential-kit indicators in sector."),

  // ind_009 — deprecated false positive
  ev("ev_009a", "ind_009", "human_analyst_assertion", "src_analyst_priya", 0.95, daysAgo(15), "contradicting", false, "Priya: deprecated. Was 8.8.8.8 (Google DNS), submitted in error 30d ago."),
];

function ev(
  id: string,
  subjectId: string,
  claimType: Evidence["claimType"],
  sourceId: string,
  sourceConfidence: number,
  observedAt: string,
  signal: Evidence["signal"],
  isTransitive: boolean,
  claimValue: string,
  bridgingEntityId?: string
): Evidence {
  return {
    id,
    subjectId,
    subjectKind: "indicator",
    claimType,
    claimValue,
    sourceId,
    sourceConfidence,
    observedAt,
    assertedAt: observedAt,
    isTransitive,
    bridgingEntityId,
    chainOfCustody: [{ at: observedAt, by: sourceId, action: "ingested" }],
    signal,
  };
}

// ---------- Cases ----------
export const seedCases: Case[] = [
  {
    id: "case_001",
    title: "NOBELIUM beacon — finance dept workstations",
    status: "in_progress",
    severity: "critical",
    assignedTo: "u_priya",
    collaboratorIds: ["u_kira"],
    templateKind: "nation_state_activity",
    createdAt: hoursAgo(6),
    intelligenceRequirementIds: ["ir_apt_targeting_us"],
    indicatorIds: ["ind_001", "ind_002"],
    summary:
      "14 beacons from finance workstations to APT29-attributed infrastructure. Investigating lateral movement, scoping containment.",
    notes: [
      {
        id: "n_001_1",
        at: hoursAgo(5),
        authorId: "u_priya",
        body: "Initial enrichment confirms infrastructure overlap with attribution cluster cluster_attr_tg_apt29. @u_kira can you pull EDR for the 14 endpoints?",
        mentions: ["u_kira"],
      },
      {
        id: "n_001_2",
        at: hoursAgo(3),
        authorId: "u_kira",
        body: "EDR pulled. No lateral movement after beacon. Auth events look clean. Reviewing scheduled tasks.",
        mentions: [],
      },
    ],
    actions: [
      {
        id: "a_001_1",
        at: hoursAgo(4),
        actorId: "u_priya",
        kind: "indicator_pushed_blocklist",
        description: "Pushed both IPs to Palo Alto EDL + Defender custom indicators",
        outcome: "Block deployed across egress in 6 min",
      },
      {
        id: "a_001_2",
        at: hoursAgo(3.5),
        actorId: "u_kira",
        kind: "hunt_query_deployed",
        description: "Sentinel KQL hunt for related beaconing patterns",
        outcome: "0 additional matches in 24h window",
      },
    ],
    timeline: [
      {
        id: "t_001_1",
        at: hoursAgo(6),
        kind: "case_created",
        actorId: "u_priya",
        summary: "Case created from triage queue",
      },
      {
        id: "t_001_2",
        at: hoursAgo(5.9),
        kind: "indicator_added",
        actorId: "u_priya",
        summary: "Added 2 indicators (ind_001, ind_002)",
      },
      {
        id: "t_001_3",
        at: hoursAgo(5),
        kind: "note_added",
        actorId: "u_priya",
        summary: "Note added · mentioned u_kira",
      },
      {
        id: "t_001_4",
        at: hoursAgo(4),
        kind: "action_taken",
        actorId: "u_priya",
        summary: "Indicators pushed to blocklist",
      },
      {
        id: "t_001_5",
        at: hoursAgo(3),
        kind: "note_added",
        actorId: "u_kira",
        summary: "Note added · EDR pull complete",
      },
    ],
  },
  {
    id: "case_002",
    title: "IcedID loader — Q4 phishing wave",
    status: "open",
    severity: "elevated",
    assignedTo: "u_priya",
    templateKind: "ransomware_indicator",
    createdAt: daysAgo(1),
    intelligenceRequirementIds: ["ir_ransomware_initial_access"],
    indicatorIds: ["ind_004"],
    summary:
      "Macro-based IcedID loader observed by sandbox. Attribute to TA505. Confirm no executions in environment.",
    notes: [
      {
        id: "n_002_1",
        at: hoursAgo(20),
        authorId: "u_priya",
        body: "Hatching Triage detonation matches TA505 IcedID template. Pulling EDR for execution events.",
        mentions: [],
      },
    ],
    actions: [],
    timeline: [
      {
        id: "t_002_1",
        at: daysAgo(1),
        kind: "case_created",
        actorId: "u_priya",
        summary: "Case created from search · template ransomware_indicator",
      },
    ],
  },
  {
    id: "case_003",
    title: "Volt Typhoon watchlist hit — no internal observation",
    status: "suspended",
    severity: "elevated",
    assignedTo: "u_priya",
    templateKind: "nation_state_activity",
    createdAt: daysAgo(8),
    intelligenceRequirementIds: ["ir_apt_targeting_us"],
    indicatorIds: ["ind_007"],
    summary:
      "Sector ISAC distribution of Volt Typhoon staging IP. Block at perimeter, monitor for matches.",
    notes: [
      {
        id: "n_003_1",
        at: daysAgo(7),
        authorId: "u_priya",
        body: "Blocked at perimeter. Awaiting Sector ISAC follow-up on the broader campaign before further action.",
        mentions: [],
      },
    ],
    actions: [
      {
        id: "a_003_1",
        at: daysAgo(7),
        actorId: "u_priya",
        kind: "indicator_pushed_blocklist",
        description: "IP pushed to Panorama EDL",
        outcome: "Active block",
      },
    ],
    timeline: [
      {
        id: "t_003_1",
        at: daysAgo(8),
        kind: "case_created",
        actorId: "u_priya",
        summary: "Case created from watchlist match",
      },
      {
        id: "t_003_2",
        at: daysAgo(7),
        kind: "case_state_change",
        actorId: "u_priya",
        summary: "Status → suspended (awaiting Sector ISAC follow-up)",
      },
    ],
  },
  {
    id: "case_004",
    title: "Okta-lookalike phishing — blocked",
    status: "resolved_true_positive",
    severity: "elevated",
    assignedTo: "u_priya",
    templateKind: "phishing_infrastructure",
    createdAt: daysAgo(5),
    closedAt: daysAgo(4),
    resolutionNote:
      "Email gateway content rule blocked all 200 deliveries. 0 user interaction. Confirmed FIN7 phishing pattern. No follow-on activity.",
    intelligenceRequirementIds: ["ir_ransomware_initial_access"],
    indicatorIds: ["ind_005"],
    summary: "200 deliveries, 0 clicks, email gateway content rule blocked. Confirmed FIN7. No follow-on.",
    notes: [],
    actions: [
      {
        id: "a_004_1",
        at: daysAgo(5),
        actorId: "u_priya",
        kind: "indicator_pushed_blocklist",
        description: "Smishing gateway IP pushed to Proofpoint TAP block list",
        outcome: "All subsequent deliveries blocked",
      },
    ],
    timeline: [
      {
        id: "t_004_1",
        at: daysAgo(5),
        kind: "case_created",
        actorId: "u_priya",
        summary: "Case created · template phishing_infrastructure",
      },
      {
        id: "t_004_2",
        at: daysAgo(4),
        kind: "case_state_change",
        actorId: "u_priya",
        summary: "Resolved · true positive",
      },
    ],
  },
];

// ---------- Dispositions ----------
export const seedDispositions: Disposition[] = [
  {
    id: "disp_001",
    indicatorId: "ind_001",
    controlId: "ctrl_edr_main",
    controlKind: "edr",
    deployedAt: hoursAgo(5),
    outcome: "blocked",
    analystConfirmed: true,
    encounterCount: 14,
    blockCount: 11,
    lastEncounterAt: hoursAgo(2),
    notes: "11 of 14 beacons blocked at host; 3 evaded due to staged deployment gap on legacy hosts.",
  },
  {
    id: "disp_002",
    indicatorId: "ind_001",
    controlId: "ctrl_ngfw_perim",
    controlKind: "ngfw",
    deployedAt: hoursAgo(5),
    outcome: "bypassed",
    bypassCause: "timing_gap",
    analystConfirmed: true,
    encounterCount: 3,
    blockCount: 0,
    lastEncounterAt: hoursAgo(3),
    notes: "Indicator was published at T+5h after first internal observation; 3 prior beacons not blocked. Now blocking.",
  },
  {
    id: "disp_003",
    indicatorId: "ind_002",
    controlId: "ctrl_email_main",
    controlKind: "email_gateway",
    deployedAt: hoursAgo(18),
    outcome: "blocked",
    analystConfirmed: true,
    encounterCount: 11,
    blockCount: 11,
  },
  {
    id: "disp_004",
    indicatorId: "ind_004",
    controlId: "ctrl_edr_main",
    controlKind: "edr",
    deployedAt: daysAgo(1),
    outcome: "no_encounter",
    analystConfirmed: false,
    encounterCount: 0,
    blockCount: 0,
  },
  {
    id: "disp_005",
    indicatorId: "ind_005",
    controlId: "ctrl_email_main",
    controlKind: "email_gateway",
    deployedAt: daysAgo(5),
    outcome: "blocked",
    analystConfirmed: true,
    encounterCount: 200,
    blockCount: 200,
  },
  {
    id: "disp_006",
    indicatorId: "ind_007",
    controlId: "ctrl_ngfw_perim",
    controlKind: "ngfw",
    deployedAt: daysAgo(8),
    outcome: "no_encounter",
    analystConfirmed: false,
    encounterCount: 0,
    blockCount: 0,
  },
  {
    id: "disp_007",
    indicatorId: "ind_008",
    controlId: "ctrl_proxy_main",
    controlKind: "proxy",
    deployedAt: daysAgo(3),
    outcome: "bypassed",
    bypassCause: "coverage_gap",
    analystConfirmed: true,
    encounterCount: 2,
    blockCount: 0,
    notes: "URL category miss — was not yet classified at proxy. Categorized now; future blocks active.",
  },
  {
    id: "disp_008",
    indicatorId: "ind_009",
    controlId: "ctrl_ngfw_perim",
    controlKind: "ngfw",
    deployedAt: daysAgo(14),
    outcome: "false_positive",
    analystConfirmed: true,
    encounterCount: 0,
    blockCount: 0,
    notes: "Deprecated after confirming 8.8.8.8 is Google public DNS — submitted in error.",
  },
];

// ---------- Audit ----------
export const seedAudit: AuditEntry[] = [
  { id: "a_001", at: hoursAgo(6), actorId: "u_priya", actorKind: "user", action: "indicator.submit", resourceKind: "indicator", resourceId: "ind_001", justification: "EDR beacon detection — NOBELIUM cluster." },
  { id: "a_002", at: hoursAgo(6), actorId: "u_priya", actorKind: "user", action: "evidence.add", resourceKind: "evidence", resourceId: "ev_001a" },
  { id: "a_003", at: hoursAgo(20), actorId: "u_priya", actorKind: "user", action: "indicator.submit", resourceKind: "indicator", resourceId: "ind_002" },
  { id: "a_004", at: hoursAgo(2), actorId: "sp_splunk_export", actorKind: "service_principal", action: "indicator.read", resourceKind: "indicator", resourceId: "ind_001" },
  { id: "a_005", at: daysAgo(1), actorId: "u_priya", actorKind: "user", action: "indicator.submit", resourceKind: "indicator", resourceId: "ind_004" },
  { id: "a_006", at: daysAgo(2), actorId: "u_kira", actorKind: "user", action: "role.elevate", resourceKind: "user", resourceId: "u_priya", justification: "Granted indicator submit access for CTI onboarding." },
  { id: "a_007", at: daysAgo(4), actorId: "u_priya", actorKind: "user", action: "case.update", resourceKind: "case", resourceId: "case_004", justification: "Closed — confirmed FIN7, no follow-on, content rule blocked all deliveries." },
  { id: "a_008", at: daysAgo(15), actorId: "u_priya", actorKind: "user", action: "indicator.deprecate", resourceKind: "indicator", resourceId: "ind_009", justification: "Deprecated 8.8.8.8 — Google DNS, submitted in error." },
  { id: "a_009", at: hoursAgo(1), actorId: "u_priya", actorKind: "user", action: "validation.override", resourceKind: "indicator", resourceId: "ind_006", justification: "Overrode content_too_short — will add detail when investigation matures." },
];

// ─────────────────────────────────────────────────────────────────────────────
// Integrations — D&R connectors, threat intel feeds, IdP, audit destination

import type {
  AuditDestination,
  IdpConfig,
  Integration,
  IntegrationSyncEvent,
  ServicePrincipal,
  WebhookSubscription,
} from "./types";

export const seedIntegrations: Integration[] = [
  // ── Detection & response (6 configured) ──
  {
    id: "int_splunk",
    kind: "splunk_es",
    category: "detection_response",
    displayName: "Splunk Enterprise Security",
    vendor: "Splunk",
    status: "healthy",
    authConfigured: true,
    pushIntervalSeconds: 60,
    pullIntervalSeconds: 120,
    lastPushAt: hoursAgo(0.05),
    lastPullAt: hoursAgo(0.08),
    pushCount24h: 412,
    pullCount24h: 1840,
    errorCount24h: 0,
    pushSeverityThreshold: "medium",
    pushTlpCeiling: "TLP:AMBER",
    pushAction: "block",
    bypassCauseMapping: {
      timeout: "timing_gap",
      no_match: "coverage_gap",
      policy_override: "policy_override",
    },
    createdAt: daysAgo(120),
    updatedAt: daysAgo(3),
    createdBy: "u_kira",
  },
  {
    id: "int_defender",
    kind: "defender_xdr",
    category: "detection_response",
    displayName: "Microsoft Defender XDR",
    vendor: "Microsoft",
    status: "healthy",
    authConfigured: true,
    pushIntervalSeconds: 30,
    pullIntervalSeconds: 60,
    lastPushAt: hoursAgo(0.02),
    lastPullAt: hoursAgo(0.03),
    pushCount24h: 287,
    pullCount24h: 904,
    errorCount24h: 0,
    pushSeverityThreshold: "high",
    pushTlpCeiling: "TLP:AMBER",
    pushAction: "block",
    bypassCauseMapping: {
      action_blocked_failed: "control_failure",
      indicator_not_synced: "timing_gap",
    },
    createdAt: daysAgo(180),
    updatedAt: daysAgo(7),
    createdBy: "u_kira",
  },
  {
    id: "int_panorama",
    kind: "panorama",
    category: "detection_response",
    displayName: "Palo Alto Panorama",
    vendor: "Palo Alto Networks",
    status: "degraded",  // slow pulls last 6h
    authConfigured: true,
    pushIntervalSeconds: 300,
    pullIntervalSeconds: 600,
    lastPushAt: hoursAgo(0.6),
    lastPullAt: hoursAgo(3.2),  // overdue
    pushCount24h: 158,
    pullCount24h: 21,            // way below normal
    errorCount24h: 4,
    pushSeverityThreshold: "medium",
    pushTlpCeiling: "TLP:AMBER",
    pushAction: "block",
    createdAt: daysAgo(90),
    updatedAt: hoursAgo(6),
    createdBy: "u_kira",
  },
  {
    id: "int_proofpoint",
    kind: "proofpoint_tap",
    category: "detection_response",
    displayName: "Proofpoint TAP",
    vendor: "Proofpoint",
    status: "healthy",
    authConfigured: true,
    pushIntervalSeconds: 120,
    pullIntervalSeconds: 300,
    lastPushAt: hoursAgo(0.07),
    lastPullAt: hoursAgo(0.12),
    pushCount24h: 89,
    pullCount24h: 412,
    errorCount24h: 0,
    pushSeverityThreshold: "medium",
    pushTlpCeiling: "TLP:AMBER",
    pushAction: "block",
    createdAt: daysAgo(75),
    updatedAt: daysAgo(2),
    createdBy: "u_kira",
  },
  {
    id: "int_zscaler",
    kind: "zscaler_zia",
    category: "detection_response",
    displayName: "Zscaler Internet Access",
    vendor: "Zscaler",
    status: "paused",  // user-paused for maintenance
    authConfigured: true,
    pushIntervalSeconds: 180,
    pullIntervalSeconds: 600,
    lastPushAt: daysAgo(2),
    lastPullAt: daysAgo(2),
    pushCount24h: 0,
    pullCount24h: 0,
    errorCount24h: 0,
    pushSeverityThreshold: "medium",
    pushTlpCeiling: "TLP:AMBER",
    pushAction: "monitor",
    createdAt: daysAgo(60),
    updatedAt: daysAgo(2),
    createdBy: "u_kira",
  },
  {
    id: "int_umbrella",
    kind: "cisco_umbrella",
    category: "detection_response",
    displayName: "Cisco Umbrella",
    vendor: "Cisco",
    status: "healthy",
    authConfigured: true,
    pushIntervalSeconds: 120,
    pullIntervalSeconds: 300,
    lastPushAt: hoursAgo(0.04),
    lastPullAt: hoursAgo(0.1),
    pushCount24h: 142,
    pullCount24h: 318,
    errorCount24h: 0,
    pushSeverityThreshold: "medium",
    pushTlpCeiling: "TLP:AMBER",
    pushAction: "block",
    createdAt: daysAgo(45),
    updatedAt: daysAgo(5),
    createdBy: "u_kira",
  },
  {
    id: "int_crowdstrike",
    kind: "crowdstrike_falcon",
    category: "detection_response",
    displayName: "CrowdStrike Falcon",
    vendor: "CrowdStrike",
    status: "healthy",
    authConfigured: true,
    pushIntervalSeconds: 45,
    pullIntervalSeconds: 120,
    lastPushAt: hoursAgo(0.03),
    lastPullAt: hoursAgo(0.08),
    pushCount24h: 198,
    pullCount24h: 640,
    errorCount24h: 0,
    pushSeverityThreshold: "high",
    pushTlpCeiling: "TLP:AMBER",
    pushAction: "block",
    bypassCauseMapping: {
      policy_disabled: "policy_override",
      blocking_unsupported: "coverage_gap",
      detect_only: "control_failure",
    },
    createdAt: daysAgo(140),
    updatedAt: daysAgo(10),
    createdBy: "u_kira",
  },

  // ── Threat intel feeds (7 configured) ──
  {
    id: "int_mandiant",
    kind: "mandiant",
    category: "threat_intel",
    displayName: "Mandiant Advantage",
    vendor: "Mandiant (Google)",
    status: "healthy",
    authConfigured: true,
    pullIntervalSeconds: 900,
    lastPullAt: hoursAgo(0.2),
    pushCount24h: 0,
    pullCount24h: 2841,
    errorCount24h: 0,
    pollIntervalMinutes: 15,
    quotaUsedPct: 47,
    claimTypeMapping: {
      "intel.indicator": "reputation_assertion",
      "intel.malware": "malware_association",
      "intel.actor": "campaign_association",
    },
    createdAt: daysAgo(200),
    updatedAt: daysAgo(14),
    createdBy: "u_kira",
  },
  {
    id: "int_rf",
    kind: "recorded_future",
    category: "threat_intel",
    displayName: "Recorded Future",
    vendor: "Recorded Future",
    status: "healthy",
    authConfigured: true,
    pullIntervalSeconds: 900,
    lastPullAt: hoursAgo(0.15),
    pushCount24h: 0,
    pullCount24h: 1923,
    errorCount24h: 0,
    pollIntervalMinutes: 15,
    quotaUsedPct: 62,
    createdAt: daysAgo(180),
    updatedAt: daysAgo(21),
    createdBy: "u_kira",
  },
  {
    id: "int_otx",
    kind: "alienvault_otx",
    category: "threat_intel",
    displayName: "AlienVault OTX",
    vendor: "AT&T Cybersecurity",
    status: "healthy",
    authConfigured: true,
    pullIntervalSeconds: 1800,
    lastPullAt: hoursAgo(0.35),
    pushCount24h: 0,
    pullCount24h: 718,
    errorCount24h: 0,
    pollIntervalMinutes: 30,
    createdAt: daysAgo(150),
    updatedAt: daysAgo(45),
    createdBy: "u_kira",
  },
  {
    id: "int_vt",
    kind: "virustotal",
    category: "threat_intel",
    displayName: "VirusTotal",
    vendor: "Google",
    status: "degraded",  // rate-limit hits
    authConfigured: true,
    pullIntervalSeconds: 60,
    lastPullAt: hoursAgo(0.1),
    pushCount24h: 0,
    pullCount24h: 234,
    errorCount24h: 12,  // rate limited
    pollIntervalMinutes: 1,
    quotaUsedPct: 94,    // near the daily quota
    createdAt: daysAgo(120),
    updatedAt: daysAgo(30),
    createdBy: "u_kira",
  },
  {
    id: "int_greynoise",
    kind: "greynoise",
    category: "threat_intel",
    displayName: "GreyNoise",
    vendor: "GreyNoise Intelligence",
    status: "healthy",
    authConfigured: true,
    pullIntervalSeconds: 600,
    lastPullAt: hoursAgo(0.18),
    pushCount24h: 0,
    pullCount24h: 412,
    errorCount24h: 0,
    pollIntervalMinutes: 10,
    quotaUsedPct: 22,
    createdAt: daysAgo(90),
    updatedAt: daysAgo(60),
    createdBy: "u_kira",
  },
  {
    id: "int_triage",
    kind: "hatching_triage",
    category: "threat_intel",
    displayName: "Hatching Triage",
    vendor: "Hatching",
    status: "healthy",
    authConfigured: true,
    pullIntervalSeconds: 600,
    lastPullAt: hoursAgo(0.5),
    pushCount24h: 0,
    pullCount24h: 47,
    errorCount24h: 0,
    pollIntervalMinutes: 10,
    createdAt: daysAgo(60),
    updatedAt: daysAgo(30),
    createdBy: "u_kira",
  },
  {
    id: "int_isac",
    kind: "sector_isac",
    category: "threat_intel",
    displayName: "Financial Services ISAC",
    vendor: "FS-ISAC",
    status: "healthy",
    authConfigured: true,
    pullIntervalSeconds: 3600,
    lastPullAt: hoursAgo(0.8),
    pushCount24h: 0,
    pullCount24h: 38,
    errorCount24h: 0,
    pollIntervalMinutes: 60,
    createdAt: daysAgo(220),
    updatedAt: daysAgo(90),
    createdBy: "u_kira",
  },
  {
    id: "int_misp",
    kind: "misp",
    category: "threat_intel",
    displayName: "MISP",
    vendor: "MISP Project",
    status: "never_configured",
    authConfigured: false,
    pushCount24h: 0,
    pullCount24h: 0,
    errorCount24h: 0,
    pollIntervalMinutes: 30,
    createdAt: daysAgo(30),
    updatedAt: daysAgo(30),
    createdBy: "u_kira",
  },
  {
    id: "int_abuse_ch",
    kind: "abuse_ch",
    category: "threat_intel",
    displayName: "URLhaus (abuse.ch)",
    vendor: "abuse.ch",
    status: "never_configured",
    authConfigured: false,
    pushCount24h: 0,
    pullCount24h: 0,
    errorCount24h: 0,
    pollIntervalMinutes: 60,
    createdAt: daysAgo(14),
    updatedAt: daysAgo(14),
    createdBy: "u_kira",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Sync events — last ~12 per integration, deterministic

function syncEventsFor(int: Integration): IntegrationSyncEvent[] {
  if (!int.authConfigured || int.status === "never_configured") return [];
  const out: IntegrationSyncEvent[] = [];
  const hoursBack = 12;
  for (let h = 0; h < hoursBack; h++) {
    const at = hoursAgo(h * (24 / hoursBack));
    const failureCadence = int.status === "degraded" ? 3 : int.status === "disconnected" ? 1 : 11;
    const isFailure = h % failureCadence === 0 && h !== 0;
    out.push({
      id: `sync_${int.id}_${h}`,
      integrationId: int.id,
      at,
      direction: int.category === "threat_intel" ? "pull" : h % 2 === 0 ? "push" : "pull",
      outcome: isFailure ? "failure" : "success",
      durationMs: 80 + (h * 7) % 600,
      recordCount: isFailure ? 0 : 5 + (h * 13) % 80,
      errorMessage: isFailure ? failureMessageFor(int.kind) : undefined,
    });
  }
  return out;
}

function failureMessageFor(kind: Integration["kind"]): string {
  switch (kind) {
    case "panorama":
      return "Panorama took too long to respond — sync will retry with a longer wait";
    case "virustotal":
      return "VirusTotal rate limit reached — sync will retry later";
    case "zscaler_zia":
      return "Connection paused by admin";
    case "defender_xdr":
      return "Sign-in expired — update credentials to resume sync";
    default:
      return "Upstream timeout";
  }
}

export const seedIntegrationSyncEvents: IntegrationSyncEvent[] = seedIntegrations.flatMap(
  syncEventsFor
);

// ─────────────────────────────────────────────────────────────────────────────
// Service principals

export const seedServicePrincipals: ServicePrincipal[] = [
  {
    id: "sp_splunk_export",
    name: "splunk-export",
    purpose: "Read indicators for Splunk ES enrichment lookups",
    role: "user",
    status: "active",
    createdAt: daysAgo(120),
    createdBy: "u_kira",
    lastUsedAt: hoursAgo(0.3),
    lastUsedIp: "10.42.7.18",
    secretRotatedAt: daysAgo(30),
    callsLast7d: 14_280,
  },
  {
    id: "sp_defender_push",
    name: "defender-push",
    purpose: "Push verified indicators to Defender XDR custom indicators API",
    role: "user",
    status: "active",
    createdAt: daysAgo(180),
    createdBy: "u_kira",
    lastUsedAt: hoursAgo(0.02),
    lastUsedIp: "10.42.7.21",
    secretRotatedAt: daysAgo(60),
    callsLast7d: 9_840,
  },
  {
    id: "sp_audit_shipper",
    name: "audit-shipper",
    purpose: "Ship audit logs to customer's SIEM (Splunk HEC)",
    role: "user",
    status: "active",
    createdAt: daysAgo(90),
    createdBy: "u_kira",
    lastUsedAt: hoursAgo(0.04),
    lastUsedIp: "10.42.7.34",
    secretRotatedAt: daysAgo(15),
    callsLast7d: 2_103,
  },
  {
    id: "sp_tines_soar",
    name: "tines-soar",
    purpose: "Tines SOAR playbook — case enrichment and blocklist push automation",
    role: "user",
    status: "active",
    createdAt: daysAgo(45),
    createdBy: "u_kira",
    lastUsedAt: daysAgo(28),  // forgotten?
    lastUsedIp: "10.42.7.51",
    callsLast7d: 0,
    expiresAt: daysAgo(-30),  // 30 days from now
  },
  {
    id: "sp_legacy_scanner",
    name: "legacy-scanner",
    purpose: "Old scanner integration — pre-platform",
    role: "user",
    status: "revoked",
    createdAt: daysAgo(250),
    createdBy: "u_kira",
    lastUsedAt: daysAgo(60),
    callsLast7d: 0,
  },
];

export const seedPersonalApiKeys: PersonalApiKey[] = [
  {
    id: "pak_priya_triage",
    userId: "u_priya",
    name: "local triage script",
    prefix: "pk_live_…7f3a",
    kind: "api",
    status: "active",
    createdAt: daysAgo(14),
    lastUsedAt: hoursAgo(2),
    lastUsedIp: "10.0.0.42",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Webhook subscriptions

export const seedWebhooks: WebhookSubscription[] = [
  {
    id: "wh_siem_correlator",
    name: "SIEM correlator",
    url: "https://siem.acmefinancial.internal/hooks/intellescope",
    events: ["verdict.computed", "verdict.recomputed", "disposition.updated"],
    status: "active",
    createdAt: daysAgo(75),
    createdBy: "u_kira",
    lastDeliveredAt: hoursAgo(0.04),
    deliveriesLast24h: 1247,
    failuresLast24h: 0,
    signingSecretSet: true,
  },
  {
    id: "wh_slack",
    name: "#cti-alerts Slack channel",
    url: "https://hooks.slack.com/services/T0/B0/<hidden>",
    events: ["indicator.promoted", "case.closed"],
    status: "active",
    createdAt: daysAgo(45),
    createdBy: "u_kira",
    lastDeliveredAt: hoursAgo(2),
    deliveriesLast24h: 18,
    failuresLast24h: 0,
    signingSecretSet: true,
  },
  {
    id: "wh_ops_dashboard",
    name: "Internal ops dashboard",
    url: "https://dashboards.acmefinancial.internal/intellescope/events",
    events: ["disposition.updated", "source.reliability_changed"],
    status: "failing",
    createdAt: daysAgo(30),
    createdBy: "u_kira",
    lastDeliveredAt: hoursAgo(4),
    deliveriesLast24h: 14,
    failuresLast24h: 47,  // endpoint down
    signingSecretSet: true,
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Saved searches + watchlists

export const seedSavedSearches: SavedSearch[] = [
  {
    id: "ss_internal_24h",
    name: "Internally observed last 24h",
    scope: "team",
    createdBy: "u_priya",
    createdAt: daysAgo(12),
    naturalLanguage: "internally observed last 24h",
    query: {
      types: [],
      activities: [],
      sourceCategories: [],
      states: [],
      internalOnly: true,
      observedWithinDays: 1,
      unboundTerms: [],
    },
  },
  {
    id: "ss_c2_high",
    name: "High-confidence C2 IPs",
    scope: "team",
    createdBy: "u_kira",
    createdAt: daysAgo(30),
    query: {
      types: ["ip"],
      activities: ["c2"],
      sourceCategories: [],
      states: [],
      scoreMin: 500,
      unboundTerms: [],
    },
  },
  {
    id: "ss_phish_no_scan",
    name: "Phishing infra (no mass scanners)",
    createdBy: "u_priya",
    createdAt: daysAgo(5),
    naturalLanguage: "phishing infrastructure without mass scanners",
    query: {
      types: [],
      activities: ["phishing_infrastructure"],
      sourceCategories: [],
      states: [],
      massScanner: false,
      unboundTerms: ["phishing", "infrastructure"],
    },
  },
  {
    id: "ss_provisional_c2",
    name: "Provisional C2 under review",
    createdBy: "u_priya",
    createdAt: daysAgo(2),
    naturalLanguage: "provisional C2 indicators",
    query: {
      types: [],
      activities: ["c2"],
      sourceCategories: [],
      states: ["provisional"],
      unboundTerms: [],
    },
  },
  {
    id: "ss_internal_week",
    name: "Internal hits last week",
    createdBy: "u_kira",
    createdAt: daysAgo(1),
    naturalLanguage: "C2 we saw in our network last week",
    query: {
      types: [],
      activities: ["c2"],
      sourceCategories: [],
      states: [],
      internalOnly: true,
      observedWithinDays: 7,
      unboundTerms: [],
    },
  },
];

export const seedClusterDefinitions: ClusterDefinition[] = [
  {
    id: "cd_apt29_phish",
    name: "APT29 phishing cohort",
    description: "Same actor tag plus phishing infrastructure activity — analyst-defined overlap rule.",
    dimensions: ["shared_threat_group", "shared_activity_class"],
    minMembers: 2,
    createdBy: "u_priya",
    createdAt: daysAgo(14),
  },
  {
    id: "cd_internal_c2",
    name: "Internal C2 within 30 days",
    description: "C2 indicators seen inside the environment in the same monthly window.",
    dimensions: ["shared_activity_class", "internal_observation", "within_30_days"],
    minMembers: 2,
    createdBy: "u_kira",
    createdAt: daysAgo(7),
  },
];

export const seedWatchlists: Watchlist[] = [
  {
    id: "wl_c2_high_alert",
    name: "High-confidence C2 alert",
    description: "Saved-search watchlist — new C2 IPs scoring ≥500 surface on Live activity.",
    scope: "team",
    values: [],
    savedSearchId: "ss_c2_high",
    matchThresholdScore: 500,
    lastAcknowledgedAt: daysAgo(3),
    createdBy: "u_kira",
    createdAt: daysAgo(14),
  },
  {
    id: "wl_volt_typhoon",
    name: "Volt Typhoon infrastructure",
    description: "Partner ISAC share — track for internal observation gaps.",
    scope: "team",
    values: [REF.voltStaging, "92.118.39.45", REF.provisionalDomain, "198.51.100.44", REF.nobeliumPhishDomain],
    createdBy: "u_priya",
    createdAt: daysAgo(45),
  },
  {
    id: "wl_partner_isac",
    name: "Q2 partner ISAC watch",
    description: "Weekly ransomware bulletin IOCs.",
    scope: "personal",
    values: [REF.censysScanner, REF.nobeliumPhishDomain, REF.pdfLureDomain],
    createdBy: "u_kira",
    createdAt: daysAgo(8),
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Audit destination

export const seedAuditDestination: AuditDestination = {
  id: "ad_log_analytics",
  kind: "azure_log_analytics",
  workspaceId: "9f2c7b34-1e8a-4f0d-b9c1-3e1a8f2c7b34",
  status: "healthy",
  lastEventAt: hoursAgo(0.01),
  eventsLast24h: 4_812,
  failuresLast24h: 0,
  retentionDays: 730,  // 2 years — regulated industry default
  configuredAt: daysAgo(220),
};

// ─────────────────────────────────────────────────────────────────────────────
// Identity provider config

export const seedIdpConfig: IdpConfig = {
  kind: "entra_id",
  tenantOrDomain: "acme-fin.onmicrosoft.com",
  scimEndpointConfigured: true,
  groupRoleMappings: [
    { groupName: "SG-Platform-Admins", role: "admin" },
    { groupName: "SG-Platform-Developers", role: "developer" },
    { groupName: "SG-Platform-Users", role: "user" },
  ],
  pimEnabled: true,
  lastSyncAt: hoursAgo(0.5),
  status: "healthy",
};

// ─────────────────────────────────────────────────────────────────────────────
// Platform events — seeded so the /profile/activity surface has something to
// render on first load. Deterministic timestamps relative to `now`.

import type { PlatformEvent } from "./types";

let eventCounter = 0;
function eventId(): string {
  eventCounter += 1;
  return `ev_seed_${eventCounter.toString(36)}`;
}

export const seedEvents: PlatformEvent[] = [
  // Source-reliability changes in the last 7 days (drives the eventual Source
  // signals chip with magnitude on Home)
  {
    id: eventId(),
    at: hoursAgo(6),
    kind: "source.reliability_changed",
    scope: { kind: "source", id: "src_greynoise" },
    payload: { sourceId: "src_greynoise", from: 0.88, to: 0.92, delta: 0.04 },
  },
  {
    id: eventId(),
    at: hoursAgo(20),
    kind: "source.reliability_changed",
    scope: { kind: "source", id: "src_mandiant" },
    payload: { sourceId: "src_mandiant", from: 0.85, to: 0.83, delta: -0.02 },
  },
  {
    id: eventId(),
    at: daysAgo(2),
    kind: "source.reliability_changed",
    scope: { kind: "source", id: "src_alienvault_otx" },
    payload: { sourceId: "src_alienvault_otx", from: 0.62, to: 0.66, delta: 0.04 },
  },
  {
    id: eventId(),
    at: daysAgo(4),
    kind: "source.reliability_changed",
    scope: { kind: "source", id: "src_recordedfuture" },
    payload: { sourceId: "src_recordedfuture", from: 0.79, to: 0.77, delta: -0.02 },
  },
  {
    id: eventId(),
    at: daysAgo(6),
    kind: "source.reliability_changed",
    scope: { kind: "source", id: "src_vt" },
    payload: { sourceId: "src_vt", from: 0.71, to: 0.74, delta: 0.03 },
  },

  // Disposition events that drive the (later) calibration UI — including
  // contradictions where high-score indicators came back as false positives.
  {
    id: eventId(),
    at: hoursAgo(2),
    kind: "disposition.received",
    actorId: "u_kira",
    scope: { kind: "indicator", id: "ind_001" },
    payload: { indicatorId: "ind_001", outcome: "blocked", verdictScoreAtTime: 910 },
  },
  {
    id: eventId(),
    at: hoursAgo(8),
    kind: "disposition.received",
    actorId: "u_priya",
    scope: { kind: "indicator", id: "ind_002" },
    payload: {
      indicatorId: "ind_002",
      outcome: "bypassed",
      bypassCause: "timing_gap",
      verdictScoreAtTime: 880,
    },
  },
  {
    id: eventId(),
    at: daysAgo(1.5),
    kind: "disposition.received",
    actorId: "u_priya",
    scope: { kind: "indicator", id: "ind_009" },
    payload: { indicatorId: "ind_009", outcome: "false_positive", verdictScoreAtTime: 870 },
  },
  {
    id: eventId(),
    at: daysAgo(3),
    kind: "disposition.received",
    actorId: "u_priya",
    scope: { kind: "indicator", id: "ind_005" },
    payload: { indicatorId: "ind_005", outcome: "blocked", verdictScoreAtTime: 760 },
  },

  // Indicator + case activity recent enough to land in "since you last looked"
  {
    id: eventId(),
    at: hoursAgo(0.5),
    kind: "indicator.submitted",
    actorId: "u_priya",
    scope: { kind: "indicator", id: "ind_006" },
    payload: {
      indicatorId: "ind_006",
      indicatorType: "domain",
      valueRedacted: redactIocValue("domain", REF.provisionalDomain),
      verdictScore: 38,
    },
  },
  {
    id: eventId(),
    at: hoursAgo(3),
    kind: "indicator.promoted",
    actorId: "u_priya",
    scope: { kind: "indicator", id: "ind_002" },
    payload: { indicatorId: "ind_002", fromState: "provisional", toState: "published" },
  },
  {
    id: eventId(),
    at: hoursAgo(6),
    kind: "case.created",
    actorId: "u_priya",
    scope: { kind: "case", id: "case_001" },
    payload: { caseId: "case_001", indicatorIds: ["ind_001", "ind_002"], severity: "critical" },
  },
  {
    id: eventId(),
    at: hoursAgo(4),
    kind: "case.note_added",
    actorId: "u_priya",
    scope: { kind: "case", id: "case_001" },
    payload: { caseId: "case_001", noteId: "n_001_1", mentions: ["u_kira"] },
  },
  {
    id: eventId(),
    at: hoursAgo(3),
    kind: "case.note_added",
    actorId: "u_kira",
    scope: { kind: "case", id: "case_001" },
    payload: { caseId: "case_001", noteId: "n_001_2", mentions: [] },
  },
  {
    id: eventId(),
    at: daysAgo(1),
    kind: "case.created",
    actorId: "u_priya",
    scope: { kind: "case", id: "case_002" },
    payload: { caseId: "case_002", indicatorIds: ["ind_004"], severity: "elevated" },
  },
  {
    id: eventId(),
    at: daysAgo(4),
    kind: "case.state_changed",
    actorId: "u_priya",
    scope: { kind: "case", id: "case_004" },
    payload: { caseId: "case_004", from: "in_progress", to: "resolved_true_positive" },
  },
  {
    id: eventId(),
    at: daysAgo(7),
    kind: "case.state_changed",
    actorId: "u_priya",
    scope: { kind: "case", id: "case_003" },
    payload: { caseId: "case_003", from: "open", to: "suspended" },
  },

  // Admin / config activity — visible to admins only via eventsRelevantToUser
  {
    id: eventId(),
    at: hoursAgo(12),
    kind: "integration.paused",
    actorId: "u_kira",
    scope: { kind: "integration", id: "int_zscaler" },
    payload: { integrationId: "int_zscaler" },
  },
  {
    id: eventId(),
    at: daysAgo(2),
    kind: "integration.resumed",
    actorId: "u_kira",
    scope: { kind: "integration", id: "int_panorama" },
    payload: { integrationId: "int_panorama" },
  },
  {
    id: eventId(),
    at: daysAgo(5),
    kind: "service_principal.added",
    actorId: "u_kira",
    scope: { kind: "service_principal", id: "sp_tines_soar" },
    payload: { servicePrincipalId: "sp_tines_soar" },
  },
  {
    id: eventId(),
    at: daysAgo(8),
    kind: "service_principal.revoked",
    actorId: "u_kira",
    scope: { kind: "service_principal", id: "sp_legacy_scanner" },
    payload: { servicePrincipalId: "sp_legacy_scanner" },
  },
  {
    id: eventId(),
    at: daysAgo(10),
    kind: "webhook.added",
    actorId: "u_kira",
    scope: { kind: "webhook", id: "wh_slack" },
    payload: { webhookId: "wh_slack" },
  },
  {
    id: eventId(),
    at: daysAgo(14),
    kind: "webhook.removed",
    actorId: "u_kira",
    scope: { kind: "webhook", id: "wh_old_dashboard" },
    payload: { webhookId: "wh_old_dashboard" },
  },

  // Older case + indicator events so a typical lastLook cursor has events on
  // both sides
  {
    id: eventId(),
    at: daysAgo(9),
    kind: "indicator.submitted",
    actorId: "u_priya",
    scope: { kind: "indicator", id: "ind_007" },
    payload: {
      indicatorId: "ind_007",
      indicatorType: "ip",
      valueRedacted: redactIocValue("ip", REF.voltStaging),
      verdictScore: 71,
    },
  },
  {
    id: eventId(),
    at: daysAgo(12),
    kind: "case.state_changed",
    actorId: "u_priya",
    scope: { kind: "case", id: "case_004" },
    payload: { caseId: "case_004", from: "open", to: "in_progress" },
  },
  {
    id: eventId(),
    at: daysAgo(15),
    kind: "case.created",
    actorId: "u_priya",
    scope: { kind: "case", id: "case_004" },
    payload: { caseId: "case_004", indicatorIds: ["ind_005"], severity: "elevated" },
  },
  {
    id: eventId(),
    at: daysAgo(18),
    kind: "disposition.received",
    actorId: "u_kira",
    scope: { kind: "indicator", id: "ind_007" },
    payload: { indicatorId: "ind_007", outcome: "no_encounter", verdictScoreAtTime: 710 },
  },
  {
    id: eventId(),
    at: daysAgo(22),
    kind: "indicator.promoted",
    actorId: "u_kira",
    scope: { kind: "indicator", id: "ind_005" },
    payload: { indicatorId: "ind_005", fromState: "provisional", toState: "published" },
  },
  {
    id: "evt_vuln_scan_3400",
    at: hoursAgo(5),
    kind: "vulnerability.ingested",
    scope: { kind: "vulnerability", id: vulnerabilityIdForCve("CVE-2024-3400") },
    payload: {
      vulnerabilityId: vulnerabilityIdForCve("CVE-2024-3400"),
      cveId: "CVE-2024-3400",
      connectorLabel: "Qualys vulnerability scan",
    },
  },
];

// Sort newest first so the store collection matches the prepend convention.
seedEvents.sort((a, b) => (a.at < b.at ? 1 : -1));
