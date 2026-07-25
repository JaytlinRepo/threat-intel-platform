"use client";

import { SourceResourcesView } from "@/components/enrichment/source-resources-view";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import { unfilledTechnicalClaims } from "@/lib/enrichment/gaps";
import type { SubmissionDraft } from "@/lib/types";

export function EnrichmentPanel({
  draft,
  enrichment,
  loading,
}: {
  draft: SubmissionDraft;
  enrichment: EnrichmentResult | null;
  loading?: boolean;
}) {
  const unfilled = enrichment ? unfilledTechnicalClaims(draft, enrichment) : [];

  if (!loading && !enrichment) return null;

  return (
    <div className="rounded-xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-5 space-y-4">
      <div>
        <div className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">
          Source resources
        </div>
      </div>

      <SourceResourcesView
        enrichment={enrichment}
        loading={loading}
        unfilledClaims={unfilled}
        footer={
          enrichment
            ? `Enrichment took ${enrichment.durationMs}ms · ${enrichment.claims.length} claim${
                enrichment.claims.length === 1 ? "" : "s"
              } attached on submit`
            : undefined
        }
      />
    </div>
  );
}
