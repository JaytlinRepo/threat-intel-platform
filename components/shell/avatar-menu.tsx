"use client";
import Link from "next/link";
import { useStore } from "@/lib/store";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ROLE_LABEL, ROLE_ORDER, ROLE_SUMMARY } from "@/lib/rbac";
import { Badge } from "@/components/ui/badge";
import { ChevronDown, LogOut, ScrollText, Settings, UserCog } from "lucide-react";

// Avatar dropdown — entry point for profile, settings, audit, and (in demo)
// role/user switching. Configuration lives here, not in the top nav.
export function AvatarMenu() {
  const users = useStore((s) => s.users);
  const currentUserId = useStore((s) => s.currentUserId);
  const setCurrentUser = useStore((s) => s.setCurrentUser);
  const setCurrentRole = useStore((s) => s.setCurrentRole);
  const user = users.find((u) => u.id === currentUserId)!;

  const isAdmin = user.role === "admin";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-white/[0.06] transition-colors"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#D6D8D8] text-[10px] font-semibold text-[#0F1523]">
            {initials(user.fullName)}
          </span>
          <span className="hidden md:inline text-[13px] text-[#D6D8D8]">{user.fullName}</span>
          <ChevronDown className="h-3 w-3 text-[#D6D8D8]/40" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel className="px-3 py-2.5">
          <div className="text-[13px] font-semibold text-[#D6D8D8]">{user.fullName}</div>
          <div className="mt-0.5 text-[11px] text-[#D6D8D8]/55">{user.email}</div>
          <div className="mt-2 flex items-center gap-2">
            <Badge variant="outline" className="text-[10px] uppercase tracking-widest">
              {ROLE_LABEL[user.role]}
            </Badge>
            <span className="text-[11px] text-[#D6D8D8]/55">{user.team}</span>
          </div>
        </DropdownMenuLabel>

        <DropdownMenuSeparator />

        <DropdownMenuItem asChild>
          <Link href="/profile" className="flex items-center gap-2 text-[13px]">
            <UserCog className="h-3.5 w-3.5 text-[#D6D8D8]/55" />
            Profile &amp; settings
          </Link>
        </DropdownMenuItem>

        {isAdmin && (
          <DropdownMenuItem asChild>
            <Link href="/profile/audit" className="flex items-center gap-2 text-[13px]">
              <ScrollText className="h-3.5 w-3.5 text-[#D6D8D8]/55" />
              Audit log
            </Link>
          </DropdownMenuItem>
        )}

        {isAdmin && (
          <DropdownMenuItem asChild>
            <Link href="/profile/integrations" className="flex items-center gap-2 text-[13px]">
              <Settings className="h-3.5 w-3.5 text-[#D6D8D8]/55" />
              Integrations
            </Link>
          </DropdownMenuItem>
        )}

        <DropdownMenuSeparator />

        <DropdownMenuLabel className="px-3 py-1.5 text-[10px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">
          Demo · switch role
        </DropdownMenuLabel>
        {ROLE_ORDER.map((r) => (
          <DropdownMenuItem
            key={r}
            onClick={() => setCurrentRole(r)}
            className="flex items-start gap-2 py-1.5 text-[12px]"
            title={ROLE_SUMMARY[r]}
          >
            <span
              className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                user.role === r ? "bg-[#D6D8D8]" : "bg-[#D6D8D8]/30"
              }`}
            />
            <div className="min-w-0">
              <div className="text-[#D6D8D8]">{ROLE_LABEL[r]}</div>
              <div className="text-[10px] text-[#D6D8D8]/55 line-clamp-1">{ROLE_SUMMARY[r]}</div>
            </div>
          </DropdownMenuItem>
        ))}

        <DropdownMenuSeparator />

        <DropdownMenuLabel className="px-3 py-1.5 text-[10px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">
          Demo · switch user
        </DropdownMenuLabel>
        {users.map((u) => (
          <DropdownMenuItem
            key={u.id}
            onClick={() => setCurrentUser(u.id)}
            className="flex items-center justify-between gap-2 py-1.5 text-[12px]"
          >
            <span className="truncate">{u.fullName}</span>
            <Badge variant="outline" className="text-[9px] uppercase tracking-widest">
              {ROLE_LABEL[u.role]}
            </Badge>
          </DropdownMenuItem>
        ))}

        <DropdownMenuSeparator />

        <DropdownMenuItem asChild>
          <Link href="/login" className="flex items-center gap-2 text-[13px] text-[#D6D8D8]/65">
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function initials(name: string): string {
  return name
    .split(" ")
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}
