import type { ChartInsightPayload } from "./dashboard-chart-insight-types";
import { CHART_INSIGHT_SYSTEM_PROMPT } from "@/lib/ai/prompts/chart-insight";
import { runHybridTask } from "@/lib/ai/run-hybrid-task";
import { deterministicChartInsight } from "./dashboard-chart-insight-deterministic";
import { completeForTask } from "@/lib/ai/model-gateway";
import { isAzureOpenAiConfigured } from "./server/azure-openai";

interface LlmPayload {
  insight?: unknown;
}

function parseChartInsightPayload(raw: unknown): string | null {
  if (!raw || typeof raw !== "object") return null;
  const parsed = raw as LlmPayload;
  if (typeof parsed.insight !== "string") return null;
  const text = parsed.insight.trim().slice(0, 320);
  return text.length > 0 ? text : null;
}

export async function generateChartInsightWithAzure(
  payload: ChartInsightPayload,
  signal?: AbortSignal
): Promise<string | null> {
  if (!isAzureOpenAiConfigured()) return null;

  try {
    const { content } = await completeForTask({
      task: "chart.insight",
      messages: [
        { role: "system", content: CHART_INSIGHT_SYSTEM_PROMPT },
        {
          role: "user",
          content: `Chart: ${payload.label}\nKind: ${payload.kind}\nWindow: ${payload.windowDays} days\n\nFacts:\n${JSON.stringify(payload.facts, null, 2)}`,
        },
      ],
      signal,
    });
    return parseChartInsightPayload(JSON.parse(content) as unknown);
  } catch {
    return null;
  }
}

export async function generateChartInsight(
  payload: ChartInsightPayload,
  signal?: AbortSignal
): Promise<{ insight: string; source: "azure" | "deterministic"; configured: boolean }> {
  const result = await runHybridTask({
    task: "chart.insight",
    buildDeterministic: () => deterministicChartInsight(payload),
    buildAzureRequest: () => ({
      messages: [
        { role: "system", content: CHART_INSIGHT_SYSTEM_PROMPT },
        {
          role: "user",
          content: `Chart: ${payload.label}\nKind: ${payload.kind}\nWindow: ${payload.windowDays} days\n\nFacts:\n${JSON.stringify(payload.facts, null, 2)}`,
        },
      ],
    }),
    parseAzure: (content) => parseChartInsightPayload(JSON.parse(content) as unknown),
    signal,
  });

  return {
    insight: result.value,
    source: result.source,
    configured: result.configured,
  };
}
