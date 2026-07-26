"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ideListCommunityRemarksAction,
  idePostCommunityRemarkAction,
} from "@/lib/ide/actions";
import {
  LOOKUP_REMARK_BODY_MIN_LENGTH,
  LOOKUP_REMARK_KIND_LABEL,
  LOOKUP_REMARK_KINDS,
  type LookupCommunityRemarkRecord,
  type LookupRemarkKind,
} from "@/lib/ide/community-remarks";
import { BRAND_PANEL_CLASS, SURFACE_WELL_CLASS } from "@/components/design-system";
import type { LookupSessionWithVerdict } from "@/lib/ide/lookup-repository";
import { cn, relativeTime } from "@/lib/utils";

const REMARK_KIND_STYLES: Record<LookupRemarkKind, string> = {
  malicious_activity:
    "border-red-500/35 bg-red-500/10 text-red-800 dark:border-red-400/30 dark:text-red-700 dark:text-red-200/90",
  benign:
    "border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/30 dark:text-emerald-200/90",
  context: "border-foreground/15 bg-foreground/[0.04] dark:bg-black/20 text-foreground/75",
  false_positive:
    "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:border-amber-400/30 dark:text-amber-900 dark:text-amber-200/90",
  other: "border-foreground/15 bg-foreground/[0.04] dark:bg-black/20 text-foreground/75",
};

function RemarkKindPill({ kind }: { kind: LookupRemarkKind }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium uppercase tracking-[0.08em]",
        REMARK_KIND_STYLES[kind]
      )}
    >
      {LOOKUP_REMARK_KIND_LABEL[kind]}
    </span>
  );
}

export function LookupCommunityRemarks({ session }: { session: LookupSessionWithVerdict }) {
  const [remarks, setRemarks] = useState<LookupCommunityRemarkRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remarkKind, setRemarkKind] = useState<LookupRemarkKind>("context");
  const [body, setBody] = useState("");
  const [observedAt, setObservedAt] = useState("");

  const loadRemarks = useCallback(async () => {
    setLoading(true);
    try {
      const result = await ideListCommunityRemarksAction({
        indicatorType: session.indicatorType,
        normalizedValue: session.normalizedValue,
      });
      setRemarks(result.remarks);
      setUnavailable(result.unavailable);
    } catch {
      setRemarks([]);
      setUnavailable(true);
    } finally {
      setLoading(false);
    }
  }, [session.indicatorType, session.normalizedValue]);

  useEffect(() => {
    void loadRemarks();
  }, [loadRemarks]);

  async function submitRemark() {
    setPosting(true);
    setError(null);
    try {
      const result = await idePostCommunityRemarkAction({
        sessionId: session.id,
        remarkKind,
        body,
        observedAt: observedAt || null,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const created = result.remark;
      setRemarks((prev) => {
        const withoutDup = prev.filter((row) => row.id !== created.id);
        return [created, ...withoutDup];
      });
      setUnavailable(false);
      setBody("");
      setObservedAt("");
    } catch {
      setError("Couldn't save your remark. Please try again.");
    } finally {
      setPosting(false);
    }
  }

  const bodyLength = body.trim().length;
  const canSubmit = bodyLength >= LOOKUP_REMARK_BODY_MIN_LENGTH && !posting;

  return (
    <section className="space-y-4">
      <div>
        <h3 className="text-[13px] uppercase tracking-[0.14em] text-foreground/55">Community</h3>
        <p className="mt-1 text-[13px] text-foreground/60">
          Shared remarks from other Lookup users on this indicator. Do not include personal data,
          credentials, or internal hostnames.
        </p>
      </div>

      <div className={cn(BRAND_PANEL_CLASS, "p-4 space-y-3")}>
        <div className="flex flex-wrap gap-2">
          {LOOKUP_REMARK_KINDS.map((kind) => (
            <button
              key={kind}
              type="button"
              onClick={() => setRemarkKind(kind)}
              className={cn(
                "rounded-full border px-2.5 py-1 text-[12px] transition-colors",
                remarkKind === kind
                  ? REMARK_KIND_STYLES[kind]
                  : "border-foreground/10 text-foreground/55 hover:border-foreground/20 hover:text-foreground/80"
              )}
            >
              {LOOKUP_REMARK_KIND_LABEL[kind]}
            </button>
          ))}
        </div>
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={4}
          placeholder="What did you observe? Include activity type, ports, campaign context, or why you believe it is benign. At least 40 characters."
          className={cn(SURFACE_WELL_CLASS, "w-full px-3 py-2 text-[14px] placeholder:text-foreground/40")}
        />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <label className="block text-[12px] text-foreground/55">
            Observed (optional)
            <input
              type="date"
              value={observedAt}
              onChange={(e) => setObservedAt(e.target.value)}
              className="mt-1 block rounded-md border border-foreground/10 bg-transparent px-2 py-1.5 text-[13px] text-foreground outline-none transition-colors focus:border-foreground/25"
            />
          </label>
          <div className="flex items-center gap-3">
            <span
              className={cn(
                "text-[12px] tabular-nums",
                bodyLength >= LOOKUP_REMARK_BODY_MIN_LENGTH
                  ? "text-foreground/70"
                  : "text-foreground/65"
              )}
            >
              {bodyLength}/{LOOKUP_REMARK_BODY_MIN_LENGTH} characters
            </span>
            <button
              type="button"
              disabled={!canSubmit}
              onClick={() => void submitRemark()}
              className="rounded-md bg-primary px-3 py-1.5 text-[13px] font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
            >
              {posting ? "Submitting…" : "Submit"}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <p className="msg-error-box text-[13px]">
          {error}
        </p>
      )}

      {loading ? (
        <div className="space-y-2 rounded-xl border border-foreground/10 p-4" aria-hidden>
          <div className="h-3 w-40 animate-pulse rounded bg-foreground/[0.06] dark:bg-black/40" />
          <div className="h-4 w-full animate-pulse rounded bg-foreground/[0.05] dark:bg-black/30" />
          <div className="h-4 w-11/12 animate-pulse rounded bg-foreground/[0.05] dark:bg-black/30" />
        </div>
      ) : unavailable ? (
        <p className="text-[13px] text-foreground/55">
          Community remarks are temporarily unavailable. Your submission will still be saved.
        </p>
      ) : remarks.length === 0 ? (
        <p className="text-[13px] text-foreground/55">
          No community remarks yet. Be the first to share what you know about this indicator.
        </p>
      ) : (
        <ul className="divide-y divide-foreground/[0.06] rounded-xl border border-foreground/10">
          {remarks.map((remark) => (
            <li key={remark.id} className="space-y-2 px-4 py-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[13px] font-medium text-foreground/90">{remark.authorName}</span>
                <RemarkKindPill kind={remark.remarkKind} />
                <span className="text-[12px] text-foreground/45">
                  {relativeTime(remark.createdAt)}
                  {remark.observedAt && (
                    <>
                      <span className="mx-1.5">·</span>
                      observed {relativeTime(remark.observedAt)}
                    </>
                  )}
                </span>
              </div>
              <p className="text-[14px] leading-relaxed text-foreground/80">{remark.body}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
