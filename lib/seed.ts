// Seeded dataset — gives the platform a realistic look without a backend.
// Designed to exercise every scoring/relevance/validation behavior in §2-§7.

import type {
  AuditEntry,
  Campaign,
  Case,
  Disposition,
  Evidence,
  Indicator,
  IntelligenceRequirement,
  Source,
  ThreatGroup,
  User,
} from "./types";

const now = new Date();
const daysAgo = (d: number): string => new Date(now.getTime() - d * 86400000).toISOString();
const hoursAgo = (h: number): string => new Date(now.getTime() - h * 3600000).toISOString();

// ---------- Users ----------
export const seedUsers: User[] = [
  { id: "u_morgan", fullName: "Morgan Chen", email: "morgan.chen@example-corp.com", role: "cti_lead", team: "CTI", qualityScore: 0.92, overrideRate: 0.04 },
  { id: "u_priya", fullName: "Priya Iyer", email: "priya.iyer@example-corp.com", role: "senior_analyst", team: "CTI", qualityScore: 0.88, overrideRate: 0.06 },
  { id: "u_dani", fullName: "Daniel Okonkwo", email: "daniel.okonkwo@example-corp.com", role: "analyst", team: "CTI", qualityScore: 0.76, overrideRate: 0.14 },
  { id: "u_sam", fullName: "Sam Reyes", email: "sam.reyes@example-corp.com", role: "analyst", team: "SOC", qualityScore: 0.71, overrideRate: 0.19 },
  { id: "u_amir", fullName: "Amir Haddad", email: "amir.haddad@example-corp.com", role: "viewer", team: "Detection Engineering" },
  { id: "u_kira", fullName: "Kira Volkov", email: "kira.volkov@example-corp.com", role: "admin", team: "Security Platform" },
];

// ---------- Sources ----------
export const seedSources: Source[] = [
  { id: "src_greynoise", name: "GreyNoise", category: "vendor", reliability: 0.94, independentDimension: "internet_scanning", agreementWith: {}, description: "Internet-wide background noise classification." },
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
];

// ---------- Threat Groups & Campaigns ----------
export const seedThreatGroups: ThreatGroup[] = [
  { id: "tg_apt29", canonicalName: "APT29", aliases: ["Cozy Bear", "Midnight Blizzard", "NOBELIUM"], motivation: "Espionage", origin: "Russia (SVR)", active: true },
  { id: "tg_volt", canonicalName: "Volt Typhoon", aliases: ["BRONZE SILHOUETTE"], motivation: "Espionage / pre-positioning", origin: "China", active: true },
  { id: "tg_ta505", canonicalName: "TA505", aliases: ["GraceWire", "Hive0065"], motivation: "Financial crime", origin: "Russia-aligned", active: true },
  { id: "tg_fin7", canonicalName: "FIN7", aliases: ["Carbon Spider", "Sangria Tempest"], motivation: "Financial crime", origin: "Russia-aligned", active: true },
];

export const seedCampaigns: Campaign[] = [
  { id: "camp_2025_q4_nobelium_phish", name: "Q4 NOBELIUM diplomatic phish wave", threatGroupId: "tg_apt29", startedAt: daysAgo(45), summary: "Spear-phishing targeting US/EU foreign ministries with malicious OneDrive lures." },
  { id: "camp_volt_infra_2025", name: "Volt Typhoon NA infrastructure pre-positioning", threatGroupId: "tg_volt", startedAt: daysAgo(120), summary: "Living-off-the-land + edge device compromise across NA critical infra." },
];

