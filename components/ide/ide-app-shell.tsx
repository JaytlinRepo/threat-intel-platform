"use client";

import { useRouter } from "next/navigation";
import { PanelLeft, PanelRight } from "lucide-react";
import { useAgent } from "@/components/agent/agent-provider";
import { useLocale } from "@/components/i18n/locale-provider";
import { LOOKUP_HOME_PATH, LOOKUP_WORDMARK } from "@/lib/lookup-product";
import { AgentRail } from "@/components/agent/agent-rail";
import { useIdeLookup } from "@/components/ide/ide-lookup-context";
import { IdeAvatarMenu } from "@/components/ide/ide-avatar-menu";
import { LegalGate } from "@/components/legal/legal-gate";
import { IdePanelLayoutProvider, useIdePanelLayout } from "@/components/ide/ide-panel-layout-context";
import { IdePanelToggleButton } from "@/components/ide/ide-panel-toggle-button";
import { IdeTopNavSearch } from "@/components/ide/ide-top-nav-search";

function IdeAppShellHeader() {
  const lookup = useIdeLookup();
  const router = useRouter();
  const { open: agentOpen, toggleOpen: toggleAgentOpen } = useAgent();
  const { historyOpen, toggleHistoryOpen } = useIdePanelLayout();
  const { t } = useLocale();

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-white/10 px-4 md:px-6">
      <button
        type="button"
        onClick={() => {
          if (lookup) {
            lookup.showHome();
          } else {
            router.push(LOOKUP_HOME_PATH);
          }
        }}
        className="shrink-0 text-sm font-semibold tracking-[0.14em] hover:text-[#D6D8D8]/90"
      >
        {LOOKUP_WORDMARK}
      </button>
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
    <IdePanelLayoutProvider>
      <LegalGate />
      <div className="flex h-screen flex-col overflow-hidden bg-card text-[#D6D8D8]">
        <IdeAppShellHeader />
        <div className="flex min-h-0 min-w-0 flex-1">
          <main className="min-h-0 min-w-0 flex-1">{children}</main>
          <AgentRail />
        </div>
      </div>
    </IdePanelLayoutProvider>
  );
}
