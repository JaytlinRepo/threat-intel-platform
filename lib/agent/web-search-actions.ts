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
    let rssSource: "platform" | "user_library" | undefined;
    try {
      const { session, ctx } = await requireIdeSession();
      const library = await getFeedLibraryState(ctx.tenantId, session.userId);
      if (library.connected) {
        // Connected Feed library → agent only sees green-checked ("Your feeds") rows.
        extraRssFeeds = resolveIncludedFeeds(library.includedFeedIds, library.customFeeds);
        rssSource = "user_library";
      }
    } catch {
      // Enterprise / non-Lookup agent surfaces may not have an IDE session.
    }

    const response = await runWebSearch(input.query, { extraRssFeeds, rssSource });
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
