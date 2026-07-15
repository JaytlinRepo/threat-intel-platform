"use client";

import { TooltipInfo } from "@/components/ui/tooltip-info";
import { DASHBOARD_EYEBROW } from "./dashboard-typography";

export function DashboardSectionHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="mb-3">
      <div className="flex items-center gap-2">
        <h2 className="text-[17px] font-medium tracking-tight text-foreground">{title}</h2>
        {subtitle && <TooltipInfo>{subtitle}</TooltipInfo>}
      </div>
    </div>
  );
}

export function DashboardPanelTitle({ children }: { children: React.ReactNode }) {
  return <div className={DASHBOARD_EYEBROW}>{children}</div>;
}
