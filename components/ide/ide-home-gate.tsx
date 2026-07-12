"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { IdeAppShell } from "@/components/ide/ide-app-shell";
import { IdeLanding } from "@/components/ide/ide-landing";
import { LookupProvider } from "@/components/ide/lookup-provider";
import { LookupWorkspace } from "@/components/ide/lookup-workspace";
import { resolveSessionProductKindAction } from "@/app/login/actions";
import { LOOKUP_VERIFY_ACCOUNT_PATH } from "@/lib/lookup-product";

/**
 * /lookup entry: marketing when signed out / enterprise; workspace for Lookup.
 * Classifies missing JWT productKind once from the server — no session.update() loop.
 */
export function IdeHomeGate({
  initialSessionId,
  initialMode = "lookup",
}: {
  initialSessionId?: string;
  initialMode?: "lookup" | "compare";
}) {
  const { data: session, status } = useSession();
  const [resolvedKind, setResolvedKind] = useState<"analyst_ide" | "enterprise" | null>(null);
  const [classifyDone, setClassifyDone] = useState(false);
  const started = useRef(false);

  const jwtKind =
    session?.productKind === "analyst_ide" || session?.productKind === "enterprise"
      ? session.productKind
      : null;
  const productKind = jwtKind ?? resolvedKind;

  useEffect(() => {
    if (status !== "authenticated" || !session?.userId) {
      started.current = false;
      setClassifyDone(false);
      setResolvedKind(null);
      return;
    }
    if (jwtKind) {
      setClassifyDone(true);
      return;
    }
    if (started.current) return;
    started.current = true;
    let cancelled = false;
    void resolveSessionProductKindAction()
      .then((kind) => {
        if (!cancelled) setResolvedKind(kind);
      })
      .catch(() => {
        if (!cancelled) setResolvedKind(null);
      })
      .finally(() => {
        if (!cancelled) setClassifyDone(true);
      });
    return () => {
      cancelled = true;
    };
  }, [status, session?.userId, jwtKind]);

  if (status === "loading") {
    return (
      <div className="flex h-screen items-center justify-center text-[14px] text-[#D6D8D8]/65">
        Loading…
      </div>
    );
  }

  if (!session?.userId) {
    return <IdeLanding />;
  }

  if (!jwtKind && !classifyDone) {
    return (
      <div className="flex h-screen items-center justify-center text-[14px] text-[#D6D8D8]/65">
        Loading…
      </div>
    );
  }

  if (productKind !== "analyst_ide") {
    // Enterprise sessions that land on /lookup (middleware race, stale callback)
    // should go to the platform home — not sit on the Lookup marketing wall.
    if (productKind === "enterprise" && typeof window !== "undefined") {
      window.location.replace("/home");
      return (
        <div className="flex h-screen items-center justify-center text-[14px] text-[#D6D8D8]/65">
          Opening the platform…
        </div>
      );
    }
    return <IdeLanding />;
  }

  if (session.emailVerified === false) {
    if (typeof window !== "undefined") {
      window.location.href = LOOKUP_VERIFY_ACCOUNT_PATH;
    }
    return (
      <div className="flex h-screen items-center justify-center text-[14px] text-[#D6D8D8]/65">
        Redirecting to verification…
      </div>
    );
  }

  return (
    <LookupProvider
      initialSessionId={initialSessionId}
      initialCompareOpen={initialMode === "compare"}
    >
      <IdeAppShell>
        <LookupWorkspace />
      </IdeAppShell>
    </LookupProvider>
  );
}
