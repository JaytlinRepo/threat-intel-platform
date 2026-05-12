"use client";
import { useStore } from "@/lib/store";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ROLE_LABEL, ROLE_ORDER, ROLE_SUMMARY } from "@/lib/rbac";
import { ChevronDown, Lock } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export function Topbar() {
  const { users, currentUserId, setCurrentUser, setCurrentRole, tenantName, tenantSubscriptionId, tenantRegion } =
    useStore();
  const user = users.find((u) => u.id === currentUserId)!;

  return (
    <header className="sticky top-0 z-40 flex h-[72px] items-center gap-4 border-b border-neutral-200 bg-white/85 px-8 backdrop-blur md:px-12">
      <Tooltip>
        <TooltipTrigger asChild>
          <div className="flex items-center gap-2 rounded-md border border-neutral-200 bg-neutral-50 px-3 py-1.5 text-[12px]">
            <Lock className="h-3 w-3 text-emerald-600" />
            <span className="font-medium text-neutral-900">{tenantName}</span>
            <span className="text-neutral-300">·</span>
            <span className="font-mono text-[11px] text-neutral-500">{tenantSubscriptionId}</span>
            <span className="text-neutral-300">·</span>
            <span className="text-neutral-500">{tenantRegion}</span>
          </div>
        </TooltipTrigger>
        <TooltipContent>
          Dedicated Azure subscription. Customer-managed keys. No cross-tenant data plane (§2.5).
        </TooltipContent>
      </Tooltip>

      <div className="flex-1" />

      {/* Role dropdown */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button className="inline-flex items-center gap-2 rounded-md border border-neutral-200 bg-white px-3 py-1.5 text-[13px] hover:bg-neutral-50">
            <span className="text-[10px] uppercase tracking-[0.18em] text-neutral-500">Role</span>
            <span className="font-medium text-neutral-900">{ROLE_LABEL[user.role]}</span>
            <ChevronDown className="h-3.5 w-3.5 text-neutral-400" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-80">
          <DropdownMenuLabel className="text-[10px] uppercase tracking-[0.18em] text-neutral-500">
            Switch role · demo
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {ROLE_ORDER.map((r) => (
            <DropdownMenuItem
              key={r}
              className="flex flex-col items-start gap-0.5 py-2.5"
              onClick={() => setCurrentRole(r)}
            >
              <div className="flex w-full items-center justify-between">
                <span className="text-[13px] font-medium">{ROLE_LABEL[r]}</span>
                {user.role === r && (
                  <Badge variant="secondary" className="text-[10px]">
                    active
                  </Badge>
                )}
              </div>
              <span className="text-[11px] leading-relaxed text-neutral-500">{ROLE_SUMMARY[r]}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      {/* User dropdown */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button className="inline-flex items-center gap-2.5 rounded-md px-2 py-1 hover:bg-neutral-100">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-neutral-100 text-[11px] font-semibold text-neutral-700">
              {initials(user.fullName)}
            </span>
            <span className="text-[13px] font-medium text-neutral-900">{user.fullName}</span>
            <ChevronDown className="h-3.5 w-3.5 text-neutral-400" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel className="text-[10px] uppercase tracking-[0.18em] text-neutral-500">
            Switch user · demo
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {users.map((u) => (
            <DropdownMenuItem
              key={u.id}
              onClick={() => setCurrentUser(u.id)}
              className="flex flex-col items-start py-2.5"
            >
              <div className="flex w-full items-center justify-between">
                <span className="text-[13px]">{u.fullName}</span>
                <Badge variant="outline" className="text-[10px]">
                  {ROLE_LABEL[u.role]}
                </Badge>
              </div>
              <span className="text-[11px] text-neutral-500">{u.team}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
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
