// Platform MCP tools — the agent's read/write surface over a tenant's own
// intelligence (indicators, cases, requirements, calibration), separate from the
// Lookup MCP. Read-heavy, write-narrow: five reads, one write (record a
// disposition). Every response is narrowed and ranked — the "does this matter to
// us?" answer, not a firehose of every field.
//
// Tenant scoping: reads pass actor.tenantId to tenant-filtered repositories /
// hydration (same guard the v1 REST API uses); the one write runs through
// recordDispositionPersistenceAction, which wraps withTenantContext (RLS).
//
// Provenance: the agent write is stamped actorKind "service_principal" in the
// audit log AND recordedByKind:"service_principal" on both the disposition row
// and the disposition.received event. recordedByKind — not analystConfirmed — is
// the marker that keeps agent labels separable from human ground truth, because
// analystConfirmed:false is also produced by connector telemetry and
// human-provisional entries (it means "not analyst-confirmed", not "an agent did
// this"). calibration_get excludes recordedByKind:"service_principal" so the
// calibration surface reflects human labels only, and indicator_get surfaces
// recordedByKind on each disposition so an analyst sees provenance at read time.

import { randomUUID } from "crypto";
import type { McpToolDef } from "@/lib/server/mcp/types";
import { requireApiPermission } from "@/lib/api/authenticate";
import type { PlatformMcpActor } from "./auth";
import { getTenantCoreSnapshotAction, recordDispositionPersistenceAction } from "@/lib/persistence/actions";
import type { TenantCoreSnapshot } from "@/lib/persistence/types";
import {
  computeIndicatorVerdict,
  verdictPresentation,
} from "@/lib/indicator-verdict";
import { computeIndicatorRecommendation } from "@/lib/indicator-recommendation";
import { hasTenantThreatSignal } from "@/lib/scoring-signals";
import { computeIndicatorCveSignal } from "@/lib/vulnerabilities/cve-indicator-signals";
import { matchingIRs } from "@/lib/ir-match";
import { appendEvent } from "@/lib/events";
import { bucketFromScore, toBareSourceCatalog } from "@/lib/scoring";
import { snapshotScoringParams } from "@/lib/scoring-params";
import { calibrationCurve, summarizeLedger } from "@/lib/outcome-ledger/metrics";
import type { LabeledOutcome } from "@/lib/outcome-ledger/ledger";
import { computeScoreDispositionDisagreements } from "@/lib/score-disposition-calibration";
import type {
  AuditEntry,
  BypassCause,
  ControlKind,
  Disposition,
  DispositionOutcome,
  Evidence,
  Indicator,
  IntelligenceRequirement,
  PlatformEvent,
  Source,
} from "@/lib/types";

export const PLATFORM_MCP_SERVER_INFO = {
  name: "intellescope-platform",
  version: "1.0.0",
} as const;

export const PLATFORM_MCP_PROTOCOL_VERSION = "2025-06-18";

const CONTROL_KINDS: ControlKind[] = [
  "edr",
  "siem",
  "ngfw",
  "email_gateway",
  "proxy",
  "dns_security",
  "soar",
];

const DISPOSITION_OUTCOMES: DispositionOutcome[] = [
  "blocked",
  "bypassed",
  "no_encounter",
  "pending",
  "false_positive",
];

const BYPASS_CAUSES: BypassCause[] = [
  "deployment_failure",
  "coverage_gap",
  "timing_gap",
  "control_failure",
  "policy_override",
  "not_applicable",
];

const SEARCH_HARD_CAP = 50;

