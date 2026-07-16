"use client";

import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";
import type { SubmissionDraft, ValidationFinding } from "@/lib/types";
import { cn } from "@/lib/utils";

export function fieldHasBlocker(
  findings: ValidationFinding[],
  field: keyof SubmissionDraft
): boolean {
  return findings.some((f) => f.severity === "block" && !f.overridden && f.field === field);
}

export function FieldLabel({
  children,
  invalid,
  className,
}: {
  children: ReactNode;
  invalid?: boolean;
  className?: string;
}) {
  return (
    <Label
      className={cn(
        "text-[14px] font-medium",
        invalid ? "text-red-700 dark:text-red-300/90" : "text-foreground/80",
        className
      )}
    >
      {children}
      {invalid && <span className="ml-0.5 text-red-400">*</span>}
    </Label>
  );
}

export const invalidControlClass =
  "border-red-400/50 ring-1 ring-red-400/25 focus-visible:ring-red-400/40";

export function ComposeSelectField({
  label,
  className,
  invalid,
  children,
}: {
  label: string;
  className?: string;
  invalid?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <FieldLabel invalid={invalid} className="min-h-10 leading-snug">
        {label}
      </FieldLabel>
      {children}
    </div>
  );
}

export const selectTriggerClass =
  "h-11 w-full min-w-0 text-[13px] [&>span]:truncate [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0";
