"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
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
      <button
        type="button"
        onClick={() => setCollapsed((v) => !v)}
        className="group grid w-full grid-cols-[1rem_1fr] items-start gap-3 text-left"
        aria-expanded={!collapsed}
      >
        <ChevronDown
          className={cn(
            "mt-1 h-4 w-4 shrink-0 text-[#D6D8D8]/78 transition-transform",
            collapsed && "-rotate-90"
          )}
        />
        <div className="min-w-0 space-y-1">
          {eyebrow && <div className={DASHBOARD_EYEBROW}>{eyebrow}</div>}
          <h2 className="text-[17px] font-medium tracking-tight text-[#D6D8D8] group-hover:text-white">
            {title}
          </h2>
          {subtitle && (
            <p
              className={cn(
                "text-[13px] text-[#D6D8D8]/70",
                collapsed && "line-clamp-1"
              )}
            >
              {subtitle}
            </p>
          )}
        </div>
      </button>
      {!collapsed && children}
    </section>
  );
}
