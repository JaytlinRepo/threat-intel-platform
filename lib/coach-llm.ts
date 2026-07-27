// Submission coach via Azure OpenAI (§6.7). Server-only.

import {
  assessNarrative,
  type CoachAssessment,
  type ResolvedReference,
  KNOWN_MALWARE_FAMILIES,
} from "./coach";
import { completeForTask } from "@/lib/ai/model-gateway";
import type { ThreatGroup } from "./types";
import { isAzureOpenAiConfigured } from "./server/azure-openai";

export const COACH_COVERAGE_QUESTIONS = [
  "Where you observed this",
  "What activity was associated with it",
  "What made it notable",
] as const;

const SYSTEM_PROMPT = `You are a submission coach for a threat-intelligence platform (§6.7).

Evaluate the analyst's context-of-observation narrative. You NEVER:
- write analytical conclusions or attribution
- rewrite or suggest replacement text for their narrative
- recommend blocking or approving the submission

Return ONLY valid JSON. Emit the fields in this exact order — assess coverage and
write your observations FIRST, then let "score" follow from that analysis (do not
decide the number before you have worked through coverage):
{
  "coverage": [
    { "question": string, "addressed": boolean, "suggestion": string (only when addressed is false) }
  ],
  "observations": string[] (max 3 short, actionable coaching notes — no analytical claims),
  "resolvedReferences": [
    {
      "mention": string,
      "resolvedTo": { "kind": "threat_group" | "malware_family", "canonicalName": string, "id": string (threat_group only, from catalog) },
      "matchKind": "exact" | "alias" | "fuzzy"
    }
  ],
  "unresolvedReferences": string[] (capitalized entity-like terms mentioned but not in catalog),
  "score": number 0-100 (must reflect the coverage and observations above)
}

Coverage MUST use these exact question strings in order:
${COACH_COVERAGE_QUESTIONS.map((q) => `- "${q}"`).join("\n")}

Only resolve entities from the provided catalogs. Never invent threat groups or malware families.`;

interface LlmCoachPayload {
  score?: unknown;
  coverage?: unknown;
  observations?: unknown;
  resolvedReferences?: unknown;
  unresolvedReferences?: unknown;
}

function buildEntityCatalog(threatGroups: ThreatGroup[]): string {
  const lines: string[] = ["Threat groups:"];
  if (threatGroups.length === 0) {
    lines.push("- (none in tenant)");
  } else {
    for (const g of threatGroups.slice(0, 40)) {
      const aliases = g.aliases.length > 0 ? ` aliases: ${g.aliases.join(", ")}` : "";
      lines.push(`- ${g.canonicalName} (id: ${g.id})${aliases}`);
    }
  }
  lines.push("", "Malware families:", KNOWN_MALWARE_FAMILIES.join(", "));
  return lines.join("\n");
}

function parseResolvedReferences(
  raw: unknown,
  threatGroups: ThreatGroup[]
): ResolvedReference[] {
  if (!Array.isArray(raw)) return [];
  const groupsById = new Map(threatGroups.map((g) => [g.id, g]));
  const groupsByName = new Map(
    threatGroups.flatMap((g) => [
      [g.canonicalName.toLowerCase(), g] as const,
      ...g.aliases.map((a) => [a.toLowerCase(), g] as const),
    ])
  );

  const out: ResolvedReference[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const mention = typeof row.mention === "string" ? row.mention.trim() : "";
    const matchKind = row.matchKind;
    const resolvedTo = row.resolvedTo;
    if (!mention || !resolvedTo || typeof resolvedTo !== "object") continue;

    const rt = resolvedTo as Record<string, unknown>;
    const kind = rt.kind;
    const canonicalName =
      typeof rt.canonicalName === "string" ? rt.canonicalName.trim() : "";
    if (kind !== "threat_group" && kind !== "malware_family") continue;
    if (!canonicalName) continue;

    if (kind === "malware_family") {
      if (!KNOWN_MALWARE_FAMILIES.some((m) => m.toLowerCase() === canonicalName.toLowerCase())) {
        continue;
      }
      out.push({
        mention,
        resolvedTo: { kind: "malware_family", canonicalName },
        matchKind:
          matchKind === "exact" || matchKind === "alias" || matchKind === "fuzzy"
            ? matchKind
            : "fuzzy",
      });
      continue;
    }

    const id = typeof rt.id === "string" ? rt.id : undefined;
    const group = (id && groupsById.get(id)) || groupsByName.get(canonicalName.toLowerCase());
    if (!group) continue;

    out.push({
      mention,
      resolvedTo: {
        kind: "threat_group",
        canonicalName: group.canonicalName,
        id: group.id,
      },
      matchKind:
        matchKind === "exact" || matchKind === "alias" || matchKind === "fuzzy"
          ? matchKind
          : mention.toLowerCase() === group.canonicalName.toLowerCase()
            ? "exact"
            : "alias",
    });
  }
  return out;
}

