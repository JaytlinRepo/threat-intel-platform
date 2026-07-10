import { Suspense } from "react";
import { AgentProvider } from "@/components/agent/agent-provider";
import { AgentRail } from "@/components/agent/agent-rail";
import { TopNav } from "@/components/shell/top-nav";
import { AppFooter } from "@/components/shell/app-footer";
import { EntityOverlayProvider } from "@/components/shell/entity-overlay";
import { ClientOnly } from "@/components/util/client-only";
import { DemoDataHydrator } from "@/components/demo/demo-data-hydrator";
import { PersistenceHydrator } from "@/components/persistence/persistence-hydrator";
import { SessionHydrator } from "@/components/auth/session-hydrator";
import { LegalGate } from "@/components/legal/legal-gate";
import { LocaleProvider } from "@/components/i18n/locale-provider";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <LocaleProvider>
        <EntityOverlayProvider>
          <AgentProvider>
            <div className="flex h-screen flex-col overflow-hidden bg-transparent">
              <TopNav />
              <div className="flex min-h-0 min-w-0 flex-1">
                <main className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-6 py-10 md:px-10 md:py-12">
                  <div className="flex min-h-full min-w-0 flex-col">
                    <div className="min-w-0 flex-1">
                      <PersistenceHydrator />
                      <SessionHydrator />
                      <LegalGate />
                      <DemoDataHydrator />
                      <ClientOnly>{children}</ClientOnly>
                    </div>
                    <AppFooter />
                  </div>
                </main>
                <AgentRail />
              </div>
            </div>
          </AgentProvider>
        </EntityOverlayProvider>
      </LocaleProvider>
    </Suspense>
  );
}
