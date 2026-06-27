import { getTemplate } from "@/lib/case-templates";
import type { Case, CaseTemplateKind } from "@/lib/types";

export function resolveCaseTemplateFromText(question: string): CaseTemplateKind | null {
  const lower = question.toLowerCase();
  if (/\b(phish|phishing|credential|smish|spearphish)\b/.test(lower)) {
    return "phishing_infrastructure";
  }
  if (/\bransomware\b/.test(lower)) return "ransomware_indicator";
  if (/\b(nation[- ]state|apt\b|state[- ]sponsored)\b/.test(lower)) {
    return "nation_state_activity";
  }
  if (/\bsupply[- ]chain\b/.test(lower)) return "supply_chain_compromise";
  if (/\binsider\b/.test(lower)) return "insider_threat";
  if (
    /\b(create|new|open|start|spin up|build)\b/.test(lower) &&
    /\bcase(s)?\b/.test(lower)
  ) {
    return "phishing_infrastructure";
  }
  if (/\binvestigation\b/.test(lower) && /\b(start|open|new)\b/.test(lower)) {
    return "phishing_infrastructure";
  }
  return null;
}

export function createCaseFromTemplate(input: {
  templateKind: CaseTemplateKind;
  currentUserId: string;
  indicatorIds?: string[];
  titleSuffix?: string;
}): Case {
  const template = getTemplate(input.templateKind);
  if (!template) {
    throw new Error(`Unknown case template: ${input.templateKind}`);
  }

  const id = `case_${Math.random().toString(36).slice(2, 8)}`;
  const now = new Date().toISOString();

  return {
    id,
    title: `${template.name}${input.titleSuffix ? ` — ${input.titleSuffix}` : " — new"}`,
    status: "open",
    severity: template.defaultSeverity,
    assignedTo: input.currentUserId,
    templateKind: input.templateKind,
    createdAt: now,
    intelligenceRequirementIds: [],
    indicatorIds: input.indicatorIds ?? [],
    summary: `New ${template.name.toLowerCase()} investigation. ${template.analyticalQuestions[0] ?? ""}`,
    notes: [],
    actions: [],
    timeline: [
      {
        id: `t_${id}_1`,
        at: now,
        kind: "case_created",
        actorId: input.currentUserId,
        summary: `Case created · template ${input.templateKind}`,
      },
    ],
  };
}
