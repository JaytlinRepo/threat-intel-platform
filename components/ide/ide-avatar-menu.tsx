"use client";

import Link from "next/link";
import { signOut, useSession } from "next-auth/react";
import { ChevronDown, LogOut, UserCog } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { IDE_PLAN_LABEL } from "@/lib/ide/plans";
import { LOOKUP_ACCOUNT_PATH, LOOKUP_HOME_PATH } from "@/lib/lookup-product";

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
  }
  return (parts[0]?.slice(0, 2) ?? "?").toUpperCase();
}

export function IdeAvatarMenu() {
  const { data: session } = useSession();
  const displayName = session?.user?.name?.trim() || session?.user?.email?.split("@")[0] || "Account";
  const email = session?.user?.email;
  const planLabel = session?.idePlan ? IDE_PLAN_LABEL[session.idePlan] : null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-md px-2 py-1.5 transition-colors hover:bg-white/[0.06]"
          aria-label="Account menu"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#D6D8D8] text-[12px] font-semibold text-[#0F1523]">
            {initials(displayName)}
          </span>
          <span className="hidden text-[14px] text-[#D6D8D8] md:inline">{displayName}</span>
          <ChevronDown className="h-3 w-3 text-[#D6D8D8]/65" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="px-3 py-2.5">
          <div className="text-[15px] font-semibold text-[#D6D8D8]">{displayName}</div>
          {email && <div className="mt-0.5 truncate text-[13px] text-[#D6D8D8]/70">{email}</div>}
          {planLabel && (
            <div className="mt-1.5">
              <Badge variant="outline" className="text-[11px] uppercase tracking-widest">
                {planLabel}
              </Badge>
            </div>
          )}
        </DropdownMenuLabel>

        <DropdownMenuSeparator />

        <DropdownMenuItem asChild>
          <Link href={LOOKUP_ACCOUNT_PATH} className="flex items-center gap-2 text-[15px]">
            <UserCog className="h-3.5 w-3.5 text-[#D6D8D8]/70" />
            Account
          </Link>
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <DropdownMenuItem
          onSelect={(e) => {
            e.preventDefault();
            void signOut({ callbackUrl: LOOKUP_HOME_PATH });
          }}
          className="flex items-center gap-2 text-[15px] text-[#D6D8D8]"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
