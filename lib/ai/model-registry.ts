import {
  AZURE_DEFAULT_MODEL_ID,
  AZURE_SONNET_46_MODEL_ID,
  MODEL_AUTO_ID,
} from "./model-ids";
import type { ModelCatalogEntry } from "./types";

/** Analyst-facing model picker entries (provider details stay server-side). */
export const MODEL_CATALOG: ModelCatalogEntry[] = [
  {
    id: MODEL_AUTO_ID,
    label: "Auto",
    hint: "Sonnet 4.6 for synthesis, default deployment for structured tasks",
  },
  {
    id: AZURE_SONNET_46_MODEL_ID,
    label: "Claude Sonnet 4.6",
    hint: "Foundry deployment — agent synthesis and article summaries",
    requiresAzure: true,
    requiresAzureSonnet: true,
  },
  {
    id: AZURE_DEFAULT_MODEL_ID,
    label: "Azure (default)",
    hint: "Foundry deployment from AZURE_OPENAI_DEPLOYMENT",
    requiresAzure: true,
  },
];

export function modelCatalogLabel(modelId: string): string {
  return MODEL_CATALOG.find((model) => model.id === modelId)?.label ?? modelId;
}
