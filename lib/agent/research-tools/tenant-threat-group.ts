/**
 * Tenant threat-group record lookup.
 */

import { extractThreatActorLabel, isLookupThreatActorQuestion } from "../lookup-analyst-research";
import { groupTechniquesByTactic, TACTIC_LABEL, mitreUrl } from "@/lib/mitre";
import type { AgentResearchRunContext } from "./context";
import type { AgentResearchToolResult } from "./types";

export function runTenantThreatGroupGetTool(
  ctx: AgentResearchRunContext
): AgentResearchToolResult | null {
  if (!ctx.tenant) return null;

  const focusGroupId =
    ctx.pageContext?.focus?.kind === "threat_group" ? ctx.pageContext.focus.id : undefined;

  const actorLabel = extractThreatActorLabel(ctx.question);
  const group =
    (focusGroupId
      ? ctx.tenant.threatGroups.find((row) => row.id === focusGroupId)
      : undefined) ??
    (actorLabel
      ? ctx.tenant.threatGroups.find(
          (row) =>
            row.canonicalName.toLowerCase() === actorLabel.toLowerCase() ||
            row.aliases.some((alias) => alias.toLowerCase() === actorLabel.toLowerCase())
        )
      : undefined);

  if (!group) {
    if (!isLookupThreatActorQuestion(ctx.question) && !focusGroupId) return null;
    return null;
  }

  const claims: AgentResearchToolResult["claims"] = [
    {
      id: `tg_${group.id}_core`,
      source: "tenant_threat_group",
      fact: `**${group.canonicalName}** — ${group.motivation}, origin **${group.origin}**${group.active ? "" : " (inactive)"}.`,
    },
  ];

  if (group.aliases.length > 0) {
    claims.push({
      id: `tg_${group.id}_aliases`,
      source: "tenant_threat_group",
      fact: `Tenant aliases: **${group.aliases.join("**, **")}**.`,
    });
  }

  const techniques = group.attackTechniques ?? [];
  if (techniques.length > 0) {
    const grouped = groupTechniquesByTactic(techniques);
    claims.push({
      id: `tg_${group.id}_ttps`,
      source: "tenant_threat_group",
      fact: `Mapped ATT&CK: ${grouped.map((row) => `${TACTIC_LABEL[row.tactic]} (${row.techniques.map((t) => t.id).join(", ")})`).join("; ")}.`,
    });
  }

  const citations = techniques.slice(0, 3).map((id) => ({
    title: `${id} · MITRE ATT&CK`,
    url: mitreUrl(id),
  }));

  return {
    toolId: "tenant_threat_group_get",
    label: "Tenant threat group",
    detail: group.canonicalName,
    claims,
    citations,
  };
}
