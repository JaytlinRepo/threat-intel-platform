"use client";

import { cn } from "@/lib/utils";
import {
  APP_SEGMENT_GROUP,
  APP_SEGMENT_ITEM,
  APP_SEGMENT_ITEM_ACTIVE,
  APP_SEGMENT_ITEM_IDLE,
} from "@/components/dashboard/dashboard-typography";

export type SegmentOption<T extends string> = {
  value: T;
  label: string;
};

/** Compact exclusive toggle group — window, scope, create-mode, etc. */
export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  "aria-label": ariaLabel,
  className,
}: {
  value: T;
  options: ReadonlyArray<SegmentOption<T>>;
  onChange: (value: T) => void;
  "aria-label": string;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(APP_SEGMENT_GROUP, className)}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            aria-pressed={active}
            className={cn(
              APP_SEGMENT_ITEM,
              active ? APP_SEGMENT_ITEM_ACTIVE : APP_SEGMENT_ITEM_IDLE
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
