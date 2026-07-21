"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useStore } from "@/lib/store";
import { useCurrentUser } from "@/components/profile/use-current-user";
import { ProfilePermissionDenied } from "@/components/profile/profile-detail-shared";
import { buildIndicatorFromSubmission } from "@/lib/submission/build-indicator-from-draft";
import {
  SubmitIndicatorPhaseStrip,
} from "@/components/profile/submit-indicator/submit-indicator-validation";
import { SubmitIndicatorComposeForm } from "@/components/profile/submit-indicator/submit-indicator-compose-form";
import { SubmitIndicatorGapsPanel } from "@/components/profile/submit-indicator/submit-indicator-gaps-panel";
import { SubmitIndicatorSuccess } from "@/components/profile/submit-indicator/submit-indicator-success";
import {
  isSubmitIndicatorType,
  SUBMIT_DEFAULT_DRAFT,
  SubmitIndicatorPageHeader,
  type SubmitMode,
  type SubmitPhase,
} from "@/components/profile/submit-indicator/submit-indicator-shared";
import { canSubmit } from "@/lib/rbac";
import { validateSchema, validateContent, canProceed } from "@/lib/validation";
import { detectGapsAfterEnrichment } from "@/lib/enrichment/gaps";
import { enrichIndicatorAction } from "@/lib/enrichment/actions";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import { EnrichmentPanel } from "@/components/submit/enrichment-panel";
import { BulkSubmitPanel } from "@/components/submit/bulk-submit-panel";
import { SubmitIndicatorDraftSummary } from "@/components/profile/submit-indicator/submit-indicator-draft-summary";
import type { GapQuestion, SubmissionDraft } from "@/lib/types";

export default function SubmitPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const user = useCurrentUser();
  const addIndicator = useStore((s) => s.addIndicator);

  const [draft, setDraft] = useState<SubmissionDraft>(SUBMIT_DEFAULT_DRAFT);
  const [phase, setPhase] = useState<SubmitPhase>("compose");
  const [mode, setMode] = useState<SubmitMode>("single");
  const [gaps, setGaps] = useState<GapQuestion[]>([]);
  const [enrichment, setEnrichment] = useState<EnrichmentResult | null>(null);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [enrichError, setEnrichError] = useState<string | null>(null);

  const prefillType = searchParams.get("type");
  const prefillValue = searchParams.get("value")?.trim();
  const modeParam = searchParams.get("mode");
  const prefillHint =
    prefillValue && prefillType && isSubmitIndicatorType(prefillType)
      ? { type: prefillType, value: prefillValue }
      : undefined;

  useEffect(() => {
    if (modeParam === "bulk" || modeParam === "upload") {
      setMode("bulk");
    }
  }, [modeParam]);

  useEffect(() => {
    if (!prefillValue || !prefillType || !isSubmitIndicatorType(prefillType)) return;
    setDraft((current) => ({
      ...current,
      indicatorType: prefillType,
      value: prefillValue,
    }));
  }, [prefillType, prefillValue]);

  const allowed = user ? canSubmit(user) : false;

  const liveFindings = useMemo(
    () => [
      ...validateSchema(draft),
      ...(draft.contextOfObservation.length > 0 ? validateContent(draft) : []),
    ],
    [draft]
  );

  const findings = liveFindings;

  const blockers = findings.filter((f) => f.severity === "block" && !f.overridden);
  const canValidate = canProceed(findings);

  const onTryValidate = useCallback(async () => {
    if (!user || !canValidate) return;
    setEnrichError(null);
    setPhase("enriching");
    setEnrichment(null);
    try {
      const result = await enrichIndicatorAction({
        role: user.role,
        actorId: user.id,
        indicatorType: draft.indicatorType,
        indicatorValue: draft.value.trim(),
      });
      setEnrichment(result);
      setGaps(detectGapsAfterEnrichment(draft, result));
      setPhase("gaps");
    } catch {
      setEnrichError(
        "Vendor enrichment failed. Check connector health or retry — you can still edit and try again."
      );
      setPhase("compose");
    }
  }, [user, canValidate, draft]);

  useEffect(() => {
    if (phase !== "compose" || !canValidate) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey)) return;
      e.preventDefault();
      void onTryValidate();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [phase, canValidate, onTryValidate]);

  function onSubmitFinal() {
    if (!user) return;
    const { indicator, evidence } = buildIndicatorFromSubmission({
      draft,
      user,
      gaps,
      enrichment,
    });
    const submittedId = addIndicator(indicator, evidence);
    setSubmittedId(submittedId);
    setPhase("submitted");
  }

  function resetFlow() {
    setDraft(SUBMIT_DEFAULT_DRAFT);
    setGaps([]);
    setEnrichment(null);
    setEnrichError(null);
    setPhase("compose");
    setSubmittedId(null);
  }

  if (!user) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-[14px] text-foreground/70">
        Loading account…
      </div>
    );
  }

  if (!allowed) {
    return (
      <ProfilePermissionDenied message="You don't have permission to submit indicators. Contact your admin if you need this access." />
    );
  }

  if (phase === "submitted" && submittedId) {
    return (
      <SubmitIndicatorSuccess
        submittedId={submittedId}
        indicatorType={draft.indicatorType}
        indicatorValue={draft.value.trim()}
        onView={() => router.push(`/workbench/indicators/${submittedId}`)}
        onSubmitAnother={resetFlow}
      />
    );
  }

  return (
    <div className="space-y-8">
      <SubmitIndicatorPageHeader
        mode={mode}
        onModeChange={setMode}
        prefillHint={prefillHint}
      />

      {mode === "bulk" ? (
        <BulkSubmitPanel user={user} />
      ) : (
        <>
          <SubmitIndicatorPhaseStrip phase={phase} />

          <section className="mx-auto max-w-3xl space-y-6">
            <div className="space-y-5">
              {phase === "compose" && (
                <SubmitIndicatorComposeForm
                  draft={draft}
                  onDraftChange={setDraft}
                  onValidate={() => void onTryValidate()}
                  validating={false}
                  canValidate={canValidate}
                  blockerCount={blockers.length}
                  enrichError={enrichError}
                  findings={findings}
                />
              )}

              {phase === "enriching" && (
                <>
                  <SubmitIndicatorDraftSummary draft={draft} />
                  <EnrichmentPanel draft={draft} enrichment={null} loading />
                </>
              )}

              {phase === "gaps" && (
                <>
                  <EnrichmentPanel draft={draft} enrichment={enrichment} />
                  <SubmitIndicatorGapsPanel
                    gaps={gaps}
                    onGapsChange={setGaps}
                    onBack={() => setPhase("compose")}
                    onSubmit={onSubmitFinal}
                  />
                </>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
