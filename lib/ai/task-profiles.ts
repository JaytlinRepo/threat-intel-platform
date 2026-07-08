import type { AiTask, ModelProfile } from "./types";

export const TASK_PROFILES: Record<AiTask, ModelProfile> = {
  "agent.ask": {
    task: "agent.ask",
    models: ["azure:default"],
    maxTokens: 1200,
    temperature: 0.2,
  },
  "agent.act": {
    task: "agent.act",
    models: ["azure:default"],
    maxTokens: 900,
    temperature: 0.1,
  },
  "agent.synthesize": {
    task: "agent.synthesize",
    models: ["azure:default"],
    maxTokens: 700,
    temperature: 0.2,
  },
  "search.interpret": {
    task: "search.interpret",
    models: ["azure:default"],
    maxTokens: 400,
    temperature: 0,
    jsonObject: true,
  },
  "search.interpret.entity": {
    task: "search.interpret.entity",
    models: ["azure:default"],
    maxTokens: 450,
    temperature: 0,
    jsonObject: true,
  },
  "coach.assess": {
    task: "coach.assess",
    models: ["azure:default"],
    maxTokens: 700,
    temperature: 0,
    jsonObject: true,
  },
  "brief.synthesize": {
    task: "brief.synthesize",
    models: ["azure:default"],
    maxTokens: 800,
    temperature: 0.3,
    jsonObject: true,
  },
  "brief.thinking": {
    task: "brief.thinking",
    models: ["azure:default"],
    maxTokens: 280,
    temperature: 0.35,
  },
  "brief.steps": {
    task: "brief.steps",
    models: ["azure:default"],
    maxTokens: 500,
    temperature: 0.2,
    jsonObject: true,
  },
  "report.draft": {
    task: "report.draft",
    models: ["azure:default"],
    maxTokens: 900,
    temperature: 0.4,
  },
  "chart.insight": {
    task: "chart.insight",
    models: ["azure:default"],
    maxTokens: 180,
    temperature: 0.25,
    jsonObject: true,
  },
};

export function resolveModelChain(task: AiTask, selectedModelId: string): string[] {
  const profile = TASK_PROFILES[task];
  if (selectedModelId && selectedModelId !== "auto") {
    return [selectedModelId];
  }
  return profile.models;
}