// ---------- Intelligence Requirements (§3.1) ----------
export const seedIRs: IntelligenceRequirement[] = [
  { id: "ir_apt_targeting_us", pir: "PIR-1: APT targeting our sector", description: "State-sponsored activity targeting financial services, with focus on espionage, pre-positioning, or destructive intent.", priority: "p0", owner: "u_morgan", active: true },
  { id: "ir_ransomware_initial_access", pir: "PIR-2: Ransomware initial access brokers", description: "Initial access brokers selling access to financial services, including phishing kits, exploit kits, and credential markets.", priority: "p0", owner: "u_morgan", active: true },
  { id: "ir_supply_chain", pir: "PIR-3: Supply chain compromise indicators", description: "Vendor and service-provider compromises with potential downstream impact.", priority: "p1", owner: "u_morgan", active: true },
  { id: "ir_insider_recruit", pir: "PIR-4: Insider recruitment / dark forum mentions", description: "Mentions of our brand, employees, or systems in cybercriminal forums.", priority: "p2", owner: "u_morgan", active: true },
];

// ---------- Indicators ----------
export const seedIndicators: Indicator[] = [
  {
    id: "ind_001",
    type: "ip",
    value: "185.220.101.42",
    state: "published",
    createdAt: hoursAgo(6),
    submittedBy: "u_priya",
    sensitivity: "TLP:AMBER",
    activityClass: "c2",
    tags: ["beacon", "tls-fingerprint-ja3", "long-haul"],
    threatGroupIds: ["tg_apt29"],
    campaignIds: ["camp_2025_q4_nobelium_phish"],
    internalObservation: true,
    internalObservationCount: 14,
    isMassScanner: false,
  },
  {
    id: "ind_002",
    type: "domain",
    value: "msft-onedrive-share[.]com",
    state: "published",
    createdAt: hoursAgo(20),
    submittedBy: "u_priya",
    sensitivity: "TLP:AMBER",
    activityClass: "phishing_infrastructure",
    tags: ["typosquat", "lookalike", "lure"],
    threatGroupIds: ["tg_apt29"],
    campaignIds: ["camp_2025_q4_nobelium_phish"],
    internalObservation: true,
    internalObservationCount: 3,
    isMassScanner: false,
  },
  {
    id: "ind_003",
    type: "ip",
    value: "104.131.10.5",
    state: "published",
    createdAt: daysAgo(2),
    submittedBy: "u_dani",
    sensitivity: "TLP:GREEN",
    activityClass: "scanning",
    tags: ["greynoise-benign", "research-scanner"],
    threatGroupIds: [],
    campaignIds: [],
    internalObservation: true,
    internalObservationCount: 47,
    isMassScanner: true,
  },
  {
    id: "ind_004",
    type: "hash_sha256",
    value: "9c8af3cce5d3b6bd6f8f9b1c3e7a4d2f1a8b5c9e0d4f7a2b6c9e1d3f5a7b9c1e",
    state: "published",
    createdAt: daysAgo(1),
    submittedBy: "u_dani",
    sensitivity: "TLP:AMBER",
    activityClass: "malware_distribution",
    tags: ["loader", "icedid", "macro"],
    threatGroupIds: ["tg_ta505"],
    campaignIds: [],
    internalObservation: false,
    isMassScanner: false,
  },
  {
    id: "ind_005",
    type: "ip",
    value: "203.0.113.77",
    state: "published",
    createdAt: daysAgo(5),
    submittedBy: "u_dani",
    sensitivity: "TLP:AMBER",
    activityClass: "credential_harvesting",
    tags: ["okta-lookalike-mailer", "smishing"],
    threatGroupIds: ["tg_fin7"],
    campaignIds: [],
    internalObservation: false,
    isMassScanner: false,
  },
  {
    id: "ind_006",
    type: "domain",
    value: "update-tenant-prod[.]net",
    state: "provisional",
    createdAt: hoursAgo(1),
    submittedBy: "u_sam",
    sensitivity: "TLP:GREEN",
    activityClass: "unknown",
    tags: [],
    threatGroupIds: [],
    campaignIds: [],
    internalObservation: false,
    isMassScanner: false,
  },
  {
    id: "ind_007",
    type: "ip",
    value: "45.155.205.18",
    state: "published",
    createdAt: daysAgo(9),
    submittedBy: "u_priya",
    sensitivity: "TLP:AMBER",
    activityClass: "exfiltration",
    tags: ["volt-typhoon", "ssh-stagepoint"],
    threatGroupIds: ["tg_volt"],
    campaignIds: ["camp_volt_infra_2025"],
    internalObservation: false,
    isMassScanner: false,
  },
  {
    id: "ind_008",
    type: "url",
    value: "https://cdn-deliv[.]xyz/pay/lure.pdf",
    state: "published",
    createdAt: daysAgo(3),
    submittedBy: "u_dani",
    sensitivity: "TLP:GREEN",
    activityClass: "phishing_infrastructure",
    tags: ["pdf-lure"],
    threatGroupIds: [],
    campaignIds: [],
    internalObservation: false,
    isMassScanner: false,
  },
  {
    id: "ind_009",
    type: "ip",
    value: "8.8.8.8",
    state: "deprecated",
    createdAt: daysAgo(30),
    submittedBy: "u_sam",
    sensitivity: "TLP:CLEAR",
    activityClass: "unknown",
    tags: ["false-positive-historic"],
    threatGroupIds: [],
    campaignIds: [],
    internalObservation: false,
    isMassScanner: false,
  },
];

