"use client";

import Link from "next/link";
import { LOOKUP_HOME_PATH, LOOKUP_WORDMARK } from "@/lib/lookup-product";
import { AgentRail } from "@/components/agent/agent-rail";
import { IdeAvatarMenu } from "@/components/ide/ide-avatar-menu";
import { IdeTopNavSearch } from "@/components/ide/ide-top-nav-search";

export function IdeAppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen flex-col overflow-hidden bg-card text-[#D6D8D8]">
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-white/10 px-4 md:px-6">
        <Link
          href={LOOKUP_HOME_PATH}
          className="shrink-0 text-sm font-semibold tracking-[0.14em]"
        >
          {LOOKUP_WORDMARK}
        </Link>
        <IdeTopNavSearch />
        <IdeAvatarMenu />
      </header>
      <div className="flex min-h-0 min-w-0 flex-1">
        <main className="min-h-0 min-w-0 flex-1">{children}</main>
        <AgentRail />
      </div>
    </div>
  );
}
