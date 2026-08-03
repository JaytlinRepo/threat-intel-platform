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
import { computeIndicatorCveSignal } from "@/lib/vulnerabilities/cve-indicator-signals";
import { matchingIRs } from "@/lib/ir-match";
import { appendEvent } from "@/lib/events";
import { bucketFromScore } from "@/lib/scoring";
import { snapshotScoringParams } from "@/lib/scoring-params";
import { calibrationCurve, summarizeLedger } from "@/lib/outcome-ledger/metrics";
import type { LabeledOutcome } from "@/lib/outcome-ledger/ledger";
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
      "Fetch one indicator from your tenant inventory by id or exact value: the computed threat score and severity, curation (tags, attribution, activity class), the in-environment flags (internal observation, mass scanner), and its disposition history — how your own controls have handled it. This is the 'does this matter to us?' view, not raw enrichment.",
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
      "Read your tenant's score-calibration surface built from recorded dispositions: reliability bins (predicted score vs. observed outcome), Brier score, lead time, and label counts. Use it to judge how much to trust the scores before acting on them. Agent-recorded dispositions are excluded so the calibration reflects human ground truth.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "disposition_record",
    description:
      "Record how one of your controls handled an indicator (blocked / bypassed / no encounter / false positive). This is the single write and the core calibration input — it feeds the outcome ledger. Recorded as an AGENT action (service_principal, unconfirmed) so it is distinguishable from an analyst-confirmed disposition. Requires disposition.update permission.",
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
  return map;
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
  const verdict = computeIndicatorVerdict(
    indicator,
    evidence,
    sourceMap(snapshot.sources),
    undefined,
    new Date(),
    cveSignal
  );
  const presentation = verdictPresentation(indicator, verdict, evidence);
  return { evidence, verdict, presentation, cveSignal };
}

/** Narrowed indicator row — the fields that change an analyst's next move. */
function narrowIndicator(
  snapshot: TenantCoreSnapshot,
  indicator: Indicator
): Record<string, unknown> {
  const { evidence, verdict, presentation } = scoreIndicator(snapshot, indicator);
  return {
    id: indicator.id,
    type: indicator.type,
    value: indicator.value,
    state: indicator.state,
    activityClass: indicator.activityClass,
    score: Math.round(presentation.score),
    severity: presentation.severity,
    enforcementPosture: presentation.enforcementPosture,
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

        const base = narrowIndicator(snapshot, indicator);
        const result: Record<string, unknown> = { indicator: base };

        if (requireApiPermission(actor.auth, "disposition.read")) {
          const history = snapshot.dispositions
            .filter((d) => d.indicatorId === indicator.id)
            .map((d) => ({
              controlKind: d.controlKind,
              outcome: d.outcome,
              bypassCause: d.bypassCause,
              analystConfirmed: d.analystConfirmed,
              // Provenance at read time: "user" (analyst/connector) vs
              // "service_principal" (agent). Legacy rows have no marker → "user".
              recordedByKind: d.recordedByKind ?? "user",
              lastEncounterAt: d.lastEncounterAt,
              notes: d.notes,
            }));
          result.dispositionHistory = history;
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
            note: "No human-confirmed dispositions with a recorded score yet — calibration needs recorded outcomes to compute.",
          });
        }
        const summary = summarizeLedger(labeled);
        const bins = calibrationCurve(labeled);
        return textResult({
          labeledOutcomes: labeled.length,
          summary,
          reliabilityBins: bins,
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
