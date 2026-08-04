"use server";

import { generatePersonalApiKeyMaterial } from "@/lib/api/api-key-crypto";
import { resolvePersistenceContext } from "@/lib/auth/resolve-tenant";
import { withTenantContext } from "@/lib/db/tenant-context";
import { can } from "@/lib/rbac";
import { isPersistenceEnabled, tenantMetaForId } from "@/lib/persistence/config";
import { checkTenantRateLimit } from "@/lib/persistence/tenant-rate-limit";
import { ensureTenant } from "@/lib/persistence/repositories/tenant";
import {
  createPersonalApiKeyRow,
  listPersonalApiKeysForUser,
  revokePersonalApiKeyRow,
} from "@/lib/persistence/repositories/personal-api-keys";
import { appendAuditEntry } from "@/lib/persistence/repositories/audit-events";
import type { PersonalApiKey, Role } from "@/lib/types";

function assertSelfService(role: Role): void {
  if (!can(role, "settings.read")) {
    throw new Error("Permission denied");
  }
}

export async function createPersonalApiKeyPersistenceAction(input: {
  actorId: string;
  role: Role;
  name: string;
  kind?: PersonalApiKey["kind"];
}): Promise<{ key: PersonalApiKey; secret: string } | null> {
  if (!isPersistenceEnabled()) return null;
  assertSelfService(input.role);
  const ctx = await resolvePersistenceContext(input);
  if (!checkTenantRateLimit(ctx.tenantId, "write")) {
    throw new Error("Tenant rate limit exceeded");
  }

  const kind: PersonalApiKey["kind"] = input.kind === "mcp" ? "mcp" : "api";

  return withTenantContext(ctx.tenantId, async () => {
    await ensureTenant(tenantMetaForId(ctx.tenantId));

    const material = generatePersonalApiKeyMaterial();
    const key = await createPersonalApiKeyRow({
      tenantId: ctx.tenantId,
      userId: ctx.actorId,
      id: material.id,
      name: input.name.trim(),
      prefix: material.prefix,
      secretHash: material.secretHash,
      kind,
    });

    await appendAuditEntry(ctx, {
      id: `a_${material.id}`,
      at: new Date().toISOString(),
      actorId: ctx.actorId,
      actorKind: "user",
      action: "user.profile_update",
      resourceKind: "personal_api_key",
      resourceId: key.id,
      justification: `Created ${kind === "mcp" ? "MCP" : "API"} token ${key.name}`,
    });

    return { key, secret: material.secret };
  });
}

export async function revokePersonalApiKeyPersistenceAction(input: {
  actorId: string;
  role: Role;
  keyId: string;
}): Promise<boolean> {
  if (!isPersistenceEnabled()) return false;
  assertSelfService(input.role);
  const ctx = await resolvePersistenceContext(input);
  if (!checkTenantRateLimit(ctx.tenantId, "write")) {
    throw new Error("Tenant rate limit exceeded");
  }

  return withTenantContext(ctx.tenantId, async () => {
    await ensureTenant(tenantMetaForId(ctx.tenantId));

    const ok = await revokePersonalApiKeyRow(ctx.tenantId, ctx.actorId, input.keyId);
    if (!ok) return false;

    await appendAuditEntry(ctx, {
      id: `a_revoke_${input.keyId}`,
      at: new Date().toISOString(),
      actorId: ctx.actorId,
      actorKind: "user",
      action: "user.profile_update",
      resourceKind: "personal_api_key",
      resourceId: input.keyId,
      justification: "Revoked API key",
    });

    return true;
  });
}

export async function listPersonalApiKeysPersistenceAction(input: {
  actorId: string;
  role: Role;
}): Promise<PersonalApiKey[] | null> {
  if (!isPersistenceEnabled()) return null;
  assertSelfService(input.role);
  const ctx = await resolvePersistenceContext(input);
  if (!checkTenantRateLimit(ctx.tenantId, "read")) {
    throw new Error("Tenant rate limit exceeded");
  }

  return withTenantContext(ctx.tenantId, async () => {
    await ensureTenant(tenantMetaForId(ctx.tenantId));
    return listPersonalApiKeysForUser(ctx.tenantId, ctx.actorId);
  });
}
