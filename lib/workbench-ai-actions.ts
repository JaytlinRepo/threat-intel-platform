"use server";

import { askWorkbenchCopilot, type WorkbenchCopilotContext } from "@/lib/workbench-copilot-llm";
import { draftCaseReport, type ReportDraftInput } from "@/lib/report-draft-llm";
import { isAzureOpenAiConfigured } from "@/lib/server/azure-openai";

export async function askWorkbenchCopilotAction(
  question: string,
  context: WorkbenchCopilotContext
): Promise<{ answer: string | null; configured: boolean }> {
  const configured = isAzureOpenAiConfigured();
  if (!configured) return { answer: null, configured: false };
  const answer = await askWorkbenchCopilot(question, context);
  return { answer, configured: true };
}

export async function draftCaseReportAction(
  input: ReportDraftInput
): Promise<{ draft: string | null; configured: boolean }> {
  const configured = isAzureOpenAiConfigured();
  if (!configured) return { draft: null, configured: false };
  const draft = await draftCaseReport(input);
  return { draft, configured: true };
}

export async function getWorkbenchAiStatusAction(): Promise<{ configured: boolean }> {
  return { configured: isAzureOpenAiConfigured() };
}
