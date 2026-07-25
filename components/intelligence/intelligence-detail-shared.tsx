import { EntityLink } from "@/components/shell/entity-overlay";
import { ScoreChip, SURFACE_CARD_CLASS } from "@/components/design-system";
import { computeIndicatorVerdict } from "@/lib/indicator-verdict";
import { verdictChipProps } from "@/lib/scoring";
import type { Evidence, Indicator, Source } from "@/lib/types";
import { Eye } from "lucide-react";
import { cn } from "@/lib/utils";

export function IntelligenceSectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">{children}</div>
  );
}

export function IntelligenceDetailStat({
  label,
  value,
  accent,
  icon: Icon,
}: {
  label: string;
  value: string;
  accent?: boolean;
  icon?: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className={cn(SURFACE_CARD_CLASS, "p-4")}>
      <div className="flex items-center justify-between">
        <span className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">{label}</span>
        {Icon && <Icon className="h-3.5 w-3.5 text-foreground/70" />}
      </div>
      <div
        className={
          "mt-2 font-mono text-[20px] leading-none tabular-nums " +
          (accent && value !== "0" ? "text-foreground" : "text-foreground")
        }
      >
        {value}
      </div>
    </div>
  );
}

export function ScoredIndicatorEntityLink({
  indicator,
  evidence,
  sources,
  evidenceAlreadyScoped = false,
}: {
  indicator: Indicator;
  evidence: Evidence[];
  sources: Record<string, Source>;
  /** When true, `evidence` is already filtered to this indicator. */
  evidenceAlreadyScoped?: boolean;
}) {
  const indicatorEvidence = evidenceAlreadyScoped
    ? evidence
    : evidence.filter(
        (e) => e.subjectKind === "indicator" && e.subjectId === indicator.id
      );
  const verdict = computeIndicatorVerdict(indicator, indicatorEvidence, sources);

  return (
    <EntityLink
      kind="indicator"
      id={indicator.id}
      className="flex items-center justify-between gap-3 rounded-md border border-foreground/10 bg-card px-3 py-2 hover:bg-foreground/[0.04]"
    >
      <div className="min-w-0 flex-1">
        <div className="font-mono text-[14px] text-foreground truncate break-all">{indicator.value}</div>
        <div className="mt-0.5 flex items-center gap-2 text-[12px] text-foreground/70">
          <span className="capitalize">{indicator.activityClass.replace(/_/g, " ")}</span>
          {indicator.internalObservation && (
            <>
              <span className="text-foreground/55">·</span>
              <span className="inline-flex items-center gap-1 text-foreground/80">
                <Eye className="h-2.5 w-2.5" />
                internal
              </span>
            </>
          )}
        </div>
      </div>
      <ScoreChip {...verdictChipProps(verdict)} variant="compact" />
    </EntityLink>
  );
}
