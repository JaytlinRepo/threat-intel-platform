"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ideThreatActorAssessmentAction } from "@/lib/ide/actions";
import type { CveAssessment } from "@/lib/ide/cve-assessment";
import { ThinkingNarration } from "@/components/ui/thinking-narration";
import { useThinkingBeats } from "@/components/ui/use-thinking-beats";

type Status = "loading" | "done" | "empty" | "error";

export function ThreatActorAssessmentSection({
  query,
  beats = [],
}: {
  query: string;
  beats?: string[];
}) {
  const [status, setStatus] = useState<Status>("loading");
  const [data, setData] = useState<CveAssessment | null>(null);
  const startedRef = useRef<string | null>(null);
  const thinkingLines = useThinkingBeats(
    beats.length > 0
      ? beats
      : ["Gathering the actor's tooling and attribution, reasoning through them…"],
    status === "loading"
  );

  const run = useCallback(async () => {
    setStatus("loading");
    try {
      const assessment = await ideThreatActorAssessmentAction({ query });
      if (assessment) {
        setData(assessment);
        setStatus("done");
      } else {
        setStatus("empty");
      }
    } catch {
      setStatus("error");
    }
  }, [query]);

  useEffect(() => {
    if (startedRef.current === query) return;
    startedRef.current = query;
    void run();
  }, [query, run]);

  return (
    <div className="rounded-lg border border-foreground/10 bg-foreground/[0.02] p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[13px] uppercase tracking-[0.14em] text-foreground/55">Assessment</p>
        {status === "error" || status === "empty" ? (
          <button
            type="button"
            onClick={run}
            className="rounded-md border border-foreground/15 bg-foreground/[0.04] px-2.5 py-1 text-[12px] font-medium text-foreground/80 transition-colors hover:bg-foreground/[0.08]"
          >
            Retry
          </button>
        ) : null}
      </div>

      {status === "loading" ? (
        <div className="mt-3">
          <ThinkingNarration lines={thinkingLines} active />
        </div>
      ) : null}

      {status === "empty" ? (
        <p className="mt-2 text-[13px] text-foreground/55">
          An assessment couldn&apos;t be generated right now (model or search unavailable).
        </p>
      ) : null}

      {status === "error" ? (
        <p className="mt-2 text-[13px] text-red-700 dark:text-red-300/80">
          Something went wrong generating the assessment.
        </p>
      ) : null}

      {status === "done" && data ? (
        <div className="mt-3 space-y-3">
          {data.summary ? (
            <p className="text-[14px] leading-relaxed text-foreground/85">{data.summary}</p>
          ) : null}

          {data.keyPoints.length > 0 ? (
            <ul className="space-y-1.5">
              {data.keyPoints.map((point) => (
                <li key={point} className="flex gap-2 text-[13px] text-foreground/75">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-foreground/40" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          ) : null}

          {data.citations.length > 0 ? (
            <div>
              <p className="text-[11px] uppercase tracking-[0.12em] text-foreground/45">Sources</p>
              <ul className="mt-1.5 space-y-1">
                {data.citations.map((c) => (
                  <li key={c.url} className="truncate text-[12px]">
                    <a
                      href={c.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-foreground/60 underline decoration-foreground/25 underline-offset-2 hover:text-foreground/85"
                    >
                      {c.title || c.url}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
