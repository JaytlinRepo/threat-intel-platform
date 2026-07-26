"use client";

import { useEffect, useState } from "react";
import { ideSaveAnalystOutcomeAction } from "@/lib/ide/lookup-actions";
import {
  LOOKUP_ANALYST_OUTCOME_LABEL,
  LOOKUP_ANALYST_OUTCOMES,
  normalizeLookupAnalystOutcome,
  type LookupAnalystOutcome,
} from "@/lib/ide/lookup-analyst-outcome";
import { SEARCH_FIELD_SHELL_CLASS } from "@/components/design-system";
import { cn } from "@/lib/utils";

/**
 * One private field: what did this lookup turn out to be?
 * Distinct from community remarks and from the internal calibration ledger.
 */
export function LookupOutcomeCapture({
  sessionId,
  initialOutcome,
}: {
  sessionId: string;
  initialOutcome: string | null;
}) {
  const [outcome, setOutcome] = useState<LookupAnalystOutcome | "">(
    normalizeLookupAnalystOutcome(initialOutcome) ?? ""
  );
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");

  useEffect(() => {
    setOutcome(normalizeLookupAnalystOutcome(initialOutcome) ?? "");
  }, [sessionId, initialOutcome]);

  async function save(next: LookupAnalystOutcome | "") {
    setOutcome(next);
    setStatus("saving");
    try {
      await ideSaveAnalystOutcomeAction(sessionId, next === "" ? null : next);
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className="space-y-2">
      <label
        htmlFor={`lookup-outcome-${sessionId}`}
        className="block text-[13px] uppercase tracking-[0.14em] text-foreground/55"
      >
        What did this turn out to be?
      </label>
      <select
        id={`lookup-outcome-${sessionId}`}
        value={outcome}
        onChange={(event) => {
          void save(event.target.value as LookupAnalystOutcome | "");
        }}
        className={cn(
          SEARCH_FIELD_SHELL_CLASS,
          "h-9 w-full max-w-sm cursor-pointer px-3 text-[13px] text-foreground outline-none"
        )}
      >
        <option value="">Not recorded</option>
        {LOOKUP_ANALYST_OUTCOMES.map((value) => (
          <option key={value} value={value}>
            {LOOKUP_ANALYST_OUTCOME_LABEL[value]}
          </option>
        ))}
      </select>
      {status === "saved" && (
        <p className="text-[12px] text-foreground/55">Saved to this lookup.</p>
      )}
      {status === "error" && (
        <p className="text-[12px] text-red-400">Couldn&apos;t save. Try again.</p>
      )}
    </div>
  );
}
