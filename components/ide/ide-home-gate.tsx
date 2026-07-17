"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { IdeAppShell } from "@/components/ide/ide-app-shell";
import { LookupProvider } from "@/components/ide/lookup-provider";
import { LookupWorkspace } from "@/components/ide/lookup-workspace";
import { resolveSessionProductKindAction } from "@/app/login/actions";
import { LOOKUP_VERIFY_ACCOUNT_PATH, buildLookupLoginUrl } from "@/lib/lookup-product";

/**
 * /lookup entry: workspace for Lookup tenants.
 * Signed-out visitors are sent to Lookup login (no marketing wall).
 */
export function IdeHomeGate({
  initialSessionId,
  initialCveSessionId,
  initialMode = "lookup",
}: {
  initialSessionId?: string;
  initialCveSessionId?: string;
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

  useEffect(() => {
    if (status === "loading") return;
    if (status === "unauthenticated" || !session?.userId) {
      window.location.replace(buildLookupLoginUrl());
    }
  }, [status, session?.userId]);

  if (status === "loading" || status === "unauthenticated" || !session?.userId) {
    return (
      <div className="flex h-screen items-center justify-center text-[14px] text-foreground/65">
        {status === "loading" ? "Loading…" : "Redirecting to sign in…"}
      </div>
    );
  }

  if (!jwtKind && !classifyDone) {
    return (
      <div className="flex h-screen items-center justify-center text-[14px] text-foreground/65">
        Loading…
      </div>
    );
  }

  if (productKind !== "analyst_ide") {
    // Enterprise sessions that land on /lookup should go to the platform home.
    if (productKind === "enterprise" && typeof window !== "undefined") {
      window.location.replace("/home");
      return (
        <div className="flex h-screen items-center justify-center text-[14px] text-foreground/65">
          Opening the platform…
        </div>
      );
    }
    if (typeof window !== "undefined") {
      window.location.replace(buildLookupLoginUrl());
    }
    return (
      <div className="flex h-screen items-center justify-center text-[14px] text-foreground/65">
        Redirecting to sign in…
      </div>
    );
  }

  if (session.emailVerified === false) {
    if (typeof window !== "undefined") {
      window.location.href = LOOKUP_VERIFY_ACCOUNT_PATH;
    }
    return (
      <div className="flex h-screen items-center justify-center text-[14px] text-foreground/65">
        Redirecting to verification…
      </div>
    );
  }

  return (
    <LookupProvider
      initialSessionId={initialSessionId}
      initialCveSessionId={initialCveSessionId}
      initialCompareOpen={initialMode === "compare"}
    >
      <IdeAppShell>
        <LookupWorkspace />
      </IdeAppShell>
    </LookupProvider>
  );
}