// ---------- Evidence ----------
// Crafted so the scoring layers exercise: independence weighting, transitive penalty,
// contradicting signals (GreyNoise), recency decay, and analyst assertion weight.
export const seedEvidence: Evidence[] = [
  // ind_001 — APT29 C2 IP, internally observed beaconing
  ev("ev_001a", "ind_001", "network_telemetry", "src_internal_edr", 0.96, hoursAgo(6), "supporting", false, "EDR observed 14 outbound beacons in 24h with 600s jitter to TCP/443. JA3 fingerprint matches APT29 SSL profile."),
  ev("ev_001b", "ind_001", "sigma_match", "src_internal_siem", 0.9, hoursAgo(7), "supporting", false, "Sigma rule sigma_apt29_jitter_beacon fired 14 times across 3 hosts."),
  ev("ev_001c", "ind_001", "campaign_association", "src_mandiant", 0.85, daysAgo(2), "supporting", false, "Mandiant attributes infra to UNC2452 sub-cluster active Q4 2025."),
  ev("ev_001d", "ind_001", "campaign_association", "src_recordedfuture", 0.8, daysAgo(3), "supporting", false, "RF attributes to same NOBELIUM cluster (corroborating Mandiant — same dimension)."),
  ev("ev_001e", "ind_001", "human_analyst_assertion", "src_analyst_priya", 0.92, hoursAgo(5), "supporting", false, "Priya: confirmed lateral movement off this beacon to two privileged workstations."),
  ev("ev_001f", "ind_001", "tls_observation", "src_internal_siem", 0.7, hoursAgo(8), "supporting", false, "TLS cert CN matches NOBELIUM template, valid 90d, issued by R3."),
  ev("ev_001g", "ind_001", "passive_dns", "src_recordedfuture", 0.7, daysAgo(7), "supporting", false, "Passive DNS shows fast-flux behavior, 14 distinct hostnames in 7d."),

  // ind_002 — phishing domain
  ev("ev_002a", "ind_002", "human_analyst_assertion", "src_analyst_priya", 0.9, hoursAgo(20), "supporting", false, "Priya: typosquat on msft-onedrive, lure delivered to 11 finance employees."),
  ev("ev_002b", "ind_002", "network_telemetry", "src_internal_siem", 0.92, hoursAgo(20), "supporting", false, "Email gateway captured 11 deliveries, 3 clicks before block."),
  ev("ev_002c", "ind_002", "whois_record", "src_recordedfuture", 0.7, hoursAgo(22), "supporting", false, "Registered 36h ago via Namecheap, privacy WHOIS."),
  ev("ev_002d", "ind_002", "reputation_assertion", "src_alienvault_otx", 0.5, hoursAgo(18), "supporting", false, "Community: tagged as MSFT-phish by 3 contributors."),
  ev("ev_002e", "ind_002", "campaign_association", "src_mandiant", 0.8, hoursAgo(20), "supporting", false, "Mandiant: matches Q4 NOBELIUM phish wave infrastructure pattern."),

  // ind_003 — internet-wide scanner — heavy contradicting signal from GreyNoise
  ev("ev_003a", "ind_003", "greynoise_classification", "src_greynoise", 0.97, daysAgo(2), "contradicting", false, "GreyNoise classifies as 'benign — Censys research scanner', confirmed mass-scanner."),
  ev("ev_003b", "ind_003", "reputation_assertion", "src_alienvault_otx", 0.5, daysAgo(2), "supporting", false, "OTX community: flagged by 6 contributors as 'scanner'."),
  ev("ev_003c", "ind_003", "network_telemetry", "src_internal_siem", 0.85, daysAgo(2), "supporting", false, "Internal SIEM saw 47 SYN probes against DMZ. Characteristic scanning pattern."),

  // ind_004 — IcedID loader hash
  ev("ev_004a", "ind_004", "sandbox_detonation", "src_sandbox", 0.91, daysAgo(1), "supporting", false, "Triage: Office macro → curl → IcedID loader. Family: IcedID."),
  ev("ev_004b", "ind_004", "yara_match", "src_internal_edr", 0.93, daysAgo(1), "supporting", false, "YARA rule yara_icedid_loader_v3 matched 4 sections."),
  ev("ev_004c", "ind_004", "reputation_assertion", "src_vt", 0.7, daysAgo(1), "supporting", false, "VT: 47/72 AV detections, family IcedID."),
  ev("ev_004d", "ind_004", "malware_association", "src_mandiant", 0.84, daysAgo(2), "supporting", false, "Mandiant: TA505 IcedID variant active across financial services."),
  ev("ev_004e", "ind_004", "infrastructure_overlap", "src_recordedfuture", 0.75, daysAgo(2), "supporting", true, "Bridges via shared C2 with prior TA505 sample.", "ind_001"),

  // ind_005 — credential harvesting
  ev("ev_005a", "ind_005", "human_analyst_assertion", "src_analyst_dani", 0.78, daysAgo(5), "supporting", false, "Daniel: Okta-lookalike phishing kit, sent to ~200 emails internally."),
  ev("ev_005b", "ind_005", "reputation_assertion", "src_recordedfuture", 0.78, daysAgo(5), "supporting", false, "RF: tracked as FIN7 infrastructure cluster."),
  ev("ev_005c", "ind_005", "campaign_association", "src_mandiant", 0.82, daysAgo(5), "supporting", false, "Mandiant: matches FIN7 cred-harvesting cluster active in financial services."),
  ev("ev_005d", "ind_005", "network_telemetry", "src_internal_siem", 0.85, daysAgo(5), "neutral", false, "Email gateway: 200 deliveries, 0 clicks. Blocked by content rule."),

  // ind_006 — provisional, low evidence
  ev("ev_006a", "ind_006", "human_analyst_assertion", "src_analyst_dani", 0.6, hoursAgo(1), "supporting", false, "Sam: 'looks suspicious'. Low specificity submission, queued for peer review."),

  // ind_007 — Volt Typhoon exfil IP
  ev("ev_007a", "ind_007", "campaign_association", "src_mandiant", 0.88, daysAgo(9), "supporting", false, "Mandiant: confirmed Volt Typhoon staging server, used Q3-Q4 2025."),
  ev("ev_007b", "ind_007", "ttp_observation", "src_recordedfuture", 0.82, daysAgo(9), "supporting", false, "Reported as SSH stagepoint, T1071.004."),
  ev("ev_007c", "ind_007", "reputation_assertion", "src_misp_partner", 0.82, daysAgo(8), "supporting", false, "Sector ISAC distributed under TLP:AMBER, 4 confirmed peer encounters."),
  ev("ev_007d", "ind_007", "human_analyst_assertion", "src_analyst_priya", 0.9, daysAgo(8), "supporting", false, "Priya: matches our Volt Typhoon watchlist; no internal observation yet."),

  // ind_008 — pdf lure
  ev("ev_008a", "ind_008", "sandbox_detonation", "src_sandbox", 0.78, daysAgo(3), "supporting", false, "Triage: PDF redirects to credential harvester, no payload."),
  ev("ev_008b", "ind_008", "reputation_assertion", "src_vt", 0.65, daysAgo(3), "supporting", false, "VT: 12/72 detections, phishing category."),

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
    assignedTo: "u_priya",
    createdAt: hoursAgo(6),
    intelligenceRequirementIds: ["ir_apt_targeting_us"],
    indicatorIds: ["ind_001", "ind_002"],
    summary: "14 beacons from finance workstations to APT29-attributed infrastructure. Investigating lateral movement, scoping containment.",
  },
  {
    id: "case_002",
    title: "IcedID loader — Q4 phishing wave",
    status: "open",
    assignedTo: "u_dani",
    createdAt: daysAgo(1),
    intelligenceRequirementIds: ["ir_ransomware_initial_access"],
    indicatorIds: ["ind_004"],
    summary: "Macro-based IcedID loader observed by sandbox. Attribute to TA505. Confirm no executions in environment.",
  },
  {
    id: "case_003",
    title: "Volt Typhoon watchlist hit — no internal observation",
    status: "open",
    assignedTo: "u_priya",
    createdAt: daysAgo(8),
    intelligenceRequirementIds: ["ir_apt_targeting_us"],
    indicatorIds: ["ind_007"],
    summary: "Sector ISAC distribution of Volt Typhoon staging IP. Block at perimeter, monitor for matches.",
  },
  {
    id: "case_004",
    title: "Okta-lookalike phishing — blocked",
    status: "closed_confirmed",
    assignedTo: "u_dani",
    createdAt: daysAgo(5),
    closedAt: daysAgo(4),
    intelligenceRequirementIds: ["ir_ransomware_initial_access"],
    indicatorIds: ["ind_005"],
    summary: "200 deliveries, 0 clicks, email gateway content rule blocked. Confirmed FIN7. No follow-on.",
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
];

