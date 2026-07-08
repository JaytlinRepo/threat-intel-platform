/**
 * Enterprise / IDE investigation agent contract.
 *
 * Navigation, search, enrichment triggers, and case workflows stay **code-first**
 * (`lib/agent/respond.ts`, `lib/agent/execute-action.ts`) — no open-ended LLM
 * synthesis (architectural commitment §6).
 *
 * Bounded LLM surfaces (brief, coach, search interpret, chart insight) route
 * through `lib/ai/model-gateway.ts` with deterministic fallbacks.
 */
export const AGENT_DETERMINISTIC = true as const;
