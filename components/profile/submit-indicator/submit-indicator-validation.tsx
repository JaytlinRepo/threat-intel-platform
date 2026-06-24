"use client";

import { AlertCircle, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { ValidationFinding } from "@/lib/types";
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
    <div className="grid grid-cols-3 gap-0 border-b border-white/10">
      {steps.map((s, idx) => {
        const isActive = idx === activeIdx;
        const isDone = idx < activeIdx;
        return (
          <div key={s.key} className="relative pb-4 pt-2">
            <div
              className={cn(
                "text-[20px] md:text-[22px] font-medium tracking-tight",
                isActive ? "text-[#D6D8D8]" : isDone ? "text-[#D6D8D8]/80" : "text-[#D6D8D8]/65"
              )}
            >
              {idx + 1}. {s.label}
            </div>
            <div className="mt-1 text-[14px] text-[#D6D8D8]/70">{s.sublabel}</div>
            <span
              className={cn(
                "absolute -bottom-px left-0 right-0 transition-all",
                isActive ? "h-[2px] bg-[#D6D8D8]" : "h-px bg-transparent"
              )}
            />
          </div>
        );
      })}
    </div>
  );
}

export function SubmitIndicatorValidationPanel({
  findings,
  onOverride,
  draftWordCount,
  completenessStatus = "pending",
}: {
  findings: ValidationFinding[];
  onOverride: (code: string) => void;
  draftWordCount: number;
  completenessStatus?: "ok" | "warn" | "fail" | "overridden" | "pending";
}) {
  const blockers = findings.filter((f) => f.severity === "block" && !f.overridden);
  const warnings = findings.filter((f) => f.severity === "warn");
  const infos = findings.filter((f) => f.severity === "info");

  return (
    <div className="rounded-xl border border-white/10 bg-card p-6">
      <div className="flex items-center gap-2">
        {blockers.length === 0 ? (
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
        ) : (
          <AlertCircle className="h-3.5 w-3.5 text-red-600" />
        )}
        <div className="text-[13px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">Validation</div>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        <ValidationLayer
          level={1}
          title="Schema"
          status={blockers.length === 0 ? "ok" : "fail"}
        />
        <ValidationLayer
          level={2}
          title="Content"
          status={
            warnings.length === 0
              ? "ok"
              : warnings.every((w) => w.overridden)
                ? "overridden"
                : "warn"
          }
        />
        <ValidationLayer level={3} title="Completeness" status={completenessStatus} />
      </div>

      <div className="mt-5 space-y-3 text-[12.5px]">
        {findings.length === 0 && (
          <p className="text-[#D6D8D8]/70">No findings yet. Start filling in the form.</p>
        )}

        {blockers.length > 0 && (
          <div>
            <div className="mb-1.5 inline-flex items-center gap-1.5 text-[13px] font-medium text-red-700">
              <AlertCircle className="h-3 w-3" /> Blocking · {blockers.length}
            </div>
            <ul className="space-y-1.5">
              {blockers.map((f) => (
                <li
                  key={f.code}
                  className="rounded-md border border-red-200 bg-red-50 p-2.5 text-red-800"
                >
                  <div className="text-[12px] uppercase tracking-widest opacity-70">{f.code}</div>
                  <div>{f.message}</div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {warnings.length > 0 && (
          <div>
            <div className="mb-1.5 inline-flex items-center gap-1.5 text-[13px] font-medium text-amber-700">
              <AlertTriangle className="h-3 w-3" /> Warnings · {warnings.length}
            </div>
            <ul className="space-y-1.5">
              {warnings.map((f) => (
                <li
                  key={f.code}
                  className={cn(
                    "rounded-md border p-2.5",
                    f.overridden
                      ? "border-emerald-200 bg-emerald-50 opacity-70"
                      : "border-amber-200 bg-amber-50 text-amber-800"
                  )}
                >
                  <div className="text-[12px] uppercase tracking-widest opacity-70">{f.code}</div>
                  <div>{f.message}</div>
                  {f.overridable && !f.overridden && (
                    <button
                      onClick={() => onOverride(f.code)}
                      className="mt-1.5 text-[13px] font-medium underline-offset-2 hover:underline"
                    >
                      Override · logged to audit
                    </button>
                  )}
                  {f.overridden && (
                    <div className="mt-1 text-[10.5px] text-emerald-700">
                      Overridden — pattern visible to CTI Lead.
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {infos.length > 0 && (
          <div>
            <div className="mb-1.5 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#D6D8D8]/70">
              <Info className="h-3 w-3" /> Info · {infos.length}
            </div>
            <ul className="space-y-1.5">
              {infos.map((f) => (
                <li
                  key={f.code}
                  className="rounded-md border border-white/10 bg-white/[0.04] p-2.5 text-[#D6D8D8]/70"
                >
                  <div className="text-[12px] uppercase tracking-widest opacity-70">{f.code}</div>
                  <div>{f.message}</div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="mt-4 border-t border-white/10 pt-3 text-[13px] text-[#D6D8D8]/70">
        Words in context:{" "}
        <span className="font-mono tabular-nums text-[#D6D8D8]">{draftWordCount}</span>
      </div>
    </div>
  );
}

function ValidationLayer({
  level,
  title,
  status,
}: {
  level: number;
  title: string;
  status: "ok" | "warn" | "fail" | "overridden" | "pending";
}) {
  const cls = {
    ok: "border-emerald-200 bg-emerald-50 text-emerald-700",
    warn: "border-amber-200 bg-amber-50 text-amber-800",
    fail: "border-red-200 bg-red-50 text-red-800",
    overridden: "border-emerald-200 bg-card text-[#D6D8D8]/70",
    pending: "border-white/10 bg-white/[0.04] text-[#D6D8D8]/70",
  }[status];
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className={cn("rounded-md border p-2.5", cls)}>
          <div className="text-[11px] uppercase tracking-widest opacity-70">L{level}</div>
          <div className="text-[14px] font-medium">{title}</div>
          <div className="text-[12px] capitalize opacity-70">{status === "pending" ? "—" : status}</div>
        </div>
      </TooltipTrigger>
      <TooltipContent>
        {level === 1 &&
          "Schema validation at the boundary — type, format, required fields, controlled vocabulary."}
        {level === 2 &&
          "Content quality — placeholder & entropy checks, copy-paste detection, LLM-as-coach."}
        {level === 3 &&
          "Completeness gap detection — runs after vendor enrichment; asks targeted questions only."}
      </TooltipContent>
    </Tooltip>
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

export function submitIndicatorWordCount(s: string): number {
  return s.trim() === "" ? 0 : s.trim().split(/\s+/).length;
}
