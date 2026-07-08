// Case / intel report drafting via Azure OpenAI. Server-only.

import { REPORT_DRAFT_SYSTEM_PROMPT } from "@/lib/ai/prompts/report-draft";
import { completeForTask } from "@/lib/ai/model-gateway";
import { isAzureOpenAiConfigured } from "./server/azure-openai";

export interface ReportDraftInput {
  caseTitle: string;
  caseStatus: string;
  severity: string;
  indicatorSummaries: string[];
  notes: string[];
  templateKind?: string;
}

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
    const { content } = await completeForTask({
      task: "report.draft",
      messages: [
        { role: "system", content: REPORT_DRAFT_SYSTEM_PROMPT },
        { role: "user", content: `Draft a report from this case context:\n\n${body}` },
      ],
    });
    return content?.trim() || null;
  } catch {
    return null;
  }
}
