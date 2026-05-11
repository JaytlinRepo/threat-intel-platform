"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Database,
  FileSearch,
  Briefcase,
  Activity,
  ShieldCheck,
  Target,
  Settings,
  ScrollText,
  PlusCircle,
  Shield,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";
import { can } from "@/lib/rbac";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  group: "operate" | "intel" | "admin";
  requires?: Parameters<typeof can>[1];
}

const NAV: NavItem[] = [
  { href: "/dashboard", label: "Triage", icon: LayoutDashboard, group: "operate" },
  { href: "/indicators", label: "Indicators", icon: Database, group: "operate" },
  { href: "/submit", label: "Submit", icon: PlusCircle, group: "operate", requires: "indicator.submit" },
  { href: "/cases", label: "Cases", icon: Briefcase, group: "operate" },
  { href: "/disposition", label: "Disposition", icon: ShieldCheck, group: "operate" },
  { href: "/intelligence-requirements", label: "Requirements", icon: Target, group: "intel" },
  { href: "/sources", label: "Sources", icon: FileSearch, group: "intel" },
  { href: "/threat-groups", label: "Threat Groups", icon: Activity, group: "intel" },
  { href: "/audit", label: "Audit", icon: ScrollText, group: "admin" },
  { href: "/settings", label: "Settings", icon: Settings, group: "admin", requires: "settings.read" },
];

export function Sidebar() {
  const pathname = usePathname();
  const user = useStore((s) => s.users.find((u) => u.id === s.currentUserId)!);

  const groups: Array<{ key: NavItem["group"]; label: string }> = [
    { key: "operate", label: "Operate" },
    { key: "intel", label: "Intelligence" },
    { key: "admin", label: "Administration" },
  ];

  return (
    <aside className="hidden md:flex w-60 shrink-0 flex-col border-r bg-card/50 backdrop-blur-sm">
      <div className="flex h-14 items-center gap-2 border-b px-4">
        <Shield className="h-5 w-5 text-primary" />
        <div className="flex flex-col leading-tight">
          <span className="text-sm font-semibold">Threat Intel</span>
          <span className="text-[10px] uppercase tracking-widest text-muted-foreground">Platform</span>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto p-3 space-y-5">
        {groups.map((g) => {
          const items = NAV.filter((n) => n.group === g.key && (!n.requires || can(user.role, n.requires)));
          if (items.length === 0) return null;
          return (
            <div key={g.key}>
              <div className="px-2 pb-2 text-[10px] uppercase tracking-widest text-muted-foreground">
                {g.label}
              </div>
              <ul className="space-y-1">
                {items.map((n) => {
                  const active = pathname === n.href || (n.href !== "/dashboard" && pathname.startsWith(n.href));
                  const Icon = n.icon;
                  return (
                    <li key={n.href}>
                      <Link
                        href={n.href}
                        className={cn(
                          "flex items-center gap-2 rounded-md px-2 py-1.5 text-sm",
                          active
                            ? "bg-accent text-accent-foreground"
                            : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                        )}
                      >
                        <Icon className="h-4 w-4" />
                        <span>{n.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>
      <div className="border-t p-3 text-[11px] text-muted-foreground">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
          <span>Model v0.1.0</span>
        </div>
      </div>
    </aside>
  );
}
