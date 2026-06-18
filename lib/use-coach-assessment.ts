"use client";

import { useEffect, useMemo, useState } from "react";
import { assessNarrative, type CoachAssessment } from "@/lib/coach";
import {
  assessNarrativeAction,
  type AssessNarrativeResponse,
  type CoachAssessmentSource,
} from "@/lib/coach/actions";
import type { SubmissionDraft, ThreatGroup } from "@/lib/types";

const DEBOUNCE_MS = 600;

type RemoteAssessment = AssessNarrativeResponse | null;

/** Instant deterministic coach feedback + debounced Azure refinement when configured. */
export function useCoachAssessment(
  draft: SubmissionDraft,
  threatGroups: ThreatGroup[]
): {
  assessment: CoachAssessment;
  source: CoachAssessmentSource;
  loading: boolean;
} {
  const narrative = (draft.contextOfObservation || "").trim();

  const immediate = useMemo(
    () => assessNarrative(draft, threatGroups),
    [draft, threatGroups]
  );

  const [remote, setRemote] = useState<RemoteAssessment>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (narrative.length < 20) {
      setRemote(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(() => {
      void assessNarrativeAction(draft, threatGroups)
        .then((response) => {
          if (!cancelled) setRemote(response);
        })
        .catch(() => {
          if (!cancelled) setRemote(null);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [draft, threatGroups, narrative]);

  if (narrative.length < 20) {
    return { assessment: immediate, source: "deterministic", loading: false };
  }

  return {
    assessment: remote?.assessment ?? immediate,
    source: remote?.source ?? "deterministic",
    loading: loading && !remote,
  };
}
