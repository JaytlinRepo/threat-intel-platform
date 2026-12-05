// Core type system — mirrors §3 (Data Model) of the design doc.
// Evidence is immutable, append-only, sourced, timestamped, with chain of custody.

import type { ScoringParams } from "./scoring-params";

export type IndicatorType =
  | "ip"
  | "domain"
  | "url"
  | "hash_sha256"
  | "hash_md5"
  | "email";

export type ActivityClass =
  | "c2"
  | "scanning"
  | "phishing_infrastructure"
  | "exploit_kit"
  | "credential_harvesting"
  | "malware_distribution"
  | "lateral_movement"
  | "exfiltration"
  | "ddos"
  | "unknown";

export type ClaimType =
  | "resolution"
  | "whois_record"
  | "tls_observation"
  | "sandbox_detonation"
  | "reputation_assertion"
  /** Soft crowd sentiment (e.g. VirusTotal community votes) — distinct from engine reputation_assertion. */
  | "community_reputation"
  | "sigma_match"
  | "yara_match"
  | "network_telemetry"
  | "human_analyst_assertion"
  | "campaign_association"
  | "ttp_observation"
  | "malware_association"
  | "victimology"
  | "infrastructure_overlap"
  | "greynoise_classification"
  | "passive_dns"
  | "vulnerability_metadata"
  | "known_exploited"
  | "exploit_probability"
  /** Provenance: indicator was imported from an uploaded source document. Neutral to scoring. */
  | "document_reference"
  /** Class A corpus membership hit — observed_at is the snapshot clock (§37). */
  | "corpus_membership"
  /** Class A corpus membership miss — attributable absence, not “we didn’t ask”. */
  | "corpus_absence";

export type Sensitivity = "TLP:CLEAR" | "TLP:GREEN" | "TLP:AMBER" | "TLP:AMBER+STRICT" | "TLP:RED";

export type IndicatorState = "provisional" | "published" | "deprecated";

export interface Indicator {
  id: string;
  type: IndicatorType;
  value: string;
  state: IndicatorState;
  createdAt: string;
  submittedBy: string; // user id
  sensitivity: Sensitivity;
  activityClass: ActivityClass;
  tags: string[];
  threatGroupIds: string[];
  campaignIds: string[];
  internalObservation: boolean; // §4.6 — strongest single signal
  internalObservationCount?: number;
  /** A known-bad that BYPASSED a control in-environment (not just seen). The
   *  control-gap signal — escalates harder than a blocked sighting. */
  internalBypassed?: boolean;
  isMassScanner: boolean; // §4.6 — confirmed mass scanner classification
  expiresAt?: string;
  /** Last manual “Refresh from sources” for this indicator (tenant-scoped). */
  lastManualEnrichmentAt?: string;
  /** Analyst- or ingest-authored summary of what this indicator is and why it matters. */
  description?: string;
  /** MITRE ATT&CK technique IDs observed on this indicator (e.g.
   *  ["T1566.001", "T1071.001"]). Resolves to names + tactics via lib/mitre.
   *  Optional — production wires this from tagging on ingest; the prototype
   *  seeds a representative subset. */
  mitreTechniques?: string[];
  /** Soft-delete timestamp — evidence is retained (FK Restrict). */
  deletedAt?: string;
  /** Uploaded report / source document this indicator was imported with (if any). */
  sourceDocumentId?: string;
  /**
   * Dual-control attestation — reviewer signs off on the material judgment.
   * Analyst produces; reviewer attests; both recorded for regulated buyers.
   */
  reviewerSignOff?: {
    reviewerId: string;
    attestedAt: string;
    note?: string;
  };
}

/** Tenant vulnerability — materialized from platform corpora when linked to an indicator. */
export type VulnerabilityGroundingKind = "indicator" | "event" | "case" | "asset";

/** STIX-aligned semantics for how an IOC relates to a CVE in customer context. */
export type IndicatorCveRelationshipType =
  | "indicates_exploitation"
  | "post_exploitation"
  | "vendor_attributed"
  | "investigation_linked"
  | "same_incident";

export type IndicatorCveLinkSource =
  | "vendor_feed"
  | "analyst"
  | "connector_ingest"
  | "case_bundle"
  | "tag_inferred";

/** Explicit tenant link — source of truth for indicator ↔ CVE relationships. */
export interface IndicatorCveLink {
  id: string;
  indicatorId: string;
  cveId: string;
  relationshipType: IndicatorCveRelationshipType;
  source: IndicatorCveLinkSource;
  linkedAt: string;
  linkedBy?: string;
  /** Analyst or vendor confidence in this linkage (0..1). */
  confidence: number;
  /** Free-text context from advisory, analyst note, or connector. */
  context?: string;
  caseId?: string;
  campaignId?: string;
  reportRef?: string;
}

/** Customer signal that surfaced this CVE (scan, IOC, case, asset finding). */
export interface VulnerabilityGrounding {
  kind: VulnerabilityGroundingKind;
  id: string;
  label: string;
  observedAt: string;
}

export interface Vulnerability {
  id: string;
  cveId: string;
  trackedAt: string;
  trackedBy: string;
  sensitivity: Sensitivity;
  description?: string;
  tags: string[];
  /** Indicator sighting(s) that surfaced this CVE in the tenant. */
  groundings: VulnerabilityGrounding[];
  /** IOCs tied to this CVE finding (includes grounding indicators). */
  relatedIndicatorIds: string[];
}

export interface Evidence {
  id: string;
  subjectId: string; // indicator / group / campaign / vulnerability id
  subjectKind: "indicator" | "group" | "campaign" | "vulnerability";
  claimType: ClaimType;
  claimValue: string; // structured payload, displayed as human-readable summary
  sourceId: string;
  sourceConfidence: number; // 0..1, what the source reports
  observedAt: string;
  assertedAt: string;
  validUntil?: string;
  supersedes?: string; // pointer to prior evidence
  isTransitive: boolean; // §3.3
  bridgingEntityId?: string; // when transitive, what bridges
  rawArtifactRef?: string;
  chainOfCustody: ChainOfCustodyEntry[];
  signal: "supporting" | "contradicting" | "neutral"; // direction of contribution
  /** Withdrawal — stamped once; claim body is not rewritten. */
  retractedAt?: string;
  retractedBy?: string;
}

