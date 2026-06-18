// Case / intel report drafting via Azure OpenAI. Server-only.

import { azureChatCompletion, isAzureOpenAiConfigured } from "./server/azure-openai";

export interface ReportDraftInput {
  caseTitle: string;
  caseStatus: string;
  severity: string;
  indicatorSummaries: string[];
  notes: string[];
  templateKind?: string;
}

const SYSTEM_PROMPT = `You draft internal threat-intelligence case reports for analyst review.

Rules:
- Use only facts from the provided case context
- Mark uncertainty explicitly ("possibly", "uncorroborated") when evidence is thin
- Structure: Executive summary (2-3 sentences), Key findings (bullets), Open questions, Recommended next steps
- Do NOT invent IOCs, threat actors, or timelines not in context
- Tone: professional, concise, suitable for a SOC lead audience

Return markdown only.`;

export async function draftCaseReport(input: ReportDraftInput): Promise<string | null> {
  if (!isAzureOpenAiConfigured()) return null;

  const body = [
    `Case: ${input.caseTitle}`,
    `Status: ${input.caseStatus}`,
    `Severity: ${input.severity}`,
    input.templateKind ? `Template: ${input.templateKind}` : "",
    "",
    "Linked indicators:",
    input.indicatorSummaries.length > 0
      ? input.indicatorSummaries.map((s) => `- ${s}`).join("\n")
      : "- (none linked)",
    "",
    "Case notes:",
    input.notes.length > 0 ? input.notes.map((n) => `- ${n}`).join("\n") : "- (none)",
  ]
    .filter(Boolean)
    .join("\n");

  try {
    const text = await azureChatCompletion(
      [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: `Draft a report from this case context:\n\n${body}` },
      ],
      { temperature: 0.4, maxTokens: 900 }
    );
    return text?.trim() || null;
  } catch {
    return null;
  }
}
