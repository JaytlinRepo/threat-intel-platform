import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { BrandAmbientWash } from "@/components/design-system/brand-surface";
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
import {
  enforceLegalAcceptance,
  isLegalAcceptanceBypassPath,
} from "@/lib/legal/enforce-acceptance";
import { authOptions } from "@/lib/auth/options";
import { enterpriseUiAllowedForUser } from "@/lib/enterprise-app-enabled";
import { LOOKUP_HOME_PATH } from "@/lib/lookup-product";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession(authOptions);
  if (!enterpriseUiAllowedForUser(session?.userId)) {
    redirect(LOOKUP_HOME_PATH);
  }

  const headerList = headers();
  const pathname = headerList.get("x-pathname") ?? "/home";
  const search = headerList.get("x-search") ?? "";
  const isIreIde =
    pathname === "/ire" ||
    pathname.startsWith("/ire/") ||
    pathname === "/analyst" ||
    pathname.startsWith("/analyst/");
  if (!isLegalAcceptanceBypassPath(pathname)) {
    await enforceLegalAcceptance(`${pathname}${search}`);
  }

  return (
    <Suspense fallback={null}>
      <LocaleProvider>
        <EntityOverlayProvider>
          <AgentProvider>
            <div className="relative flex h-screen flex-col overflow-hidden bg-transparent">
              {!isIreIde && <BrandAmbientWash heightClassName="h-[420px]" />}
              <TopNav />
              <div className="relative z-0 flex min-h-0 min-w-0 flex-1">
                <main
                  className={
                    isIreIde
                      ? "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden p-0"
                      : "min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-6 py-10 md:px-10 md:py-12"
                  }
                >
                  <div
                    className={
                      isIreIde
                        ? "flex h-full min-h-0 min-w-0 flex-col"
                        : "flex min-h-full min-w-0 flex-col"
                    }
                  >
                    <div
                      className={
                        isIreIde
                          ? "flex min-h-0 min-w-0 flex-1 flex-col"
                          : "min-w-0 flex-1"
                      }
                    >
                      <PersistenceHydrator />
                      <SessionHydrator />
                      <LegalGate />
                      <DemoDataHydrator />
                      <ClientOnly>{children}</ClientOnly>
                    </div>
                    {!isIreIde && <AppFooter />}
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
