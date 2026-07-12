"use client";

import { PanelRight } from "lucide-react";
import { useAgent } from "@/components/agent/agent-provider";
import { IdePanelToggleButton } from "@/components/ide/ide-panel-toggle-button";

/** Same control as Lookup (`IdePanelToggleButton` + panel-right icon). */
export function AgentToggleButton({ className }: { className?: string }) {
  const { open, toggleOpen } = useAgent();

  return (
    <IdePanelToggleButton
      panelOpen={open}
      edge="right"
      label={open ? "Close investigation agent" : "Open investigation agent"}
      icon={PanelRight}
      onClick={toggleOpen}
      className={className}
    />
  );
}
