"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import { Button } from "@/components/ui/button";

/**
 * Dual-control attestation — analyst produces; reviewer signs off.
 * Required for regulated buyers on material judgments.
 */
export function IndicatorReviewerSignOff({ indicatorId }: { indicatorId: string }) {
  const indicator = useStore((s) => s.indicators.find((row) => row.id === indicatorId));
  const users = useStore((s) => s.users);
  const currentUserId = useStore((s) => s.currentUserId);
  const attestReviewerSignOff = useStore((s) => s.attestReviewerSignOff);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!indicator) return null;

  const submitter = users.find((u) => u.id === indicator.submittedBy);
  const reviewer = indicator.reviewerSignOff
    ? users.find((u) => u.id === indicator.reviewerSignOff!.reviewerId)
    : null;
  const isSubmitter = currentUserId === indicator.submittedBy;
  const alreadySigned = Boolean(indicator.reviewerSignOff);

  function attest() {
    setError(null);
    try {
      attestReviewerSignOff(indicatorId, note.trim() || undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not record sign-off");
    }
  }

  return (
    <section className="rounded-xl border border-foreground/[0.08] p-4 space-y-3">
      <h3 className="text-[13px] uppercase tracking-[0.14em] text-foreground/55">
        Reviewer sign-off
      </h3>
      <p className="text-[13px] leading-relaxed text-foreground/70">
        Analyst produces the judgment; a second person attests. Both are recorded on the
        dossier and in the audit log.
      </p>
      <dl className="grid gap-1 text-[13px] text-foreground/80 sm:grid-cols-2">
        <div>
          <dt className="text-foreground/55">Analyst</dt>
          <dd>{submitter?.fullName ?? indicator.submittedBy}</dd>
        </div>
        <div>
          <dt className="text-foreground/55">Reviewer</dt>
          <dd>
            {alreadySigned
              ? `${reviewer?.fullName ?? indicator.reviewerSignOff!.reviewerId} · ${new Date(
                  indicator.reviewerSignOff!.attestedAt
                ).toLocaleString()}`
              : "Pending"}
          </dd>
        </div>
      </dl>
      {!alreadySigned && (
        <div className="space-y-2">
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            placeholder="Optional attestation note"
            className="w-full rounded-lg border border-foreground/10 bg-transparent px-3 py-2 text-[13px] text-foreground outline-none"
            disabled={isSubmitter}
          />
          {isSubmitter ? (
            <p className="text-[12px] text-amber-700 dark:text-amber-300">
              Dual control: the analyst who produced this cannot also attest.
            </p>
          ) : (
            <Button type="button" size="sm" onClick={attest}>
              Attest as reviewer
            </Button>
          )}
          {error && <p className="text-[12px] text-red-400">{error}</p>}
        </div>
      )}
      {alreadySigned && indicator.reviewerSignOff?.note && (
        <p className="text-[13px] text-foreground/75">{indicator.reviewerSignOff.note}</p>
      )}
    </section>
  );
}