export interface ChainOfCustodyEntry {
  at: string;
  by: string;
  action: string;
}

export type SourceCategory = "feed" | "internal" | "open_source" | "partner" | "human" | "vendor";

export interface Source {
  id: string;
  name: string;
  category: SourceCategory;
  reliability: number; // 0..1, learned per-tenant from ground truth (§4.4)
  agreementWith: Record<string, number>; // correlation matrix entry (§4.2 L2)
  independentDimension: string; // bucket for independence weighting
  description: string;
}

/** The four disposition hypotheses — the "what kind of thing is this" axis,
 *  orthogonal to the severity score. See lib/scoring-disposition.ts. */
export type DispositionClass =
  | "adversary_controlled"
  | "compromised_legitimate_host"
  | "historically_compromised"
  | "benign_misattributed";

export interface DispositionAssessment {
  /** Which of the four hypotheses the evidence confidently supports. */
  class: DispositionClass;
  /** A short, headline-grade characterization — NOT a paragraph. */
  headline: string;
  /** Up to three ranked, deduped driver facts. Narrowed, never a data dump. */
  drivers: string[];
}

/** Temporal shape of a verdict — the explicit TIME structure of its evidence,
 *  so "was bad once" and "is bad now" don't collapse into one scalar. Derived
 *  purely from observation timestamps; never changes the score. See
 *  lib/scoring-temporal.ts. */
export interface TemporalShape {
  /** Earliest observation across all active evidence (ISO). */
  firstSeen: string | null;
  /** Latest observation across all active evidence (ISO). */
  lastSeen: string | null;
  /** Bounds of MALICIOUS (supporting-direction) observations (ISO). */
  firstMaliciousAt: string | null;
  lastMaliciousAt: string | null;
  /** Freshest CLEAN (contradicting-direction) observation (ISO). */
  lastCleanAt: string | null;
  /** The scoring instant this shape was computed against (ISO). */
  asOf: string;
  /** Whole days between the last malicious observation and asOf; null if none. */
  maliciousAgeDays: number | null;
  /** True when the freshest clean read is strictly newer than the last malicious
   *  observation — the malicious signal is historical, superseded in time. */
  cleanSupersedesMalicious: boolean;
}

/** Affirmative remediation — a broad detection-grade clean scan that post-dates
 *  the last malicious observation is positive evidence a past compromise was
 *  cleared, not merely a passive absence. Hosts only; never changes the score.
 *  See lib/scoring-remediation.ts. */
export interface RemediationSignal {
  /** Engines that returned harmless in the clearing scan (breadth of the absence). */
  clearingPanel: number;
  /** ISO of the affirmative clean read that cleared the indicator. */
  clearedAt: string;
  /** ISO of the last malicious observation this clean read superseded. */
  supersededDetectionAt: string;
  /** Whole days the indicator has scanned clean since being cleared. */
  cleanForDays: number;
}

/**
 * Entity-legitimacy prior — a read-only "how established is this host" axis,
 * orthogonal to severity. A domain's registration age is the single legitimacy
 * signal that actually flows into the pure engine (via the RDAP whois_record
 * connector); ASN stability, DNS/mail posture, and commercial top-lists are NOT
 * observed today, so this axis deliberately reads ONLY domain maturity and never
 * invents the rest. Two confident postures; null in the ambiguous middle.
 *
 *   - established          — long on record (≥ ESTABLISHED_MIN_DAYS). Weighs
 *                            AGAINST adversary-ownership: attacker infrastructure
 *                            is typically freshly registered, not a decade-old
 *                            domain. Corroborates a victim/historical reading.
 *   - recently_registered  — freshly registered (≤ RECENT_MAX_DAYS). A classic
 *                            phishing/malware tell; weighs toward suspicion.
 *
 * Purely descriptive: never changes the score. The age SIGNAL already nudges the
 * score inside the RDAP connector; this axis only reads the whois_record back and
 * names the posture — it does not double-count.
 */
export type EntityLegitimacyClass = "established" | "recently_registered";

export interface EntityLegitimacy {
  class: EntityLegitimacyClass;
  /** One-line posture headline. */
  headline: string;
  /** Two-or-three narrowed drivers, not prose. */
  drivers: string[];
  /** ISO day (YYYY-MM-DD) the domain was registered. */
  registeredAt: string;
  /** Whole days on record as of the scoring clock. */
  domainAgeDays: number;
}

export interface Verdict {
  indicatorId: string;
  score: number; // 0..1000
  uncertaintyLow: number;
  uncertaintyHigh: number;
  completeness: number; // 0..1
  decomposition: VerdictFactor[];
  // Layer 2 — per-independent-dimension breakdown (§4.2)
  aggregation: AggregationBreakdown;
  // Layer 3 — assembly math (§4.2 + §4.6)
  assembly: AssemblyBreakdown;
  computedAt: string;
  modelVersion: string;
  flaggedLowConfidence: boolean;
  /** The tunable scoring params in effect when this verdict was computed. Pin
   *  point — together with modelVersion and the evidence, re-derives the exact
   *  score later (reproducible verdict / audit replay). */
  scoringParams?: ScoringParams;
  /** SECOND axis, orthogonal to the severity score: what KIND of thing this is
   *  (adversary-controlled / compromised-legitimate-host / historically-
   *  compromised-remediated / benign-misattributed). Null when no hypothesis
   *  confidently applies — the severity bucket is then the whole story. Purely
   *  descriptive: it never changes the score. See lib/scoring-disposition.ts. */
  disposition?: DispositionAssessment | null;
  /** Temporal shape — first/last-seen span and the malicious-vs-clean time
   *  structure of the evidence. Purely descriptive; never changes the score.
   *  Null when there is no evidence to shape. See lib/scoring-temporal.ts. */
  temporal?: TemporalShape | null;
  /** Affirmative remediation signal — a broad clean scan superseding a prior
   *  detection on a host. Null when absent. Descriptive; never changes the score.
   *  See lib/scoring-remediation.ts. */
  remediation?: RemediationSignal | null;
  /** Entity-legitimacy prior — domain-maturity posture (established vs freshly
   *  registered). Null when age is unknown or in the ambiguous middle band.
   *  Descriptive; never changes the score. See lib/scoring-legitimacy.ts. */
  legitimacy?: EntityLegitimacy | null;
}

