import type { ChartInsightPayload } from "./dashboard-chart-insight-types";
import { deterministicChartInsight } from "./dashboard-chart-insight-deterministic";
import { azureChatCompletion, isAzureOpenAiConfigured } from "./server/azure-openai";

const SYSTEM_PROMPT = `You write short chart insights for a threat-intelligence dashboard.

Rules:
- Use ONLY numbers and labels present in the facts JSON
- 1-2 sentences, plain analyst prose
- Describe what changed, peaked, or dominates — not what the analyst should do
- Do NOT recommend block/monitor/allow actions
- Do NOT invent entities, actors, or IOCs not in the facts

Return ONLY valid JSON:
{ "insight": string }`;

interface LlmPayload {
  insight?: unknown;
}

export async function generateChartInsightWithAzure(
  payload: ChartInsightPayload,
  signal?: AbortSignal
): Promise<string | null> {
  if (!isAzureOpenAiConfigured()) return null;

  try {
    const content = await azureChatCompletion(
      [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content: `Chart: ${payload.label}\nKind: ${payload.kind}\nWindow: ${payload.windowDays} days\n\nFacts:\n${JSON.stringify(payload.facts, null, 2)}`,
        },
      ],
      { jsonObject: true, temperature: 0.25, maxTokens: 180, signal }
    );

    const parsed = JSON.parse(content) as LlmPayload;
    if (typeof parsed.insight !== "string") return null;
    const text = parsed.insight.trim().slice(0, 320);
    return text.length > 0 ? text : null;
  } catch {
    return null;
  }
}

export async function generateChartInsight(
  payload: ChartInsightPayload,
  signal?: AbortSignal
): Promise<{ insight: string; source: "azure" | "deterministic"; configured: boolean }> {
  const configured = isAzureOpenAiConfigured();
  const fallback = deterministicChartInsight(payload);

  if (!configured) {
    return { insight: fallback, source: "deterministic", configured: false };
  }

  const ai = await generateChartInsightWithAzure(payload, signal);
  if (ai) {
    return { insight: ai, source: "azure", configured: true };
  }

  return { insight: fallback, source: "deterministic", configured: true };
}
