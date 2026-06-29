// Dashboard aggregation helpers — the pure functions every dashboard view
// reads from. Freezes the math so the 7d and 30/90d surfaces stay honest as
// the data model evolves.

import { describe, expect, it } from "vitest";
import {
  aggregateAnalystWorkload,
  aggregateBypassPatterns,
  aggregateDispositionOutcomesByDay,
  aggregateInternalVsExternalAttribution,
  aggregateSourcePerformance,
  monthOverMonthDelta,
} from "@/lib/dashboard-data";
import type {
  Case,
  Disposition,
  Evidence,
  PlatformEvent,
  Source,
  User,
} from "@/lib/types";
import { makeEvidence, makeSource } from "./fixtures";

const NOW = new Date("2026-05-15T00:00:00.000Z").getTime();
const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;

function isoNHoursAgo(hours: number): string {
  return new Date(NOW - hours * HOUR).toISOString();
}

function isoNDaysAgo(days: number): string {
  return new Date(NOW - days * DAY).toISOString();
}

function user(over: Partial<User>): User {
  return {
    id: "u_test",
    fullName: "Test User",
    email: "test@example.com",
    role: "user",
    team: "CTI",
    ...over,
  };
}

function disposition(over: Partial<Disposition>): Disposition {
  return {
    id: "d_test",
    indicatorId: "ind_test",
    controlId: "ctrl_test",
    controlKind: "siem",
    deployedAt: isoNDaysAgo(1),
    outcome: "blocked",
    analystConfirmed: false,
    encounterCount: 1,
    blockCount: 1,
    ...over,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. aggregateSourcePerformance

describe("aggregateSourcePerformance", () => {
  const sources: Source[] = [
    makeSource({ id: "src_alpha", name: "Alpha", category: "feed", reliability: 0.8 }),
    makeSource({ id: "src_beta", name: "Beta", category: "internal", reliability: 0.9 }),
    makeSource({ id: "src_gamma", name: "Gamma", category: "open_source", reliability: 0.6 }),
  ];

  it("returns one row per source", () => {
    const rows = aggregateSourcePerformance([], sources, [], 30);
    expect(rows).toHaveLength(3);
    expect(rows.map((r) => r.sourceId).sort()).toEqual(["src_alpha", "src_beta", "src_gamma"]);
  });

  it("sums reliability deltas from in-window events", () => {
    const events: PlatformEvent[] = [
      {
        id: "e1",
        at: isoNHoursAgo(6),
        kind: "source.reliability_changed",
        scope: { kind: "source", id: "src_alpha" },
        payload: { sourceId: "src_alpha", from: 0.75, to: 0.78, delta: 0.03 },
      },
      {
        id: "e2",
        at: isoNHoursAgo(48),
        kind: "source.reliability_changed",
        scope: { kind: "source", id: "src_alpha" },
        payload: { sourceId: "src_alpha", from: 0.78, to: 0.8, delta: 0.02 },
      },
      // Outside window
      {
        id: "e3",
        at: isoNDaysAgo(40),
        kind: "source.reliability_changed",
        scope: { kind: "source", id: "src_alpha" },
        payload: { sourceId: "src_alpha", from: 0.6, to: 0.75, delta: 0.15 },
      },
    ];
    const rows = aggregateSourcePerformance(events, sources, [], 7, undefined, NOW);
    const alpha = rows.find((r) => r.sourceId === "src_alpha")!;
    expect(alpha.deltaInWindow).toBeCloseTo(0.05, 5);
  });

  it("counts blocks and false positives via evidenceByIndicator", () => {
    const dispositions: Disposition[] = [
      disposition({ id: "d1", indicatorId: "ind_1", outcome: "blocked", deployedAt: isoNDaysAgo(1) }),
      disposition({ id: "d2", indicatorId: "ind_2", outcome: "false_positive", deployedAt: isoNDaysAgo(2) }),
      // Outside window
      disposition({ id: "d3", indicatorId: "ind_3", outcome: "blocked", deployedAt: isoNDaysAgo(40) }),
    ];
    const evidenceByIndicator = new Map<string, Evidence[]>();
    evidenceByIndicator.set("ind_1", [makeEvidence({ subjectId: "ind_1", sourceId: "src_alpha" })]);
    evidenceByIndicator.set("ind_2", [makeEvidence({ subjectId: "ind_2", sourceId: "src_alpha" })]);
    evidenceByIndicator.set("ind_3", [makeEvidence({ subjectId: "ind_3", sourceId: "src_alpha" })]);

    const rows = aggregateSourcePerformance([], sources, dispositions, 30, evidenceByIndicator, NOW);
    const alpha = rows.find((r) => r.sourceId === "src_alpha")!;
    expect(alpha.blocksContributed).toBe(1);
    expect(alpha.falsePositives).toBe(1);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. aggregateAnalystWorkload

describe("aggregateAnalystWorkload", () => {
  const users = [user({ id: "u_a", fullName: "A" }), user({ id: "u_b", fullName: "B" })];

  const cases: Case[] = [
    {
      id: "c1",
      title: "case 1",
      status: "open",
      severity: "elevated",
      assignedTo: "u_a",
      createdAt: isoNDaysAgo(2),
      intelligenceRequirementIds: [],
      indicatorIds: [],
      summary: "",
    },
    {
      id: "c2",
      title: "case 2",
      status: "in_progress",
      severity: "routine",
      assignedTo: "u_a",
      createdAt: isoNDaysAgo(1),
      intelligenceRequirementIds: [],
      indicatorIds: [],
      summary: "",
    },
    {
      id: "c3",
      title: "case 3",
      status: "resolved_true_positive",
      severity: "elevated",
      assignedTo: "u_b",
      createdAt: isoNDaysAgo(5),
      intelligenceRequirementIds: [],
      indicatorIds: [],
      summary: "",
    },
    {
      id: "c4",
      title: "case 4",
      status: "open",
      severity: "routine",
      assignedTo: "u_b",
      createdAt: isoNDaysAgo(3),
      intelligenceRequirementIds: [],
      indicatorIds: [],
      summary: "",
    },
  ];

  it("only counts open + in_progress cases", () => {
    const rows = aggregateAnalystWorkload(cases, users);
    const a = rows.find((r) => r.analystId === "u_a")!;
    const b = rows.find((r) => r.analystId === "u_b")!;
    expect(a.openCases).toBe(1);
    expect(a.inProgressCases).toBe(1);
    expect(a.total).toBe(2);
    expect(b.openCases).toBe(1);
    expect(b.inProgressCases).toBe(0);
    expect(b.total).toBe(1);
  });

  it("orders descending by total then alphabetically", () => {
    const rows = aggregateAnalystWorkload(cases, users);
    expect(rows[0].analystId).toBe("u_a");
    expect(rows[1].analystId).toBe("u_b");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. aggregateBypassPatterns

describe("aggregateBypassPatterns", () => {
  it("aggregates by bypassCause descending; zero-count causes omitted", () => {
    const dispositions: Disposition[] = [
      disposition({ id: "1", outcome: "bypassed", bypassCause: "timing_gap", deployedAt: isoNDaysAgo(1) }),
      disposition({ id: "2", outcome: "bypassed", bypassCause: "timing_gap", deployedAt: isoNDaysAgo(2) }),
      disposition({ id: "3", outcome: "bypassed", bypassCause: "coverage_gap", deployedAt: isoNDaysAgo(3) }),
      // Outside the 7-day window
      disposition({ id: "4", outcome: "bypassed", bypassCause: "policy_override", deployedAt: isoNDaysAgo(30) }),
      // Blocked — doesn't count
      disposition({ id: "5", outcome: "blocked", deployedAt: isoNDaysAgo(1) }),
    ];
    const rows = aggregateBypassPatterns(dispositions, 7, NOW);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({ cause: "timing_gap", count: 2 });
    expect(rows[1]).toEqual({ cause: "coverage_gap", count: 1 });
  });

  it("returns an empty array when no bypasses fired", () => {
    const dispositions: Disposition[] = [
      disposition({ id: "1", outcome: "blocked" }),
      disposition({ id: "2", outcome: "no_encounter" }),
    ];
    expect(aggregateBypassPatterns(dispositions, 30, NOW)).toEqual([]);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 3b. aggregateDispositionOutcomesByDay

describe("aggregateDispositionOutcomesByDay", () => {
  it("returns windowDays buckets with oldest day first", () => {
    const rows = aggregateDispositionOutcomesByDay([], 7, NOW);
    expect(rows).toHaveLength(7);
    expect(rows.every((d) => d.blocked === 0)).toBe(true);
  });

  it("places each outcome in the correct day bucket", () => {
    const dispositions: Disposition[] = [
      disposition({ id: "d1", outcome: "blocked", deployedAt: isoNDaysAgo(0) }),
      disposition({ id: "d2", outcome: "bypassed", deployedAt: isoNDaysAgo(1) }),
      disposition({ id: "d3", outcome: "false_positive", deployedAt: isoNDaysAgo(2) }),
      disposition({ id: "d4", outcome: "no_encounter", deployedAt: isoNDaysAgo(6) }),
      disposition({ id: "d5", outcome: "blocked", deployedAt: isoNDaysAgo(20) }),
    ];
    const rows = aggregateDispositionOutcomesByDay(dispositions, 7, NOW);
    expect(rows[6]).toEqual({
      blocked: 1,
      bypassed: 0,
      falsePositive: 0,
      noEncounter: 0,
    });
    expect(rows[5]).toEqual({
      blocked: 0,
      bypassed: 1,
      falsePositive: 0,
      noEncounter: 0,
    });
    expect(rows[4]).toEqual({
      blocked: 0,
      bypassed: 0,
      falsePositive: 1,
      noEncounter: 0,
    });
    expect(rows[0]).toEqual({
      blocked: 0,
      bypassed: 0,
      falsePositive: 0,
      noEncounter: 1,
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. aggregateInternalVsExternalAttribution

describe("aggregateInternalVsExternalAttribution", () => {
  const sources: Source[] = [
    makeSource({ id: "src_internal", category: "internal", reliability: 0.9 }),
    makeSource({ id: "src_feed", category: "feed", reliability: 0.8 }),
    makeSource({ id: "src_feed_b", category: "feed", reliability: 0.7 }),
  ];

  it("attributes a block to the category with the most evidence weight", () => {
    const evidence: Evidence[] = [
      makeEvidence({ id: "e1", subjectId: "ind_1", sourceId: "src_internal", sourceConfidence: 0.9 }),
      makeEvidence({ id: "e2", subjectId: "ind_1", sourceId: "src_feed", sourceConfidence: 0.5 }),
      makeEvidence({ id: "e3", subjectId: "ind_2", sourceId: "src_feed", sourceConfidence: 0.9 }),
      makeEvidence({ id: "e4", subjectId: "ind_2", sourceId: "src_feed_b", sourceConfidence: 0.9 }),
    ];
    const dispositions: Disposition[] = [
      disposition({ id: "d1", indicatorId: "ind_1", outcome: "blocked" }),
      disposition({ id: "d2", indicatorId: "ind_2", outcome: "blocked" }),
    ];
    const result = aggregateInternalVsExternalAttribution(dispositions, evidence, sources);
    // ind_1 — internal wins (0.9 * 0.9 = 0.81 > 0.8 * 0.5 = 0.4)
    // ind_2 — feed wins outright
    expect(result.internal).toBe(1);
    expect(result.external).toBe(1);
    expect(result.ratioInternal).toBeCloseTo(0.5, 5);
  });

  it("counts a block as external when there is no evidence to attribute", () => {
    const dispositions: Disposition[] = [
      disposition({ id: "d1", indicatorId: "ind_orphan", outcome: "blocked" }),
    ];
    const result = aggregateInternalVsExternalAttribution(dispositions, [], sources);
    expect(result.internal).toBe(0);
    expect(result.external).toBe(1);
  });

  it("ignores non-blocked dispositions", () => {
    const evidence: Evidence[] = [
      makeEvidence({ id: "e1", subjectId: "ind_1", sourceId: "src_internal" }),
    ];
    const dispositions: Disposition[] = [
      disposition({ id: "d1", indicatorId: "ind_1", outcome: "false_positive" }),
      disposition({ id: "d2", indicatorId: "ind_1", outcome: "bypassed" }),
    ];
    const result = aggregateInternalVsExternalAttribution(dispositions, evidence, sources);
    expect(result.internal).toBe(0);
    expect(result.external).toBe(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. monthOverMonthDelta

describe("monthOverMonthDelta", () => {
  const dispositions: Disposition[] = [
    // Current 30d
    disposition({ id: "d1", outcome: "blocked", deployedAt: isoNDaysAgo(5) }),
    disposition({ id: "d2", outcome: "blocked", deployedAt: isoNDaysAgo(20) }),
    disposition({ id: "d3", outcome: "bypassed", deployedAt: isoNDaysAgo(10) }),
    // Prior 30d (30-59 days ago)
    disposition({ id: "d4", outcome: "blocked", deployedAt: isoNDaysAgo(40) }),
    // Outside both windows
    disposition({ id: "d5", outcome: "blocked", deployedAt: isoNDaysAgo(80) }),
  ];

  it("compares current 30d vs prior 30d for blocks", () => {
    const result = monthOverMonthDelta([], dispositions, "blocks", NOW);
    expect(result.current).toBe(2);
    expect(result.previous).toBe(1);
    expect(result.delta).toBe(1);
    expect(result.deltaPercent).toBe(100);
  });

  it("compares submissions sourced from indicator.submitted events", () => {
    const events: PlatformEvent[] = [
      {
        id: "e1",
        at: isoNDaysAgo(5),
        kind: "indicator.submitted",
        scope: { kind: "indicator", id: "i1" },
        payload: { indicatorId: "i1", indicatorType: "ip", valueRedacted: "x", verdictScore: 70 },
      },
      {
        id: "e2",
        at: isoNDaysAgo(40),
        kind: "indicator.submitted",
        scope: { kind: "indicator", id: "i2" },
        payload: { indicatorId: "i2", indicatorType: "ip", valueRedacted: "x", verdictScore: 70 },
      },
    ];
    const result = monthOverMonthDelta(events, [], "submissions", NOW);
    expect(result.current).toBe(1);
    expect(result.previous).toBe(1);
    expect(result.delta).toBe(0);
  });

  it("returns 100% delta when prior is zero and current is non-zero", () => {
    const result = monthOverMonthDelta(
      [],
      [disposition({ id: "d1", outcome: "blocked", deployedAt: isoNDaysAgo(2) })],
      "blocks",
      NOW
    );
    expect(result.previous).toBe(0);
    expect(result.current).toBe(1);
    expect(result.deltaPercent).toBe(100);
  });

  it("returns 0% delta when both windows are empty", () => {
    const result = monthOverMonthDelta([], [], "blocks", NOW);
    expect(result.current).toBe(0);
    expect(result.previous).toBe(0);
    expect(result.deltaPercent).toBe(0);
  });
});
