"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { cn } from "@/lib/utils";
import { DASHBOARD_EYEBROW } from "./dashboard-typography";

export function DashboardCollapsibleSection({
  eyebrow,
  title,
  subtitle,
  defaultCollapsed = false,
  children,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  defaultCollapsed?: boolean;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);

  return (
    <section className="space-y-3">
      <div className="grid grid-cols-[1rem_1fr] items-start gap-2">
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="mt-0.5 inline-flex text-foreground/78 hover:text-foreground"
          aria-expanded={!collapsed}
          aria-label={collapsed ? `Expand ${title}` : `Collapse ${title}`}
        >
          <ChevronDown
            className={cn("h-4 w-4 shrink-0 transition-transform", collapsed && "-rotate-90")}
          />
        </button>
        <div className="min-w-0 space-y-0.5">
          {eyebrow && <div className={DASHBOARD_EYEBROW}>{eyebrow}</div>}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              className="text-left text-[15px] font-medium tracking-tight text-foreground hover:text-foreground"
              aria-expanded={!collapsed}
            >
              {title}
            </button>
            {subtitle && <TooltipInfo>{subtitle}</TooltipInfo>}
          </div>
        </div>
      </div>
      {!collapsed && children}
    </section>
  );
}
