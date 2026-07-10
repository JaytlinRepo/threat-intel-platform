import { Suspense } from "react";
import { AgentProvider } from "@/components/agent/agent-provider";
import { LookupLocaleProvider } from "@/components/ide/lookup-locale-provider";
import { EntityOverlayProvider } from "@/components/shell/entity-overlay";
import { SessionHydrator } from "@/components/auth/session-hydrator";

export const dynamic = "force-dynamic";

export default function IdeRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <LookupLocaleProvider>
        <EntityOverlayProvider>
          <AgentProvider>
            <SessionHydrator />
            {children}
          </AgentProvider>
        </EntityOverlayProvider>
      </LookupLocaleProvider>
    </Suspense>
  );
}
