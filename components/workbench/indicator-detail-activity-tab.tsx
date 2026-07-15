import Link from "next/link";
import { Building2 } from "lucide-react";
import { ActivityRow } from "@/components/activity/activity-row";
import { CollapsibleSection } from "@/components/indicators/collapsible-section";
import { SourceObservationBreakdown } from "@/components/indicators/source-observation-breakdown";
import { Sparkline } from "@/components/design-system";
import { Badge } from "@/components/ui/badge";
import { relativeTime } from "@/lib/utils";
import {
  ENVIRONMENT_SEEN_TOOLTIP,
  environmentSeenScopeLabel,
} from "@/lib/environment-seen-display";
import type { IndicatorEnvironmentSeen } from "@/lib/indicator-observations";
import type { PartnerObservationRollup } from "@/lib/consortium-hub";
import type { observationForUserWorkspace } from "@/lib/consortium-hub";
import type { SourceObservationRow } from "@/lib/indicator-observations";
import type { Disposition, PlatformEvent, User } from "@/lib/types";
import { RecordDispositionForm } from "@/components/indicators/record-disposition-form";
import { EmptyTab } from "@/components/workbench/indicator-detail-shared";

export function IndicatorDetailActivityTab({
  hasActivity,
  totalObservations,
  observationTimeline,
  sourceObservationRollup,
  showPartnerSection,
  hubView,
  hubRollup,
  localObs,
  environmentSeen,
  environmentScopeHubView,
  dispositions,
  indicatorEvents,
  users,
  indicatorId,
  canRecordDisposition,
  verdictScore,
  onRecordDisposition,
}: {
  hasActivity: boolean;
  totalObservations: number;
  observationTimeline: number[];
  sourceObservationRollup: SourceObservationRow[];
  showPartnerSection: boolean;
  hubView: boolean;
  hubRollup: PartnerObservationRollup | null;
  localObs: ReturnType<typeof observationForUserWorkspace>;
  environmentSeen: IndicatorEnvironmentSeen;
  environmentScopeHubView: boolean;
  dispositions: Disposition[];
  indicatorEvents: PlatformEvent[];
  users: User[];
  indicatorId: string;
  canRecordDisposition?: boolean;
  verdictScore?: number;
  onRecordDisposition?: (input: {
    controlKind: import("@/lib/types").ControlKind;
    outcome: import("@/lib/types").DispositionOutcome;
    bypassCause?: import("@/lib/types").BypassCause;
    notes?: string;
  }) => void;
}) {
  if (!hasActivity && !canRecordDisposition) {
    return (
      <div className="space-y-3 pt-1">
        <EmptyTab message="No observations, dispositions, or events recorded for this indicator." />
      </div>
    );
  }

  return (
    <div className="space-y-3 pt-1">
      {canRecordDisposition && onRecordDisposition && (
        <RecordDispositionForm onSubmit={onRecordDisposition} />
      )}

      {(totalObservations > 0 || sourceObservationRollup.length > 0) && (
        <CollapsibleSection
          title="Observations"
          subtitle={
            totalObservations > 0
              ? `${totalObservations} events in trailing 60 days`
              : "Per-source telemetry counts"
          }
          defaultOpen
        >
          <div className="space-y-4">
            {environmentSeen.inEnvironment && (
              <div
                className="space-y-1 rounded-md border border-foreground/10 bg-foreground/[0.02] px-3 py-2.5 text-[13px] text-foreground/85"
                title={ENVIRONMENT_SEEN_TOOLTIP}
              >
                <div className="text-[11px] uppercase tracking-widest text-foreground/50">
                  Your network · {environmentSeenScopeLabel(environmentScopeHubView)}
                </div>
                <div className="flex flex-wrap gap-x-6 gap-y-2">
                {environmentSeen.firstSeenAt && (
                  <div>
                    <span className="text-foreground/55">First seen </span>
                    <span className="text-foreground">{relativeTime(environmentSeen.firstSeenAt)}</span>
                  </div>
                )}
                {environmentSeen.lastSeenAt && (
                  <div>
                    <span className="text-foreground/55">Last seen </span>
                    <span className="text-foreground">{relativeTime(environmentSeen.lastSeenAt)}</span>
                  </div>
                )}
                {!environmentSeen.firstSeenAt && !environmentSeen.lastSeenAt && (
                  <span className="text-foreground/75">Observed in your network</span>
                )}
                </div>
              </div>
            )}
            {totalObservations > 0 && (
              <div className="space-y-3">
                <Sparkline
                  values={observationTimeline}
                  width={400}
                  height={40}
                  color="rgb(125 211 252)"
                  fill
                />
              </div>
            )}
            {sourceObservationRollup.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] uppercase tracking-widest text-foreground/55">
                  By source
                </div>
                <SourceObservationBreakdown rows={sourceObservationRollup} />
              </div>
            )}
          </div>
        </CollapsibleSection>
      )}

      {showPartnerSection && (
        <CollapsibleSection
          title="Partner observations"
          subtitle={
            hubView
              ? "Cross-partner rollup — hub operators only."
              : "Observation in your partner workspace."
          }
          defaultOpen
        >
          {hubView && hubRollup ? (
            <ul className="divide-y divide-foreground/[0.06] rounded-md border border-foreground/10">
              {hubRollup.breakdown.map((row) => (
                <li
                  key={row.workspaceId}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[14px]"
                >
                  <div className="flex items-center gap-2">
                    <Building2 className="h-3.5 w-3.5 text-foreground/55" />
                    <span className="font-medium text-foreground">{row.workspaceName}</span>
                  </div>
                  <div className="text-right text-[13px] text-foreground/75">
                    {row.observed ? (
                      <>
                        <span className="font-mono tabular-nums text-foreground">
                          {row.encounterCount}
                        </span>{" "}
                        encounters
                        {row.firstObservedAt && (
                          <span className="ml-2 text-foreground/55">
                            · first {relativeTime(row.firstObservedAt)}
                          </span>
                        )}
                        {row.lastObservedAt && (
                          <span className="ml-2 text-foreground/55">
                            · last {relativeTime(row.lastObservedAt)}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-foreground/55">Not observed</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : localObs ? (
            <div className="rounded-md border border-foreground/10 bg-foreground/[0.03] px-4 py-3 text-[14px]">
              {localObs.observed ? (
                <p className="text-foreground">
                  Observed in your network —{" "}
                  <span className="font-mono tabular-nums">{localObs.encounterCount}</span>{" "}
                  encounters
                  {localObs.firstObservedAt && (
                    <span className="text-foreground/70">
                      {" "}
                      · first {relativeTime(localObs.firstObservedAt)}
                    </span>
                  )}
                  {localObs.lastObservedAt && (
                    <span className="text-foreground/70">
                      {" "}
                      · last {relativeTime(localObs.lastObservedAt)}
                    </span>
                  )}
                </p>
              ) : (
                <p className="text-foreground/70">Not observed in your network.</p>
              )}
            </div>
          ) : null}
        </CollapsibleSection>
      )}

      {dispositions.length > 0 && (
        <CollapsibleSection
          title="Disposition"
          subtitle="Closed-loop control outcomes"
          badge={dispositions.length}
          defaultOpen
        >
          <ul className="space-y-2">
            {dispositions.map((d) => (
              <li key={d.id} className="rounded-md border border-foreground/10 bg-foreground/[0.03] p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="text-[12px] uppercase tracking-widest">
                    {d.controlKind}
                  </Badge>
                  <Badge
                    variant={
                      d.outcome === "blocked"
                        ? "secondary"
                        : d.outcome === "bypassed"
                        ? "destructive"
                        : "outline"
                    }
                    className="text-[12px] uppercase tracking-widest"
                  >
                    {d.outcome.replace(/_/g, " ")}
                  </Badge>
                  {d.bypassCause && (
                    <Badge
                      variant="outline"
                      className="border-amber-200 bg-amber-50 text-amber-700 text-[12px]"
                    >
                      {d.bypassCause.replace(/_/g, " ")}
                    </Badge>
                  )}
                  <span className="ml-auto font-mono tabular-nums text-[12px] text-foreground/70">
                    {d.encounterCount} enc · {d.blockCount} blk
                  </span>
                </div>
                {d.notes && (
                  <p className="mt-1.5 text-[13px] text-foreground/70">{d.notes}</p>
                )}
              </li>
            ))}
          </ul>
        </CollapsibleSection>
      )}

      {indicatorEvents.length > 0 && (
        <CollapsibleSection
          title="Activity log"
          badge={indicatorEvents.length}
          action={
            <Link
              href={`/profile/activity?scope=indicator&id=${indicatorId}`}
              className="text-[12px] text-foreground/70 hover:text-foreground"
              onClick={(e) => e.stopPropagation()}
            >
              See all →
            </Link>
          }
          defaultOpen
        >
          <ul className="space-y-2">
            {indicatorEvents.slice(0, 8).map((event) => (
              <li key={event.id}>
                <ActivityRow event={event} users={users} />
              </li>
            ))}
          </ul>
        </CollapsibleSection>
      )}
    </div>
  );
}
