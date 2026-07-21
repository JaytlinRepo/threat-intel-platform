/**
 * Platform-only — search tenant dispositions / bypass causes from store data.
 * No Azure/Stripe/Twilio calls; pure over AgentTenantResearchData.
 */

import type { BypassCause, Disposition, DispositionOutcome } from "@/lib/types";
import { parseTimeWindow } from "@/lib/time-window";
import type { AgentResearchRunContext } from "./context";
import type { AgentResearchToolResult } from "./types";

const OUTCOME_ALIASES: Record<string, DispositionOutcome> = {
  blocked: "blocked",
  block: "blocked",
  bypassed: "bypassed",
  bypass: "bypassed",
  "false positive": "false_positive",
  false_positive: "false_positive",
  fp: "false_positive",
  pending: "pending",
  "no encounter": "no_encounter",
  no_encounter: "no_encounter",
};

const BYPASS_ALIASES: Record<string, BypassCause> = {
  deployment_failure: "deployment_failure",
  "deployment failure": "deployment_failure",
  coverage_gap: "coverage_gap",
  "coverage gap": "coverage_gap",
  timing_gap: "timing_gap",
  "timing gap": "timing_gap",
  control_failure: "control_failure",
  "control failure": "control_failure",
  policy_override: "policy_override",
  "policy override": "policy_override",
};

function wantsDispositionSearch(question: string): boolean {
  return /\b(disposition|bypassed?|bypass cause|false positives?|blocked|no encounter|closed[- ]loop|what (was|got) blocked)\b/i.test(
    question
  );
}

function parseRecencyDays(question: string): number | null {
  const window = parseTimeWindow(question);
  if (!window) return null;
  // Dispositions are day-grained; round a sub-day window up to a full day.
  return Math.max(1, Math.ceil(window.sinceHours / 24));
}

function parseOutcomeFilter(question: string): DispositionOutcome | null {
  const lower = question.toLowerCase();
  for (const [alias, outcome] of Object.entries(OUTCOME_ALIASES)) {
    if (lower.includes(alias)) return outcome;
  }
  return null;
}

function parseBypassFilter(question: string): BypassCause | null {
  const lower = question.toLowerCase();
  for (const [alias, cause] of Object.entries(BYPASS_ALIASES)) {
    if (lower.includes(alias)) return cause;
  }
  return null;
}

function dispositionSortKey(row: Disposition): number {
  const stamp = row.lastEncounterAt ?? row.deployedAt;
  return Date.parse(stamp) || 0;
}

export function runTenantDispositionSearchTool(
  ctx: AgentResearchRunContext
): AgentResearchToolResult | null {
  if (!ctx.tenant) return null;
  if (ctx.surface === "analyst_ide") return null;
  if (!wantsDispositionSearch(ctx.question)) return null;

  const dispositions = ctx.tenant.dispositions ?? [];
  if (dispositions.length === 0) {
    return {
      toolId: "tenant_disposition_search",
      label: "Tenant dispositions",
      detail: "none recorded",
      claims: [
        {
          id: "disp_empty",
          source: "tenant_disposition",
          fact: "No disposition outcomes are recorded in this tenant yet.",
        },
      ],
    };
  }

  const outcomeFilter = parseOutcomeFilter(ctx.question);
  const bypassFilter = parseBypassFilter(ctx.question);
  const recencyDays = parseRecencyDays(ctx.question);
  const cutoff =
    recencyDays === null ? null : Date.now() - recencyDays * 24 * 60 * 60 * 1000;

  let filtered = dispositions.slice();
  if (outcomeFilter) {
    filtered = filtered.filter((row) => row.outcome === outcomeFilter);
  }
  if (bypassFilter) {
    filtered = filtered.filter((row) => row.bypassCause === bypassFilter);
  }
  if (cutoff !== null) {
    filtered = filtered.filter((row) => dispositionSortKey(row) >= cutoff);
  }

  // Focus indicator when the page is on one.
  const focusId =
    ctx.pageContext?.focus?.kind === "indicator" ? ctx.pageContext.focus.id : undefined;
  if (focusId && /\b(this|current)\b/i.test(ctx.question)) {
    filtered = filtered.filter((row) => row.indicatorId === focusId);
  }

  filtered.sort((a, b) => dispositionSortKey(b) - dispositionSortKey(a));

  const byOutcome: Partial<Record<DispositionOutcome, number>> = {};
  for (const row of filtered) {
    byOutcome[row.outcome] = (byOutcome[row.outcome] ?? 0) + 1;
  }
  const byBypass: Partial<Record<BypassCause, number>> = {};
  let uncategorizedBypass = 0;
  for (const row of filtered) {
    if (row.outcome !== "bypassed") continue;
    if (!row.bypassCause) {
      uncategorizedBypass += 1;
      continue;
    }
    byBypass[row.bypassCause] = (byBypass[row.bypassCause] ?? 0) + 1;
  }

  const outcomeRollup = Object.entries(byOutcome)
    .map(([outcome, count]) => `**${outcome.replace(/_/g, " ")}** × ${count}`)
    .join(", ");
  const bypassParts = Object.entries(byBypass).map(
    ([cause, count]) => `**${cause.replace(/_/g, " ")}** × ${count}`
  );
  if (uncategorizedBypass > 0) {
    bypassParts.push(`**uncategorized** × ${uncategorizedBypass}`);
  }
  const bypassRollup = bypassParts.join(", ");

  const claims: AgentResearchToolResult["claims"] = [
    {
      id: "disp_rollup",
      source: "tenant_disposition",
      fact: `Disposition matches: **${filtered.length}** of ${dispositions.length} recorded${
        recencyDays ? ` (last ${recencyDays}d)` : ""
      }${outcomeFilter ? `; filtered to **${outcomeFilter.replace(/_/g, " ")}**` : ""}.`,
    },
  ];

  if (outcomeRollup) {
    claims.push({
      id: "disp_by_outcome",
      source: "tenant_disposition",
      fact: `By outcome: ${outcomeRollup}.`,
    });
  }
  if (bypassRollup) {
    claims.push({
      id: "disp_by_bypass",
      source: "tenant_disposition",
      fact: `Bypass causes: ${bypassRollup}.`,
    });
  }

  const sample = filtered.slice(0, 5);
  for (const row of sample) {
    const indicator = ctx.tenant.indicators.find((item) => item.id === row.indicatorId);
    const label = indicator?.value ?? row.indicatorId;
    const bypass = row.bypassCause
      ? `; bypass **${row.bypassCause.replace(/_/g, " ")}**`
      : "";
    claims.push({
      id: `disp_${row.id}`,
      source: "tenant_disposition",
      fact: `**${label}** → **${row.outcome.replace(/_/g, " ")}** via ${row.controlKind.replace(
        /_/g,
        " "
      )} (${row.encounterCount} encounter${row.encounterCount === 1 ? "" : "s"})${bypass}.`,
    });
  }

  return {
    toolId: "tenant_disposition_search",
    label: "Tenant dispositions",
    detail: `${filtered.length} match${filtered.length === 1 ? "" : "es"}`,
    claims,
  };
}
