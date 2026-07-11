/**
 * Agent turn billing against the shared daily Usage pool.
 * One user message = one Usage unit (charged in ideBeginAgentMessageAction).
 * LLM token counts stay in AI observability — never as UsageEvent quantity.
 * Server-only — never import this from client components.
 */

export { isAgentAiTask } from "./agent-task";

/**
 * Hook after agent LLM completions. Usage is reserved at
 * ideBeginAgentMessageAction; token totals are logged via logAiCompletion.
 */
export async function recordAgentTokenUsage(_input: {
  totalTokens: number;
  inputTokens?: number;
  outputTokens?: number;
  modelId?: string;
  task?: string;
}): Promise<void> {
  void _input;
}
