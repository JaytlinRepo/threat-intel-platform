"use client";

import { useState } from "react";
import { FileText, Loader2 } from "lucide-react";
import { draftCaseReportAction } from "@/lib/workbench-ai-actions";
import type { Case } from "@/lib/types";
import type { Indicator } from "@/lib/types";

export function CaseReportDraft({
  c,
  caseIndicators,
}: {
  c: Case;
  caseIndicators: Indicator[];
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generate() {
    setLoading(true);
    setError(null);
    try {
      const { draft: text, configured } = await draftCaseReportAction({
        caseTitle: c.title,
        caseStatus: c.status,
        severity: c.severity,
        templateKind: c.templateKind,
        indicatorSummaries: caseIndicators.map(
          (i) => `${i.type} ${i.value} — ${i.description?.slice(0, 120) ?? "no description"}`
        ),
        notes: (c.notes ?? []).slice(-5).map((n) => n.body),
      });
      if (!configured) {
        setError("Azure OpenAI is not configured.");
        return;
      }
      if (!text) {
        setError("Could not generate a draft. Try again.");
        return;
      }
      setDraft(text);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rounded-xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5">
            <FileText className="h-3.5 w-3.5 text-foreground/70" />
            <span className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">
              Report draft
            </span>
          </div>
          <p className="mt-1 text-[13px] text-foreground/65">
            AI-assisted case summary for review — not for external distribution without edit.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void generate()}
          disabled={loading}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-sky-400/30 bg-sky-400/[0.08] px-3 py-1.5 text-[13px] text-sky-100 hover:border-sky-400/50 disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <FileText className="h-3.5 w-3.5" />
          )}
          {draft ? "Regenerate" : "Draft report"}
        </button>
      </div>

      {error && <p className="mt-3 text-[13px] text-amber-900 dark:text-amber-200/85">{error}</p>}

      {draft && (
        <pre className="mt-3 max-h-80 overflow-y-auto whitespace-pre-wrap rounded-lg border border-foreground/10 bg-foreground/[0.03] p-3 font-sans text-[13px] leading-relaxed text-foreground/90">
          {draft}
        </pre>
      )}
    </div>
  );
}
