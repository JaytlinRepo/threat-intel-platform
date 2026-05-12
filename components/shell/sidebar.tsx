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
    <aside className="hidden md:flex w-64 shrink-0 flex-col border-r border-neutral-200 bg-white">
      {/* Brand bar — matches the marketing nav's circular wordmark */}
      <Link href="/" className="flex h-[72px] items-center gap-2.5 border-b border-neutral-200 px-6">
        <span className="relative inline-flex h-7 w-7 items-center justify-center">
          <span className="absolute inset-0 rounded-full border-[3px] border-neutral-900" />
          <span className="absolute left-1/2 top-1/2 h-[3px] w-2.5 -translate-x-1/2 -translate-y-1/2 bg-white" />
        </span>
        <span className="text-[15px] font-semibold tracking-[0.04em] text-neutral-900">THREATGRID</span>
      </Link>

      <nav className="flex-1 overflow-y-auto px-4 py-6 space-y-7">
        {groups.map((g) => {
          const items = NAV.filter((n) => n.group === g.key && (!n.requires || can(user.role, n.requires)));
          if (items.length === 0) return null;
          return (
            <div key={g.key}>
              <div className="px-2 pb-2.5 text-[10px] uppercase tracking-[0.18em] text-neutral-500">
                {g.label}
              </div>
              <ul className="space-y-0.5">
                {items.map((n) => {
                  const active = pathname === n.href || (n.href !== "/dashboard" && pathname.startsWith(n.href));
                  const Icon = n.icon;
                  return (
                    <li key={n.href}>
                      <Link
                        href={n.href}
                        className={cn(
                          "group relative flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[14px] transition-colors",
                          active
                            ? "bg-neutral-900 text-white"
                            : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
                        )}
                      >
                        <Icon className={cn("h-4 w-4", active ? "text-white" : "text-neutral-500 group-hover:text-neutral-900")} />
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

      <div className="border-t border-neutral-200 px-6 py-4">
        <div className="flex items-center gap-2 text-[11px] text-neutral-500">
          <span className="inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
          <span>Verdict model</span>
          <span className="ml-auto font-mono text-[10px]">v0.1.0</span>
        </div>
      </div>
    </aside>
  );
}
