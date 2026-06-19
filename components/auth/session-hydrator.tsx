"use client";

import { useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { useStore } from "@/lib/store";

/** Map NextAuth session → Zustand currentUserId when Entra SSO is active. */
export function SessionHydrator() {
  const { data: session, status } = useSession();
  const setCurrentUser = useStore((s) => s.setCurrentUser);
  const applied = useRef<string | null>(null);

  useEffect(() => {
    if (status !== "authenticated" || !session?.userId) return;
    if (applied.current === session.userId) return;
    applied.current = session.userId;
    setCurrentUser(session.userId);
  }, [session?.userId, setCurrentUser, status]);

  return null;
}
