// Test fixtures — minimal shapes that satisfy our type system without
// depending on the seed data. Tests construct the slice they need; if a test
// needs production-like seeded entities, it imports from lib/seed.ts directly.

import type {
  ChainOfCustodyEntry,
  ClaimType,
  Evidence,
  Indicator,
  Source,
  ThreatGroup,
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

// Reference "now" so recency math is reproducible across CI runs.
export const NOW = new Date("2026-05-15T00:00:00.000Z");
