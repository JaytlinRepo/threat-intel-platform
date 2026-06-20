"use client";

import { useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { useStore } from "@/lib/store";

/** Map NextAuth session → Zustand current user + tenant when SSO or demo credentials are active. */
export function SessionHydrator() {
  const { data: session, status } = useSession();
  const setCurrentUser = useStore((s) => s.setCurrentUser);
  const applied = useRef<string | null>(null);

  useEffect(() => {
    if (status !== "authenticated" || !session?.userId) return;
    const key = `${session.tenantId ?? ""}:${session.userId}`;
    if (applied.current === key) return;
    applied.current = key;
    setCurrentUser(session.userId);
    if (session.tenantId) {
      useStore.setState({ currentTenantId: session.tenantId });
    }
  }, [session?.userId, session?.tenantId, setCurrentUser, status]);

  return null;
}
