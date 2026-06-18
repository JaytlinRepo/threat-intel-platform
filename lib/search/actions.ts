"use server";

import { interpret, looksStructured, type InterpretationResult } from "@/lib/search-query";
import { interpretNaturalLanguageWithAzure } from "@/lib/search-interpret-llm";
import { isAzureOpenAiConfigured } from "@/lib/server/azure-openai";

export type InterpretSearchSource = "deterministic" | "azure";

export type InterpretSearchResponse = {
  result: InterpretationResult;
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

export async function getAzureSearchStatusAction(): Promise<{ configured: boolean }> {
  return { configured: isAzureOpenAiConfigured() };
}
