"use client";

import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import type { GapQuestion } from "@/lib/types";
import { ArrowRight } from "lucide-react";
import { BRAND_PANEL_CLASS } from "@/components/design-system/brand-surface";
import { cn } from "@/lib/utils";

export function SubmitIndicatorGapsPanel({
  gaps,
  onGapsChange,
  onBack,
  onSubmit,
}: {
  gaps: GapQuestion[];
  onGapsChange: (gaps: GapQuestion[]) => void;
  onBack: () => void;
  onSubmit: () => void;
}) {
  const openCount = gaps.filter((g) => !g.markedUnknown && !(g.answer ?? "").trim()).length;

  return (
    <div className={cn(BRAND_PANEL_CLASS, "p-6 md:p-8")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-[13px] uppercase tracking-[0.18em] text-foreground/70">
            Completeness gaps
          </div>
          <p className="mt-1 text-[14px] text-foreground/65">
            {gaps.length === 0
              ? "Vendor enrichment covered expected evidence — no follow-ups needed."
              : openCount === 0
                ? "All gaps answered or marked unknown."
                : `${openCount} of ${gaps.length} gap${gaps.length === 1 ? "" : "s"} still open.`}
          </p>
        </div>
        {gaps.length > 0 && (
          <span className="rounded-full border border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 px-2.5 py-0.5 font-mono text-[12px] tabular-nums text-foreground/70">
            {gaps.length - openCount}/{gaps.length}
          </span>
        )}
      </div>

      {gaps.length > 0 && (
        <ul className="mt-5 space-y-4">
          {gaps.map((g, idx) => (
            <li
              key={g.id}
              className={cn(
                "rounded-md border p-4 transition-colors",
                g.markedUnknown || (g.answer ?? "").trim()
                  ? "border-foreground/10 bg-foreground/[0.02]"
                  : "border-amber-400/20 bg-amber-400/[0.04]"
              )}
            >
              <div className="text-[14px] font-medium text-foreground">{g.question}</div>
              {g.options ? (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {g.options.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() =>
                        onGapsChange(
                          gaps.map((x, i) =>
                            i === idx ? { ...x, answer: opt, markedUnknown: false } : x
                          )
                        )
                      }
                      className={cn(
                        "rounded-md border px-3 py-1.5 text-[12.5px] transition-colors",
                        g.answer === opt
                          ? "border-foreground bg-primary text-primary-foreground"
                          : "border-foreground/10 bg-card text-foreground/80 hover:border-foreground/15"
                      )}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              ) : (
                <Textarea
                  rows={2}
                  className="mt-3 text-[14px]"
                  placeholder="Type your answer…"
                  value={g.answer ?? ""}
                  onChange={(e) =>
                    onGapsChange(
                      gaps.map((x, i) =>
                        i === idx ? { ...x, answer: e.target.value, markedUnknown: false } : x
                      )
                    )
                  }
                />
              )}
              <button
                type="button"
                className={cn(
                  "mt-3 text-[13px] underline-offset-2 hover:underline",
                  g.markedUnknown ? "font-medium text-amber-800 dark:text-amber-300" : "text-foreground/70"
                )}
                onClick={() =>
                  onGapsChange(
                    gaps.map((x, i) =>
                      i === idx
                        ? {
                            ...x,
                            markedUnknown: !x.markedUnknown,
                            answer: x.markedUnknown ? x.answer : "",
                          }
                        : x
                    )
                  )
                }
              >
                {g.markedUnknown ? "Marked as known unknown — click to clear" : "I don't know"}
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-6 flex items-center justify-between border-t border-foreground/10 pt-5">
        <button
          type="button"
          onClick={onBack}
          className="text-[14px] text-foreground/70 hover:text-foreground"
        >
          ← Back to compose
        </button>
        <Button
          onClick={onSubmit}
          disabled={openCount > 0}
          className="bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
        >
          Submit as provisional <ArrowRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}
