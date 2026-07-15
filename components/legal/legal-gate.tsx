"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  pendingCoveredByLocalStorage,
  resolveClientPending,
  type LegalAcceptanceStatus,
} from "@/lib/legal/acceptance-client";
import { isLegalAcceptanceBypassPath } from "@/lib/legal/bypass-paths";
import type { Role } from "@/lib/types";

function sessionRole(role: string | undefined): Role {
  return role === "admin" ? "admin" : "user";
}

/**
 * Client backup for legal acceptance. Server layouts redirect first; this
 * covers client navigations and blocks chrome until the check finishes.
 */
export function LegalGate() {
  const router = useRouter();
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const checked = useRef<string | null>(null);
  const [blocking, setBlocking] = useState(false);

  useEffect(() => {
    if (isLegalAcceptanceBypassPath(pathname)) {
      setBlocking(false);
      return;
    }
    if (status === "loading") return;
    if (status !== "authenticated" || !session?.userId) {
      setBlocking(false);
      return;
    }

    const role = sessionRole(session.role);
    const key = `${session.userId}:${role}:${pathname}`;
    if (checked.current === key) {
      setBlocking(false);
      return;
    }

    setBlocking(true);
    let cancelled = false;

    void (async () => {
      try {
        const res = await fetch("/api/legal/status", { credentials: "same-origin" });
        if (!res.ok) {
          if (!cancelled) setBlocking(false);
          return;
        }
        const body = (await res.json()) as LegalAcceptanceStatus;
        if (!body.required) {
          checked.current = key;
          if (!cancelled) setBlocking(false);
          return;
        }

        let pending = resolveClientPending(body, role);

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
        if (cancelled) return;

        if (pending.length > 0) {
          const callback = encodeURIComponent(pathname);
          router.replace(`/legal/accept?callbackUrl=${callback}`);
          return;
        }
        setBlocking(false);
      } catch {
        if (!cancelled) setBlocking(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pathname, router, session?.role, session?.userId, status]);

  if (!blocking) return null;

  return (
    <div
      className="fixed inset-0 z-[100] bg-background"
      aria-busy="true"
      aria-label="Checking legal agreements"
    />
  );
}
