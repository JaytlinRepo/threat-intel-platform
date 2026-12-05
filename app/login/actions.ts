"use server";

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/options";
import { loadSessionProfile } from "@/lib/auth/session-profile";
import { withAuthDatabaseFallback } from "@/lib/auth/db-resilience";
import {
  LOOKUP_HOME_PATH,
  buildLookupLoginUrl,
  resolvePostLoginPath,
} from "@/lib/lookup-product";
import { MFA_PATH, sessionNeedsInAppMfa } from "@/lib/auth/mfa-required";

/**
 * Server-side post-login destination.
 * Always classifies from DB when JWT omits productKind. Never invents a surface.
 */
export async function resolveAuthenticatedHomeAction(
  callbackUrl?: string | null
): Promise<string> {
  const session = await getServerSession(authOptions);
  if (!session?.userId) {
    return callbackUrl && callbackUrl.startsWith("/lookup")
      ? buildLookupLoginUrl(callbackUrl)
      : "/login";
  }

  let productKind = session.productKind;
  if (!productKind) {
    const profile = await withAuthDatabaseFallback(
      () => loadSessionProfile(session.userId!),
      null
    );
    productKind = profile?.productKind;
  }

  if (
    sessionNeedsInAppMfa({
      userId: session.userId,
      mfaSatisfied: session.mfaSatisfied,
      productKind,
    })
  ) {
    return MFA_PATH;
  }

  const dest = resolvePostLoginPath(callbackUrl, productKind, session.userId);
  if (dest) return dest;

  // Unclassified — send back through login with an explicit Lookup callback so
  // a fresh credentials sign-in can stamp productKind on the JWT.
  console.warn(
    `[auth] productKind unresolved for user ${session.userId}; forcing re-auth`
  );
  return buildLookupLoginUrl(callbackUrl?.startsWith("/lookup") ? callbackUrl : LOOKUP_HOME_PATH, {
    reauth: true,
  });
}

/** Lightweight product classification for client gates (no redirect). */
export async function resolveSessionProductKindAction(): Promise<
  "analyst_ide" | "enterprise" | null
> {
  const session = await getServerSession(authOptions);
  if (!session?.userId) return null;
  if (session.productKind === "analyst_ide" || session.productKind === "enterprise") {
    return session.productKind;
  }
  const profile = await withAuthDatabaseFallback(
    () => loadSessionProfile(session.userId!),
    null
  );
  if (profile?.productKind === "analyst_ide" || profile?.productKind === "enterprise") {
    return profile.productKind;
  }
  return null;
}
