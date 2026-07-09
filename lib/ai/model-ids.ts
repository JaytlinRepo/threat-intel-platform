/** Stable model ids for the gateway and analyst-facing picker. */

export const MODEL_AUTO_ID = "auto";

/** Default Azure deployment (AZURE_OPENAI_DEPLOYMENT — e.g. gpt-4.1-mini). */
export const AZURE_DEFAULT_MODEL_ID = "azure:default";

/** Claude Sonnet 4.6 on the same Foundry resource (AZURE_OPENAI_DEPLOYMENT_SONNET). */
export const AZURE_SONNET_46_MODEL_ID = "azure:sonnet-4-6";

export function isAzureSonnetModelId(modelId: string): boolean {
  return modelId === AZURE_SONNET_46_MODEL_ID;
}
