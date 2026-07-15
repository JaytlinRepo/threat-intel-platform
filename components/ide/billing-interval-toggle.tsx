"use client";

import { BILLING_INTERVAL_LABEL, type BillingInterval } from "@/lib/stripe/pricing";
import { cn } from "@/lib/utils";

export function BillingIntervalToggle({
  value,
  onChange,
  className,
}: {
  value: BillingInterval;
  onChange: (interval: BillingInterval) => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "inline-flex rounded-lg border border-foreground/10 bg-foreground/[0.03] p-0.5",
        className
      )}
      role="group"
      aria-label="Billing interval"
    >
      {(["monthly", "annual"] as const).map((interval) => (
        <button
          key={interval}
          type="button"
          onClick={() => onChange(interval)}
          className={cn(
            "rounded-md px-3 py-1.5 text-[13px] transition-colors",
            value === interval
              ? "bg-primary text-primary-foreground font-medium"
              : "text-foreground/70 hover:text-foreground"
          )}
        >
          {BILLING_INTERVAL_LABEL[interval]}
        </button>
      ))}
    </div>
  );
}
