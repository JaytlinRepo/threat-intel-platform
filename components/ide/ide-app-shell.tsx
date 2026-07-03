"use client";

import Link from "next/link";
import { BRAND_WORDMARK } from "@/lib/brand";
import { AgentRail } from "@/components/agent/agent-rail";
import { IdeAvatarMenu } from "@/components/ide/ide-avatar-menu";

export function IdeAppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen flex-col overflow-hidden bg-card text-[#D6D8D8]">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-white/10 px-4 md:px-6">
        <Link href="/ide" className="text-sm font-semibold tracking-[0.06em]">
          {BRAND_WORDMARK}
        </Link>
        <IdeAvatarMenu />
      </header>
      <div className="flex min-h-0 min-w-0 flex-1">
        <main className="min-h-0 min-w-0 flex-1">{children}</main>
        <AgentRail />
      </div>
    </div>
  );
}
