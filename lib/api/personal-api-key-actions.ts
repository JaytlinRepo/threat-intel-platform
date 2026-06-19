"use server";

import { generatePersonalApiKeyMaterial } from "@/lib/api/api-key-crypto";
import { can } from "@/lib/rbac";
import { defaultTenantId, isPersistenceEnabled } from "@/lib/persistence/config";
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
}): Promise<{ key: PersonalApiKey; secret: string } | null> {
  if (!isPersistenceEnabled()) return null;
  assertSelfService(input.role);
  await ensureTenant();

  const tenantId = defaultTenantId();
  const material = generatePersonalApiKeyMaterial();
  const key = await createPersonalApiKeyRow({
    tenantId,
    userId: input.actorId,
    id: material.id,
    name: input.name.trim(),
    prefix: material.prefix,
    secretHash: material.secretHash,
  });

  await appendAuditEntry(
    { tenantId, actorId: input.actorId },
    {
      id: `a_${material.id}`,
      at: new Date().toISOString(),
      actorId: input.actorId,
      actorKind: "user",
      action: "user.profile_update",
      resourceKind: "personal_api_key",
      resourceId: key.id,
      justification: `Created API key ${key.name}`,
    }
  );

  return { key, secret: material.secret };
}

export async function revokePersonalApiKeyPersistenceAction(input: {
  actorId: string;
  role: Role;
  keyId: string;
}): Promise<boolean> {
  if (!isPersistenceEnabled()) return false;
  assertSelfService(input.role);
  await ensureTenant();

  const tenantId = defaultTenantId();
  const ok = await revokePersonalApiKeyRow(tenantId, input.actorId, input.keyId);
  if (!ok) return false;

  await appendAuditEntry(
    { tenantId, actorId: input.actorId },
    {
      id: `a_revoke_${input.keyId}`,
      at: new Date().toISOString(),
      actorId: input.actorId,
      actorKind: "user",
      action: "user.profile_update",
      resourceKind: "personal_api_key",
      resourceId: input.keyId,
      justification: "Revoked API key",
    }
  );

  return true;
}

export async function listPersonalApiKeysPersistenceAction(input: {
  actorId: string;
  role: Role;
}): Promise<PersonalApiKey[] | null> {
  if (!isPersistenceEnabled()) return null;
  assertSelfService(input.role);
  await ensureTenant();
  return listPersonalApiKeysForUser(defaultTenantId(), input.actorId);
}
