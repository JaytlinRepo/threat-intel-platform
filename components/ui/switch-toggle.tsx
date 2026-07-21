"use client";

import { cn } from "@/lib/utils";

/** Shared on/off switch used on preference and feature surfaces. */
export function SwitchToggle({
  checked,
  onCheckedChange,
  label,
  className,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** Accessible name when there is no visible label association. */
  label: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "relative h-6 w-11 shrink-0 rounded-full border transition-colors",
        checked
          ? "border-foreground/40 bg-primary"
          : "border-foreground/15 bg-foreground/[0.04] dark:bg-black/20",
        className
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 h-5 w-5 rounded-full bg-background shadow-sm transition-transform",
          checked ? "left-[22px]" : "left-0.5"
        )}
      />
    </button>
  );
}
