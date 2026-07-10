"use client";

import { useSession } from "next-auth/react";
import { IdeAppShell } from "@/components/ide/ide-app-shell";
import { IdeLanding } from "@/components/ide/ide-landing";
import { LookupProvider } from "@/components/ide/lookup-provider";
import { LookupWorkspace } from "@/components/ide/lookup-workspace";
import { LOOKUP_VERIFY_ACCOUNT_PATH } from "@/lib/lookup-product";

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
      window.location.href = LOOKUP_VERIFY_ACCOUNT_PATH;
    }
    return null;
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