// ---------- Audit ----------
export const seedAudit: AuditEntry[] = [
  { id: "a_001", at: hoursAgo(6), actorId: "u_priya", actorKind: "user", action: "indicator.submit", resourceKind: "indicator", resourceId: "ind_001", justification: "EDR beacon detection — NOBELIUM cluster." },
  { id: "a_002", at: hoursAgo(6), actorId: "u_priya", actorKind: "user", action: "evidence.add", resourceKind: "evidence", resourceId: "ev_001a" },
  { id: "a_003", at: hoursAgo(20), actorId: "u_priya", actorKind: "user", action: "indicator.submit", resourceKind: "indicator", resourceId: "ind_002" },
  { id: "a_004", at: hoursAgo(2), actorId: "sp_splunk_export", actorKind: "service_principal", action: "indicator.read", resourceKind: "indicator", resourceId: "ind_001" },
  { id: "a_005", at: daysAgo(1), actorId: "u_dani", actorKind: "user", action: "indicator.submit", resourceKind: "indicator", resourceId: "ind_004" },
  { id: "a_006", at: daysAgo(2), actorId: "u_morgan", actorKind: "user", action: "role.elevate", resourceKind: "user", resourceId: "u_sam", justification: "Promoted SAM to Analyst, completed onboarding." },
  { id: "a_007", at: daysAgo(4), actorId: "u_dani", actorKind: "user", action: "case.update", resourceKind: "case", resourceId: "case_004", justification: "Closed — confirmed FIN7, no follow-on, content rule blocked all deliveries." },
  { id: "a_008", at: daysAgo(15), actorId: "u_priya", actorKind: "user", action: "indicator.deprecate", resourceKind: "indicator", resourceId: "ind_009", justification: "Deprecated 8.8.8.8 — Google DNS, submitted in error." },
  { id: "a_009", at: hoursAgo(1), actorId: "u_sam", actorKind: "user", action: "validation.override", resourceKind: "indicator", resourceId: "ind_006", justification: "Overrode content_too_short — will add detail when investigation matures." },
];
