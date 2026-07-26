"use client";

import { CopyAsButton } from "@/components/ui/copy-as-button";
import { useSession } from "next-auth/react";
import {
  buildLookupExport,
  formatLookupExport,
  LOOKUP_EXPORT_LABELS,
  type LookupExportFormat,
} from "@/lib/ide/lookup-export";
import { normalizeIdePlan, planExportFormats } from "@/lib/ide/plans";
import type { LookupSessionWithVerdict } from "@/lib/ide/lookup-repository";

/** "Copy as ▾" — export the verdict + evidence; formats gated by plan. */
export function LookupCopyAsButton({
  session,
  className,
}: {
  session: LookupSessionWithVerdict;
  className?: string;
}) {
  const { data } = useSession();
  const plan = normalizeIdePlan(
    (data?.user as { idePlan?: string } | undefined)?.idePlan
  );
  const formats = [...planExportFormats(plan)] as LookupExportFormat[];

  return (
    <CopyAsButton
      formats={formats}
      labels={LOOKUP_EXPORT_LABELS}
      className={className}
      getContent={(format) =>
        formatLookupExport(
          buildLookupExport({
            value: session.normalizedValue,
            indicatorType: session.indicatorType,
            verdictChip: session.verdictChip,
            evidence: session.verdictEvidence,
            sources: session.verdictSources,
            notes: session.notes,
          }),
          format
        )
      }
    />
  );
}
