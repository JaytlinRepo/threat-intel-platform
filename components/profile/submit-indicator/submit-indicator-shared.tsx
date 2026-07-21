"use client";

import type { IndicatorType, Sensitivity, SubmissionDraft } from "@/lib/types";
import { cn } from "@/lib/utils";
import { TooltipInfo } from "@/components/ui/tooltip-info";

export type SubmitPhase = "compose" | "enriching" | "gaps" | "submitted";
export type SubmitMode = "single" | "bulk";

export const SUBMIT_DEFAULT_DRAFT: SubmissionDraft = {
  indicatorType: "ip",
  value: "",
  sourceOfObservation: "siem_alert",
  contextOfObservation: "",
  activityTags: [],
  corroboratingEvidence: "",
  sensitivity: "TLP:AMBER",
};

export const SUBMIT_INDICATOR_TYPES: IndicatorType[] = [
  "ip",
  "domain",
  "url",
  "hash_sha256",
  "hash_md5",
  "email",
];

export const TLP_OPTIONS: Array<{ value: Sensitivity; label: string; hint: string }> = [
  { value: "TLP:CLEAR", label: "TLP:CLEAR", hint: "Public — no restriction" },
  { value: "TLP:GREEN", label: "TLP:GREEN", hint: "Community-wide share" },
  { value: "TLP:AMBER", label: "TLP:AMBER", hint: "Need-to-know within org" },
  { value: "TLP:AMBER+STRICT", label: "TLP:AMBER+STRICT", hint: "Named recipients only" },
  { value: "TLP:RED", label: "TLP:RED", hint: "Named individuals — not for automation" },
];

export function isSubmitIndicatorType(value: string): value is IndicatorType {
  return SUBMIT_INDICATOR_TYPES.includes(value as IndicatorType);
}

export function SubmitIndicatorPageHeader({
  mode,
  onModeChange,
  prefillHint,
}: {
  mode: SubmitMode;
  onModeChange: (mode: SubmitMode) => void;
  prefillHint?: { type: IndicatorType; value: string };
}) {
  return (
    <div className="space-y-5">
      <div>
        <div className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">
          Intelligence submission
        </div>
        <div className="mt-2 flex items-center gap-2">
          <h2 className="text-[24px] font-medium tracking-[-0.02em] text-foreground">
            Submit indicator
          </h2>
          <TooltipInfo>
            Structured IOC intake with schema validation, narrative coaching, and vendor enrichment
            before provisional promotion.
          </TooltipInfo>
        </div>
        {prefillHint && (
          <p className="mt-3 rounded-md border border-sky-400/20 bg-sky-400/[0.06] px-3 py-2 text-[13px] text-sky-200/90">
            Pre-filled from link — review{" "}
            <span className="font-mono text-sky-100">
              {prefillHint.type}:{prefillHint.value}
            </span>{" "}
            before submitting.
          </p>
        )}
      </div>

      <SubmitModeTabs mode={mode} onModeChange={onModeChange} />
    </div>
  );
}

export function SubmitModeTabs({
  mode,
  onModeChange,
}: {
  mode: SubmitMode;
  onModeChange: (mode: SubmitMode) => void;
}) {
  return (
    <div className="flex gap-2">
      {(["single", "bulk"] as SubmitMode[]).map((m) => (
        <button
          key={m}
          type="button"
          onClick={() => onModeChange(m)}
          className={cn(
            "rounded-full border px-4 py-1.5 text-[13px] font-medium transition-colors",
            mode === m
              ? "border-foreground/40 bg-foreground/[0.06] dark:bg-black/40 text-foreground"
              : "border-foreground/10 text-foreground/65 hover:border-foreground/25 hover:text-foreground"
          )}
        >
          {m === "single" ? "Single indicator" : "Bulk / upload"}
        </button>
      ))}
    </div>
  );
}
