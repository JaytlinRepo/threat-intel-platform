"use client";

import { X } from "lucide-react";
import {
  APP_SUBNAV,
  APP_SUBNAV_TAB,
  APP_SUBNAV_TAB_ACTIVE,
  APP_SUBNAV_TAB_IDLE,
} from "@/components/dashboard/dashboard-typography";
import type { AnalystNode, AnalystWorkspace } from "@/lib/analyst-workspace";
import { findAnalystNode } from "@/lib/analyst-workspace";
import { cn } from "@/lib/utils";

export function AnalystEditorTabs({
  workspace,
  onSelect,
  onClose,
  onCloseOthers,
}: {
  workspace: AnalystWorkspace;
  onSelect: (id: string) => void;
  onClose: (id: string) => void;
  onCloseOthers: (id: string) => void;
}) {
  const tabs = (workspace.openTabIds ?? [])
    .map((id) => findAnalystNode(workspace, id))
    .filter((node): node is AnalystNode => Boolean(node));

  if (tabs.length === 0) return null;

  return (
    <div
      className={cn(
        APP_SUBNAV,
        "min-h-[2.25rem] shrink-0 flex-nowrap items-stretch gap-0.5 overflow-x-auto border-b border-foreground/10 px-1.5 py-1"
      )}
      role="tablist"
      aria-label="Open IRE items"
    >
      {tabs.map((node) => {
        const active = workspace.selectedId === node.id;
        return (
          <div
            key={node.id}
            role="tab"
            aria-selected={active}
            className={cn(
              APP_SUBNAV_TAB,
              "group max-w-[11rem] gap-1 px-2.5",
              active ? APP_SUBNAV_TAB_ACTIVE : APP_SUBNAV_TAB_IDLE
            )}
          >
            <button
              type="button"
              className="min-w-0 flex-1 truncate text-left"
              onClick={() => onSelect(node.id)}
              onDoubleClick={() => onCloseOthers(node.id)}
              title={node.name}
            >
              {node.name}
            </button>
            <button
              type="button"
              className={cn(
                "rounded-md p-0.5 text-foreground/65 hover:bg-foreground/[0.08] hover:text-foreground",
                active ? "opacity-100" : "opacity-0 group-hover:opacity-100"
              )}
              aria-label={`Close ${node.name}`}
              onClick={(e) => {
                e.stopPropagation();
                onClose(node.id);
              }}
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
