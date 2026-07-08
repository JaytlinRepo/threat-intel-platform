/**
 * Threat-group and MITRE technique lookup — tenant seed + public briefs + technique catalog.
 */

import {
  extractThreatActorLabel,
  isLookupTechniqueTopicQuestion,
  isLookupThreatActorQuestion,
} from "../lookup-analyst-research";
import { groupTechniquesByTactic, lookupTechnique, mitreUrl, TACTIC_LABEL } from "@/lib/mitre";
import { seedThreatGroups } from "@/lib/seed";
import { formatThreatActorBriefSection, resolveThreatActorBrief } from "../threat-actor-briefs";
import type { AgentResearchToolResult } from "./types";

const TECHNIQUE_ID_RE = /\bT\d{4}(?:\.\d+)?\b/i;

function findSeedThreatGroup(label: string) {
  const lower = label.toLowerCase();
  return seedThreatGroups.find(
    (group) =>
      group.canonicalName.toLowerCase() === lower ||
      group.aliases.some((alias) => alias.toLowerCase() === lower) ||
      lower.includes(group.canonicalName.toLowerCase())
  );
}

export function extractTechniqueIdFromQuestion(question: string): string | null {
  const match = question.match(TECHNIQUE_ID_RE);
  return match ? match[0].toUpperCase() : null;
}

export function runMitreTechniqueLookupTool(question: string): AgentResearchToolResult | null {
  if (!isLookupTechniqueTopicQuestion(question)) return null;

  const techniqueId = extractTechniqueIdFromQuestion(question);
  if (!techniqueId) {
    return {
      toolId: "mitre_technique_lookup",
      label: "MITRE ATT&CK lookup",
      detail: "technique search",
      claims: [
        {
          id: "mitre_technique_prompt",
          source: "mitre_attack",
          fact: "Ask with a technique ID (e.g. **T1566.001**) or name — I'll map it to ATT&CK reference material.",
        },
      ],
      citations: [
        {
          title: "MITRE ATT&CK · techniques",
          url: "https://attack.mitre.org/techniques/enterprise/",
        },
      ],
    };
  }

  const ref = lookupTechnique(techniqueId);
  return {
    toolId: "mitre_technique_lookup",
    label: "MITRE ATT&CK lookup",
    detail: techniqueId,
    claims: [
      {
        id: `technique_${techniqueId}`,
        source: "mitre_attack",
        fact: `**${ref.id}** — ${ref.name} (${TACTIC_LABEL[ref.tactic]}).`,
      },
    ],
    citations: [
      {
        title: `${ref.id} · MITRE ATT&CK`,
        url: mitreUrl(ref.id),
      },
    ],
  };
}

export function runMitreGroupLookupTool(
  question: string,
  conversationActor?: string | null
): AgentResearchToolResult | null {
  if (!isLookupThreatActorQuestion(question, conversationActor)) return null;

  const actorLabel = extractThreatActorLabel(question, conversationActor);
  if (!actorLabel) return null;

  const claims: AgentResearchToolResult["claims"] = [];
  const citations: AgentResearchToolResult["citations"] = [];
  const seedGroup = findSeedThreatGroup(actorLabel);
  const brief = resolveThreatActorBrief(actorLabel);

  if (seedGroup) {
    claims.push({
      id: `tg_${seedGroup.id}`,
      source: "tenant_threat_group",
      fact: `**${seedGroup.canonicalName}** — motivation **${seedGroup.motivation}**, origin **${seedGroup.origin}**.`,
    });
    if (seedGroup.aliases.length > 0) {
      claims.push({
        id: `tg_${seedGroup.id}_aliases`,
        source: "tenant_threat_group",
        fact: `Aliases in your tenant: **${seedGroup.aliases.join("**, **")}**.`,
      });
    }
    const techniques = seedGroup.attackTechniques ?? [];
    if (techniques.length > 0) {
      const grouped = groupTechniquesByTactic(techniques);
      const techniqueLine = grouped
        .map(
          (row) =>
            `${TACTIC_LABEL[row.tactic]}: ${row.techniques.map((t) => t.id).join(", ")}`
        )
        .join("; ");
      claims.push({
        id: `tg_${seedGroup.id}_ttps`,
        source: "mitre_attack",
        fact: `Mapped techniques: ${techniqueLine}.`,
      });
      for (const id of techniques.slice(0, 4)) {
        citations.push({
          title: `${id} · MITRE ATT&CK`,
          url: mitreUrl(id),
        });
      }
    }
  }

  if (brief) {
    for (const [index, bullet] of brief.bullets.entries()) {
      claims.push({
        id: `brief_${brief.canonicalName.toLowerCase().replace(/\s+/g, "_")}_${index}`,
        source: "public_reporting",
        fact: bullet,
      });
    }
  }

  if (claims.length === 0) {
    return null;
  }

  citations.push({
    title: "MITRE ATT&CK · group search",
    url: `https://attack.mitre.org/groups/`,
  });

  return {
    toolId: "mitre_group_lookup",
    label: "MITRE / threat-group lookup",
    detail: actorLabel,
    claims,
    citations,
  };
}

/** Deterministic prose block from brief — used when synthesis is skipped. */
export function formatMitreGroupLookupProse(question: string): string | undefined {
  const actorLabel = extractThreatActorLabel(question);
  const brief = actorLabel ? resolveThreatActorBrief(actorLabel) : null;
  return brief ? formatThreatActorBriefSection(brief) : undefined;
}