export function parseCoachPayload(
  raw: unknown,
  threatGroups: ThreatGroup[]
): CoachAssessment | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as LlmCoachPayload;

  const scoreRaw = typeof p.score === "number" && Number.isFinite(p.score) ? p.score : null;
  if (scoreRaw === null) return null;
  const score = Math.max(0, Math.min(100, Math.round(scoreRaw)));

  const coverage: CoachAssessment["coverage"] = [];
  const coverageRaw = Array.isArray(p.coverage) ? p.coverage : [];
  for (let i = 0; i < COACH_COVERAGE_QUESTIONS.length; i++) {
    const question = COACH_COVERAGE_QUESTIONS[i];
    const row = coverageRaw[i];
    if (row && typeof row === "object") {
      const c = row as Record<string, unknown>;
      coverage.push({
        question,
        addressed: c.addressed === true,
        suggestion:
          c.addressed !== true && typeof c.suggestion === "string"
            ? c.suggestion.trim()
            : undefined,
      });
    } else {
      coverage.push({ question, addressed: false });
    }
  }

  const observations = Array.isArray(p.observations)
    ? p.observations
        .filter((o): o is string => typeof o === "string" && o.trim().length > 0)
        .map((o) => o.trim())
        .slice(0, 3)
    : [];

  const resolvedReferences = parseResolvedReferences(p.resolvedReferences, threatGroups);

  const unresolvedReferences = Array.isArray(p.unresolvedReferences)
    ? p.unresolvedReferences
        .filter((u): u is string => typeof u === "string" && u.trim().length > 0)
        .map((u) => u.trim())
        .slice(0, 5)
    : [];

  return {
    score,
    coverage,
    observations,
    resolvedReferences,
    unresolvedReferences,
    insufficient: false,
  };
}

export async function assessNarrativeWithAzure(
  narrative: string,
  threatGroups: ThreatGroup[]
): Promise<CoachAssessment | null> {
  if (!isAzureOpenAiConfigured()) return null;

  const trimmed = narrative.trim();
  if (trimmed.length < 20) return null;

  try {
    const { content } = await completeForTask({
      task: "coach.assess",
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content: `${buildEntityCatalog(threatGroups)}\n\nNarrative:\n${trimmed}`,
        },
      ],
    });

    const parsed = JSON.parse(content) as unknown;
    return parseCoachPayload(parsed, threatGroups);
  } catch {
    return null;
  }
}

/** Instant deterministic assessment; used as fallback and for empty narratives. */
export function assessNarrativeDeterministic(
  narrative: string,
  threatGroups: ThreatGroup[]
): CoachAssessment {
  return assessNarrative(
    {
      indicatorType: "ip",
      value: "",
      sourceOfObservation: "siem_alert",
      contextOfObservation: narrative,
      activityTags: ["Unknown"],
      corroboratingEvidence: "",
      sensitivity: "TLP:AMBER",
    },
    threatGroups
  );
}