export const PLATFORM_MCP_TOOLS: McpToolDef[] = [
  {
    name: "indicator_get",
    description:
      "Fetch one indicator from your tenant inventory by id or exact value: the computed threat score and severity, enforcement posture, and — in `decomposition` — the reasoning behind the score: per-source signed contributions, the correlation discount that collapses echoing feeds into independent votes, which floor/ceiling/bonus set the final band, and the scoring `scope` (`external` = vendor/OSINT only, the same answer Lookup gives; `full` = tenant threat signal in play). `enforcementRationale` explains the posture: the reasons the shared recommendation engine applied, including any collateral guard that downgraded a block (e.g. a Tor exit dropped block→monitor). Also curation, in-environment flags, disposition history (what controls did), open cases that already cover this indicator, and a score-trust note from tenant calibration when enough human dispositions exist. This is the 'does this matter to us, and why?' view.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Indicator id (preferred)" },
        value: {
          type: "string",
          description: "Exact indicator value (used when id is omitted)",
        },
      },
    },
  },
  {
    name: "inventory_search",
    description:
      "Search your tenant's indicator inventory and return the highest-scoring matches first (capped). Filter by a value substring, type, activity class, tag, or a minimum score. Use this to answer 'what do we already have on X?' before enriching from scratch.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Case-insensitive substring of the indicator value",
        },
        type: {
          type: "string",
          description: "Filter by indicator type (ip, domain, url, hash_sha256, hash_md5)",
        },
        activityClass: { type: "string", description: "Filter by activity class" },
        tag: { type: "string", description: "Filter by an exact tag" },
        minScore: {
          type: "number",
          description: "Only return indicators scoring at or above this (0–1000)",
        },
        limit: {
          type: "number",
          description: `Max rows (default 20, hard cap ${SEARCH_HARD_CAP})`,
        },
      },
    },
  },
  {
    name: "case_get",
    description:
      "Fetch one investigation case by id: status, severity, assignment, linked indicators and requirements, the summary, and the case timeline. Use it to see whether an indicator is already under investigation and what has been decided.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Case id" },
      },
      required: ["id"],
    },
  },
  {
    name: "requirements_match",
    description:
      "Check an indicator against your organization's standing intelligence requirements (PIRs) and return the ones it answers, with the matched rule. This turns 'do you run Cleo?' into 'you have a standing requirement on file-transfer exposure, and this indicator matches it.' The flagship relevance test.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Indicator id (preferred)" },
        value: { type: "string", description: "Exact indicator value (used when id is omitted)" },
      },
    },
  },
  {
    name: "calibration_get",
    description:
      "Read your tenant's score-calibration surface from human-confirmed dispositions: reliability bins, Brier score, lead time, label counts, and systematic score-vs-outcome disagreements. Agent-recorded dispositions are excluded. At low labeled-n the numbers are directional — caveats are included when the sample is thin.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "disposition_record",
    description:
      "Record how one of your controls handled an indicator (blocked / bypassed / no encounter / false positive). Writes a disposition row and a disposition.received event used by calibration_get (human labels only — agent writes are stamped service_principal and excluded from calibration ground truth). Does not change the indicator's computed score. Requires disposition.update permission.",
    inputSchema: {
      type: "object",
      properties: {
        indicatorId: { type: "string", description: "Indicator this disposition is about" },
        controlKind: {
          type: "string",
          enum: CONTROL_KINDS,
          description: "Which control acted",
        },
        outcome: {
          type: "string",
          enum: DISPOSITION_OUTCOMES,
          description: "What the control did",
        },
        bypassCause: {
          type: "string",
          enum: BYPASS_CAUSES,
          description: "Required when outcome is 'bypassed' — why it got through",
        },
        notes: { type: "string", description: "Optional short context (kept on the disposition)" },
      },
      required: ["indicatorId", "controlKind", "outcome"],
    },
  },
];

type ToolResult = { content: { type: string; text?: string }[]; isError?: boolean };

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function textResult(payload: unknown, isError = false): ToolResult {
  return {
    content: [
      {
        type: "text" as const,
        text: typeof payload === "string" ? payload : JSON.stringify(payload, null, 2),
      },
    ],
    isError,
  };
}

function sourceMap(sources: Source[]): Record<string, Source> {
  const map: Record<string, Source> = {};
  for (const s of sources) map[s.id] = s;
  // Enterprise Source PKs are tenant-prefixed (`${tenantId}__src_x`) but evidence
  // + the correlation matrix are keyed BARE. Normalize to bare logical ids so the
  // recommendation engine, the decomposition's scope derivation
  // (hasTenantThreatSignal), and per-source contribution labels all resolve —
  // matching what computeVerdict already does internally. No-op on bare catalogs.
  // See toBareSourceCatalog for the full rationale.
  return toBareSourceCatalog(map);
}

function evidenceForIndicator(snapshot: TenantCoreSnapshot, indicatorId: string): Evidence[] {
  return snapshot.evidence.filter((e) => e.subjectId === indicatorId);
}

