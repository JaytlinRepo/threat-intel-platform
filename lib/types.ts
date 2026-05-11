// Core type system — mirrors §3 (Data Model) of the design doc.
// Evidence is immutable, append-only, sourced, timestamped, with chain of custody.

export type IndicatorType = "ip" | "domain" | "url" | "hash_sha256" | "hash_md5" | "email";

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
  | "passive_dns";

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
  isMassScanner: boolean; // §4.6 — confirmed mass scanner classification
  expiresAt?: string;
}

export interface Evidence {
  id: string;
  subjectId: string; // indicator/group/campaign id
  subjectKind: "indicator" | "group" | "campaign";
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

export interface Verdict {
  indicatorId: string;
  score: number; // 0..100
  uncertaintyLow: number;
  uncertaintyHigh: number;
  completeness: number; // 0..1
  decomposition: VerdictFactor[];
  computedAt: string;
  modelVersion: string;
  flaggedLowConfidence: boolean;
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
  encounterCount: number;
  blockCount: number;
  lastEncounterAt?: string;
  notes?: string;
}

export type CaseStatus = "open" | "in_progress" | "closed_confirmed" | "closed_false_positive" | "closed_no_action";

export interface Case {
  id: string;
  title: string;
  status: CaseStatus;
  assignedTo: string;
  createdAt: string;
  closedAt?: string;
  intelligenceRequirementIds: string[];
  indicatorIds: string[];
  summary: string;
}

export interface IntelligenceRequirement {
  id: string;
  pir: string; // priority intelligence requirement name
  description: string;
  priority: "p0" | "p1" | "p2";
  owner: string;
  active: boolean;
}

export interface ThreatGroup {
  id: string;
  canonicalName: string;
  aliases: string[];
  motivation: string;
  origin: string;
  active: boolean;
}

export interface Campaign {
  id: string;
  name: string;
  threatGroupId?: string;
  startedAt: string;
  endedAt?: string;
  summary: string;
}

export type Role = "viewer" | "analyst" | "senior_analyst" | "cti_lead" | "admin";

export interface User {
  id: string;
  fullName: string;
  email: string;
  role: Role;
  team: string;
  qualityScore?: number; // §6.6
  overrideRate?: number;
}

export type AuditAction =
  | "indicator.read"
  | "indicator.submit"
  | "indicator.promote"
  | "indicator.deprecate"
  | "evidence.add"
  | "verdict.recompute"
  | "case.create"
  | "case.update"
  | "disposition.update"
  | "role.elevate"
  | "validation.override"
  | "auth.login";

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
}

// Submission flow types — §6
export interface SubmissionDraft {
  indicatorType: IndicatorType;
  value: string;
  sourceOfObservation: SourceOfObservation;
  contextOfObservation: string;
  activityClass: ActivityClass;
  corroboratingEvidence: string;
  sensitivity: Sensitivity;
}

export type SourceOfObservation =
  | "siem_alert"
  | "edr_detection"
  | "threat_intel_feed"
  | "partner_share"
  | "external_report"
  | "manual_research";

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
  total: number;
}
