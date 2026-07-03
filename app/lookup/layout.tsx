import { Suspense } from "react";
import { AgentProvider } from "@/components/agent/agent-provider";
import { EntityOverlayProvider } from "@/components/shell/entity-overlay";
import { SessionHydrator } from "@/components/auth/session-hydrator";

export const dynamic = "force-dynamic";

export default function IdeRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <EntityOverlayProvider>
        <AgentProvider>
          <SessionHydrator />
          {children}
        </AgentProvider>
      </EntityOverlayProvider>
    </Suspense>
  );
}