/** Score an indicator with the same engine the workbench uses. */
function scoreIndicator(snapshot: TenantCoreSnapshot, indicator: Indicator) {
  const evidence = evidenceForIndicator(snapshot, indicator.id);
  const cveSignal = computeIndicatorCveSignal({
    indicatorId: indicator.id,
    indicatorCveLinks: snapshot.indicatorCveLinks,
    vulnerabilities: snapshot.vulnerabilities,
    evidence,
  });
  const sources = sourceMap(snapshot.sources);
  const verdict = computeIndicatorVerdict(
    indicator,
    evidence,
    sources,
    undefined,
    undefined,
    cveSignal
  );
  const presentation = verdictPresentation(indicator, verdict, evidence);
  // Enforcement posture runs the SAME decision engine as Lookup and the
  // enterprise indicator page (computeIndicatorRecommendation), not a parallel
  // score-threshold. That engine carries the collateral guards the naive
  // threshold lacks — notably the Tor-exit downgrade (a high-band shared exit
  // node drops block→monitor because blocking it hits every user behind it) and
  // the mass-scanner / tenant-vendor-conflict downgrades. Without this the MCP
  // would recommend BLOCK on an indicator Lookup calls MONITOR. orgContext is
  // null here (the tenant snapshot doesn't carry per-asset exposure).
  const recommendation = computeIndicatorRecommendation(
    indicator,
    verdict,
    evidence,
    sources,
    null,
    cveSignal
  );
  return { evidence, verdict, presentation, cveSignal, recommendation };
}

