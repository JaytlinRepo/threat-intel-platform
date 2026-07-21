"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils";

export function LiveDashboardDeltaBadge({ value, suffix }: { value: number; suffix: string }) {
  if (value === 0) {
    return (
      <span className="text-foreground/70">
        unchanged <span className="text-foreground/78">{suffix}</span>
      </span>
    );
  }
  const up = value > 0;
  const Icon = up ? ArrowUp : ArrowDown;
  const color = up ? "text-amber-800 dark:text-amber-300" : "text-emerald-300";
  return (
    <span className={cn("inline-flex items-center gap-1", color)}>
      <Icon className="h-3 w-3" />
      <span className="font-mono tabular-nums">{Math.abs(value)}</span>
      <span className="text-foreground/70"> {suffix}</span>
    </span>
  );
}
