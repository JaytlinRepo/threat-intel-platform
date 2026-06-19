import { describe, expect, it } from "vitest";
import { activeSecretsBackend } from "@/lib/secrets/factory";

describe("secrets backend selection", () => {
  it("defaults to legacy without env", () => {
    const prev = {
      vault: process.env.AZURE_KEY_VAULT_URL,
      key: process.env.SECRETS_ENCRYPTION_KEY,
      backend: process.env.INTEGRATION_SECRETS_BACKEND,
    };
    delete process.env.AZURE_KEY_VAULT_URL;
    delete process.env.SECRETS_ENCRYPTION_KEY;
    delete process.env.INTEGRATION_SECRETS_BACKEND;
    expect(activeSecretsBackend()).toBe("legacy");
    if (prev.vault) process.env.AZURE_KEY_VAULT_URL = prev.vault;
    if (prev.key) process.env.SECRETS_ENCRYPTION_KEY = prev.key;
    if (prev.backend) process.env.INTEGRATION_SECRETS_BACKEND = prev.backend;
  });
});
