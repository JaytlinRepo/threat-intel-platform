"use server";

import { synthesizeWebArticleReply } from "@/lib/ai/web-article-synthesize";
import type { AgentWebCitation } from "./types";

export async function agentSynthesizeWebArticleAction(input: {
  question: string;
  citations: AgentWebCitation[];
  indicatorValue?: string;
  topicLabel?: string;
}): Promise<{
  prose: string;
  source: "azure" | "deterministic";
}> {
  return synthesizeWebArticleReply({
    question: input.question,
    citations: input.citations,
    indicatorValue: input.indicatorValue,
    topicLabel: input.topicLabel,
  });
}
