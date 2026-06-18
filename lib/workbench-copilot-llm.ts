// Workbench copilot — bounded Q&A over current tab context. Server-only.

import { azureChatCompletion, isAzureOpenAiConfigured } from "./server/azure-openai";
import type { WorkbenchEntityTab } from "./workbench-tabs";
import { workbenchEntityTabLabel } from "./workbench-tabs";

export interface WorkbenchCopilotContext {
  tab: WorkbenchEntityTab | "/workbench/indicators";
  query: string;
  summary: string;
}

const SYSTEM_PROMPT = `You are a workbench copilot for a threat-intelligence platform.

You help analysts understand what they are looking at and what to do next. You NEVER:
- invent indicators, cases, campaigns, or threat groups not in the context
- recommend destructive actions (blocking, deleting) without citing context
- claim attribution beyond what the context supports

Keep answers under 120 words. Use short paragraphs or bullets. If context is insufficient, say what is missing.

Return plain text only — no JSON.`;

export async function askWorkbenchCopilot(
  question: string,
  context: WorkbenchCopilotContext
): Promise<string | null> {
  if (!isAzureOpenAiConfigured()) return null;

  const tabLabel =
    context.tab === "/workbench/indicators"
      ? "Indicators"
      : workbenchEntityTabLabel(context.tab);

  const user = [
    `Active tab: ${tabLabel}`,
    context.query ? `Search query: "${context.query}"` : "No active search filter.",
    "",
    "Workbench snapshot:",
    context.summary,
    "",
    `Analyst question: ${question.trim()}`,
  ].join("\n");

  try {
    const text = await azureChatCompletion(
      [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: user },
      ],
      { temperature: 0.35, maxTokens: 400 }
    );
    return text?.trim() || null;
  } catch {
    return null;
  }
}
