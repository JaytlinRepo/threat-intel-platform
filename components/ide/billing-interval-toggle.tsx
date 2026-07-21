"use client";

import { BILLING_INTERVAL_LABEL, type BillingInterval } from "@/lib/stripe/pricing";
import { cn } from "@/lib/utils";
import {
  APP_SEGMENT_GROUP,
  APP_SEGMENT_ITEM,
  APP_SEGMENT_ITEM_ACTIVE,
  APP_SEGMENT_ITEM_IDLE,
} from "@/components/dashboard/dashboard-typography";

export function BillingIntervalToggle({
  value,
  onChange,
  className,
  annualBadge,
}: {
  value: BillingInterval;
  onChange: (interval: BillingInterval) => void;
  className?: string;
  /** Optional label on the Annual option (e.g. "Save 58%"). */
  annualBadge?: string;
}) {
  return (
    <div
      className={cn(APP_SEGMENT_GROUP, className)}
      role="group"
      aria-label="Billing interval"
    >
      {(["monthly", "annual"] as const).map((interval) => {
        const active = value === interval;
        return (
          <button
            key={interval}
            type="button"
            onClick={() => onChange(interval)}
            aria-pressed={active}
            className={cn(
              APP_SEGMENT_ITEM,
              "inline-flex items-center gap-1.5",
              active ? APP_SEGMENT_ITEM_ACTIVE : APP_SEGMENT_ITEM_IDLE
            )}
          >
            {BILLING_INTERVAL_LABEL[interval]}
            {interval === "annual" && annualBadge ? (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide",
                  active
                    ? "bg-foreground/10 text-foreground"
                    : "bg-foreground/10 text-foreground/65"
                )}
              >
                {annualBadge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
