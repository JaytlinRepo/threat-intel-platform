"use client";

import { Button } from "@/components/ui/button";
import type { IndicatorType } from "@/lib/types";
import { ArrowRight, CheckCircle2 } from "lucide-react";

export function SubmitIndicatorSuccess({
  submittedId,
  indicatorType,
  indicatorValue,
  onView,
  onSubmitAnother,
}: {
  submittedId: string;
  indicatorType: IndicatorType;
  indicatorValue: string;
  onView: () => void;
  onSubmitAnother: () => void;
}) {
  return (
    <div className="mx-auto max-w-xl">
      <div className="rounded-xl border border-emerald-400/20 bg-card p-10 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-emerald-400/30 bg-emerald-400/10">
          <CheckCircle2 className="h-6 w-6 text-emerald-300" />
        </span>
        <div className="mt-6 text-[12px] uppercase tracking-[0.18em] text-foreground/70">
          Submitted · provisional
        </div>
        <div className="mt-3 font-mono text-[15px] text-foreground/80">
          {indicatorType}
          <span className="text-foreground/65"> · </span>
          {indicatorValue}
        </div>
        <div className="mt-1 font-mono text-[13px] text-foreground/55">{submittedId}</div>
        <p className="mx-auto mt-4 max-w-sm text-[14px] leading-relaxed text-foreground/65">
          The indicator is in the inventory awaiting promotion. Enrichment claims and gap answers
          are attached as evidence.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-2">
          <Button className="bg-primary text-primary-foreground hover:bg-primary/90" onClick={onView}>
            View indicator <ArrowRight className="h-3.5 w-3.5" />
          </Button>
          <Button variant="outline" onClick={onSubmitAnother}>
            Submit another
          </Button>
        </div>
      </div>
    </div>
  );
}
