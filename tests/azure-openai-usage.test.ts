import { describe, expect, it } from "vitest";
import {
  estimateTokensFromText,
  parseClassicChatUsage,
  parseResponsesApiUsage,
} from "@/lib/server/azure-openai";
import { isAgentAiTask } from "@/lib/ide/agent-task";

describe("Azure token usage parsing", () => {
  it("parses Responses API usage fields", () => {
    expect(
      parseResponsesApiUsage(
        { usage: { input_tokens: 100, output_tokens: 40, total_tokens: 140 } },
        "ignored"
      )
    ).toEqual({ inputTokens: 100, outputTokens: 40, totalTokens: 140 });
  });

  it("parses classic chat completions usage fields", () => {
    expect(
      parseClassicChatUsage(
        { usage: { prompt_tokens: 80, completion_tokens: 20, total_tokens: 100 } },
        "ignored"
      )
    ).toEqual({ inputTokens: 80, outputTokens: 20, totalTokens: 100 });
  });

  it("reads cached_tokens from Responses input_tokens_details", () => {
    expect(
      parseResponsesApiUsage(
        {
          usage: {
            input_tokens: 1200,
            output_tokens: 80,
            total_tokens: 1280,
            input_tokens_details: { cached_tokens: 1024 },
          },
        },
        "ignored"
      )
    ).toEqual({
      inputTokens: 1200,
      outputTokens: 80,
      totalTokens: 1280,
      cachedInputTokens: 1024,
    });
  });

  it("reads cached_tokens from classic prompt_tokens_details", () => {
    expect(
      parseClassicChatUsage(
        {
          usage: {
            prompt_tokens: 1100,
            completion_tokens: 50,
            total_tokens: 1150,
            prompt_tokens_details: { cached_tokens: 900 },
          },
        },
        "ignored"
      )
    ).toEqual({
      inputTokens: 1100,
      outputTokens: 50,
      totalTokens: 1150,
      cachedInputTokens: 900,
    });
  });

  it("falls back to a char/4 estimate when usage is missing", () => {
    const text = "abcd".repeat(25); // 100 chars → 25 tokens
    expect(estimateTokensFromText(text)).toBe(25);
    expect(parseResponsesApiUsage({}, text).totalTokens).toBe(25);
    expect(parseClassicChatUsage({}, text).totalTokens).toBe(25);
  });
});

describe("agent task billing gate", () => {
  it("treats agent.* tasks as billable and others as not", () => {
    expect(isAgentAiTask("agent.synthesize")).toBe(true);
    expect(isAgentAiTask("agent.plan_tools")).toBe(true);
    expect(isAgentAiTask("brief.synthesize")).toBe(false);
    expect(isAgentAiTask("search.interpret")).toBe(false);
  });
});
