/**
 * Research deliver loop — EXECUTE → VERIFY → ITERATE until goal met or cap.
 *
 * Research tools run once (deterministic); web search may iterate with replanned queries.
 */

import { runAgentResearchTools } from "../research-tools/run-research-tools";
import { augmentResearchBundle } from "../research-tools/augment-research-bundle";
import type { AgentResearchRunContext } from "../research-tools/context";
import type { AgentResearchBundle } from "../research-tools/types";
import type { AgentToolStep, AgentWebCitation } from "../types";
import { replanWebSearchQuery } from "./replan-query";
import {
  AGENT_RESEARCH_LOOP_MAX_ITERATIONS,
  type AgentResearchLoopIteration,
  type AgentResearchLoopResult,
} from "./types";
import { verifyResearchGoal } from "./verify-goal";

function mergeCitations(
  research: AgentWebCitation[] | undefined,
  web: AgentWebCitation[] | undefined
): AgentWebCitation[] {
  const merged = [...(research ?? []), ...(web ?? [])].filter(
    (row) => row.url && row.url !== "#"
  );
  const seen = new Set<string>();
  return merged.filter((row) => {
    if (seen.has(row.url)) return false;
    seen.add(row.url);
    return true;
  });
}

export function researchToolSteps(
  bundle: AgentResearchBundle,
  newToolStepId: () => string
): AgentToolStep[] {
  return bundle.tools.map((tool) => ({
    id: newToolStepId(),
    label: tool.label,
    detail: tool.detail,
  }));
}

export async function runResearchDeliverLoop(input: {
  question: string;
  initialWebQuery: string;
  researchContext: AgentResearchRunContext;
  webSearch: (query: string) => Promise<{
    ok: boolean;
    message?: string;
    citations?: AgentWebCitation[];
  }>;
  newToolStepId: () => string;
}): Promise<AgentResearchLoopResult & { toolSteps: AgentToolStep[] }> {
  const bundle = augmentResearchBundle(
    input.question,
    runAgentResearchTools(input.question, input.researchContext),
    input.researchContext
  );
  const toolSteps = researchToolSteps(bundle, input.newToolStepId);

  const researchCitations = bundle.tools.flatMap((tool) => tool.citations ?? []);
  const iterations: AgentResearchLoopIteration[] = [];
  const priorQueries: string[] = [];
  let currentQuery = input.initialWebQuery;
  let accumulatedWeb: AgentWebCitation[] = [];
  let terminal: AgentResearchLoopResult["terminal"] = "max_iterations";
  let finalVerification = verifyResearchGoal({
    question: input.question,
    ctx: input.researchContext,
    bundle,
    webCitations: [],
    webOk: false,
  });

  for (let iteration = 1; iteration <= AGENT_RESEARCH_LOOP_MAX_ITERATIONS; iteration += 1) {
    priorQueries.push(currentQuery);

    let webOk = false;
    let webCitations: AgentWebCitation[] = [];
    try {
      const wsResult = await input.webSearch(currentQuery);
      webOk = wsResult.ok;
      webCitations = wsResult.citations ?? [];
      if (webCitations.length > 0) {
        toolSteps.push({
          id: input.newToolStepId(),
          label: iteration === 1 ? "Web search" : `Web search (iteration ${iteration})`,
          detail: currentQuery,
        });
      }
    } catch {
      webOk = false;
    }

    accumulatedWeb = mergeCitations(accumulatedWeb, webCitations);
    const allCitations = mergeCitations(researchCitations, accumulatedWeb);

    finalVerification = verifyResearchGoal({
      question: input.question,
      ctx: input.researchContext,
      bundle,
      webCitations: allCitations,
      webOk: webOk || allCitations.length > 0,
    });

    iterations.push({
      iteration,
      webQuery: currentQuery,
      webOk,
      webCitationCount: allCitations.length,
      verification: finalVerification,
    });

    toolSteps.push({
      id: input.newToolStepId(),
      label: iteration === 1 ? "Verify research goal" : `Verify goal (iteration ${iteration})`,
      detail: finalVerification.met
        ? "Goal criteria met"
        : `Missing: ${finalVerification.missing.join("; ")}`,
    });

    if (finalVerification.met) {
      terminal = "goal_met";
      break;
    }

    if (iteration >= AGENT_RESEARCH_LOOP_MAX_ITERATIONS) {
      break;
    }

    const nextQuery = replanWebSearchQuery({
      question: input.question,
      currentQuery,
      verification: finalVerification,
      priorQueries,
    });
    if (!nextQuery) {
      terminal = "no_replan";
      break;
    }
    currentQuery = nextQuery;
  }

  return {
    bundle,
    webCitations: mergeCitations(researchCitations, accumulatedWeb),
    iterations,
    terminal,
    finalVerification,
    toolSteps,
  };
}
