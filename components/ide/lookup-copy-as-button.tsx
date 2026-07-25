"use client";

import { CopyAsButton } from "@/components/ui/copy-as-button";
import {
  buildLookupExport,
  formatLookupExport,
  LOOKUP_EXPORT_LABELS,
  type LookupExportFormat,
} from "@/lib/ide/lookup-export";
import type { LookupSessionWithVerdict } from "@/lib/ide/lookup-repository";

const FORMATS: LookupExportFormat[] = ["markdown", "csv", "stix"];

/** "Copy as ▾" — export the verdict + evidence as Markdown, CSV, or STIX 2.1. */
export function LookupCopyAsButton({
  session,
  className,
}: {
  session: LookupSessionWithVerdict;
  className?: string;
}) {
  return (
    <CopyAsButton
      formats={FORMATS}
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
