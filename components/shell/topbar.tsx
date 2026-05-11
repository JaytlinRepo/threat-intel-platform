"use client";
import { useStore } from "@/lib/store";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ROLE_LABEL, ROLE_ORDER, ROLE_SUMMARY } from "@/lib/rbac";
import { Building2, ChevronDown, KeyRound, Lock, UserRound } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export function Topbar() {
  const { users, currentUserId, setCurrentUser, setCurrentRole, tenantName, tenantSubscriptionId, tenantRegion } =
    useStore();
  const user = users.find((u) => u.id === currentUserId)!;

  return (
    <header className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b bg-background/80 px-4 backdrop-blur">
      <Tooltip>
        <TooltipTrigger asChild>
          <div className="flex items-center gap-2 rounded-md border bg-card/60 px-2.5 py-1 text-xs">
            <Lock className="h-3.5 w-3.5 text-emerald-400" />
            <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="font-medium">{tenantName}</span>
            <span className="text-muted-foreground">·</span>
            <span className="mono text-[11px] text-muted-foreground">{tenantSubscriptionId}</span>
            <span className="text-muted-foreground">·</span>
            <span className="text-muted-foreground">{tenantRegion}</span>
          </div>
        </TooltipTrigger>
        <TooltipContent>
          Dedicated Azure subscription. Customer-managed keys. No cross-tenant data plane. See §2.5.
        </TooltipContent>
      </Tooltip>

      <div className="flex-1" />

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" className="gap-1.5">
            <KeyRound className="h-3.5 w-3.5" />
            Role: <span className="font-semibold">{ROLE_LABEL[user.role]}</span>
            <ChevronDown className="h-3.5 w-3.5 opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-80">
          <DropdownMenuLabel>Switch role (demo)</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {ROLE_ORDER.map((r) => (
            <DropdownMenuItem
              key={r}
              className="flex flex-col items-start gap-0.5 py-2"
              onClick={() => setCurrentRole(r)}
            >
              <div className="flex w-full items-center justify-between">
                <span className="text-sm font-medium">{ROLE_LABEL[r]}</span>
                {user.role === r && <Badge variant="secondary" className="text-[10px]">active</Badge>}
              </div>
              <span className="text-xs text-muted-foreground">{ROLE_SUMMARY[r]}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="sm" className="gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/20 text-[10px] font-semibold text-primary">
              {initials(user.fullName)}
            </span>
            <span className="text-sm">{user.fullName}</span>
            <ChevronDown className="h-3.5 w-3.5 opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel>Switch user (demo)</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {users.map((u) => (
            <DropdownMenuItem key={u.id} onClick={() => setCurrentUser(u.id)} className="flex flex-col items-start">
              <div className="flex w-full items-center justify-between">
                <span className="text-sm">{u.fullName}</span>
                <Badge variant="outline" className="text-[10px]">{ROLE_LABEL[u.role]}</Badge>
              </div>
              <span className="text-[11px] text-muted-foreground">{u.team}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}

function initials(name: string): string {
  return name.split(" ").map((s) => s[0]).slice(0, 2).join("").toUpperCase();
}
