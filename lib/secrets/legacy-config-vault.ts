import { prisma } from "@/lib/db/client";
import type { SecretVault } from "./types";

/** Legacy: credentials stored inline on Integration.config.auth (prototype default). */
export const legacyConfigVault: SecretVault = {
  async readScope(tenantId, scope) {
    if (scope.startsWith("integration:")) {
      const integrationId = scope.slice("integration:".length);
      const row = await prisma.integration.findFirst({
        where: { id: integrationId, tenantId },
        select: { config: true },
      });
      return readAuthFromConfig(row?.config);
    }
    if (scope.startsWith("vendor:")) {
      const kind = scope.slice("vendor:".length);
      const row = await prisma.integration.findFirst({
        where: { tenantId, kind },
        select: { config: true },
      });
      return readAuthFromConfig(row?.config);
    }
    return {};
  },

  async writeScope(tenantId, scope, fields) {
    const existing = await this.readScope(tenantId, scope);
    const merged = { ...existing };
    for (const [k, v] of Object.entries(fields)) {
      if (v.trim()) merged[k] = v.trim();
    }

    if (scope.startsWith("integration:")) {
      const integrationId = scope.slice("integration:".length);
      const row = await prisma.integration.findFirst({
        where: { id: integrationId, tenantId },
        select: { config: true },
      });
      if (!row) return merged;
      const nextConfig = {
        ...(typeof row.config === "object" && row.config ? row.config : {}),
        auth: merged,
      };
      await prisma.integration.update({
        where: { id: integrationId },
        data: { config: nextConfig as object, authConfigured: Object.keys(merged).length > 0 },
      });
    }
    return merged;
  },

  async deleteScope() {
    /* no-op — legacy rows remain until migrated */
  },
};

function readAuthFromConfig(config: unknown): Record<string, string> {
  if (!config || typeof config !== "object") return {};
  const auth = (config as { auth?: unknown }).auth;
  if (!auth || typeof auth !== "object") return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(auth)) {
    if (typeof v === "string" && v.trim()) out[k] = v;
  }
  return out;
}
