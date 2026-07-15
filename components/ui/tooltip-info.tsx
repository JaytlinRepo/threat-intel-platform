"use client";

// Small ⓘ icon that opens a tooltip with longer-form explanation. Used in
// page headers across Intelligence + Workbench so the visible subtitle stays
// short and the deeper context lives one hover away.

import { Info } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export interface TooltipInfoProps {
  children: React.ReactNode;
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
}

export function TooltipInfo({
  children,
  side = "bottom",
  align = "start",
}: TooltipInfoProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label="More info"
          className="inline-flex items-center justify-center rounded-full p-0.5 text-foreground/55 hover:text-foreground"
        >
          <Info className="h-3.5 w-3.5" />
        </button>
      </TooltipTrigger>
      <TooltipContent side={side} align={align} className="max-w-[320px] text-[13px] leading-relaxed">
        {children}
      </TooltipContent>
    </Tooltip>
  );
}