/** Narrowed indicator row — the fields that change an analyst's next move. */
function narrowIndicator(
  snapshot: TenantCoreSnapshot,
  indicator: Indicator,
  scored?: ReturnType<typeof scoreIndicator>
): Record<string, unknown> {
  const { evidence, verdict, presentation, recommendation } =
    scored ?? scoreIndicator(snapshot, indicator);
  return {
    id: indicator.id,
    type: indicator.type,
    value: indicator.value,
    state: indicator.state,
    activityClass: indicator.activityClass,
    score: Math.round(presentation.score),
    severity: presentation.severity,
    // Action from the shared recommendation engine (collateral guards applied),
    // not the raw score threshold — keeps the MCP aligned with Lookup and the UI.
    enforcementPosture: recommendation.action,
    threatSpread:
      verdict.uncertaintyLow != null && verdict.uncertaintyHigh != null
        ? [Math.round(verdict.uncertaintyLow), Math.round(verdict.uncertaintyHigh)]
        : undefined,
    tags: indicator.tags,
    threatGroupIds: indicator.threatGroupIds,
    internalObservation: indicator.internalObservation,
    internalBypassed: indicator.internalBypassed ?? false,
    isMassScanner: indicator.isMassScanner,
    evidenceCount: evidence.length,
  };
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** The scoring decomposition an analyst reads on the Intel tab — the "why this
 *  score" that the narrow row alone can't show. Per-source signed contributions,
 *  the correlation discount that collapses echoing feeds ("8 findings counted as
 *  5.50 independent"), and the assembly movers (which floor/ceiling/bonus set the
 *  final band). This is the decomposition the product sells; without it an agent
 *  sees the verdict but not the reasoning. Sourced entirely from the computed
 *  verdict — no new scoring, no divergence from the UI. */
function narrowDecomposition(
  indicator: Indicator,
  scored: ReturnType<typeof scoreIndicator>,
  sources: Record<string, Source>
): Record<string, unknown> {
  const { verdict, evidence } = scored;
  const agg = verdict.aggregation;
  const asm = verdict.assembly;

  // Which scoring scope produced this number — the single biggest determinant of
  // what the score MEANS. "external" = vendor/OSINT only (the same answer Lookup
  // would give); "full" = tenant threat signal present, so internal telemetry is
  // in play (vendor evidence down-weighted to 0.6, noise ceilings liftable). Two
  // indicators in one inventory can be scored under different rules; this says
  // which. Re-derived from hasTenantThreatSignal — the identical call the engine
  // makes in computeIndicatorVerdict — so it cannot drift from the actual scope.
  const scope: "full" | "external" = hasTenantThreatSignal(
    indicator,
    evidence,
    sources
  )
    ? "full"
    : "external";

  // Surface only the assembly movers that actually fired — a wall of nulls is
  // noise. Each ceiling/floor/bonus is included when it moved the score.
  const movers: Record<string, number> = {
    base: round1(asm.base),
    evidenceDelta: round1(asm.evidenceDelta),
  };
  const add = (label: string, value: number | null) => {
    if (value != null && value !== 0) movers[label] = round1(value);
  };
  add("internalObservationBonus", asm.internalObservationBonus);
  add("cveLinkBonus", asm.cveLinkBonus);
  add("unanimousMaliciousBonus", asm.unanimousMaliciousBonus);
  if (asm.sourceConsensusMultiplier !== 1) {
    movers.sourceConsensusMultiplier = round2(asm.sourceConsensusMultiplier);
  }
  add("massScannerCeiling", asm.massScannerCeiling);
  add("knownInfraCeiling", asm.knownInfraCeiling);
  add("torExitCeiling", asm.torExitCeiling);
  add("benignConsensusCeiling", asm.benignConsensusCeiling);
  add("dropperUrlFloor", asm.dropperUrlFloor);
  add("authoritativeVerdictFloor", asm.authoritativeVerdictFloor);
  add("maliciousEvidenceFloor", asm.maliciousEvidenceFloor);
  add("ipReputationFloor", asm.ipReputationFloor);
  add("ipCorroboratedFloor", asm.ipCorroboratedFloor);
  add("dispositionDampener", asm.dispositionDampener);
  movers.finalScore = round1(asm.finalScore);

  return {
    factors: verdict.decomposition.map((f) => ({
      claimType: f.claimType,
      sourceId: f.sourceId,
      contribution: round1(f.contribution),
      weight: round2(f.weight),
      recencyMultiplier: round2(f.recencyMultiplier),
      explanation: f.explanation,
    })),
    // The correlation-discount story: how much echo was collapsed to independent
    // votes, and how much the sources disagree.
    independence: {
      rawFindings: agg.rawN,
      effectiveIndependent: round2(agg.effectiveN),
      naiveTotal: round1(agg.naiveTotal),
      weightedTotal: round1(agg.weightedTotal),
      disagreement: round2(agg.disagreement),
      dimensions: agg.dimensions.map((d) => ({
        dimension: d.dimension,
        factors: d.factors,
        topContribution: round1(d.topContribution),
        discountedTotal: round1(d.discountedTotal),
        effectiveN: round2(d.effectiveN),
        correlationDiscount:
          d.correlationDiscount != null ? round2(d.correlationDiscount) : 0,
      })),
    },
    assembly: movers,
    scope,
    completeness: round2(verdict.completeness),
    modelVersion: verdict.modelVersion,
  };
}

function findIndicator(
  snapshot: TenantCoreSnapshot,
  args: Record<string, unknown>
): Indicator | null {
  const id = typeof args.id === "string" ? args.id.trim() : "";
  if (id) return snapshot.indicators.find((i) => i.id === id) ?? null;
  const value = typeof args.value === "string" ? args.value.trim().toLowerCase() : "";
  if (value) {
    return snapshot.indicators.find((i) => i.value.toLowerCase() === value) ?? null;
  }
  return null;
}

/** Score-trust note from tenant human calibration for this indicator's band. */
function scoreTrustForIndicator(
  snapshot: TenantCoreSnapshot,
  tenantId: string,
  indicator: Indicator,
  score: number
): Record<string, unknown> {
  const labeled = labeledFromSnapshot(snapshot, tenantId);
  const bins = calibrationCurve(labeled);
  const band = bins.find((b) => score >= b.scoreLow && score < b.scoreHigh) ?? null;
  const history = snapshot.dispositions.filter((d) => d.indicatorId === indicator.id);
  const outcomes = [...new Set(history.map((d) => d.outcome))];
  const caveats: string[] = [];
  if (labeled.length < 30) {
    caveats.push(
      `low_n: only ${labeled.length} human labeled outcome(s) tenant-wide — bins are directional, not stable`
    );
  }
  if (band && band.revealed < 5) {
    caveats.push(
      `thin_band: score ${Math.round(score)} sits in ${band.label} with ${band.revealed} revealed label(s)`
    );
  }
  return {
    tenantLabeledOutcomes: labeled.length,
    scoreBand: band
      ? {
          label: band.label,
          revealed: band.revealed,
          confirmedMalicious: band.confirmedMalicious,
          observedMaliciousRate: band.observedMaliciousRate,
        }
      : null,
    priorOutcomesOnIndicator: outcomes,
    dispositionCount: history.length,
    caveats,
  };
}

function relatedCasesForIndicator(
  snapshot: TenantCoreSnapshot,
  indicatorId: string
): Array<Record<string, unknown>> {
  const indicator = snapshot.indicators.find((i) => i.id === indicatorId);
  const valueNeedle = indicator?.value?.trim().toLowerCase() ?? "";

  return snapshot.cases
    .filter((c) => {
      if (c.status === "cold") return false;
      if (c.indicatorIds.includes(indicatorId)) return true;
      // After inventory reseed, case.indicatorIds can lag the new indicator id.
      // Fall back to an exact value match in the membership list via current
      // inventory, or the IOC value embedded in the case title (seed pattern).
      if (
        valueNeedle &&
        c.indicatorIds.some((id) => {
          const peer = snapshot.indicators.find((i) => i.id === id);
          return peer?.value.trim().toLowerCase() === valueNeedle;
        })
      ) {
        return true;
      }
      if (valueNeedle && c.title.toLowerCase().includes(valueNeedle)) return true;
      return false;
    })
    .map((c) => ({
      id: c.id,
      title: c.title,
      status: c.status,
      severity: c.severity,
      assignedTo: c.assignedTo,
      createdAt: c.createdAt,
      summary: c.summary,
    }));
}

function dispositionHistoryForIndicator(
  snapshot: TenantCoreSnapshot,
  indicatorId: string
): Array<Record<string, unknown>> {
  const scoreByEvent = new Map<string, number>();
  for (const event of snapshot.events) {
    if (event.kind !== "disposition.received") continue;
    if (event.payload.indicatorId !== indicatorId) continue;
    // Latest score-at-time wins per rough key; history rows below carry notes.
    scoreByEvent.set(
      `${event.payload.outcome}:${event.payload.bypassCause ?? ""}`,
      event.payload.verdictScoreAtTime
    );
  }
  return snapshot.dispositions
    .filter((d) => d.indicatorId === indicatorId)
    .map((d) => ({
      id: d.id,
      controlKind: d.controlKind,
      outcome: d.outcome,
      bypassCause: d.bypassCause,
      analystConfirmed: d.analystConfirmed,
      recordedByKind: d.recordedByKind ?? "user",
      lastEncounterAt: d.lastEncounterAt,
      notes: d.notes,
      verdictScoreAtTime:
        scoreByEvent.get(`${d.outcome}:${d.bypassCause ?? ""}`) ?? undefined,
    }));
}

/** Mirror of the Team › Calibration page: dispositions → labeled outcomes. */
function labeledFromSnapshot(
  snapshot: TenantCoreSnapshot,
  tenantId: string
): LabeledOutcome[] {
  const params = snapshotScoringParams();
  const indicatorById = new Map(snapshot.indicators.map((i) => [i.id, i]));
  const out: LabeledOutcome[] = [];
  for (const event of snapshot.events) {
    if (event.kind !== "disposition.received") continue;
    const { indicatorId, outcome, verdictScoreAtTime: score, recordedByKind } =
      event.payload;
    // Exclude agent-recorded labels — calibration must reflect human ground
    // truth, not the model grading its own recommendations back into itself.
    if (recordedByKind === "service_principal") continue;
    if (!outcome || !indicatorId || score == null) continue;
    const disposition =
      outcome === "false_positive"
        ? "confirmed_benign"
        : outcome === "blocked" || outcome === "bypassed"
          ? "confirmed_malicious"
          : null;
    if (!disposition) continue;
    const indicator = indicatorById.get(indicatorId);
    if (!indicator) continue;
    out.push({
      verdict: {
        tenantId,
        indicatorId,
        value: indicator.value,
        type: indicator.type,
        scoredAt: event.at,
        score,
        bucket: bucketFromScore(score),
        confidence: 0.7,
        sourceCount: 1,
        pinnedParams: params,
      },
      outcome: {
        indicatorId,
        disposition,
        revealedAt: event.at,
        revealingSources: ["disposition"],
      },
    });
  }
  return out;
}

export async function callPlatformMcpTool(
  actor: PlatformMcpActor,
  name: string,
  argsUnknown: unknown
): Promise<ToolResult> {
  const args = asRecord(argsUnknown);

  try {
    switch (name) {
      case "indicator_get": {
        const payload = await getTenantCoreSnapshotAction({ tenantId: actor.tenantId });
        if (!payload) return textResult({ error: "Tenant inventory unavailable" }, true);
        const snapshot = payload.snapshot;
        const indicator = findIndicator(snapshot, args);
        if (!indicator) return textResult({ error: "Indicator not found" }, true);

        const scored = scoreIndicator(snapshot, indicator);
        const base = narrowIndicator(snapshot, indicator, scored);
        const result: Record<string, unknown> = {
          indicator: base,
          // The scoring decomposition the Intel tab shows — per-source
          // contributions, the correlation discount, and the assembly movers.
          // The reasoning behind the score, not just the score.
          decomposition: narrowDecomposition(
            indicator,
            scored,
            sourceMap(snapshot.sources)
          ),
          // The "why" behind enforcementPosture — the same reasons the shared
          // recommendation engine (computeIndicatorRecommendation) hands Lookup and
          // the indicator page. Without this the posture is a naked verb; with it an
          // agent can see WHICH collateral guard fired (e.g. `tor-exit-collateral`
          // downgrading a high-band shared exit block→monitor). Pure surfacing of the
          // already-computed decision — no second pass, no divergence from the UI.
          enforcementRationale: {
            action: scored.recommendation.action,
            label: scored.recommendation.actionLabel,
            confidencePct: scored.recommendation.confidencePct,
            reasons: scored.recommendation.reasons.map((r) => ({
              id: r.id,
              text: r.text,
            })),
          },
          scoreTrust: scoreTrustForIndicator(
            snapshot,
            actor.tenantId,
            indicator,
            base.score as number
          ),
        };

        if (requireApiPermission(actor.auth, "case.read")) {
          result.relatedCases = relatedCasesForIndicator(snapshot, indicator.id);
        } else {
          result.relatedCases = "hidden: token lacks case.read";
        }

        if (requireApiPermission(actor.auth, "disposition.read")) {
          result.dispositionHistory = dispositionHistoryForIndicator(
            snapshot,
            indicator.id
          );
        } else {
          result.dispositionHistory = "hidden: token lacks disposition.read";
        }
        return textResult(result);
      }

      case "inventory_search": {
        const payload = await getTenantCoreSnapshotAction({ tenantId: actor.tenantId });
        if (!payload) return textResult({ error: "Tenant inventory unavailable" }, true);
        const snapshot = payload.snapshot;

        const query = typeof args.query === "string" ? args.query.trim().toLowerCase() : "";
        const type = typeof args.type === "string" ? args.type.trim() : "";
        const activityClass =
          typeof args.activityClass === "string" ? args.activityClass.trim() : "";
        const tag = typeof args.tag === "string" ? args.tag.trim() : "";
        const minScore =
          typeof args.minScore === "number" && Number.isFinite(args.minScore)
            ? args.minScore
            : null;
        const limit =
          typeof args.limit === "number" && Number.isFinite(args.limit)
            ? Math.max(1, Math.min(SEARCH_HARD_CAP, Math.floor(args.limit)))
            : 20;

        const prefiltered = snapshot.indicators.filter((i) => {
          if (i.deletedAt) return false;
          if (query && !i.value.toLowerCase().includes(query)) return false;
          if (type && i.type !== type) return false;
          if (activityClass && i.activityClass !== activityClass) return false;
          if (tag && !i.tags.includes(tag)) return false;
          return true;
        });

        // Score, then apply minScore + rank highest-first, then cap.
        const scored = prefiltered.map((i) => narrowIndicator(snapshot, i));
        const filtered =
          minScore != null
            ? scored.filter((r) => (r.score as number) >= minScore)
            : scored;
        filtered.sort((a, b) => (b.score as number) - (a.score as number));

        return textResult({
          total: filtered.length,
          returned: Math.min(filtered.length, limit),
          results: filtered.slice(0, limit),
        });
      }

      case "case_get": {
        if (!requireApiPermission(actor.auth, "case.read")) {
          return textResult({ error: "Token lacks case.read permission" }, true);
        }
        const id = typeof args.id === "string" ? args.id.trim() : "";
        if (!id) return textResult({ error: "id is required" }, true);
        const payload = await getTenantCoreSnapshotAction({ tenantId: actor.tenantId });
        if (!payload) return textResult({ error: "Tenant inventory unavailable" }, true);
        const c = payload.snapshot.cases.find((x) => x.id === id);
        if (!c) return textResult({ error: "Case not found" }, true);

        return textResult({
          case: {
            id: c.id,
            title: c.title,
            status: c.status,
            severity: c.severity,
            assignedTo: c.assignedTo,
            createdAt: c.createdAt,
            closedAt: c.closedAt,
            resolutionNote: c.resolutionNote,
            summary: c.summary,
            indicatorIds: c.indicatorIds,
            intelligenceRequirementIds: c.intelligenceRequirementIds,
            timeline: (c.timeline ?? []).map((t) => ({
              at: t.at,
              kind: t.kind,
              summary: t.summary,
            })),
          },
        });
      }

      case "requirements_match": {
        const payload = await getTenantCoreSnapshotAction({ tenantId: actor.tenantId });
        if (!payload) return textResult({ error: "Tenant inventory unavailable" }, true);
        const snapshot = payload.snapshot;
        const indicator = findIndicator(snapshot, args);
        if (!indicator) return textResult({ error: "Indicator not found" }, true);

        const cveContext = {
          indicatorCveLinks: snapshot.indicatorCveLinks,
          vulnerabilities: snapshot.vulnerabilities,
          evidence: evidenceForIndicator(snapshot, indicator.id),
        };
        const matches = matchingIRs(
          indicator,
          snapshot.intelligenceRequirements,
          cveContext
        );

        return textResult({
          indicator: { id: indicator.id, value: indicator.value, type: indicator.type },
          matchCount: matches.length,
          matched: matches.map((ir: IntelligenceRequirement) => ({
            id: ir.id,
            pir: ir.pir,
            priority: ir.priority,
            owner: ir.owner,
            description: ir.description,
            // The rule that fired — this is the "why it matched" the description
            // promises, and the substance of the flagship relevance answer.
            matchRule: ir.matchRule,
          })),
        });
      }

      case "calibration_get": {
        const payload = await getTenantCoreSnapshotAction({ tenantId: actor.tenantId });
        if (!payload) return textResult({ error: "Tenant inventory unavailable" }, true);
        const labeled = labeledFromSnapshot(payload.snapshot, actor.tenantId);
        if (labeled.length === 0) {
          return textResult({
            labeledOutcomes: 0,
            note: "No human-confirmed dispositions with a recorded score yet — calibration needs recorded outcomes to compute. no_encounter / pending do not label; use blocked, bypassed, or false_positive.",
          });
        }
        const summary = summarizeLedger(labeled);
        const bins = calibrationCurve(labeled);
        const disagreements = computeScoreDispositionDisagreements(
          payload.snapshot.events,
          payload.snapshot.indicators
        );
        const caveats: string[] = [];
        if (labeled.length < 30) {
          caveats.push(
            `low_n: ${labeled.length} labeled outcomes — Brier and bins are directional until ~30+ human labels`
          );
        }
        if (summary.leadTime.n > 0 && summary.leadTime.medianDays === 0) {
          caveats.push(
            "lead_time: disposition labels use the same instant for score and reveal — median lead time will be ~0 until oracle-lag labels exist"
          );
        }
        const nonemptyBins = bins.filter((b) => b.revealed > 0);
        if (nonemptyBins.length < 2) {
          caveats.push(
            "sparse_curve: fewer than two score bands have revealed labels — monotonicity is not informative yet"
          );
        }
        return textResult({
          labeledOutcomes: labeled.length,
          summary,
          reliabilityBins: bins,
          disagreements,
          caveats,
        });
      }

      case "disposition_record": {
        if (!requireApiPermission(actor.auth, "disposition.update")) {
          return textResult(
            { error: "Token lacks disposition.update permission" },
            true
          );
        }
        const indicatorId =
          typeof args.indicatorId === "string" ? args.indicatorId.trim() : "";
        if (!indicatorId) return textResult({ error: "indicatorId is required" }, true);
        const controlKind =
          typeof args.controlKind === "string" &&
          CONTROL_KINDS.includes(args.controlKind as ControlKind)
            ? (args.controlKind as ControlKind)
            : null;
        if (!controlKind) {
          return textResult(
            { error: `controlKind must be one of ${CONTROL_KINDS.join(", ")}` },
            true
          );
        }
        const outcome =
          typeof args.outcome === "string" &&
          DISPOSITION_OUTCOMES.includes(args.outcome as DispositionOutcome)
            ? (args.outcome as DispositionOutcome)
            : null;
        if (!outcome) {
          return textResult(
            { error: `outcome must be one of ${DISPOSITION_OUTCOMES.join(", ")}` },
            true
          );
        }
        let bypassCause: BypassCause | undefined;
        if (args.bypassCause !== undefined) {
          if (
            typeof args.bypassCause !== "string" ||
            !BYPASS_CAUSES.includes(args.bypassCause as BypassCause)
          ) {
            return textResult(
              { error: `bypassCause must be one of ${BYPASS_CAUSES.join(", ")}` },
              true
            );
          }
          bypassCause = args.bypassCause as BypassCause;
        }
        if (outcome === "bypassed" && !bypassCause) {
          return textResult(
            { error: "bypassCause is required when outcome is 'bypassed'" },
            true
          );
        }
        const notes = typeof args.notes === "string" ? args.notes.trim() || undefined : undefined;

        // Verdict score AT the time of disposition — computed from current
        // evidence, not trusted from the agent, so the calibration anchor is real.
        const payload = await getTenantCoreSnapshotAction({ tenantId: actor.tenantId });
        if (!payload) return textResult({ error: "Tenant inventory unavailable" }, true);
        const indicator = payload.snapshot.indicators.find((i) => i.id === indicatorId);
        if (!indicator) return textResult({ error: "Indicator not found" }, true);
        const { presentation } = scoreIndicator(payload.snapshot, indicator);
        const verdictScoreAtTime = Math.round(presentation.score);

        const nowIso = new Date().toISOString();
        const disposition: Disposition = {
          id: `disp_${randomUUID().slice(0, 8)}`,
          indicatorId,
          controlId: `ctrl_agent_${randomUUID().slice(0, 6)}`,
          controlKind,
          deployedAt: nowIso,
          outcome,
          bypassCause,
          // Not analyst-confirmed. NOTE: analystConfirmed:false does NOT identify
          // an agent — connector telemetry and human-provisional entries set it
          // too. recordedByKind below is the actual provenance marker.
          analystConfirmed: false,
          recordedByKind: "service_principal",
          encounterCount: outcome === "no_encounter" ? 0 : 1,
          blockCount: outcome === "blocked" ? 1 : 0,
          lastEncounterAt: outcome === "no_encounter" ? undefined : nowIso,
          notes,
        };

        const auditEntry: AuditEntry = {
          id: `a_${randomUUID().slice(0, 8)}`,
          at: nowIso,
          actorId: actor.userId,
          // Agent as actor — distinguishable from a human disposition in the audit log.
          actorKind: "service_principal",
          action: "disposition.update",
          resourceKind: "indicator",
          resourceId: indicatorId,
          justification: `agent:mcp ${controlKind}:${outcome}`,
        };

        const platformEvent = appendEvent([], {
          kind: "disposition.received",
          actorId: actor.userId,
          scope: { kind: "indicator", id: indicatorId },
          payload: {
            indicatorId,
            outcome,
            bypassCause,
            verdictScoreAtTime,
            // Carries provenance into the calibration bridge so agent labels can
            // be excluded from the human-ground-truth calibration surface.
            recordedByKind: "service_principal",
          },
        })[0] as PlatformEvent;

        await recordDispositionPersistenceAction({
          actorId: actor.userId,
          tenantId: actor.tenantId,
          disposition,
          auditEntry,
          platformEvent,
        });

        return textResult({
          recorded: true,
          dispositionId: disposition.id,
          indicatorId,
          controlKind,
          outcome,
          bypassCause,
          verdictScoreAtTime,
          actorKind: "service_principal",
          recordedByKind: "service_principal",
          analystConfirmed: false,
        });
      }

      default:
        return textResult({ error: `Unknown tool: ${name}` }, true);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Platform tool failed";
    return textResult({ error: message }, true);
  }
}
