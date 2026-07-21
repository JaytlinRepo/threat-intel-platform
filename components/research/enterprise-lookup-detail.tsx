"use client";

import { useMemo } from "react";
import { CopyValueButton } from "@/components/ui/copy-value-button";
import { SourceResourcesView } from "@/components/enrichment/source-resources-view";
import { SourceAgreementBar } from "@/components/verdict/source-agreement-bar";
import { ScoreChip } from "@/components/design-system";
import { IndicatorTraitsStrip } from "@/components/indicators/indicator-traits-strip";
import { IndicatorTagsList } from "@/components/indicators/indicator-curation-fields";
import { EnterpriseLookupRelatedIndicators } from "@/components/research/enterprise-lookup-related";
import { EnterpriseLookupRefresh } from "@/components/research/enterprise-lookup-refresh";
import type { LookupSessionWithVerdict } from "@/lib/ide/lookup-repository";
import { buildLookupSourceAgreement } from "@/lib/ide/verdict";

export function EnterpriseLookupDetail({
  session,
}: {
  session: LookupSessionWithVerdict;
}) {
  const sourceAgreement = useMemo(
    () => buildLookupSourceAgreement(session),
    [session]
  );

  if (!session.enrichment) {
    return (
      <p className="text-[14px] text-foreground/60">
        This lookup has no enrichment data to display.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <header>
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] uppercase tracking-[0.18em] text-foreground/60">
                {session.indicatorType}
              </span>
              {session.inferredActivityClass && (
                <span className="text-[11px] uppercase tracking-widest text-foreground/55">
                  <span className="mr-1.5 text-foreground/30">·</span>
                  {session.inferredActivityClass.replace(/_/g, " ")}
                </span>
              )}
              <span className="rounded-full border border-foreground/10 px-2 py-0.5 text-[10px] uppercase tracking-widest text-foreground/55">
                Personal research
              </span>
            </div>
            <div className="flex items-start gap-2">
              <h2 className="min-w-0 break-all font-mono text-[18px] font-semibold leading-tight text-foreground md:text-[20px]">
                {session.normalizedValue}
              </h2>
              <CopyValueButton
                value={session.normalizedValue}
                label="Copy indicator"
                className="mt-0.5"
              />
            </div>
            {(session.traits.length > 0 || session.tags.length > 0) && (
              <div className="mt-2 space-y-2 border-t border-white/[0.06] pt-2">
                {session.traits.length > 0 && (
                  <IndicatorTraitsStrip traits={session.traits} bare />
                )}
                {session.tags.length > 0 && (
                  <div>
                    <div className="mb-1 text-[10px] uppercase tracking-widest text-foreground/50">
                      Tags
                    </div>
                    <IndicatorTagsList tags={session.tags} />
                  </div>
                )}
              </div>
            )}
          </div>
          {session.verdictChip && (
            <div className="shrink-0 md:pt-0.5">
              <ScoreChip
                score={session.verdictChip.score}
                uncertaintyLow={session.verdictChip.uncertaintyLow}
                uncertaintyHigh={session.verdictChip.uncertaintyHigh}
                completeness={session.verdictChip.completeness}
                confidence={session.verdictChip.confidence}
                severity={session.verdictChip.severity}
                variant="full"
                label="Threat Score"
                className="border-0 bg-transparent p-0"
              />
            </div>
          )}
        </div>
      </header>

      {sourceAgreement && (
        <SourceAgreementBar agreement={sourceAgreement} />
      )}

      <EnterpriseLookupRefresh
        sessionId={session.id}
        lastManualEnrichmentAt={session.lastManualEnrichmentAt}
      />

      <section className="space-y-3">
        <h3 className="text-[13px] uppercase tracking-[0.14em] text-foreground/55">
          Source resources
        </h3>
        <SourceResourcesView enrichment={session.enrichment} />
      </section>

      <EnterpriseLookupRelatedIndicators enrichment={session.enrichment} />
    </div>
  );
}
