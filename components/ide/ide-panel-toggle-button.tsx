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
          ? "border-white/10 bg-transparent text-[#D6D8D8]/70 hover:border-white/15 hover:text-[#D6D8D8]"
          : cn(
              "border-white/15 bg-white/[0.05] text-[#D6D8D8]/85",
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