export interface AggregationBreakdown {
  /** Independent dimensions detected (e.g., "commercial-feeds", "internal", "direct-observation"). */
  dimensions: AggregationDimension[];
  /** Effective number of independent observations after correlation discounting. */
  effectiveN: number;
  /** Raw factor count before discounting — how much echo was collapsed. */
  rawN: number;
  /** Disagreement coefficient 0..1; high = sources contradict each other. */
  disagreement: number;
  /** Final contribution sum after independence weighting. */
  weightedTotal: number;
  /** What the total would have been with naive summation — surface the correction. */
  naiveTotal: number;
}

export interface AggregationDimension {
  dimension: string;
  factors: number;       // how many factors fell into this bucket
  topContribution: number; // strongest factor's signed contribution (counts at 1.0×)
  discountedTotal: number; // total after 1.0, 0.5, 0.25, ... discounting AND cross-dimension correlation discount
  effectiveN: number;     // 1 + 0.5 + 0.25 + ... = how many "independent" votes this dimension produced
  /** Cross-dimension de-corroboration applied 0..1: how much this malicious-direction
   *  dimension was discounted because it correlates (Source.agreementWith) with a
   *  stronger same-direction dimension already counted — two feeds that trace to the
   *  same upstream reporting are one vote, not two. 0 (or absent) = counted in full. */
  correlationDiscount?: number;
}

export interface AssemblyBreakdown {
  /** Starting score before evidence is applied. */
  base: number;
  /** Contribution of aggregated evidence * mapping coefficient. */
  evidenceDelta: number;
  /** Internal-observation bonus (§4.6 — near-vetoes noise classification). */
  internalObservationBonus: number;
  /** CVE linkage urgency bonus when indicator is tied to KEV / exploitation context. */
  cveLinkBonus: number;
  /** Slight boost when every directional source agrees malicious (≥2, none oppose). */
  unanimousMaliciousBonus: number;
  /** Layer-3 dampening when sources split on malicious vs clean (1.0 = unanimous). */
  sourceConsensusMultiplier: number;
  /** Mass-scanner ceiling applied (§4.6) — pre-clamp score that was reduced. */
  massScannerCeiling: number | null;
  /** Known-infrastructure ceiling — pre-clamp score reduced because the indicator
   *  is known shared infra (public resolver, DNS root/NTP, captive-portal host) and
   *  the only malicious pull is soft external chatter. A relevance/noise cap like
   *  the mass-scanner ceiling; lifted by tenant threat or hard curated malware/C2. */
  knownInfraCeiling: number | null;
  /** Tor-exit ceiling — pre-clamp score reduced because the IP is a Tor exit node
   *  (shared, dual-use infra) and no hard dedicated-malice verdict (curated
   *  malware/C2, GSB, OpenPhish) or tenant threat lifts it. A relevance cap like
   *  the mass-scanner/known-infra ceilings: keeps a Tor exit out of the maxed
   *  critical band that's reserved for confirmed dedicated malicious infra. */
  torExitCeiling: number | null;
  /** Benign-consensus ceiling — pre-clamp score reduced to a benign floor when
   *  detection-grade sources say clean and the malicious pull is all soft noise. */
  benignConsensusCeiling: number | null;
  /** Malware-dropper URL floor — pre-floor score raised to the high band for a
   *  raw-IP host serving an arch-named binary / dropper script (structural). */
  dropperUrlFloor: number | null;
  /** Authoritative-verdict floor — pre-floor score raised because a hard verdict
   *  source (curated malware/C2 attribution, Google Safe Browsing, OpenPhish)
   *  named this indicator. A single authoritative determination shouldn't sit
   *  below its band just because it lacks a second corroborating stance. */
  authoritativeVerdictFloor: number | null;
  /** Composable malicious-evidence floor — pre-floor score raised because a file
   *  hash carried first-party malicious evidence: a MEANINGFUL VT AV consensus
   *  (≥3 engines AND ≥8% of the panel) and/or a MALICIOUS sandbox detonation
   *  (observed behavior or extracted C2). The band is set by the number of
   *  INDEPENDENT such dimensions — one → high (500), two → critical (800) — so no
   *  single mechanism can flat-step a hash to critical. Null when the floor did
   *  not set the band. */
  maliciousEvidenceFloor: number | null;
  /** How many INDEPENDENT malicious-evidence dimensions produced the floor above
   *  (1 = single VT consensus or single detonation → high; 2 = both agree →
   *  critical). Null when the floor did not fire. Confidence is coupled to this: a
   *  single-dimension floor caps confidence lower than a corroborated one. */
  maliciousFloorCorroborators: number | null;
  /** VirusTotal source confidence of the dominant detection when the floor was set
   *  by a LONE STRONG AV consensus (climbs ~0.5 → 0.95 with the deciding-engine
   *  count). Threaded so confidence tracks the underlying consensus strength within
   *  the single-dimension cap instead of pinning flat. Null unless a lone strong
   *  consensus set the band. */
  maliciousFloorSourceConfidence: number | null;
  /** IP composable malicious-REPUTATION floor — pre-floor score raised to HIGH
   *  because an IP carried three INDEPENDENT agreeing reputation dimensions:
   *  AbuseIPDB high-confidence abuse (≥90%), a STRONG VirusTotal multi-engine
   *  detection, and a GreyNoise MALICIOUS classification (not a benign scanner).
   *  Caps at high — reputation is softer than first-party observation, so unlike
   *  the hash floor it never reaches critical. Null when the floor did not fire. */
  ipReputationFloor: number | null;
  /** How many INDEPENDENT reputation dimensions produced the IP floor above
   *  (always 3 when it fires). Null when the floor did not fire. */
  ipReputationFloorDimensions: number | null;
  /** IP corroborated-reputation MEDIUM floor — pre-floor score raised to MEDIUM
   *  ("investigate") because either the independent-dimension corroboration
   *  threshold was met (2 strong OR 3 moderate dims, tolerating a dissenting benign
   *  scanner) or a lone MAXIMAL AbuseIPDB (100%) row was present. Softer than
   *  ipReputationFloor (medium, not high). Null when the floor did not fire. */
  ipCorroboratedFloor: number | null;
  /** True when an overwhelming clean AV majority (e.g. 89-of-91 vendors "not bad")
   *  established high certainty about the true state. Does NOT change the score —
   *  a real minority flag keeps it — but lifts confidence (full completeness +
   *  exemption from the per-bucket model-reliability cap). */
  cleanConsensusCertainty: boolean;
  /** Pre-dampener score when the failed-disposition dampener fired — AbuseIPDB
   *  report comments identified the activity as brute-force/scanning that is
   *  blocked/failing, so severity was scaled down (not capped). null otherwise. */
  dispositionDampener: number | null;
  /** Final score after clamp to [0, 1000]. */
  finalScore: number;
}

