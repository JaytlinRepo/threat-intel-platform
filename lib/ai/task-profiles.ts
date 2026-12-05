import type { AiTask, ModelProfile } from "./types";
import { AZURE_DEFAULT_MODEL_ID, AZURE_SONNET_46_MODEL_ID } from "./model-ids";

const SONNET_SYNTHESIS_TASKS: AiTask[] = [
  "agent.ask",
  "agent.act",
  "agent.plan_tools",
  "agent.synthesize",
  "agent.analyze_attachment",
  "brief.thinking",
  "report.draft",
];

function modelsForTask(task: AiTask): string[] {
  if (SONNET_SYNTHESIS_TASKS.includes(task)) {
    return [AZURE_SONNET_46_MODEL_ID, AZURE_DEFAULT_MODEL_ID];
  }
  return [AZURE_DEFAULT_MODEL_ID];
}

export const TASK_PROFILES: Record<AiTask, ModelProfile> = {
  "agent.ask": {
    task: "agent.ask",
    models: modelsForTask("agent.ask"),
    maxTokens: 1200,
    temperature: 0.2,
  },
  "agent.act": {
    task: "agent.act",
    models: modelsForTask("agent.act"),
    maxTokens: 900,
    temperature: 0.1,
  },
  "agent.synthesize": {
    task: "agent.synthesize",
    models: modelsForTask("agent.synthesize"),
    maxTokens: 700,
    temperature: 0.2,
  },
  "agent.plan_tools": {
    task: "agent.plan_tools",
    models: modelsForTask("agent.plan_tools"),
    maxTokens: 350,
    temperature: 0,
    jsonObject: true,
  },
  "agent.analyze_attachment": {
    task: "agent.analyze_attachment",
    models: modelsForTask("agent.analyze_attachment"),
    maxTokens: 1100,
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
    maxTokens: 2500,
    temperature: 0.3,
    jsonObject: true,
  },
  "brief.thinking": {
    task: "brief.thinking",
    models: modelsForTask("brief.thinking"),
    maxTokens: 1200,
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
    models: modelsForTask("report.draft"),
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
