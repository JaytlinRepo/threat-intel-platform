/**
 * Server-side legal acceptance gate — redirect before app chrome paints.
 */

import { redirect } from "next/navigation";
import { getSessionAuth } from "@/lib/auth/resolve-tenant";
import { sanitizeAppCallbackUrl } from "@/lib/auth/safe-callback-url";
import { legalAcceptanceRequired } from "@/lib/legal/acceptance-policy";
import { getLegalAcceptanceStatus } from "@/lib/legal/acceptance-status";

export { isLegalAcceptanceBypassPath } from "@/lib/legal/bypass-paths";

/**
 * If the signed-in user still owes acceptance, redirect to /legal/accept.
 * No-op when acceptance is not required or the user is not signed in.
 */
export async function enforceLegalAcceptance(callbackUrl: string): Promise<void> {
  if (!legalAcceptanceRequired()) return;

  const session = await getSessionAuth();
  if (!session) return;

  const status = await getLegalAcceptanceStatus({
    tenantId: session.tenantId,
    userId: session.userId,
    role: session.role,
  });

  if (status.pending.length === 0) return;

  const safeCallback = sanitizeAppCallbackUrl(callbackUrl, "/lookup");
  redirect(`/legal/accept?callbackUrl=${encodeURIComponent(safeCallback)}`);
}
