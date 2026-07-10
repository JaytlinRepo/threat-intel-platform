"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  pendingDocumentsForRole,
  readLocalAcceptances,
  type LegalAcceptanceStatus,
} from "@/lib/legal/acceptance-client";
import { useStore } from "@/lib/store";

const BYPASS_PREFIXES = ["/legal", "/login", "/signup", "/api/"];

function readLocalAcceptancesFromStorage() {
  return readLocalAcceptances();
}

/** Redirect authenticated users who have not accepted current legal documents. */
export function LegalGate() {
  const router = useRouter();
  const pathname = usePathname();
  const { status } = useSession();
  const currentUserId = useStore((s) => s.currentUserId);
  const users = useStore((s) => s.users);
  const user = users.find((u) => u.id === currentUserId);
  const checked = useRef<string | null>(null);

  useEffect(() => {
    if (BYPASS_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return;
    if (status !== "authenticated" && !user) return;

    const key = `${status}:${user?.id ?? "session"}:${pathname}`;
    if (checked.current === key) return;

    void fetch("/api/legal/status", { credentials: "same-origin" })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: LegalAcceptanceStatus | null) => {
        if (!body?.required) return;
        checked.current = key;

        let pending = body.pending;
        if (body.clientStorage && user) {
          const local = readLocalAcceptancesFromStorage();
          pending = pendingDocumentsForRole(user.role, local, local);
        }

        if (pending.length > 0) {
          const callback = encodeURIComponent(pathname);
          router.replace(`/legal/accept?callbackUrl=${callback}`);
        }
      })
      .catch(() => {
        // Non-blocking — legal gate should not brick the app on network errors.
      });
  }, [pathname, router, status, user]);

  return null;
}
