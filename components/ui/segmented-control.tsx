"use client";

import { GlassTabs } from "@/components/design-system";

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
    <GlassTabs
      aria-label={ariaLabel}
      role="group"
      size="compact"
      className={className}
      value={value}
      onChange={onChange}
      items={options.map((option) => ({
        id: option.value,
        label: option.label,
      }))}
    />
  );
}