export interface VerdictFactor {
  evidenceId: string;
  claimType: ClaimType;
  sourceId: string;
  contribution: number; // signed
  weight: number;
  recencyMultiplier: number;
  explanation: string;
}

export type Bucket = "critical" | "high" | "medium" | "low" | "benign" | "unknown";

export type ControlKind = "edr" | "siem" | "ngfw" | "email_gateway" | "proxy" | "dns_security" | "soar";

export type BypassCause =
  | "deployment_failure"
  | "coverage_gap"
  | "timing_gap"
  | "control_failure"
  | "policy_override"
  | "not_applicable";

export type DispositionOutcome = "blocked" | "bypassed" | "no_encounter" | "pending" | "false_positive";

export interface Disposition {
  id: string;
  indicatorId: string;
  controlId: string;
  controlKind: ControlKind;
  deployedAt: string;
  outcome: DispositionOutcome;
  bypassCause?: BypassCause;
  analystConfirmed: boolean;
  /**
   * Actor kind that recorded this disposition — mirrors AuditEntry.actorKind.
   * Present because analystConfirmed cannot separate provenance: it is set to
   * false by connector telemetry, human-provisional entries, AND agent writes
   * alike, so an agent-recorded label and an unconfirmed human label are
   * otherwise indistinguishable in this row. Absent on legacy rows (treat as
   * "user"). Written on the Disposition.payload JSON column — no migration.
   */
  recordedByKind?: "user" | "service_principal";
  encounterCount: number;
  blockCount: number;
  lastEncounterAt?: string;
  notes?: string;
}

/** Tenant asset inventory — Layer 1 org context for threat-to-asset correlation. */
export type AssetExposure = "internet" | "internal" | "partner_only";
export type AssetCriticality = "routine" | "elevated" | "critical";
export type AssetKind = "application" | "server" | "identity" | "network";

export interface TenantAsset {
  id: string;
  name: string;
  kind: AssetKind;
  exposure: AssetExposure;
  criticality: AssetCriticality;
  /** Business function this asset supports (mission mapping). */
  businessService: string;
  /** Hostnames, tags, or keywords used to correlate indicators. */
  matchKeys: string[];
}

export interface IndicatorAssetMatch {
  asset: TenantAsset;
  matchReason: string;
}

export interface IndicatorOrgContext {
  matchedAssets: IndicatorAssetMatch[];
  exposureSummary: string;
  criticalServiceHit: boolean;
}

// §9.2 — six resolution states. Legacy "in_progress" / "closed_*" values are
// retained as aliases for back-compat with older seed data; new cases use the
// full vocabulary below.
export type CaseStatus =
  // Active states
  | "open"                       // under investigation
  | "in_progress"                // legacy alias for open + actively worked
  | "suspended"                  // waiting on external action
  // Resolved states (§9.2)
  | "resolved_true_positive"
  | "resolved_false_positive"
  | "resolved_benign_true"        // real activity, not malicious
  | "resolved_scope_changed"     // case rescoped; linked successor
  // Legacy
  | "closed_confirmed"           // legacy alias for resolved_true_positive
  | "closed_false_positive"      // legacy alias for resolved_false_positive
  | "closed_no_action"           // legacy alias for resolved_benign_true
  // Inactive
  | "cold";                       // aged out, reactivatable

export type CaseSeverity = "routine" | "elevated" | "critical";

// §9.8 — case templates as starting points
export type CaseTemplateKind =
  | "phishing_infrastructure"
  | "ransomware_indicator"
  | "nation_state_activity"
  | "supply_chain_compromise"
  | "insider_threat";

export interface CaseNote {
  id: string;
  at: string;
  authorId: string;
  body: string;
  // @-mentioned user ids extracted from body (§9.5)
  mentions: string[];
}

export type CaseActionKind =
  | "indicator_pushed_blocklist"
  | "hunt_query_deployed"
  | "ticket_opened"
  | "alert_escalated"
  | "partner_notified"
  | "evidence_added"
  | "disposition_marked";

export interface CaseAction {
  id: string;
  at: string;
  actorId: string;
  kind: CaseActionKind;
  description: string;
  /** What happened — outcome surfaced inline. */
  outcome?: string;
}

export type CaseTimelineKind =
  | "case_created"
  | "case_state_change"
  | "indicator_added"
  | "evidence_added"
  | "note_added"
  | "action_taken"
  | "disposition_received"
  | "handoff";

export interface CaseTimelineEntry {
  id: string;
  at: string;
  kind: CaseTimelineKind;
  actorId?: string;
  summary: string;
}

