"use client";

import { TooltipInfo } from "@/components/ui/tooltip-info";
import { APP_SECTION_TITLE, DASHBOARD_EYEBROW } from "./dashboard-typography";

export function DashboardSectionHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="mb-2">
      <div className="flex items-center gap-2">
        <h2 className={APP_SECTION_TITLE}>{title}</h2>
        {subtitle && <TooltipInfo>{subtitle}</TooltipInfo>}
      </div>
    </div>
  );
}

export function DashboardPanelTitle({ children }: { children: React.ReactNode }) {
  return <div className={DASHBOARD_EYEBROW}>{children}</div>;
}
