"use server";

import type { AgentWebCitation } from "@/lib/agent/types";
import { requireIdeSession } from "@/lib/ide/require-session";
import { resolveIncludedFeeds } from "@/lib/ide/feed-library-catalog";
import { getFeedLibraryState } from "@/lib/ide/feed-library-repository";
import { formatWebSearchNarrative, runWebSearch } from "@/lib/server/web-search";

export async function agentWebSearchAction(input: { query: string }): Promise<{
  ok: boolean;
  message: string;
  citations?: AgentWebCitation[];
  /** True when a live search API (Tavily / RSS) ran — not portal-link fallback. */
  live?: boolean;
}> {
  try {
    let extraRssFeeds = undefined as ReturnType<typeof resolveIncludedFeeds> | undefined;
    try {
      const { session, ctx } = await requireIdeSession();
      const library = await getFeedLibraryState(ctx.tenantId, session.userId);
      if (library.connected && library.includedFeedIds.length > 0) {
        extraRssFeeds = resolveIncludedFeeds(library.includedFeedIds, library.customFeeds);
      }
    } catch {
      // Enterprise / non-Lookup agent surfaces may not have an IDE session.
    }

    const response = await runWebSearch(input.query, { extraRssFeeds });
    return {
      ok: true,
      message: formatWebSearchNarrative(response),
      citations: response.results,
      live: response.provider !== "deterministic",
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Web search failed.",
    };
  }
}