export interface Case {
  id: string;
  title: string;
  status: CaseStatus;
  severity: CaseSeverity;
  assignedTo: string;
  /** Additional collaborators (§9.5). */
  collaboratorIds?: string[];
  /** Read-only observers (§9.5). */
  observerIds?: string[];
  templateKind?: CaseTemplateKind;
  createdAt: string;
  closedAt?: string;
  /** Resolution reasoning (required on transition to a resolved_* state). */
  resolutionNote?: string;
  /** If this case was scope-changed, pointer to the successor. */
  succeededByCaseId?: string;
  intelligenceRequirementIds: string[];
  indicatorIds: string[];
  summary: string;
  notes?: CaseNote[];
  actions?: CaseAction[];
  timeline?: CaseTimelineEntry[];
}

export interface IntelligenceRequirement {
  id: string;
  pir: string; // priority intelligence requirement name
  description: string;
  priority: "p0" | "p1" | "p2";
  owner: string;
  active: boolean;
  /** Match rule — declarative DSL evaluated against every indicator to decide
   *  whether it answers this requirement. Optional during migration: when
   *  absent, the matcher falls back to a legacy hardcoded heuristic. New IRs
   *  authored through the admin UI always carry a rule. */
  matchRule?: IRMatchRule;
}

/** Match-rule combinator + conditions. Real CTI products (Sentinel analytic
 *  rules, Splunk ES correlations) use this exact shape; authorable by a CTI
 *  lead, not just an engineer.
 *
 *  Design rule: every condition kind describes an INTRINSIC property of the
 *  indicator — what the indicator is, what it's attributed to, what behaviour
 *  it represents. Conditions never describe operational state inside the
 *  customer's environment (was-blocked, internally-observed, encounter-count)
 *  because that data flows the other direction: the customer tells us. The
 *  platform tells the customer what the indicator is; the customer overlays
 *  their operational reality at query time. */
export interface IRMatchRule {
  combinator: "AND" | "OR";
  conditions: IRCondition[];
}

export type IRCondition =
  | { kind: "threat_group_in"; values: string[] }
  | { kind: "activity_class_in"; values: ActivityClass[] }
  | { kind: "technique_in"; values: string[] }
  | { kind: "tag_in"; values: string[] }
  | { kind: "indicator_type_in"; values: IndicatorType[] }
  | { kind: "cve_linked" }
  | { kind: "kev_linked" };

export interface ThreatGroup {
  id: string;
  canonicalName: string;
  aliases: string[];
  motivation: string;
  origin: string;
  active: boolean;
  /** MITRE ATT&CK techniques the group is known to use (the inverse of the
   *  per-indicator mitreTechniques field — Group → Techniques mapping, same
   *  shape MITRE's STIX bundle uses for Group objects). Resolves to names +
   *  tactics via lib/mitre. Optional during migration. */
  attackTechniques?: string[];
}

export interface Campaign {
  id: string;
  name: string;
  threatGroupId?: string;
  startedAt: string;
  endedAt?: string;
  summary: string;
}

// Three roles. User does the work. Developer matches User operationally and
// unlocks the API catalog. Admin gets settings + security configuration on top.
// Position title (free text on /profile/account) carries the "what's your job"
// identity; role carries permissions.
export type Role = "user" | "admin" | "developer";

export interface User {
  id: string;
  fullName: string;
  email: string;
  /** Platform role — drives RBAC. Assigned by an admin; not user-editable. */
  role: Role;
  /** Free-text organization position / job title (e.g. "Threat Intel Analyst II",
   *  "Director, Security Operations"). User-editable on /profile/account. */
  positionTitle?: string;
  team: string;
  /** Per-user read permission. Admin role implies true. Default on when unset. */
  canRead?: boolean;
  /** Per-user edit permission. Admin role implies true. Default on when unset. */
  canEdit?: boolean;
  /** Per-user submit permission. Admin role implies true regardless. Default
   *  false for newly-created users; an admin grants it on /profile/team/members. */
  canSubmitIndicators?: boolean;
  /**
   * When true (and DEMO_LOGIN_USER_FLAGS=1 on the deployment), this user may
   * open enterprise demo personas even if DEMO_LOGIN_ENABLED=0.
   */
  canAccessDemoLogin?: boolean;
  /**
   * When true, this user may write and publish on the public News Blog tab.
   * Independent of Role — tenant Admin does not imply write.
   */
  canPublishBlog?: boolean;
  qualityScore?: number; // §6.6
  overrideRate?: number;
  /** When consortium hub is enabled: hub operators see cross-partner rollups;
   *  participant users are scoped to this workspace only. */
  workspaceId?: string;
  isHubOperator?: boolean;
  /** Postgres tenant row — set when hydrated from persistence. */
  tenantId?: string;
}

// ── Optional consortium hub (multi-partner / ISAC operator mode) ──

export interface TenantFeatures {
  /** Hub operator runs multiple isolated partner workspaces and sees
   *  cross-partner observation rollups in-platform. Off by default. */
  consortiumHub: boolean;
  /** Sales-led seat catalog + soft overage billing (Postgres JSON). */
  enterpriseBilling?: {
    tier: "pro" | "max";
    seats: number;
    stripeCustomerId?: string;
  };
}

/** Isolated partner environment — Splunk/SIEM connectors and observations
 *  are scoped here. Partners cannot see other workspaces. */
export interface Workspace {
  id: string;
  name: string;
  /** Short label for chips and rollups. */
  slug: string;
  active: boolean;
}

/** Per-workspace observation of an indicator value (from partner SIEM/EDR).
 *  Hub operators aggregate these; participant users see only their row.
 *  Multiple rows per workspace are allowed — one per ingest integration. */
export interface WorkspaceObservation {
  id: string;
  workspaceId: string;
  indicatorType: IndicatorType;
  indicatorValue: string;
  observed: boolean;
  encounterCount: number;
  firstObservedAt?: string;
  lastObservedAt?: string;
  dispositionOutcome?: DispositionOutcome;
  /** Mapped platform bypass taxonomy (from nativeBypassCause + integration mapping). */
  bypassCause?: BypassCause;
  /** Connector that produced this encounter row. */
  integrationId?: string;
  /** Mapped platform source (e.g. src_internal_siem). */
  sourceId?: string;
}

