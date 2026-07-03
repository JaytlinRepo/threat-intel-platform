"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { BRAND_WORDMARK } from "@/lib/brand";
import { IDE_PLAN_LABEL } from "@/lib/ide/plans";
import { cn } from "@/lib/utils";
import { AgentRail } from "@/components/agent/agent-rail";

const NAV = [
  { href: "/ide", label: "Lookup" },
  { href: "/ide/compare", label: "Compare" },
  { href: "/ide/bulk", label: "Bulk" },
  { href: "/ide/account", label: "Account" },
] as const;

export function IdeAppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { data: session } = useSession();

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-card text-[#D6D8D8]">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-white/10 px-4 md:px-6">
        <div className="flex items-center gap-6">
          <Link href="/ide" className="text-sm font-semibold tracking-[0.06em]">
            {BRAND_WORDMARK}
          </Link>
          <nav className="hidden items-center gap-1 sm:flex">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "rounded-md px-2.5 py-1.5 text-[13px] transition-colors",
                  pathname === item.href || (item.href !== "/ide" && pathname.startsWith(item.href))
                    ? "bg-white/10 text-[#D6D8D8]"
                    : "text-[#D6D8D8]/65 hover:text-[#D6D8D8]"
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-3 text-[13px]">
          {session?.idePlan && (
            <span className="hidden text-[#D6D8D8]/55 sm:inline">
              {IDE_PLAN_LABEL[session.idePlan]}
            </span>
          )}
          <button
            type="button"
            onClick={() => void signOut({ callbackUrl: "/ide" })}
            className="text-[#D6D8D8]/65 hover:text-[#D6D8D8]"
          >
            Sign out
          </button>
        </div>
      </header>
      <div className="flex min-h-0 min-w-0 flex-1">
        <main className="min-h-0 min-w-0 flex-1">{children}</main>
        <AgentRail />
      </div>
    </div>
  );
}
