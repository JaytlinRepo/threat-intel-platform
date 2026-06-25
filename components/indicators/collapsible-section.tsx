"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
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
        "rounded-lg border border-white/10 bg-white/[0.02] overflow-hidden",
        className
      )}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left hover:bg-white/[0.03]"
        aria-expanded={open}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
              {title}
            </span>
            {badge != null && badge !== "" && (
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[11px] tabular-nums text-[#D6D8D8]/75">
                {badge}
              </span>
            )}
          </div>
          {subtitle && !open && (
            <p className="mt-1 line-clamp-1 text-[13px] text-[#D6D8D8]/60">{subtitle}</p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {action}
          <ChevronDown
            className={cn(
              "h-4 w-4 text-[#D6D8D8]/55 transition-transform",
              open && "rotate-180"
            )}
          />
        </div>
      </button>
      {open && <div className="border-t border-white/[0.06] px-4 py-4">{children}</div>}
    </section>
  );
}
