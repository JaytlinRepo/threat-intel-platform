"use client";

// Avatar dropdown — the launchpad shape, not a duplicate of profile nav.
//
// Default state matches a real product: user identity card → Profile & settings
// → Sign out. The demo affordances (user switching) collapse behind a single
// toggle so the menu reads calmly on first open. The role switcher is gone —
// every seeded user has a canonical role, so switching user implicitly
// switches role, and analysts demoing the platform pick a persona instead of
// a permission level.

import { useState } from "react";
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
import { ROLE_LABEL, canSubmit } from "@/lib/rbac";
import { Badge } from "@/components/ui/badge";
import {
  Activity,
  ChevronDown,
  LogOut,
  Plus,
  ShieldCheck,
  UserCog,
  Users,
} from "lucide-react";

export function AvatarMenu() {
  const users = useStore((s) => s.users);
  const currentUserId = useStore((s) => s.currentUserId);
  const setCurrentUser = useStore((s) => s.setCurrentUser);
  const user = users.find((u) => u.id === currentUserId)!;

  const [demoOpen, setDemoOpen] = useState(false);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-white/[0.06] transition-colors"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#D6D8D8] text-[12px] font-semibold text-[#0F1523]">
            {initials(user.fullName)}
          </span>
          <span className="hidden md:inline text-[15px] text-[#D6D8D8]">{user.fullName}</span>
          <ChevronDown className="h-3 w-3 text-[#D6D8D8]/65" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        {/* Identity — compact. Full identity card lives on /profile/account. */}
        <DropdownMenuLabel className="px-3 py-2.5">
          <div className="text-[15px] font-semibold text-[#D6D8D8]">{user.fullName}</div>
          {user.positionTitle && (
            <div className="mt-0.5 text-[13px] text-[#D6D8D8]/70">{user.positionTitle}</div>
          )}
          <div className="mt-1.5 flex items-center gap-2">
            <Badge variant="outline" className="text-[11px] uppercase tracking-widest">
              {ROLE_LABEL[user.role]}
            </Badge>
          </div>
        </DropdownMenuLabel>

        <DropdownMenuSeparator />

        <DropdownMenuItem asChild>
          <Link href="/profile/account" className="flex items-center gap-2 text-[15px]">
            <UserCog className="h-3.5 w-3.5 text-[#D6D8D8]/70" />
            My account
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/profile/activity" className="flex items-center gap-2 text-[15px]">
            <Activity className="h-3.5 w-3.5 text-[#D6D8D8]/70" />
            Activity
          </Link>
        </DropdownMenuItem>

        {canSubmit(user) && (
          <DropdownMenuItem asChild>
            <Link
              href="/profile/submit-indicator"
              className="flex items-center gap-2 text-[15px]"
            >
              <Plus className="h-3.5 w-3.5 text-[#D6D8D8]/70" />
              Submit indicator
            </Link>
          </DropdownMenuItem>
        )}

        {user.role === "admin" && (
          <DropdownMenuItem asChild>
            <Link
              href="/profile/team/quality"
              className="flex items-center gap-2 text-[15px]"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[#D6D8D8]/70" />
              Manage team
            </Link>
          </DropdownMenuItem>
        )}

        <DropdownMenuSeparator />

        {/* Demo controls — collapsed by default. Click to expand the persona
            list. The role switcher was retired: each seeded user has a
            canonical role, so picking a persona switches both. */}
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            setDemoOpen((v) => !v);
          }}
          className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-[14px] text-[#D6D8D8]/70 hover:bg-white/[0.04]"
        >
          <span className="inline-flex items-center gap-2">
            <Users className="h-3.5 w-3.5 text-[#D6D8D8]/65" />
            Demo · switch persona
          </span>
          <ChevronDown
            className={"h-3 w-3 text-[#D6D8D8]/65 transition-transform " + (demoOpen ? "rotate-180" : "")}
          />
        </button>

        {demoOpen && (
          <div className="max-h-64 overflow-y-auto px-1 pb-1">
            {users.map((u) => {
              const active = u.id === currentUserId;
              return (
                <DropdownMenuItem
                  key={u.id}
                  onClick={() => setCurrentUser(u.id)}
                  onSelect={(e) => e.preventDefault()}
                  className="flex items-center justify-between gap-2 py-1.5 text-[14px]"
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <span
                      className={
                        "h-1.5 w-1.5 shrink-0 rounded-full " +
                        (active ? "bg-[#D6D8D8]" : "bg-[#D6D8D8]/25")
                      }
                    />
                    <span className="truncate">{u.fullName}</span>
                  </span>
                  <Badge variant="outline" className="text-[11px] uppercase tracking-widest">
                    {ROLE_LABEL[u.role]}
                  </Badge>
                </DropdownMenuItem>
              );
            })}
          </div>
        )}

        <DropdownMenuSeparator />

        <DropdownMenuItem asChild>
          <Link href="/login" className="flex items-center gap-2 text-[15px] text-[#D6D8D8]/70">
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
