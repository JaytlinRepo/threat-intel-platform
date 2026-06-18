"use server";

import { interpret, looksStructured, type InterpretationResult } from "@/lib/search-query";
import { interpretNaturalLanguageWithAzure } from "@/lib/search-interpret-llm";
import { interpretEntityListHybrid } from "@/lib/search-interpret-entity-llm";
import { interpretEntityListQuery, type EntityInterpretationResult } from "@/lib/workbench-list-query";
import { isAzureOpenAiConfigured } from "@/lib/server/azure-openai";
import type { WorkbenchEntityTab } from "@/lib/workbench-tabs";

export type InterpretSearchSource = "deterministic" | "azure";

export type InterpretSearchResponse = {
  result: InterpretationResult;
  source: InterpretSearchSource;
};

export type InterpretEntitySearchResponse = {
  result: EntityInterpretationResult;
  source: InterpretSearchSource;
};

/** Hybrid NL interpreter — instant deterministic chips, Azure refines when configured. */
export async function interpretSearchAction(input: string): Promise<InterpretSearchResponse> {
  const trimmed = input.trim();
  if (!trimmed) {
    return { result: interpret(""), source: "deterministic" };
  }

  const deterministic = interpret(trimmed);
  if (looksStructured(trimmed) || !isAzureOpenAiConfigured()) {
    return { result: deterministic, source: "deterministic" };
  }

  const azure = await interpretNaturalLanguageWithAzure(trimmed);
  if (azure) return { result: azure, source: "azure" };
  return { result: deterministic, source: "deterministic" };
}

/** Hybrid entity-tab interpreter — groups, campaigns, events, watchlists, cases. */
export async function interpretEntitySearchAction(
  input: string,
  tab: WorkbenchEntityTab
): Promise<InterpretEntitySearchResponse> {
  const trimmed = input.trim();
  if (!trimmed) {
    return { result: interpretEntityListQuery(""), source: "deterministic" };
  }

  return interpretEntityListHybrid(trimmed, tab);
}

export async function getAzureSearchStatusAction(): Promise<{ configured: boolean }> {
  return { configured: isAzureOpenAiConfigured() };
}