export type AuditAction =
  | "indicator.read"
  | "indicator.submit"
  | "indicator.update"
  | "indicator.promote"
  | "indicator.enrich"
  | "indicator.deprecate"
  | "evidence.add"
  | "verdict.recompute"
  | "case.create"
  | "case.update"
  | "case.state_change"
  | "case.note_added"
  | "disposition.update"
  | "role.elevate"
  | "user.profile_update"
  | "user.password_change"
  | "user.notification_preferences_update"
  | "validation.override"
  | "auth.login"
  | "legal.accept"
  | "ir.match_rule_updated"
  | "ir.created"
  | "ir.updated"
  | "threat_group.update"
  | "campaign.update"
  | "campaign.delete"
  | "integration.push"
  | "verdict.viewed"
  | "verdict.exported"
  | "verdict.overridden"
  | "verdict.reviewer_attested";

export interface AuditEntry {
  id: string;
  at: string;
  actorId: string;
  actorKind: "user" | "service_principal";
  action: AuditAction;
  resourceKind: string;
  resourceId: string;
  justification?: string;
  sourceIp?: string;
  /** Scoring engine version when the action concerns a verdict. */
  modelVersion?: string;
}

// Platform event log — analyst-facing companion to AuditEntry. Audit answers
// "who did what" (closed vocabulary, compliance). Events answer "what changed
// lately" with denormalized payloads so consumers render without re-querying
// the store. Kinds are PAST-TENSE verbs — distinct from AuditAction.

export type EventScopeKind =
  | "indicator"
  | "case"
  | "vulnerability"
  | "source"
  | "integration"
  | "service_principal"
  | "webhook"
  | "verdict";

export interface EventScope {
  kind: EventScopeKind;
  id: string;
}

export type EventKind =
  | "indicator.submitted"
  | "indicator.promoted"
  | "indicator.deprecated"
  | "indicator.enriched"
  | "case.created"
  | "case.state_changed"
  | "case.note_added"
  | "disposition.received"
  | "source.reliability_changed"
  | "integration.paused"
  | "integration.resumed"
  | "service_principal.added"
  | "service_principal.revoked"
  | "webhook.added"
  | "webhook.removed"
  | "vulnerability.ingested"
  | "verdict.computed"
  | "verdict.recomputed";

export interface IndicatorSubmittedPayload {
  indicatorId: string;
  indicatorType: IndicatorType;
  valueRedacted: string;
  verdictScore: number;
}

export interface IndicatorPromotedPayload {
  indicatorId: string;
  fromState: IndicatorState;
  toState: IndicatorState;
}

export interface IndicatorEnrichedPayload {
  indicatorId: string;
  sourcesQueried: number;
  claimsAttached: number;
  durationMs: number;
}

export interface CaseCreatedPayload {
  caseId: string;
  indicatorIds: string[];
  severity: CaseSeverity;
}

export interface CaseStateChangedPayload {
  caseId: string;
  from: CaseStatus;
  to: CaseStatus;
}

export interface CaseNoteAddedPayload {
  caseId: string;
  noteId: string;
  mentions: string[];
}

export interface DispositionReceivedPayload {
  indicatorId: string;
  outcome: DispositionOutcome;
  bypassCause?: BypassCause;
  verdictScoreAtTime: number;
  /**
   * Actor kind that produced this disposition event — mirrors
   * AuditEntry.actorKind. The calibration bridge turns these events into
   * LabeledOutcomes; without this marker, agent-recorded labels silently mix
   * into human ground truth (analystConfirmed cannot separate them). Absent on
   * legacy events (treat as "user"). Carried on PlatformEvent.payload JSON — no
   * migration.
   */
  recordedByKind?: "user" | "service_principal";
}

export interface SourceReliabilityChangedPayload {
  sourceId: string;
  from: number;
  to: number;
  delta: number;
}

export interface IntegrationStatusPayload {
  integrationId: string;
}

export interface ServicePrincipalPayload {
  servicePrincipalId: string;
}

export interface WebhookPayload {
  webhookId: string;
}

export interface VulnerabilityIngestedPayload {
  vulnerabilityId: string;
  cveId: string;
  connectorLabel?: string;
}

export interface VerdictComputedPayload {
  verdictId: string;
  observableType: string;
  observableValue: string;
  score: number;
  engineVersion: string;
  previousScore?: number;
}

export type PlatformEvent =
  | ({ kind: "indicator.submitted"; payload: IndicatorSubmittedPayload } & EventEnvelope)
  | ({ kind: "indicator.promoted"; payload: IndicatorPromotedPayload } & EventEnvelope)
  | ({ kind: "indicator.deprecated"; payload: IndicatorPromotedPayload } & EventEnvelope)
  | ({ kind: "indicator.enriched"; payload: IndicatorEnrichedPayload } & EventEnvelope)
  | ({ kind: "case.created"; payload: CaseCreatedPayload } & EventEnvelope)
  | ({ kind: "case.state_changed"; payload: CaseStateChangedPayload } & EventEnvelope)
  | ({ kind: "case.note_added"; payload: CaseNoteAddedPayload } & EventEnvelope)
  | ({ kind: "disposition.received"; payload: DispositionReceivedPayload } & EventEnvelope)
  | ({ kind: "source.reliability_changed"; payload: SourceReliabilityChangedPayload } & EventEnvelope)
  | ({ kind: "integration.paused"; payload: IntegrationStatusPayload } & EventEnvelope)
  | ({ kind: "integration.resumed"; payload: IntegrationStatusPayload } & EventEnvelope)
  | ({ kind: "service_principal.added"; payload: ServicePrincipalPayload } & EventEnvelope)
  | ({ kind: "service_principal.revoked"; payload: ServicePrincipalPayload } & EventEnvelope)
  | ({ kind: "webhook.added"; payload: WebhookPayload } & EventEnvelope)
  | ({ kind: "webhook.removed"; payload: WebhookPayload } & EventEnvelope)
  | ({ kind: "vulnerability.ingested"; payload: VulnerabilityIngestedPayload } & EventEnvelope)
  | ({ kind: "verdict.computed"; payload: VerdictComputedPayload } & EventEnvelope)
  | ({ kind: "verdict.recomputed"; payload: VerdictComputedPayload } & EventEnvelope);

