"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  pendingCoveredByLocalStorage,
  resolveClientPending,
  type LegalAcceptanceStatus,
} from "@/lib/legal/acceptance-client";
import type { Role } from "@/lib/types";

const BYPASS_PREFIXES = ["/legal", "/login", "/signup", "/api/"];

function sessionRole(role: string | undefined): Role {
  return role === "admin" ? "admin" : "user";
}

/** Redirect authenticated users who have not accepted current legal documents. */
export function LegalGate() {
  const router = useRouter();
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const checked = useRef<string | null>(null);

  useEffect(() => {
    if (BYPASS_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return;
    if (status !== "authenticated" || !session?.userId) return;

    const role = sessionRole(session.role);
    const key = `${session.userId}:${role}:${pathname}`;
    if (checked.current === key) return;

    void (async () => {
      try {
        const res = await fetch("/api/legal/status", { credentials: "same-origin" });
        if (!res.ok) return;
        const body = (await res.json()) as LegalAcceptanceStatus;
        if (!body.required) {
          checked.current = key;
          return;
        }

        let pending = resolveClientPending(body, role);

        // Prior accepts may live only in localStorage (prototype / persistence-off).
        // Push those up once so Postgres becomes the source of truth.
        if (!body.clientStorage && pending.length > 0) {
          const covered = pendingCoveredByLocalStorage(pending);
          if (covered.length > 0) {
            const syncRes = await fetch("/api/legal/accept", {
              method: "POST",
              credentials: "same-origin",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ documentIds: covered }),
            });
            if (syncRes.ok) {
              const syncBody = (await syncRes.json()) as {
                pending?: LegalAcceptanceStatus["pending"];
              };
              pending = syncBody.pending ?? [];
            }
          }
        }

        checked.current = key;
        if (pending.length > 0) {
          const callback = encodeURIComponent(pathname);
          router.replace(`/legal/accept?callbackUrl=${callback}`);
        }
      } catch {
        // Non-blocking — legal gate should not brick the app on network errors.
      }
    })();
  }, [pathname, router, session?.role, session?.userId, status]);

  return null;
}
