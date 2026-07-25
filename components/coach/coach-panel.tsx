"use client";

// CoachPanel — surfaces the §6.7 LLM-as-coach output in the submit flow.
// The coach evaluates narrative quality, resolves entity references, and
// surfaces specific gaps. It never modifies the submission, never gates it,
// and never generates analytical content for the analyst.

import { useStore } from "@/lib/store";
import type { CoachAssessment } from "@/lib/coach";
import type { SubmissionDraft } from "@/lib/types";
import { useCoachAssessment } from "@/lib/use-coach-assessment";
import { CheckCircle2, CircleAlert, Info, Loader2, MessageCircle } from "lucide-react";

export function CoachPanel({ draft }: { draft: SubmissionDraft }) {
  const threatGroups = useStore((s) => s.threatGroups);
  const { assessment, loading } = useCoachAssessment(draft, threatGroups);

  return (
    <div className="rounded-xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-5">
      <header className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5">
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-300/70" />
            ) : (
              <MessageCircle className="h-3.5 w-3.5 text-foreground/70" />
            )}
            <span className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">
              Submission coach
            </span>
          </div>
          <p className="mt-1 text-[13px] text-foreground/70">
            §6.7 — the coach evaluates; the analyst decides.
          </p>
        </div>
        <ScoreDial score={assessment.score} insufficient={assessment.insufficient} loading={loading} />
      </header>

      {assessment.insufficient ? (
        <div className="mt-4 rounded-md border border-dashed border-foreground/10 p-3 text-[14px] text-foreground/70">
          Add your context-of-observation narrative above. The coach will assess once there's
          enough to read.
        </div>
      ) : (
        <>
          {loading && (
            <p className="mt-3 text-[13px] text-foreground/65">Reviewing your narrative…</p>
          )}
          <CoverageList assessment={assessment} />
          <ObservationsList assessment={assessment} />
          <ReferenceResolution assessment={assessment} />
        </>
      )}

      <CoachBoundaries />
    </div>
  );
}

function ScoreDial({
  score,
  insufficient,
  loading,
}: {
  score: number;
  insufficient: boolean;
  loading: boolean;
}) {
  if (insufficient) {
    return (
      <span className="rounded-full border border-foreground/10 px-2 py-0.5 font-mono text-[12px] text-foreground/65">
        —
      </span>
    );
  }
  const tone =
    score >= 75 ? "text-emerald-300" : score >= 50 ? "text-foreground" : "text-amber-800 dark:text-amber-300";
  return (
    <div className="text-right">
      <div className={"font-mono tabular-nums text-[20px] leading-none " + tone}>
        {loading ? "…" : score}
      </div>
      <div className="mt-0.5 text-[11px] uppercase tracking-widest text-foreground/70">
        narrative
      </div>
    </div>
  );
}

function CoverageList({ assessment }: { assessment: CoachAssessment }) {
  return (
    <div className="mt-4">
      <div className="text-[12px] uppercase tracking-widest text-foreground/70">Coverage</div>
      <ul className="mt-2 space-y-1.5">
        {assessment.coverage.map((c) => (
          <li
            key={c.question}
            className={
              "rounded-md border p-2.5 text-[14px] " +
              (c.addressed
                ? "border-emerald-400/20 bg-emerald-400/[0.04]"
                : "border-amber-400/20 bg-amber-400/[0.04]")
            }
          >
            <div className="flex items-start gap-2">
              {c.addressed ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" />
              ) : (
                <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-800 dark:text-amber-300" />
              )}
              <div className="min-w-0">
                <div
                  className={
                    c.addressed ? "text-emerald-300/90" : "text-amber-800 dark:text-amber-300/90"
                  }
                >
                  {c.question}
                </div>
                {!c.addressed && c.suggestion && (
                  <div className="mt-0.5 text-[13px] text-foreground/70">{c.suggestion}</div>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ObservationsList({ assessment }: { assessment: CoachAssessment }) {
  if (assessment.observations.length === 0) return null;
  return (
    <div className="mt-4">
      <div className="text-[12px] uppercase tracking-widest text-foreground/70">
        Observations
      </div>
      <ul className="mt-2 space-y-1.5">
        {assessment.observations.map((obs, idx) => (
          <li key={idx} className="flex items-start gap-2 text-[13px] text-foreground/75">
            <span className="text-foreground/40 shrink-0">·</span>
            <span>{obs}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ReferenceResolution({ assessment }: { assessment: CoachAssessment }) {
  const hasContent =
    assessment.resolvedReferences.length > 0 || assessment.unresolvedReferences.length > 0;
  if (!hasContent) return null;
  return (
    <div className="mt-4">
      <div className="text-[12px] uppercase tracking-widest text-foreground/70">
        Reference resolution
      </div>
      <ul className="mt-2 space-y-1.5">
        {assessment.resolvedReferences.map((r, idx) => (
          <li
            key={`r-${idx}`}
            className="flex items-center justify-between gap-2 rounded-md border border-foreground/10 bg-foreground/[0.02] p-2 text-[13px]"
          >
            <span className="text-foreground/80">
              <span className="font-mono">"{r.mention}"</span> →{" "}
              <span className="font-medium text-foreground">
                {r.resolvedTo.canonicalName}
              </span>{" "}
              <span className="text-foreground/70">
                ({r.resolvedTo.kind.replace(/_/g, " ")})
              </span>
            </span>
            <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-1.5 py-0.5 text-[11px] uppercase tracking-widest text-emerald-300">
              {r.matchKind}
            </span>
          </li>
        ))}
        {assessment.unresolvedReferences.map((u, idx) => (
          <li
            key={`u-${idx}`}
            className="flex items-center justify-between gap-2 rounded-md border border-amber-400/20 bg-amber-400/[0.04] p-2 text-[13px]"
          >
            <span className="text-foreground/80">
              <span className="font-mono">"{u}"</span>{" "}
              <span className="text-foreground/70">— couldn't resolve</span>
            </span>
            <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 text-[11px] uppercase tracking-widest text-amber-800 dark:text-amber-300">
              unbound
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CoachBoundaries() {
  return (
    <div className="mt-5 rounded-md border border-foreground/5 bg-card/40 p-3">
      <div className="flex items-center gap-1.5">
        <Info className="h-3 w-3 text-foreground/70" />
        <span className="text-[12px] uppercase tracking-widest text-foreground/70">
          What the coach does / doesn't do
        </span>
      </div>
      <ul className="mt-2 space-y-1 text-[12px] leading-snug text-foreground/70">
        <li>
          <span className="text-emerald-300">Does</span> — evaluate narrative structure, resolve
          known entities, phrase gap questions
        </li>
        <li>
          <span className="text-red-700 dark:text-red-300">Doesn't</span> — write your analysis, rewrite your input,
          or block your submission
        </li>
      </ul>
    </div>
  );
}
