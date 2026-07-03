"use client";

import { useSession } from "next-auth/react";
import { IdeAppShell } from "@/components/ide/ide-app-shell";
import { IdeLanding } from "@/components/ide/ide-landing";
import { LookupWorkspace } from "@/components/ide/lookup-workspace";

export function IdeHomeGate({
  initialSessionId,
  initialMode = "lookup",
}: {
  initialSessionId?: string;
  initialMode?: "lookup" | "compare";
}) {
  const { data: session, status } = useSession();

  if (status === "loading") {
    return (
      <div className="flex h-screen items-center justify-center text-[14px] text-[#D6D8D8]/65">
        Loading…
      </div>
    );
  }

  if (!session?.userId || session.productKind !== "analyst_ide") {
    return <IdeLanding />;
  }

  if (!session.emailVerified) {
    if (typeof window !== "undefined") {
      window.location.href = "/ide/verify-email";
    }
    return null;
  }

  return (
    <IdeAppShell>
      <LookupWorkspace initialSessionId={initialSessionId} initialMode={initialMode} />
    </IdeAppShell>
  );
}
