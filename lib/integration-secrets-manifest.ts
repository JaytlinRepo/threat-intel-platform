// Canonical platform enrichment secrets — env vars, Azure secret refs, signup links.
// Consumed by scripts/integration-secrets.mjs and deploy wiring checks.

import manifest from "../scripts/integration-env-manifest.json";
import type { IntegrationKind } from "./types";

export interface IntegrationSecretDef {
  envVar: string;
  azureSecret: string;
  kinds: IntegrationKind[];
  signupUrl?: string;
}

export const INTEGRATION_SECRETS_BUNDLE_FILE = manifest.bundleFile;
export const INTEGRATION_SECRETS_BUNDLE_EXAMPLE = manifest.bundleExample;

export const PLATFORM_ENRICHMENT_SECRET_DEFS: IntegrationSecretDef[] =
  manifest.secrets as IntegrationSecretDef[];

export const PLATFORM_ENRICHMENT_ENV_VARS: string[] = PLATFORM_ENRICHMENT_SECRET_DEFS.map(
  (def) => def.envVar
);

export function integrationSecretDefForEnvVar(envVar: string): IntegrationSecretDef | undefined {
  return PLATFORM_ENRICHMENT_SECRET_DEFS.find((def) => def.envVar === envVar);
}

export function integrationSecretDefsForKind(kind: IntegrationKind): IntegrationSecretDef[] {
  return PLATFORM_ENRICHMENT_SECRET_DEFS.filter((def) => def.kinds.includes(kind));
}

export function signupUrlForKind(kind: IntegrationKind): string | undefined {
  return integrationSecretDefsForKind(kind).find((def) => def.signupUrl)?.signupUrl;
}
