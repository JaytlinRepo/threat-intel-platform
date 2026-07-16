import { describeStructuredQuery } from "@/lib/search-narrative";
import type { InterpretationResult } from "@/lib/search-query";
import { AlertTriangle, X } from "lucide-react";

export function WorkbenchInterpretationCallout({
  result,
  onAccept,
  onClear,
}: {
  result: InterpretationResult;
  onAccept: () => void;
  onClear: () => void;
}) {
  const chips = describeStructuredQuery(result.query);

  if (result.confidence === "low") {
    return (
      <div className="mt-2 rounded-md border border-amber-400/30 bg-amber-400/[0.04] p-3 text-[14px]">
        <div className="flex items-center gap-1.5 text-amber-800 dark:text-amber-300">
          <AlertTriangle className="h-3.5 w-3.5" />
          <span className="font-medium">I couldn&apos;t map that clearly</span>
        </div>
        <p className="mt-1 text-foreground/70">
          Try rephrasing in plain language, or use facets on the left to narrow the list.
        </p>
        <button
          onClick={onClear}
          className="mt-2 text-[13px] text-foreground/70 hover:text-foreground"
        >
          Clear and start over →
        </button>
      </div>
    );
  }

  return (
    <div
      className={
        "mt-2 rounded-md border bg-foreground/[0.02] p-3 text-[13px] " +
        (result.confidence === "medium" ? "border-amber-400/20" : "border-foreground/10")
      }
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-[12px] uppercase tracking-widest text-foreground/70">
            Here&apos;s what I heard
          </span>
          {result.confidence === "medium" && (
            <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 text-[11px] uppercase tracking-widest text-amber-800 dark:text-amber-300">
              Double-check
            </span>
          )}
        </div>
        <button
          onClick={onAccept}
          className="text-foreground/65 hover:text-foreground"
          aria-label="Dismiss"
        >
          <X className="h-3 w-3" />
        </button>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {chips.map((chip) => (
          <span
            key={chip}
            className="rounded-full border border-foreground/15 bg-foreground/[0.04] dark:bg-black/20 px-2.5 py-0.5 text-[12px] text-foreground/85"
          >
            {chip}
          </span>
        ))}
      </div>
      {result.ambiguities.length > 0 && (
        <div className="mt-2 rounded border border-amber-400/20 bg-amber-400/[0.04] p-2">
          <div className="text-[12px] uppercase tracking-widest text-amber-800 dark:text-amber-300">Ambiguous</div>
          <ul className="mt-1 space-y-1">
            {result.ambiguities.map((a, idx) => (
              <li key={idx} className="text-[13px] text-foreground/80">
                &ldquo;{a.token}&rdquo; could mean {a.options.join(" · ")}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
