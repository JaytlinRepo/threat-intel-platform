"use server";

import { draftCaseReport, type ReportDraftInput } from "@/lib/report-draft-llm";
import { isAzureOpenAiConfigured } from "@/lib/server/azure-openai";

export async function draftCaseReportAction(
  input: ReportDraftInput
): Promise<{ draft: string | null; configured: boolean }> {
  const configured = isAzureOpenAiConfigured();
  if (!configured) return { draft: null, configured: false };
  const draft = await draftCaseReport(input);
  return { draft, configured: true };
}
