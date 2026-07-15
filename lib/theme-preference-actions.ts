"use server";

import { getSessionAuth } from "@/lib/auth/resolve-tenant";
import { parseTheme, type Theme } from "@/lib/theme";
import {
  getUserPreferredTheme,
  updateUserPreferredTheme,
} from "@/lib/theme-preference";

export async function getPreferredThemeAction(): Promise<Theme | null> {
  const session = await getSessionAuth();
  if (!session?.userId) return null;
  return getUserPreferredTheme(session.userId);
}

export async function updatePreferredThemeAction(
  theme: string
): Promise<{ theme: Theme }> {
  const session = await getSessionAuth();
  if (!session?.userId || !session.tenantId) {
    throw new Error("Sign in required");
  }
  const normalized = parseTheme(theme);
  if (!normalized) throw new Error("Theme must be light or dark");
  await updateUserPreferredTheme(session.tenantId, session.userId, normalized);
  return { theme: normalized };
}
