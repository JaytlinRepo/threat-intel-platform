"use client";

import { useEffect, useState } from "react";
import { History } from "lucide-react";
import type { LookupSessionWithVerdict } from "@/lib/ide/lookup-repository";
import {
  describeLookupDelta,
  diffSnapshots,
  readLookupSnapshot,
  snapshotFromVerdict,
  writeLookupSnapshot,
  type LookupDelta,
} from "@/lib/ide/lookup-delta";

function relativeDay(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "last time";
  const days = Math.floor((Date.now() - then) / 86_400_000);
  if (days <= 0) return "earlier today";
  if (days === 1) return "yesterday";
  return `${days} days ago`;
}

/**
 * "Since you last viewed this…" strip. Compares the current verdict against a
 * per-device snapshot captured on the previous view, then records the new
 * snapshot. Silent on first view or when nothing material changed.
 *
 * Snapshot write runs in an effect (not useMemo) so StrictMode remounts don't
 * erase the baseline before the strip can render.
 */
export function LookupChangeStrip({ session }: { session: LookupSessionWithVerdict }) {
  const [delta, setDelta] = useState<LookupDelta | null>(null);

  useEffect(() => {
    if (!session.verdictChip) {
      setDelta(null);
      return;
    }
    const value = session.normalizedValue;
    const next = snapshotFromVerdict({
      score: session.verdictChip.score,
      severity: session.verdictChip.severity,
      sources: session.verdictSources.map((s) => s.name),
      claimCount: session.verdictEvidence.length,
    });
    const prev = readLookupSnapshot(value);
    writeLookupSnapshot(value, next);
    setDelta(prev ? diffSnapshots(prev, next) : null);
  }, [
    session.normalizedValue,
    session.verdictChip,
    session.verdictChip?.score,
    session.verdictChip?.severity,
    session.verdictSources,
    session.verdictEvidence.length,
  ]);

  if (!delta) return null;
  const phrases = describeLookupDelta(delta);
  if (phrases.length === 0) return null;

  const worsened = delta.scoreDelta > 0;

  return (
    <div
      className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-foreground/[0.08] bg-foreground/[0.03] px-3 py-2 text-[12px]"
      role="status"
    >
      <span className="inline-flex items-center gap-1.5 text-foreground/65">
        <History className="h-3.5 w-3.5" />
        Since {relativeDay(delta.prevAt)} — what changed:
      </span>
      {phrases.map((phrase, index) => (
        <span
          key={index}
          className={
            index === 0 && (delta.severityChange || worsened)
              ? "font-medium text-amber-500 dark:text-amber-400"
              : "text-foreground/80"
          }
        >
          {phrase}
          {index < phrases.length - 1 && <span className="ml-2 text-foreground/55">·</span>}
        </span>
      ))}
    </div>
  );
}
