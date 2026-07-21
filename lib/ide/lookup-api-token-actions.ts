"use server";

import { generatePersonalApiKeyMaterial } from "@/lib/api/api-key-crypto";
import { withTenantContext } from "@/lib/db/tenant-context";
import { isPersistenceEnabled, tenantMetaForId } from "@/lib/persistence/config";
import { checkTenantRateLimit } from "@/lib/persistence/tenant-rate-limit";
import { ensureTenant } from "@/lib/persistence/repositories/tenant";
import {
  createPersonalApiKeyRow,
  listPersonalApiKeysForUser,
  revokePersonalApiKeyRow,
} from "@/lib/persistence/repositories/personal-api-keys";
import { appendAuditEntry } from "@/lib/persistence/repositories/audit-events";
import type { PersonalApiKey } from "@/lib/types";
import { requireIdeSession } from "@/lib/ide/require-session";
import { planAllowsLookupApiAccess } from "@/lib/ide/plans";

/**
 * Create a Lookup personal API token only after the signed-in account holder
 * explicitly authorizes remote MCP / API access. Pro or Max plan required.
 */
export async function ideAuthorizeLookupApiTokenAction(input: {
  name: string;
  /** User must confirm they authorize remote clients to use their account. */
  authorizeRemoteAccess: boolean;
}): Promise<{ key: PersonalApiKey; secret: string }> {
  if (!isPersistenceEnabled()) {
    throw new Error("API tokens require a configured database environment");
  }
  if (!input.authorizeRemoteAccess) {
    throw new Error(
      "Authorization required — confirm that you allow remote MCP clients to use your Lookup account"
    );
  }

  const name = input.name.trim();
  if (!name) throw new Error("Token name is required");

  const { session, ctx } = await requireIdeSession();
  if (!ctx.accountVerified) {
    throw new Error("Verify your email or phone before authorizing API access");
  }
  if (!planAllowsLookupApiAccess(ctx.plan)) {
    throw new Error("API & MCP access requires a Pro or Max plan — upgrade under Account → Usage");
  }
  if (!checkTenantRateLimit(ctx.tenantId, "write")) {
    throw new Error("Tenant rate limit exceeded");
  }

  return withTenantContext(ctx.tenantId, async () => {
    await ensureTenant(tenantMetaForId(ctx.tenantId));

    const material = generatePersonalApiKeyMaterial();
    const key = await createPersonalApiKeyRow({
      tenantId: ctx.tenantId,
      userId: session.userId,
      id: material.id,
      name,
      prefix: material.prefix,
      secretHash: material.secretHash,
    });

    await appendAuditEntry(
      { tenantId: ctx.tenantId, actorId: session.userId },
      {
        id: `a_${material.id}`,
        at: new Date().toISOString(),
        actorId: session.userId,
        actorKind: "user",
        action: "user.profile_update",
        resourceKind: "personal_api_key",
        resourceId: key.id,
        justification: `Authorized remote MCP/API access; created token ${key.name}`,
      }
    );

    return { key, secret: material.secret };
  });
}

export async function ideListLookupApiTokensAction(): Promise<PersonalApiKey[]> {
  if (!isPersistenceEnabled()) return [];
  const { session, ctx } = await requireIdeSession();
  if (!checkTenantRateLimit(ctx.tenantId, "read")) {
    throw new Error("Tenant rate limit exceeded");
  }
  return withTenantContext(ctx.tenantId, async () => {
    await ensureTenant(tenantMetaForId(ctx.tenantId));
    return listPersonalApiKeysForUser(ctx.tenantId, session.userId);
  });
}

export async function ideRevokeLookupApiTokenAction(keyId: string): Promise<void> {
  if (!isPersistenceEnabled()) {
    throw new Error("API tokens require a configured database environment");
  }
  const { session, ctx } = await requireIdeSession();
  if (!checkTenantRateLimit(ctx.tenantId, "write")) {
    throw new Error("Tenant rate limit exceeded");
  }

  await withTenantContext(ctx.tenantId, async () => {
    await ensureTenant(tenantMetaForId(ctx.tenantId));
    const ok = await revokePersonalApiKeyRow(ctx.tenantId, session.userId, keyId);
    if (!ok) throw new Error("Token not found");

    await appendAuditEntry(
      { tenantId: ctx.tenantId, actorId: session.userId },
      {
        id: `a_revoke_${keyId}`,
        at: new Date().toISOString(),
        actorId: session.userId,
        actorKind: "user",
        action: "user.profile_update",
        resourceKind: "personal_api_key",
        resourceId: keyId,
        justification: "Revoked authorized remote MCP/API token",
      }
    );
  });
}