interface EventEnvelope {
  id: string;
  at: string;
  /** Absent for system events (e.g. source.reliability_changed from a background job). */
  actorId?: string;
  scope: EventScope;
}

// Submission flow types — §6
export interface SubmissionDraft {
  indicatorType: IndicatorType;
  value: string;
  sourceOfObservation: SourceOfObservation;
  contextOfObservation: string;
  activityTags: string[];
  corroboratingEvidence: string;
  sensitivity: Sensitivity;
  /** When set, submission is tied to an uploaded SourceDocument. */
  sourceDocumentId?: string;
}

export type SourceOfObservation =
  | "siem_alert"
  | "edr_detection"
  | "threat_intel_feed"
  | "partner_share"
  | "external_report"
  | "manual_research";

/** How a set of indicators arrived together (Workbench Groups). */
export type IndicatorGroupArrivalKind = "report" | "bulk";

/**
 * Inbound uploaded report / paste bulk — co-arrival batch for Workbench Groups.
 * Distinct from outbound IndicatorReport exports and from Intelligence Clusters
 * (evidence-bridge associations).
 */
export interface SourceDocument {
  id: string;
  filename: string;
  mimeType?: string;
  byteSize: number;
  /** Deterministic fingerprint of file text (prototype; not cryptographic SHA-256). */
  contentFingerprint: string;
  uploadedBy: string;
  uploadedAt: string;
  sourceOfObservation: SourceOfObservation;
  /** Report file upload vs paste/shared-context bulk submit. */
  arrivalKind: IndicatorGroupArrivalKind;
  /** Indicators submitted from this document (membership index). */
  indicatorIds: string[];
  /** Short preview of file text for analyst re-open (capped). */
  textPreview?: string;
  /**
   * Pointer to stored file bytes. Prototype: `idb:tenant/...`.
   * Production: Azure Blob URI / path under the tenant prefix.
   */
  storageRef?: string;
}

export type ValidationSeverity = "block" | "warn" | "info";

export interface ValidationFinding {
  layer: 1 | 2 | 3;
  severity: ValidationSeverity;
  field?: keyof SubmissionDraft;
  code: string;
  message: string;
  overridable: boolean;
  overridden?: boolean;
}

export interface GapQuestion {
  id: string;
  field: string;
  question: string;
  options?: string[];
  answer?: string;
  markedUnknown?: boolean;
  unknownReason?: string;
}

// UI helpers
export interface RelevanceComponents {
  internalObservation: number;
  irAlignment: number;
  threatProfileFit: number;
  activityCharacter: number;
  recency: number;
  assetCriticality: number;
  sourceAgreement: number;
  /** CVE / KEV linkage urgency (0..1). */
  cveUrgency: number;
  total: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Integrations (§2.3 / §2.4 / §5.4 — bidirectional plumbing)

export type IntegrationCategory =
  | "detection_response"   // SIEM, EDR, NGFW, email gateway, proxy, DNS
  | "threat_intel"         // Commercial feeds, OSINT, partner ISAC, vendor, sandbox
  | "organizational_context" // CMDB, asset inventory, mission mapping
  | "identity"             // IdP (Entra ID, Okta, SAML, OIDC)
  | "audit_destination";   // Where audit logs ship to (customer-owned)

// One enum across all integration types — easier to switch over.
export type IntegrationKind =
  // detection_response
  | "splunk_es"
  | "defender_xdr"
  | "panorama"
  | "proofpoint_tap"
  | "zscaler_zia"
  | "cisco_umbrella"
  | "crowdstrike_falcon"
  | "sentinelone"
  | "qradar"
  | "elastic_security"
  | "microsoft_sentinel"
  // organizational_context
  | "servicenow_cmdb"
  // threat_intel
  | "mandiant"
  | "recorded_future"
  | "alienvault_otx"
  | "virustotal"
  | "greynoise"
  | "abuseipdb"
  | "shodan"
  | "hatching_triage"
  | "sector_isac"
  | "abuse_ch"
  | "misp"
  | "rdap"
  | "crt_sh"
  | "openphish"
  | "google_safe_browsing"
  | "circl_hashlookup"
  | "tor_exit"
  // identity
  | "entra_id"
  | "okta"
  | "generic_saml"
  | "generic_oidc"
  // audit_destination
  | "azure_log_analytics"
  | "splunk_hec"
  | "aws_cloudwatch"
  | "datadog";

export type IntegrationStatus =
  | "healthy"           // last sync successful, within expected cadence
  | "degraded"          // slow / partial / intermittent failures
  | "disconnected"      // auth failed / endpoint down / token expired
  | "paused"            // user-paused (intentional)
  | "never_configured"; // in the catalog, not yet set up

// Controls what the platform pushes per indicator.
// Indicator severity is the gate; severity below threshold doesn't push.
export type PushAction = "block" | "monitor" | "alert" | "none";

export interface Integration {
  id: string;
  kind: IntegrationKind;
  category: IntegrationCategory;
  /** User-facing display name. */
  displayName: string;
  /** Vendor (e.g., "Microsoft", "Palo Alto Networks"). */
  vendor: string;
  status: IntegrationStatus;

  /** Whether auth credentials are stored in the tenant's secret store. */
  authConfigured: boolean;

  /** Outbound (push) cadence — for D&R + audit. */
  pushIntervalSeconds?: number;
  /** Inbound (pull) cadence — for D&R telemetry + threat-intel feeds. */
  pullIntervalSeconds?: number;

  lastPushAt?: string;
  lastPullAt?: string;
  /** Circuit-breaker-lite: set when a pull hits a vendor rate limit, from the
   *  outcome's `retryAfterSeconds`. The scheduler skips this integration until
   *  this time passes instead of retrying every cron tick. */
  rateLimitedUntil?: string;

  // 24h counters
  pushCount24h: number;
  pullCount24h: number;
  errorCount24h: number;

  // D&R-specific push config
  pushSeverityThreshold?: Bucket;  // critical | high | medium | ...
  pushTlpCeiling?: Sensitivity;     // don't push above TLP:AMBER, etc.
  pushAction?: PushAction;          // block / monitor / alert
  // Bypass cause mapping: when this connector reports a bypass, how do its
  // native cause codes map to our enumerated BypassCause taxonomy?
  bypassCauseMapping?: Record<string, BypassCause>;

