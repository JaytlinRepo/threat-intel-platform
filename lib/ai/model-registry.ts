import type { ModelCatalogEntry } from "./types";

export const MODEL_AUTO_ID = "auto";

/** Analyst-facing model picker entries (provider details stay server-side). */
export const MODEL_CATALOG: ModelCatalogEntry[] = [
  {
    id: MODEL_AUTO_ID,
    label: "Auto",
    hint: "Pick the best model for each task",
  },
  {
    id: "azure:default",
    label: "Azure OpenAI",
    hint: "Tenant-configured deployment",
    requiresAzure: true,
  },
];

export function modelCatalogLabel(modelId: string): string {
  return MODEL_CATALOG.find((m) => m.id === modelId)?.label ?? modelId;
}
