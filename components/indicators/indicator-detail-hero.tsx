"use client";

import Link from "next/link";
import { ArrowUpRight, CheckCircle2, ShieldOff } from "lucide-react";
import { ScoreChip } from "@/components/design-system";
import { MassScannerBadge } from "@/components/badges/mass-scanner-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CopyValueButton } from "@/components/ui/copy-value-button";
import { verdictChipPropsForIndicator } from "@/lib/indicator-verdict";
import type { Indicator, User, Verdict, Evidence } from "@/lib/types";
import type { IndicatorTrait } from "@/lib/indicator-traits";
import { EditableIndicatorTags, IndicatorTagsList } from "@/components/indicators/indicator-curation-fields";
import { IndicatorReportButton } from "@/components/indicators/indicator-report-button";
import { IndicatorTraitsStrip } from "@/components/indicators/indicator-traits-strip";
import { AddToAnalystButton } from "@/components/analyst/add-to-analyst-button";
import { relativeTime } from "@/lib/utils";

export function IndicatorDetailHero({
  indicator,
  verdict,
  traits,
  submitter,
  internalObsTotal,
  canPromote,
  canDeprecate,
  isOverlay,
  onPromote,
  onDeprecate,
  tagsReadOnly,
  onTagsSave,
  evidence = [],
  onGenerateReport,
}: {
  indicator: Indicator;
  verdict: Verdict;
  evidence?: Evidence[];
  traits?: IndicatorTrait[];
  submitter?: User;
  internalObsTotal: number;
  canPromote: boolean;
  canDeprecate: boolean;
  isOverlay: boolean;
  onPromote: () => void;
  onDeprecate: () => void;
  tagsReadOnly?: boolean;
  onTagsSave?: (tags: string[]) => void;
  onGenerateReport?: (sensitivity: import("@/lib/types").Sensitivity) => void;
}) {
  const hasTraits = (traits?.length ?? 0) > 0;
  const showTags =
    indicator.tags.length > 0 || (!tagsReadOnly && onTagsSave != null);
  return (
    <header className="rounded-xl border border-foreground/10 bg-foreground/[0.02] p-4 md:p-5">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] uppercase tracking-[0.18em] text-foreground/60">
              {indicator.type}
            </span>
            <Badge
              variant={indicator.state === "published" ? "secondary" : "outline"}
              className="text-[11px] uppercase tracking-widest"
            >
              {indicator.state}
            </Badge>
            {indicator.isMassScanner && <MassScannerBadge />}
            {indicator.internalObservation && (
              <Badge
                variant="outline"
                className="border-foreground bg-primary text-primary-foreground text-[11px] uppercase tracking-widest"
              >
                Internal
                {internalObsTotal > 0 && (
                  <span className="ml-1 font-mono normal-case">· {internalObsTotal}</span>
                )}
              </Badge>
            )}
          </div>

          <div className="flex items-start gap-2">
            <h2 className="min-w-0 break-all font-mono text-[18px] font-semibold leading-tight text-foreground md:text-[20px]">
              {indicator.value}
            </h2>
            <CopyValueButton value={indicator.value} label="Copy indicator" className="mt-0.5" />
          </div>

          {(hasTraits || showTags) && (
            <div className="mt-3 space-y-3 border-t border-foreground/10 pt-3">
              {hasTraits && <IndicatorTraitsStrip traits={traits!} bare />}
              {showTags && (
                <div>
                  <div className="mb-1.5 text-[11px] uppercase tracking-widest text-foreground/65">
                    Tags
                  </div>
                  {onTagsSave ? (
                    <EditableIndicatorTags
                      indicatorId={indicator.id}
                      tags={indicator.tags}
                      readOnly={tagsReadOnly}
                      onSave={onTagsSave}
                    />
                  ) : (
                    <IndicatorTagsList tags={indicator.tags} />
                  )}
                </div>
              )}
            </div>
          )}

          <p className="text-[13px] text-foreground/60">
            {relativeTime(indicator.createdAt)}
            <span className="mx-1.5">·</span>
            <span className="capitalize">{indicator.activityClass.replace(/_/g, " ")}</span>
            {submitter && (
              <>
                <span className="mx-1.5">·</span>
                {submitter.fullName ?? submitter.id}
              </>
            )}
          </p>
        </div>

        <div className="shrink-0 md:pt-1">
          <ScoreChip {...verdictChipPropsForIndicator(indicator, verdict, evidence)} variant="compact" />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-start gap-2 border-t border-foreground/10 pt-3">
        <AddToAnalystButton
          entityKind="indicator"
          entityId={indicator.id}
          label={indicator.value}
        />
        {onGenerateReport && (
          <IndicatorReportButton
            defaultSensitivity={indicator.sensitivity}
            onGenerate={onGenerateReport}
          />
        )}
        {indicator.state === "provisional" && canPromote && (
          <Button
            size="sm"
            className="bg-primary hover:bg-primary/90 text-primary-foreground"
            onClick={onPromote}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Promote
          </Button>
        )}
        {indicator.state !== "deprecated" && canDeprecate && (
          <Button variant="outline" size="sm" onClick={onDeprecate}>
            <ShieldOff className="h-3.5 w-3.5" />
            Deprecate
          </Button>
        )}
        {!isOverlay && (
          <Link
            href={`/workbench/indicators/${indicator.id}`}
            className="ml-auto inline-flex items-center gap-1 text-[13px] font-medium text-foreground/70 hover:text-foreground hover:underline underline-offset-2"
          >
            Full view <ArrowUpRight className="h-3 w-3" />
          </Link>
        )}
      </div>
    </header>
  );
}
