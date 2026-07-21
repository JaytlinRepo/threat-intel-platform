import type { ChatMessage } from "@/lib/server/azure-openai";

/** Bounded LLM surfaces — maps to routing profiles in the model gateway. */
export type AiTask =
  | "agent.ask"
  | "agent.act"
  | "agent.plan_tools"
  | "agent.synthesize"
  | "agent.analyze_attachment"
  | "search.interpret"
  | "search.interpret.entity"
  | "coach.assess"
  | "brief.synthesize"
  | "brief.thinking"
  | "brief.steps"
  | "report.draft"
  | "chart.insight";

export interface ModelProfile {
  task: AiTask;
  /** Ordered model ids to try (Cursor-style fallback chain). */
  models: string[];
  maxTokens: number;
  temperature: number;
  jsonObject?: boolean;
}

export interface CompletionRequest {
  task: AiTask;
  messages: ChatMessage[];
  modelId?: string;
  maxTokens?: number;
  temperature?: number;
  jsonObject?: boolean;
  signal?: AbortSignal;
}

export interface CompletionResult {
  content: string;
  modelId: string;
  provider: "azure" | "none";
  usage?: {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    cachedInputTokens?: number;
  };
}

export interface ModelCatalogEntry {
  id: string;
  label: string;
  hint: string;
  /** Shown when Azure env is not configured. */
  requiresAzure?: boolean;
  /** Needs AZURE_OPENAI_DEPLOYMENT_SONNET in addition to base Azure vars. */
  requiresAzureSonnet?: boolean;
}
