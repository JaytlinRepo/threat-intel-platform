// Test fixtures — minimal shapes that satisfy our type system without
// depending on the seed data. Tests construct the slice they need; if a test
// needs production-like seeded entities, it imports from lib/seed.ts directly.

import type { AgentContextMaterial } from "@/lib/agent/context-material";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { LookupSessionRecord } from "@/lib/ide/lookup-repository";
import type {
  AggregationBreakdown,
  AssemblyBreakdown,
  Case,
  ChainOfCustodyEntry,
  ClaimType,
  Evidence,
  Indicator,
  IndicatorCveLink,
  Integration,
  Source,
  ThreatGroup,
  Verdict,
} from "@/lib/types";

export const EMPTY_CHAIN: ChainOfCustodyEntry[] = [
  { at: "2026-05-01T00:00:00.000Z", by: "test", action: "create" },
];

export function makeSource(over: Partial<Source> = {}): Source {
  return {
    id: "src_a",
    name: "Test Source A",
    category: "feed",
    reliability: 0.8,
    agreementWith: {},
    independentDimension: "feeds-commercial",
    description: "test fixture",
    ...over,
  };
}

export function makeIndicator(over: Partial<Indicator> = {}): Indicator {
  return {
    id: "ind_test",
    type: "ip",
    value: "203.0.113.10",
    state: "published",
    createdAt: "2026-05-01T00:00:00.000Z",
    submittedBy: "u_test",
    sensitivity: "TLP:AMBER",
    activityClass: "c2",
    tags: [],
    threatGroupIds: [],
    campaignIds: [],
    internalObservation: false,
    isMassScanner: false,
    internalObservationCount: 0,
    ...over,
  };
}

export function makeEvidence(over: Partial<Evidence> = {}): Evidence {
  return {
    id: "ev_a",
    subjectId: "ind_test",
    subjectKind: "indicator",
    claimType: "reputation_assertion" as ClaimType,
    claimValue: "flagged malicious",
    sourceId: "src_a",
    sourceConfidence: 0.9,
    observedAt: "2026-05-01T00:00:00.000Z",
    assertedAt: "2026-05-01T00:00:00.000Z",
    isTransitive: false,
    chainOfCustody: EMPTY_CHAIN,
    signal: "supporting",
    ...over,
  };
}

export function makeThreatGroup(over: Partial<ThreatGroup> = {}): ThreatGroup {
  return {
    id: "tg_test",
    canonicalName: "Test Actor",
    aliases: [],
    motivation: "espionage",
    origin: "unknown",
    active: true,
    ...over,
  };
}

export function makeCase(over: Partial<Case> = {}): Case {
  return {
    id: "case_test",
    title: "Test case",
    status: "open",
    severity: "elevated",
    assignedTo: "u_test",
    createdAt: "2026-05-01T00:00:00.000Z",
    intelligenceRequirementIds: [],
    indicatorIds: [],
    summary: "",
    notes: [],
    actions: [],
    timeline: [],
    ...over,
  };
}

export function makeIntegration(over: Partial<Integration> = {}): Integration {
  return {
    id: "int_test",
    kind: "defender_xdr",
    category: "detection_response",
    displayName: "Test Integration",
    vendor: "Test",
    status: "healthy",
    authConfigured: true,
    pushCount24h: 0,
    pullCount24h: 0,
    errorCount24h: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    createdBy: "u_test",
    ...over,
  };
}

export function makeIndicatorCveLink(over: Partial<IndicatorCveLink> = {}): IndicatorCveLink {
  return {
    id: "link_test",
    indicatorId: "ind_test",
    cveId: "CVE-2024-1234",
    relationshipType: "indicates_exploitation",
    source: "analyst",
    linkedAt: "2026-05-01T00:00:00.000Z",
    confidence: 0.9,
    ...over,
  };
}

const EMPTY_AGGREGATION: AggregationBreakdown = {
  dimensions: [],
  effectiveN: 1,
  rawN: 1,
  disagreement: 0,
  weightedTotal: 0,
  naiveTotal: 0,
};

const EMPTY_ASSEMBLY: AssemblyBreakdown = {
  base: 500,
  evidenceDelta: 0,
  internalObservationBonus: 0,
  cveLinkBonus: 0,
  unanimousMaliciousBonus: 0,
  sourceConsensusMultiplier: 1,
  massScannerCeiling: null,
  knownInfraCeiling: null,
  torExitCeiling: null,
  benignConsensusCeiling: null,
  dropperUrlFloor: null,
  authoritativeVerdictFloor: null,
  maliciousEvidenceFloor: null,
  maliciousFloorCorroborators: null,
  maliciousFloorSourceConfidence: null,
  ipReputationFloor: null,
  ipReputationFloorDimensions: null,
  ipCorroboratedFloor: null,
  cleanConsensusCertainty: false,
  dispositionDampener: null,
  finalScore: 500,
};

/** Minimal valid Verdict. Prefer this over partial casts in tests. */
export function makeVerdict(over: Partial<Verdict> = {}): Verdict {
  return {
    indicatorId: "ind_test",
    score: 500,
    uncertaintyLow: 400,
    uncertaintyHigh: 600,
    completeness: 0.8,
    decomposition: [],
    aggregation: EMPTY_AGGREGATION,
    assembly: EMPTY_ASSEMBLY,
    computedAt: "2026-05-01T00:00:00.000Z",
    modelVersion: "test",
    flaggedLowConfidence: false,
    ...over,
  };
}

export function makeAgentContextMaterial(
  over: Partial<AgentContextMaterial> = {}
): AgentContextMaterial {
  return {
    indicators: [],
    vulnerabilities: [],
    indicatorCveLinks: [],
    cases: [],
    threatGroups: [],
    clusterDefinitions: [],
    ...over,
  };
}

export function makeLookupSessionRecord(
  over: Partial<LookupSessionRecord> = {}
): LookupSessionRecord {
  const enrichment: EnrichmentResult | null =
    over.enrichment === undefined
      ? {
          indicatorType: "ip",
          indicatorValue: "203.0.113.10",
          sources: [],
          claims: [],
          filledClaimTypes: [],
          durationMs: 1,
        }
      : over.enrichment;
  return {
    id: "lookup_test",
    indicatorType: "ip",
    value: "203.0.113.10",
    normalizedValue: "203.0.113.10",
    enrichment,
    brief: null,
    mitreTechniqueIds: [],
    inferredActivityClass: "unknown",
    notes: null,
    analystOutcome: null,
    lastManualEnrichmentAt: null,
    createdAt: "2026-05-01T00:00:00.000Z",
    lastViewedAt: "2026-05-01T00:00:00.000Z",
    ...over,
  };
}

// Reference "now" so recency math is reproducible across CI runs.
export const NOW = new Date("2026-05-15T00:00:00.000Z");
