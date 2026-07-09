/**
 * Bounded synthesis for open-web article excerpts — hybrid deterministic + Azure.
 */

import {
  buildWebArticleSynthesisInput,
  formatWebArticlesDeterministic,
} from "@/lib/agent/web-article-synthesis";
import type { AgentWebCitation } from "@/lib/agent/types";
import {
  appendResearchPivotOffer,
  buildResearchPivotHintsJson,
} from "@/lib/agent/research-pivot-offer";
import { sanitizeAgentReplyProse } from "@/lib/agent/agent-reply-sanitize";
import { runHybridTask } from "./run-hybrid-task";
import {
  WEB_ARTICLE_SYNTHESIZE_SYSTEM_PROMPT,
  buildWebArticleSynthesizeUserPrompt,
} from "./prompts/web-article-synthesize";

export async function synthesizeWebArticleReply(input: {
  question: string;
  citations: AgentWebCitation[];
  indicatorValue?: string;
  topicLabel?: string;
  signal?: AbortSignal;
}): Promise<{ prose: string; source: "azure" | "deterministic" }> {
  const articlesJson = buildWebArticleSynthesisInput(input.citations);
  const pivotHintsJson = buildResearchPivotHintsJson({
    citations: input.citations,
    question: input.question,
    excludeIoc: input.indicatorValue,
  });

  const result = await runHybridTask({
    task: "agent.synthesize",
    buildDeterministic: () =>
      formatWebArticlesDeterministic({
        question: input.question,
        citations: input.citations,
        indicatorValue: input.indicatorValue,
        topicLabel: input.topicLabel,
      }),
    buildAzureRequest: () => ({
      messages: [
        { role: "system", content: WEB_ARTICLE_SYNTHESIZE_SYSTEM_PROMPT },
        {
          role: "user",
          content: buildWebArticleSynthesizeUserPrompt({
            question: input.question,
            indicatorValue: input.indicatorValue,
            topicLabel: input.topicLabel,
            articlesJson,
            pivotHintsJson,
          }),
        },
      ],
    }),
    parseAzure: (content) => {
      const trimmed = content.trim();
      return trimmed.length > 0 ? trimmed : null;
    },
    signal: input.signal,
  });

  const prose = sanitizeAgentReplyProse(
    appendResearchPivotOffer(result.value, {
      citations: input.citations,
      question: input.question,
      excludeIoc: input.indicatorValue,
    })
  );

  return { prose, source: result.source };
}
