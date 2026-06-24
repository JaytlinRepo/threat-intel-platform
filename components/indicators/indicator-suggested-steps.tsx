"use client";

import {
  suggestedStepKindLabel,
  type IndicatorSuggestedStep,
  type SuggestedStepKind,
} from "@/lib/indicator-suggested-actions";
import type { IndicatorBriefSource } from "@/lib/indicator-brief-types";
import {
  Ban,
  GitBranch,
  ListChecks,
  Loader2,
  Search,
  ShieldCheck,
  Swords,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

const KIND_ICON: Record<SuggestedStepKind, LucideIcon> = {
  enforce: Ban,
  govern: ShieldCheck,
  investigate: Search,
  validate: Swords,
  correlate: GitBranch,
};

const KIND_ACCENT: Record<SuggestedStepKind, string> = {
  enforce: "border-rose-400/25 bg-rose-400/[0.06] text-rose-100/90",
  govern: "border-amber-400/25 bg-amber-400/[0.06] text-amber-100/90",
  investigate: "border-sky-400/25 bg-sky-400/[0.06] text-sky-100/90",
  validate: "border-violet-400/25 bg-violet-400/[0.06] text-violet-100/90",
  correlate: "border-emerald-400/25 bg-emerald-400/[0.06] text-emerald-100/90",
};

function SuggestedStepRow({ step }: { step: IndicatorSuggestedStep }) {
  const Icon = KIND_ICON[step.kind];
  const accent = KIND_ACCENT[step.kind];

  return (
    <li className="flex gap-3 rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2.5">
      <div
        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border ${accent}`}
      >
        <Icon className="h-3.5 w-3.5" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] uppercase tracking-widest text-[#D6D8D8]/45">
            {suggestedStepKindLabel(step.kind)}
          </span>
        </div>
        <p className="mt-0.5 text-[13px] font-medium text-[#D6D8D8]">{step.title}</p>
        {step.detail && (
          <p className="mt-1 text-[12px] leading-relaxed text-[#D6D8D8]/65">{step.detail}</p>
        )}
      </div>
    </li>
  );
}

export function IndicatorSuggestedSteps({
  steps,
  stepsSource,
  loading,
}: {
  steps: IndicatorSuggestedStep[];
  stepsSource: IndicatorBriefSource;
  loading?: boolean;
}) {
  if (steps.length === 0) return null;

  return (
    <section className="rounded-xl border border-white/12 bg-white/[0.02] overflow-hidden">
      <div className="border-b border-white/10 px-4 py-3 md:px-5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ListChecks className="h-4 w-4 text-[#D6D8D8]/70" />
          <span className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
            Suggested next steps
          </span>
        </div>
        <span className="text-[10px] uppercase tracking-widest text-[#D6D8D8]/45">
          {stepsSource === "azure" ? "AI refined" : "Platform rules"}
          {loading && (
            <Loader2 className="ml-1.5 inline h-3 w-3 animate-spin align-[-2px]" />
          )}
        </span>
      </div>
      <ol className="space-y-2 p-4 md:p-5">
        {steps.map((step) => (
          <SuggestedStepRow key={step.id} step={step} />
        ))}
      </ol>
    </section>
  );
}
