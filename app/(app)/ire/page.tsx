"use client";

import { APP_AREA_TITLE } from "@/components/dashboard/dashboard-typography";
import { AnalystWorkspacePanel } from "@/components/workbench/analyst-workspace-panel";
import { TooltipInfo } from "@/components/ui/tooltip-info";

export default function IrePage() {
  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-foreground/10 bg-background px-3 md:px-4">
        <h1 className={APP_AREA_TITLE}>Individual Research Environment</h1>
        <TooltipInfo>
          Individual Research Environment — personal investigation workspace for notes,
          attributes, charts, and shortcuts from anywhere in the app. Saved on this device.
        </TooltipInfo>
        <span className="ml-auto text-[12px] text-foreground/65">Local workspace</span>
      </div>
      <div className="min-h-0 flex-1">
        <AnalystWorkspacePanel />
      </div>
    </div>
  );
}
