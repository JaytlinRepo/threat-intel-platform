/**
 * AI assessment for a threat-actor dossier — the actor analogue of the malware
 * and CVE assessments. Pulls recent web context (targeting, campaigns, TTP
 * changes, notable operations) via the agent's web-search tool, then synthesizes
 * a grounded analyst assessment. Best-effort: null when model/search unavailable.
 */

import { completeForTask } from "@/lib/ai/model-gateway";
import { runWebSearch } from "@/lib/server/web-search";
import type { CveAssessment } from "./cve-assessment";
import type { ThreatActorDossier } from "./threat-actor-dossier";

const SYSTEM_PROMPT = `You are a threat-intelligence analyst. You are given structured facts about a threat actor / intrusion set (names/aliases, MITRE ATT&CK G-code, the malware it uses, techniques, curated motivation/origin) plus recent web-search snippets. Write a concise, decision-useful assessment for a SOC analyst.

Rules:
- Ground every claim in the provided facts or the web snippets. Do NOT invent aliases, campaigns, victims, or dates.
- Cover: who the actor is (attribution/origin/motivation), who/what they target, notable campaigns or operations, signature tooling/TTPs, and current activity level.
- If the web context is thin, say what is and isn't known — do not speculate.
- Return ONLY minified JSON: {"summary": string (2-4 sentences), "keyPoints": string[] (3-6 short bullets)}.`;

function dossierFacts(d: ThreatActorDossier): string {
  const g = d.group;
  const lines: string[] = [`Threat actor: ${g?.name ?? d.query}`];
  if (g?.aliases.length) lines.push(`Aliases: ${g.aliases.join(", ")}.`);
  if (g?.attackId) lines.push(`MITRE ATT&CK group: ${g.attackId}.`);
  if (g?.origin) lines.push(`Origin (curated): ${g.origin}.`);
  if (g?.motivation) lines.push(`Motivation (curated): ${g.motivation}.`);
  if (typeof g?.active === "boolean") lines.push(`Tracked as ${g.active ? "active" : "inactive"}.`);
  if (g?.description) lines.push(`MITRE description: ${g.description.split("\n")[0]}`);
  if (d.software.length) lines.push(`Known tooling: ${d.software.slice(0, 12).join(", ")}.`);
  if (d.techniques.length) lines.push(`Techniques (MITRE): ${d.techniques.slice(0, 12).join(", ")}.`);
  if (d.linkedIndicators.length) lines.push(`Tenant indicators tagged to this actor: ${d.linkedIndicators.length}.`);
  return lines.join("\n");
}

export interface ThreatActorAssessmentDeps {
  webSearch?: typeof runWebSearch;
  complete?: typeof completeForTask;
}

export async function generateThreatActorAssessment(
  dossier: ThreatActorDossier,
  deps: ThreatActorAssessmentDeps = {}
): Promise<CveAssessment | null> {
  const webSearch = deps.webSearch ?? runWebSearch;
  const complete = deps.complete ?? completeForTask;
  const name = dossier.group?.name ?? dossier.query;

  try {
    const search = await webSearch(
      `${name} threat actor targeting campaigns tactics attribution latest activity`
    ).catch(() => null);
    const hits = (search?.results ?? []).slice(0, 6);
    const webContext =
      hits.length > 0
        ? hits.map((h, i) => `[${i + 1}] ${h.title} — ${h.snippet} (${h.url})`).join("\n")
        : "(no recent web results found)";

    const { content } = await complete({
      task: "brief.synthesize",
      jsonObject: true,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: `Threat actor facts:\n${dossierFacts(dossier)}\n\nRecent web context:\n${webContext}` },
      ],
    });

    const parsed = JSON.parse(content) as { summary?: unknown; keyPoints?: unknown };
    const summary = typeof parsed.summary === "string" ? parsed.summary.trim() : "";
    const keyPoints = Array.isArray(parsed.keyPoints)
      ? parsed.keyPoints.filter((p): p is string => typeof p === "string" && p.trim().length > 0).slice(0, 6)
      : [];
    if (!summary && keyPoints.length === 0) return null;

    return { summary, keyPoints, citations: hits.map((h) => ({ title: h.title, url: h.url })) };
  } catch {
    return null;
  }
}
