"use client";

import { cn } from "@/lib/utils";
import type { IndicatorType } from "@/lib/types";
import { REF } from "@/lib/reference-iocs";

export type SubmitIndicatorPhase = "compose" | "enriching" | "gaps" | "submitted";

export function SubmitIndicatorPhaseStrip({ phase }: { phase: SubmitIndicatorPhase }) {
  const steps: Array<{ key: SubmitIndicatorPhase; label: string; sublabel: string }> = [
    { key: "compose", label: "Compose", sublabel: "Four analytical fields" },
    { key: "gaps", label: "Enrich & gaps", sublabel: "Vendor resources + follow-ups" },
    { key: "submitted", label: "Provisional", sublabel: "Awaiting promotion" },
  ];
  const activeIdx = steps.findIndex((s) => s.key === (phase === "enriching" ? "gaps" : phase));

  return (
    <div className="grid grid-cols-3 gap-0 border-b border-foreground/10">
      {steps.map((s, idx) => {
        const isActive = idx === activeIdx;
        const isDone = idx < activeIdx;
        return (
          <div key={s.key} className="relative pb-4 pt-2">
            <div
              className={cn(
                "text-[20px] md:text-[22px] font-medium tracking-tight",
                isActive ? "text-foreground" : isDone ? "text-foreground/80" : "text-foreground/65"
              )}
            >
              {idx + 1}. {s.label}
            </div>
            <div className="mt-1 text-[14px] text-foreground/70">{s.sublabel}</div>
            <span
              className={cn(
                "absolute -bottom-px left-0 right-0 transition-all",
                isActive ? "h-[2px] bg-primary" : "h-px bg-transparent"
              )}
            />
          </div>
        );
      })}
    </div>
  );
}

export function submitIndicatorPlaceholderForType(t: IndicatorType): string {
  return {
    ip: "203.0.113.42",
    domain: REF.nobeliumPhishDomain,
    url: "https://example.com/path",
    hash_sha256: "64 hex characters",
    hash_md5: "32 hex characters",
    email: "actor@example.com",
  }[t];
}
