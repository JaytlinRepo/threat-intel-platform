/**
 * Tenant indicator lookup — score, state, and evidence summary from workbench inventory.
 */

import { resolveSessionIndicator } from "../session-memory";
import { resolveIndicatorFromText } from "../indicator-resolve";
import { isIndicatorScopedQuestion } from "../session-memory";
import { computeIndicatorVerdict } from "@/lib/indicator-verdict";
import { computeIndicatorEnvironmentSeen } from "@/lib/indicator-observations";
import { SCORE_MAX, bucketFromScore } from "@/lib/scoring";
import { describeVerdictConfidence } from "@/lib/verdict-confidence-explain";
import { formatRoundedScore } from "../reply-presentation";
import type { AgentResearchRunContext } from "./context";
import type { AgentResearchToolResult } from "./types";

function wantsTenantIndicator(question: string): boolean {
  return (
    isIndicatorScopedQuestion(question) ||
    /\b(indicator|ioc|this ip|this domain|this hash|score|verdict|evidence)\b/i.test(question)
  );
}

export function runTenantIndicatorGetTool(
  ctx: AgentResearchRunContext
): AgentResearchToolResult | null {
  if (!ctx.tenant) return null;
  if (ctx.surface === "analyst_ide") return null;
  if (!wantsTenantIndicator(ctx.question)) return null;

  const pageContext = ctx.pageContext;
  if (!pageContext && !ctx.threadFocus?.indicatorId) {
    const fromText = resolveIndicatorFromText(ctx.question, ctx.tenant.indicators);
    if (!fromText) return null;
  }

  const indicatorRef =
    (pageContext?.focus?.kind === "indicator"
      ? pageContext.focus.id
      : undefined) ??
    ctx.threadFocus?.indicatorId ??
    resolveSessionIndicator(
      ctx.question,
      pageContext ?? {
        pathname: "/workbench/indicators",
        surface: "workbench",
        locationLabel: "Workbench",
        narrative: "",
        overlayStack: [],
        summary: "",
      },
      ctx.indicatorIndex ?? ctx.tenant.indicators,
      ctx.threadFocus ?? {}
    )?.id ??
    resolveIndicatorFromText(ctx.question, ctx.tenant.indicators)?.id;

  const indicator = indicatorRef
    ? ctx.tenant.indicators.find((row) => row.id === indicatorRef)
    : undefined;

  if (!indicator) return null;

  const indicatorEvidence = ctx.tenant.evidence.filter(
    (row) => row.subjectKind === "indicator" && row.subjectId === indicator.id
  );
  const verdict = computeIndicatorVerdict(indicator, indicatorEvidence, ctx.tenant.sources);
  const rounded = formatRoundedScore(verdict.score);
  const bucket = bucketFromScore(verdict.score);

  const claims: AgentResearchToolResult["claims"] = [
    {
      id: `ind_${indicator.id}_value`,
      source: "tenant_indicator",
      fact: `**${indicator.value}** (${indicator.type.replace(/_/g, " ")}) — state **${indicator.state}**, activity **${indicator.activityClass.replace(/_/g, " ")}**.`,
    },
    {
      id: `ind_${indicator.id}_score`,
      source: "tenant_verdict",
      fact: `Computed score **${rounded} / ${SCORE_MAX}** (${bucket}) from ${indicatorEvidence.length} evidence factor${indicatorEvidence.length === 1 ? "" : "s"}.`,
    },
    {
      id: `ind_${indicator.id}_confidence`,
      source: "tenant_verdict",
      fact: describeVerdictConfidence(verdict),
    },
  ];

  if (indicator.tags.length > 0) {
    claims.push({
      id: `ind_${indicator.id}_tags`,
      source: "tenant_indicator",
      fact: `Tags: ${indicator.tags.slice(0, 5).map((tag) => `**${tag}**`).join(", ")}.`,
    });
  }

  if (indicator.threatGroupIds.length > 0) {
    const names = indicator.threatGroupIds
      .map((id) => ctx.tenant!.threatGroups.find((group) => group.id === id)?.canonicalName ?? id)
      .slice(0, 3);
    claims.push({
      id: `ind_${indicator.id}_attribution`,
      source: "tenant_indicator",
      fact: `Attributed threat groups in tenant: **${names.join("**, **")}**.`,
    });
  }

  if (indicator.isMassScanner) {
    claims.push({
      id: `ind_${indicator.id}_mass_scanner`,
      source: "tenant_indicator",
      fact: "Flagged as a **mass scanner** — de-emphasized unless internally observed.",
    });
  }

  if (indicator.internalObservation) {
    const count = indicator.internalObservationCount ?? 1;
    claims.push({
      id: `ind_${indicator.id}_internal`,
      source: "tenant_environment",
      fact: `Internally observed in this tenant (**${count}** observation${count === 1 ? "" : "s"}).`,
    });
  }

  const environmentSeen = computeIndicatorEnvironmentSeen({
    indicatorId: indicator.id,
    indicator,
    evidence: indicatorEvidence,
    sources: ctx.tenant.sources,
  });
  if (environmentSeen.inEnvironment) {
    const window =
      environmentSeen.firstSeenAt && environmentSeen.lastSeenAt
        ? ` First **${environmentSeen.firstSeenAt.slice(0, 10)}**, last **${environmentSeen.lastSeenAt.slice(0, 10)}**.`
        : "";
    claims.push({
      id: `ind_${indicator.id}_environment_seen`,
      source: "tenant_environment",
      fact: `Seen in the tenant detection stack.${window}`,
    });
  }

  const dispositions = (ctx.tenant.dispositions ?? [])
    .filter((row) => row.indicatorId === indicator.id)
    .sort((a, b) => {
      const aStamp = Date.parse(a.lastEncounterAt ?? a.deployedAt) || 0;
      const bStamp = Date.parse(b.lastEncounterAt ?? b.deployedAt) || 0;
      return bStamp - aStamp;
    });
  const latestDisposition = dispositions[0];
  if (latestDisposition) {
    const bypass = latestDisposition.bypassCause
      ? `; bypass **${latestDisposition.bypassCause.replace(/_/g, " ")}**`
      : "";
    claims.push({
      id: `ind_${indicator.id}_disposition`,
      source: "tenant_environment",
      fact: `Latest disposition: **${latestDisposition.outcome.replace(/_/g, " ")}** via ${latestDisposition.controlKind.replace(
        /_/g,
        " "
      )} (${latestDisposition.encounterCount} encounter${
        latestDisposition.encounterCount === 1 ? "" : "s"
      })${bypass}.`,
    });
  }

  return {
    toolId: "tenant_indicator_get",
    label: "Tenant indicator",
    detail: indicator.value,
    claims,
  };
}
