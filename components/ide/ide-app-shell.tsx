"use client";

import { useRouter } from "next/navigation";
import { PanelLeft, PanelRight } from "lucide-react";
import { AgentProvider, useAgent } from "@/components/agent/agent-provider";
import { useLocale } from "@/components/i18n/locale-provider";
import { LOOKUP_HOME_PATH } from "@/lib/lookup-product";
import { BrandMarkButton } from "@/components/shell/brand-mark";
import { AgentRail } from "@/components/agent/agent-rail";
import { useIdeLookup } from "@/components/ide/ide-lookup-context";
import { IdeAvatarMenu } from "@/components/ide/ide-avatar-menu";
import { LegalGate } from "@/components/legal/legal-gate";
import { IdePanelLayoutProvider, useIdePanelLayout } from "@/components/ide/ide-panel-layout-context";
import { IdePanelToggleButton } from "@/components/ide/ide-panel-toggle-button";
import { IdeTopNavSearch } from "@/components/ide/ide-top-nav-search";
import { EntityOverlayProvider } from "@/components/shell/entity-overlay";
import { LookupAnalyticsProvider } from "@/components/ide/lookup-analytics-provider";

function IdeAppShellHeader() {
  const lookup = useIdeLookup();
  const router = useRouter();
  const { open: agentOpen, toggleOpen: toggleAgentOpen } = useAgent();
  const { historyOpen, toggleHistoryOpen } = useIdePanelLayout();
  const { t } = useLocale();

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-foreground/10 px-4 md:px-6">
      <BrandMarkButton
        onClick={() => {
          if (lookup) {
            lookup.showHome();
          } else {
            router.push(LOOKUP_HOME_PATH);
          }
        }}
      />
      <IdeTopNavSearch />
      <div className="flex shrink-0 items-center gap-2">
        <IdePanelToggleButton
          panelOpen={historyOpen}
          edge="left"
          label={
            historyOpen ? t("shell.historyPanel.hide") : t("shell.historyPanel.show")
          }
          icon={PanelLeft}
          onClick={toggleHistoryOpen}
        />
        <IdePanelToggleButton
          panelOpen={agentOpen}
          edge="right"
          label={agentOpen ? t("shell.agentPanel.close") : t("shell.agentPanel.open")}
          icon={PanelRight}
          onClick={toggleAgentOpen}
        />
        <IdeAvatarMenu />
      </div>
    </header>
  );
}

export function IdeAppShell({ children }: { children: React.ReactNode }) {
  return (
    <LookupAnalyticsProvider>
      <EntityOverlayProvider>
        <AgentProvider>
          <IdePanelLayoutProvider>
            <LegalGate />
            <div className="flex h-screen flex-col overflow-hidden bg-transparent text-foreground">
              <IdeAppShellHeader />
              <div className="flex min-h-0 min-w-0 flex-1">
                <main className="relative flex min-h-0 min-w-0 flex-1 flex-col">{children}</main>
                <AgentRail />
              </div>
            </div>
          </IdePanelLayoutProvider>
        </AgentProvider>
      </EntityOverlayProvider>
    </LookupAnalyticsProvider>
  );
}
