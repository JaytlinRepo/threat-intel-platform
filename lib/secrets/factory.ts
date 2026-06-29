import { isDatabaseConfigured } from "@/lib/db/config";
import { azureKeyVault, azureKeyVaultConfigured } from "./azure-key-vault";
import { encryptedPostgresVault } from "./encrypted-postgres-vault";
import { legacyConfigVault } from "./legacy-config-vault";
import { secretsEncryptionEnabled } from "./crypto";
import { strictDataSecurityEnabled } from "@/lib/security/production-hardening";
import type { SecretVault } from "./types";

function encryptedPostgresAvailable(): boolean {
  return secretsEncryptionEnabled() && isDatabaseConfigured();
}

export type SecretsBackend = "legacy" | "encrypted_postgres" | "azure_key_vault";

export function activeSecretsBackend(): SecretsBackend {
  const override = process.env.INTEGRATION_SECRETS_BACKEND?.trim();
  if (override === "legacy") {
    if (strictDataSecurityEnabled()) {
      throw new Error(
        "INTEGRATION_SECRETS_BACKEND=legacy is not allowed when production data security is enabled"
      );
    }
    return "legacy";
  }
  if (override === "encrypted_postgres" && encryptedPostgresAvailable()) return "encrypted_postgres";
  if (override === "azure_key_vault" && azureKeyVaultConfigured()) return "azure_key_vault";
  if (azureKeyVaultConfigured()) return "azure_key_vault";
  if (encryptedPostgresAvailable()) return "encrypted_postgres";
  if (strictDataSecurityEnabled()) {
    throw new Error(
      "Production data security requires SECRETS_ENCRYPTION_KEY or Azure Key Vault for integration secrets"
    );
  }
  return "legacy";
}

export function getSecretVault(): SecretVault {
  switch (activeSecretsBackend()) {
    case "azure_key_vault":
      return azureKeyVault;
    case "encrypted_postgres":
      return encryptedPostgresVault;
    default:
      return legacyConfigVault;
  }
}
