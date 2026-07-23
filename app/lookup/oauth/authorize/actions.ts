"use server";

import { redirect } from "next/navigation";
import { requireIdeSession } from "@/lib/ide/require-session";
import { planAllowsLookupApiAccess } from "@/lib/ide/plans";
import { isPersistenceEnabled, tenantMetaForId } from "@/lib/persistence/config";
import { ensureTenant } from "@/lib/persistence/repositories/tenant";
import { appendAuditEntry } from "@/lib/persistence/repositories/audit-events";
import { withTenantContext } from "@/lib/db/tenant-context";
import { issueAuthorizationCode, loadClient } from "@/lib/lookup/oauth/service";
import { buildClientRedirect } from "@/lib/lookup/oauth/authorize-request";
import { LOOKUP_OAUTH_SCOPE } from "@/lib/lookup/oauth/config";

/**
 * User approved consent — mint a single-use authorization code and bounce back
 * to the client. Every field is re-validated against the registered client so a
 * tampered hidden field can't cause an open redirect or bind the wrong account.
 */
export async function approveAuthorizationAction(formData: FormData): Promise<void> {
  if (!isPersistenceEnabled()) {
    throw new Error("OAuth requires a configured database environment");
  }

  const clientId = String(formData.get("client_id") ?? "");
  const redirectUri = String(formData.get("redirect_uri") ?? "");
  const codeChallenge = String(formData.get("code_challenge") ?? "");
  const codeChallengeMethod = String(formData.get("code_challenge_method") ?? "S256");
  const state = formData.get("state") ? String(formData.get("state")) : null;

  const { session, ctx } = await requireIdeSession();
  if (!ctx.accountVerified) {
    throw new Error("Verify your email or phone before connecting an app");
  }
  if (!planAllowsLookupApiAccess(ctx.plan)) {
    throw new Error("Connecting an app requires a Pro or Max plan");
  }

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
    scope: LOOKUP_OAUTH_SCOPE,
    codeChallenge,
    codeChallengeMethod,
  });

  await withTenantContext(ctx.tenantId, async () => {
    await ensureTenant(tenantMetaForId(ctx.tenantId));
    await appendAuditEntry(
      { tenantId: ctx.tenantId, actorId: session.userId },
      {
        id: `a_oauth_${Date.now().toString(36)}`,
        at: new Date().toISOString(),
        actorId: session.userId,
        actorKind: "user",
        action: "user.profile_update",
        resourceKind: "personal_api_key",
        resourceId: clientId,
        justification: `Authorized MCP app "${client.clientName ?? clientId}" to use Lookup account`,
      }
    );
  });

  redirect(buildClientRedirect(redirectUri, { code, state }));
}

/** User denied consent — bounce back with an access_denied error. */
export async function denyAuthorizationAction(formData: FormData): Promise<void> {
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
