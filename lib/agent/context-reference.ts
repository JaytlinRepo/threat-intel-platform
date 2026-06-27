import { indicatorTabLabel } from "@/lib/indicator-detail-tabs";
import type { AgentPageContext } from "./types";

function extractBold(text: string): string | undefined {
  const match = text.match(/\*\*(.+?)\*\*/);
  return match?.[1];
}

/** Short label for the composer context reference chip, e.g. "Indicator: 1.1.1.1". */
export function formatAgentContextReference(ctx: AgentPageContext): string {
  const working = ctx.focusMaterial ?? ctx.caseMaterial;

  if (working?.kind === "indicator") {
    const value = extractBold(working.headline) ?? working.id;
    return `Indicator: ${value}`;
  }

  if (working?.kind === "case") {
    const title = extractBold(working.headline) ?? working.id;
    return `Case: ${title}`;
  }

  if (working?.kind === "threat_group") {
    const name = extractBold(working.headline) ?? working.id;
    return `Threat actor: ${name}`;
  }

  if (working?.kind === "cluster") {
    const name = extractBold(working.headline) ?? working.id;
    return `Cluster: ${name}`;
  }

  if (ctx.workbenchQuery) {
    const tab = ctx.workbenchTab?.replace(/-/g, " ") ?? "workbench";
    const filter =
      ctx.workbenchQuery.length > 28 ? `${ctx.workbenchQuery.slice(0, 28)}…` : ctx.workbenchQuery;
    return `${tab}: ${filter}`;
  }

  return ctx.locationLabel;
}

export function agentContextReferenceDetail(ctx: AgentPageContext): string[] {
  const lines: string[] = [ctx.locationLabel];
  const working = ctx.focusMaterial ?? ctx.caseMaterial;

  if (working) {
    lines.push(working.headline.replace(/\*\*/g, ""));
    if (working.detail) lines.push(working.detail);
    if (ctx.indicatorTab) {
      lines.push(`${indicatorTabLabel(ctx.indicatorTab)} tab`);
    }
  }

  if (ctx.workbenchQuery) {
    lines.push(`Filter: ${ctx.workbenchQuery}`);
  }

  return lines;
}
