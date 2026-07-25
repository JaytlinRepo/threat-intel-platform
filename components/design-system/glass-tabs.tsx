"use client";

/**
 * GlassTabs — liquid-glass exclusive toggle track.
 * Use only via SegmentedControl (window/scope/mode toggles).
 * Do not use for navigation or section tabs — those use soft-tabs / session tabs.
 */

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import {
  LIQUID_GLASS_ITEM_CLASS,
  LIQUID_GLASS_ITEM_COMPACT_CLASS,
  LIQUID_GLASS_PILL_LABEL,
  LiquidGlassTrack,
  liquidGlassItemLabelClass,
  useLiquidGlassPill,
} from "./liquid-glass-track";

export type GlassTabItem<T extends string = string> = {
  id: T;
  label: ReactNode;
  /** When set, renders a Link instead of a button. */
  href?: string;
};

export function GlassTabs<T extends string>({
  items,
  value,
  onChange,
  "aria-label": ariaLabel,
  className,
  size = "default",
  role = "tablist",
}: {
  items: ReadonlyArray<GlassTabItem<T>>;
  value: T;
  onChange?: (id: T) => void;
  "aria-label": string;
  className?: string;
  size?: "default" | "compact";
  role?: "tablist" | "group" | "navigation";
}) {
  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.id === value)
  );
  const [pendingIndex, setPendingIndex] = useState<number | null>(null);
  const visualIndex = pendingIndex ?? activeIndex;
  const pill = useLiquidGlassPill(visualIndex);
  const itemClass =
    size === "compact" ? LIQUID_GLASS_ITEM_COMPACT_CLASS : LIQUID_GLASS_ITEM_CLASS;

  useEffect(() => {
    setPendingIndex(null);
  }, [value]);

  const select = (index: number, id: T) => {
    setPendingIndex(index);
    pill.setReady(true);
    pill.syncToIndex(index);
    onChange?.(id);
  };

  return (
    <LiquidGlassTrack
      trackRef={pill.trackRef}
      indicator={pill.indicator}
      ready={pill.ready}
      prefersReducedMotion={pill.prefersReducedMotion}
      aria-label={ariaLabel}
      role={role === "navigation" ? undefined : role}
      as={role === "navigation" ? "nav" : "div"}
      className={className}
    >
      {items.map((item, index) => {
        const active = index === visualIndex;
        const sharedClass = cn(itemClass, liquidGlassItemLabelClass(active));
        const label = (
          <span
            className={cn(!active && "text-foreground/80")}
            style={active ? { color: LIQUID_GLASS_PILL_LABEL } : undefined}
          >
            {item.label}
          </span>
        );

        if (item.href) {
          return (
            <Link
              key={item.id}
              href={item.href}
              ref={(node) => pill.setItemRef(index, node)}
              onClick={() => select(index, item.id)}
              className={sharedClass}
              style={active ? { color: LIQUID_GLASS_PILL_LABEL } : undefined}
              aria-current={active ? "page" : undefined}
            >
              {label}
            </Link>
          );
        }

        return (
          <button
            key={item.id}
            type="button"
            ref={(node) => pill.setItemRef(index, node)}
            role={role === "tablist" ? "tab" : undefined}
            aria-selected={role === "tablist" ? active : undefined}
            aria-pressed={role === "group" ? active : undefined}
            onClick={() => select(index, item.id)}
            className={sharedClass}
            style={active ? { color: LIQUID_GLASS_PILL_LABEL } : undefined}
          >
            {label}
          </button>
        );
      })}
    </LiquidGlassTrack>
  );
}
