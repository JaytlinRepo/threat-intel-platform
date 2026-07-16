"use client";

import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";

export function IdePanelToggleButton({
  panelOpen,
  edge,
  label,
  icon: Icon,
  onClick,
  className,
}: {
  panelOpen: boolean;
  edge: "left" | "right";
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={panelOpen}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border transition-colors",
        panelOpen
          ? "border-foreground/10 bg-transparent text-foreground/70 hover:border-foreground/15 hover:text-foreground"
          : cn(
              "border-foreground/15 bg-foreground/[0.05] dark:bg-black/30 text-foreground/85",
              edge === "left" && "shadow-[inset_2px_0_0_0_rgba(167,139,250,0.5)]",
              edge === "right" && "shadow-[inset_-2px_0_0_0_rgba(167,139,250,0.5)]"
            ),
        className
      )}
    >
      <Icon className="h-4 w-4" />
    </button>
  );
}
