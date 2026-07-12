"use client";

import { useStore } from "@/lib/store";
import { canAccessDeveloperConsole } from "@/lib/rbac";
import type { User } from "@/lib/types";

/** Hydration-safe current analyst — undefined until the store has resolved the user. */
export function useCurrentUser(): User | undefined {
  return useStore((s) => s.users.find((u) => u.id === s.currentUserId));
}

export function useIsAdmin(): boolean {
  const user = useCurrentUser();
  return user?.role === "admin";
}

export function useIsDeveloper(): boolean {
  const user = useCurrentUser();
  return canAccessDeveloperConsole(user);
}
