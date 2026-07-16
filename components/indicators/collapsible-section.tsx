"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { cn } from "@/lib/utils";

export function CollapsibleSection({
  title,
  subtitle,
  badge,
  action,
  defaultOpen = false,
  open: controlledOpen,
  onOpenChange,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  badge?: string | number;
  action?: React.ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: React.ReactNode;
  className?: string;
}) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const open = controlledOpen ?? internalOpen;
  const setOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    const value = typeof next === "function" ? next(open) : next;
    if (controlledOpen === undefined) setInternalOpen(value);
    onOpenChange?.(value);
  };

  return (
    <section
      className={cn(
        "rounded-lg border border-foreground/10 bg-foreground/[0.02] overflow-hidden",
        className
      )}
    >
      <div className="flex w-full items-start justify-between gap-3 px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              className="text-left text-[12px] uppercase tracking-[0.18em] text-foreground/70 hover:text-foreground"
              aria-expanded={open}
            >
              {title}
            </button>
            {badge != null && badge !== "" && (
              <span className="rounded-full border border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 px-2 py-0.5 font-mono text-[11px] tabular-nums text-foreground/75">
                {badge}
              </span>
            )}
            {subtitle ? <TooltipInfo>{subtitle}</TooltipInfo> : null}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {action}
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="rounded p-0.5 text-foreground/55 hover:text-foreground"
            aria-expanded={open}
            aria-label={open ? `Collapse ${title}` : `Expand ${title}`}
          >
            <ChevronDown
              className={cn("h-4 w-4 transition-transform", open && "rotate-180")}
            />
          </button>
        </div>
      </div>
      {open && <div className="border-t border-foreground/10 px-4 py-4">{children}</div>}
    </section>
  );
}
