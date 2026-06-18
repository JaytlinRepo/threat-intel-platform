"use client";

import { useMemo } from "react";
import { usePathname } from "next/navigation";
import { interpret, looksStructured } from "@/lib/search-query";
import {
  describeStructuredQuery,
  interpretationHeadline,
} from "@/lib/search-narrative";
import { workbenchTabPath } from "@/lib/workbench-tabs";
import { useWorkbenchQuery } from "@/components/workbench/workbench-query-context";
import { Sparkles } from "lucide-react";

export function WorkbenchSearchUnderstanding() {
  const pathname = usePathname();
  const { draft } = useWorkbenchQuery();
  const trimmed = draft.trim();

  const understanding = useMemo(() => {
    if (!trimmed || workbenchTabPath(pathname) !== "/workbench/indicators") return null;
    if (looksStructured(trimmed)) return null;
    const result = interpret(trimmed);
    const chips = describeStructuredQuery(result.query);
    if (chips.length === 0) return null;
    return {
      headline: interpretationHeadline(trimmed, result),
      chips,
      confidence: result.confidence,
      ambiguities: result.ambiguities,
    };
  }, [trimmed, pathname]);

  if (!understanding) return null;

  return (
    <div className="border-t border-white/[0.06] px-3 pb-2 pt-2.5">
      <div className="flex items-start gap-2">
        <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-300/80" />
        <div className="min-w-0 space-y-2">
          {understanding.headline && (
            <p className="text-[13px] leading-relaxed text-[#D6D8D8]/85">
              {understanding.headline}
            </p>
          )}
          <div className="flex flex-wrap gap-1.5">
            {understanding.chips.map((chip) => (
              <span
                key={chip}
                className="rounded-full border border-sky-400/25 bg-sky-400/[0.06] px-2.5 py-0.5 text-[12px] text-sky-100/90"
              >
                {chip}
              </span>
            ))}
          </div>
          {understanding.ambiguities.length > 0 && (
            <p className="text-[12px] text-amber-200/85">
              “{understanding.ambiguities[0].token}” could mean{" "}
              {understanding.ambiguities[0].options.join(" or ")} — refine if needed.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
