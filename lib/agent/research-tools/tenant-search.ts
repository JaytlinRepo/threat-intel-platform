/**
 * Workbench search preview — structured query against tenant indicator inventory.
 *
 * Self-corrects before reporting "none": a zero-hit query that still carries a
 * value substring alongside structural facets re-runs on facets alone, so a
 * stray free-text token can never turn real facet matches into a false "none".
 */

import { shouldUseWorkbenchSearch } from "../app-routes";
import {
  interpret,
  renderQuery,
  executeQuery,
  hasStructuralFilters,
  type StructuredQuery,
} from "@/lib/search-query";
import { formatRoundedScore } from "../reply-presentation";
import { computeIndicatorVerdict } from "@/lib/indicator-verdict";
import type { AgentResearchRunContext } from "./context";
import type { AgentResearchToolResult } from "./types";
import type { Indicator } from "@/lib/types";

function runQuery(ctx: AgentResearchRunContext, query: StructuredQuery): Indicator[] {
  return executeQuery(
    query,
    ctx.tenant!.indicators,
    ctx.tenant!.evidence,
    ctx.tenant!.sources
  );
}

export function runTenantSearchTool(ctx: AgentResearchRunContext): AgentResearchToolResult | null {
  if (!ctx.tenant) return null;
  if (ctx.surface === "analyst_ide") return null;
  if (!shouldUseWorkbenchSearch(ctx.question)) return null;

  const interpretation = interpret(ctx.question);
  let query = interpretation.query;
  let rendered = renderQuery(query);
  if (!rendered) return null;

  let matches = runQuery(ctx, query);
  let correctionNote: string | undefined;

  if (matches.length === 0 && query.text && hasStructuralFilters(query)) {
    const withoutText: StructuredQuery = { ...query, text: undefined };
    const retried = runQuery(ctx, withoutText);
    if (retried.length > 0) {
      correctionNote = `Dropped the free-text filter "${query.text}" — it excluded every facet match.`;
      query = withoutText;
      rendered = renderQuery(query);
      matches = retried;
    }
  }

  if (matches.length === 0) {
    return {
      toolId: "tenant_search",
      label: "Workbench search",
      detail: rendered,
      claims: [
        {
          id: "tenant_search_empty",
          source: "tenant_inventory",
          fact: `No indicators match **${rendered}** in your workbench inventory.`,
        },
      ],
    };
  }

  const preview = matches.slice(0, 5);
  const claims = preview.map((indicator, index) => {
    const evidence = ctx.tenant!.evidence.filter(
      (row) => row.subjectKind === "indicator" && row.subjectId === indicator.id
    );
    const verdict = computeIndicatorVerdict(indicator, evidence, ctx.tenant!.sources);
    return {
      id: `search_${indicator.id}_${index}`,
      source: "tenant_inventory",
      fact: `**${indicator.value}** (${indicator.type}) — score **${formatRoundedScore(verdict.score)}**, ${indicator.state}, ${indicator.activityClass.replace(/_/g, " ")}.`,
    };
  });

  if (matches.length > preview.length) {
    claims.push({
      id: "tenant_search_more",
      source: "tenant_inventory",
      fact: `…and **${matches.length - preview.length}** more — open workbench search for the full list.`,
    });
  }

  return {
    toolId: "tenant_search",
    label: "Workbench search",
    detail: correctionNote ? `${rendered} · ${correctionNote}` : rendered,
    claims,
  };
}
