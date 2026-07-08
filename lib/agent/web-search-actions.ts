"use server";

import type { AgentWebCitation } from "@/lib/agent/types";
import { formatWebSearchNarrative, runWebSearch } from "@/lib/server/web-search";

export async function agentWebSearchAction(input: { query: string }): Promise<{
  ok: boolean;
  message: string;
  citations?: AgentWebCitation[];
}> {
  try {
    const response = await runWebSearch(input.query);
    return {
      ok: true,
      message: formatWebSearchNarrative(response),
      citations: response.results,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Web search failed.",
    };
  }
}
