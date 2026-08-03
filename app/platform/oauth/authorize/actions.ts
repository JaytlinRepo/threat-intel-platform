"use server";

import { redirect } from "next/navigation";
import { getSessionAuth } from "@/lib/auth/resolve-tenant";
import { getIdeTenantContext } from "@/lib/ide/usage";
import { isPersistenceEnabled, tenantMetaForId } from "@/lib/persistence/config";
import { ensureTenant } from "@/lib/persistence/repositories/tenant";
import { appendAuditEntry } from "@/lib/persistence/repositories/audit-events";
import { withTenantContext } from "@/lib/db/tenant-context";
import { issueAuthorizationCode, loadClient } from "@/lib/lookup/oauth/service";
import { buildClientRedirect } from "@/lib/platform/oauth/authorize-request";
import { PLATFORM_OAUTH_SCOPE } from "@/lib/platform/oauth/config";

/**
 * Resolve the enterprise session behind the consent action. The Platform MCP is
 * enterprise-only, so a non-enterprise (e.g. analyst_ide) account cannot mint a
 * platform-scoped authorization code — this is the seam that keeps the two
 * products' OAuth flows from crossing.
 */
async function requireEnterpriseConsentSession() {
  const session = await getSessionAuth();
  if (!session) throw new Error("Sign in required");
  const ctx = await getIdeTenantContext(session.userId);
  if (!ctx || ctx.productKind !== "enterprise") {
    throw new Error("Enterprise platform account required");
  }
  return { session, ctx };
}

/**
 * User approved consent — mint a single-use authorization code and bounce back
 * to the client. Every field is re-validated against the registered client so a
 * tampered hidden field can't cause an open redirect or bind the wrong account.
 */
export async function approvePlatformAuthorizationAction(
  formData: FormData
): Promise<void> {
  if (!isPersistenceEnabled()) {
    throw new Error("OAuth requires a configured database environment");
  }

  const clientId = String(formData.get("client_id") ?? "");
  const redirectUri = String(formData.get("redirect_uri") ?? "");
  const codeChallenge = String(formData.get("code_challenge") ?? "");
  const codeChallengeMethod = String(
    formData.get("code_challenge_method") ?? "S256"
  );
  const state = formData.get("state") ? String(formData.get("state")) : null;

  const { session, ctx } = await requireEnterpriseConsentSession();

  const client = await loadClient(clientId);
  if (!client || !client.redirectUris.includes(redirectUri)) {
    throw new Error("Invalid client or redirect URI");
  }
  if (!codeChallenge || codeChallengeMethod !== "S256") {
    throw new Error("Invalid PKCE challenge");
  }

  const code = await issueAuthorizationCode({
    clientId,
    tenantId: ctx.tenantId,
    userId: session.userId,
    redirectUri,
    scope: PLATFORM_OAUTH_SCOPE,
    codeChallenge,
    codeChallengeMethod,
  });

  await withTenantContext(ctx.tenantId, async () => {
    await ensureTenant(tenantMetaForId(ctx.tenantId));
    await appendAuditEntry(
      { tenantId: ctx.tenantId, actorId: session.userId },
      {
        id: `a_platoauth_${Date.now().toString(36)}`,
        at: new Date().toISOString(),
        actorId: session.userId,
        actorKind: "user",
        action: "user.profile_update",
        resourceKind: "personal_api_key",
        resourceId: clientId,
        justification: `Authorized MCP app "${
          client.clientName ?? clientId
        }" to use Platform MCP (enterprise)`,
      }
    );
  });

  redirect(buildClientRedirect(redirectUri, { code, state }));
}

/** User denied consent — bounce back with an access_denied error. */
export async function denyPlatformAuthorizationAction(
  formData: FormData
): Promise<void> {
  const redirectUri = String(formData.get("redirect_uri") ?? "");
  const clientId = String(formData.get("client_id") ?? "");
  const state = formData.get("state") ? String(formData.get("state")) : null;

  // Only redirect to a registered redirect_uri.
  const client = await loadClient(clientId);
  if (!client || !client.redirectUris.includes(redirectUri)) {
    throw new Error("Invalid client or redirect URI");
  }

  redirect(buildClientRedirect(redirectUri, { error: "access_denied", state }));
}