  /** Consortium hub — scopes D&R telemetry pulls to one partner workspace. */
  workspaceId?: string;

  // Feed-specific config
  pollIntervalMinutes?: number;     // threat intel feeds
  quotaUsedPct?: number;            // some feeds report quota
  claimTypeMapping?: Record<string, ClaimType>; // feed schema → our schema

  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

// Per-integration sync history — one event per push or pull.
export interface IntegrationSyncEvent {
  id: string;
  integrationId: string;
  at: string;
  direction: "push" | "pull";
  outcome: "success" | "partial" | "failure";
  durationMs: number;
  recordCount?: number;
  errorMessage?: string;
  // When a pull derived bypass-cause data, the breakdown lands here.
  derivedBypassCauses?: Partial<Record<BypassCause, number>>;
}

// Customer-owned API access tokens. §7.8.
export interface ServicePrincipal {
  id: string;
  name: string;
  /** Purpose / what calls this. Surfaced in audit attribution. */
  purpose: string;
  /** Role scope — what the principal is allowed to do. */
  role: Role;
  status: "active" | "revoked" | "expired";

  createdAt: string;
  createdBy: string;
  expiresAt?: string;
  lastUsedAt?: string;
  lastUsedIp?: string;
  secretRotatedAt?: string;
  callsLast7d: number;
}

/** Per-user API token for scripting against the platform REST API. §7.8 */
export interface PersonalApiKey {
  id: string;
  userId: string;
  /** User-facing label, e.g. "local triage script". */
  name: string;
  /** Display prefix — full secret shown once at creation. */
  prefix: string;
  /** Access surface this token unlocks: REST API or MCP. Never both. */
  kind: "api" | "mcp";
  status: "active" | "revoked";
  createdAt: string;
  expiresAt?: string;
  lastUsedAt?: string;
  lastUsedIp?: string;
}

/** Dimension an analyst can combine when defining a custom cluster rule. */
export type ClusterDimension =
  | "shared_threat_group"
  | "shared_campaign"
  | "shared_activity_class"
  | "shared_indicator_type"
  | "shared_mitre_technique"
  | "shared_tag"
  | "internal_observation"
  | "shared_source_high_reliability"
  | "shared_tls_cert_template"
  | "shared_passive_dns_pool"
  | "shared_whois_registrar"
  | "shared_ja3_profile"
  | "within_7_days"
  | "within_30_days";

/** Saved cluster rule — materialized at render time from tenant indicators. */
export interface ClusterDefinition {
  id: string;
  name: string;
  description?: string;
  /** AND-combined dimensions; at least one non-time dimension required. */
  dimensions: ClusterDimension[];
  minMembers: number;
  createdBy: string;
  createdAt: string;
}

/** Personal = creator only; team = visible to all tenant analysts. */
export type SearchScope = "personal" | "team";

/** Analyst-pinned search — stores a structured query snapshot plus optional NL label. */
export interface SavedSearch {
  id: string;
  name: string;
  scope?: SearchScope;
  createdBy: string;
  createdAt: string;
  /** Original smart-search bar input, when the query started from NL. */
  naturalLanguage?: string;
  query: {
    text?: string;
    types: IndicatorType[];
    activities: ActivityClass[];
    sourceCategories: SourceCategory[];
    internalOnly?: boolean;
    massScanner?: boolean;
    scoreMin?: number;
    scoreMax?: number;
    states?: IndicatorState[];
    observedWithinDays?: number;
    threatGroupIds?: string[];
    tags?: string[];
    unboundTerms: string[];
  };
}

/** Curated IOC values or a saved-search alert the analyst monitors. */
export interface Watchlist {
  id: string;
  name: string;
  description?: string;
  scope?: SearchScope;
  /** Value-list watchlists — matches inventory on value equality. */
  values: string[];
  /** Query watchlist — runs a structured search + optional score floor. */
  query?: SavedSearch["query"];
  naturalLanguage?: string;
  savedSearchId?: string;
  /** Verdict score floor (0–1000) for query watchlists. */
  matchThresholdScore?: number;
  /** Indicators created after this timestamp count as "new" queue hits. */
  lastAcknowledgedAt?: string;
  createdBy: string;
  createdAt: string;
}

export type WebhookEventType =
  | "indicator.created"
  | "indicator.promoted"
  | "indicator.deprecated"
  | "evidence.added"
  | "verdict.computed"
  | "verdict.recomputed"
  | "disposition.updated"
  | "case.created"
  | "case.closed"
  | "source.reliability_changed";

export interface WebhookSubscription {
  id: string;
  name: string;
  url: string;
  events: WebhookEventType[];
  status: "active" | "paused" | "failing";
  createdAt: string;
  createdBy: string;
  lastDeliveredAt?: string;
  deliveriesLast24h: number;
  failuresLast24h: number;
  /** Platform-issued signing secret. Customer verifies signature on receipt. */
  signingSecretSet: boolean;
}

export interface AuditDestination {
  id: string;
  kind: "azure_log_analytics" | "splunk_hec" | "aws_cloudwatch" | "datadog";
  workspaceId?: string;
  endpoint?: string;
  status: IntegrationStatus;
  lastEventAt?: string;
  eventsLast24h: number;
  failuresLast24h: number;
  /** Retention in the destination (customer's policy). */
  retentionDays: number;
  configuredAt: string;
}

export interface IdpGroupRoleMapping {
  groupName: string;
  role: Role;
}

export interface IdpConfig {
  kind: "entra_id" | "okta" | "generic_saml" | "generic_oidc";
  tenantOrDomain: string;
  /** SCIM provisioning endpoint configured + token set. */
  scimEndpointConfigured: boolean;
  groupRoleMappings: IdpGroupRoleMapping[];
  /** PIM-style just-in-time elevation rules (§7.5). */
  pimEnabled: boolean;
  lastSyncAt?: string;
  status: IntegrationStatus;
}
