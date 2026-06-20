import { decryptSecret, encryptSecret } from "./crypto";
import { getDb } from "@/lib/db/transaction-context";
import type { SecretVault } from "./types";

export const encryptedPostgresVault: SecretVault = {
  async readScope(tenantId, scope) {
    const rows = await getDb().integrationSecret.findMany({
      where: { tenantId, scope },
    });
    const out: Record<string, string> = {};
    for (const row of rows) {
      out[row.fieldKey] = decryptSecret(row.ciphertext);
    }
    return out;
  },

  async writeScope(tenantId, scope, fields) {
    const existing = await this.readScope(tenantId, scope);
    const merged = { ...existing };
    for (const [fieldKey, value] of Object.entries(fields)) {
      const trimmed = value.trim();
      if (!trimmed) continue;
      merged[fieldKey] = trimmed;
      const ciphertext = encryptSecret(trimmed);
      await getDb().integrationSecret.upsert({
        where: { tenantId_scope_fieldKey: { tenantId, scope, fieldKey } },
        create: { tenantId, scope, fieldKey, ciphertext },
        update: { ciphertext },
      });
    }
    return merged;
  },

  async deleteScope(tenantId, scope) {
    await getDb().integrationSecret.deleteMany({ where: { tenantId, scope } });
  },
};
