"use client";

import Link from "next/link";
import { Building2, Clock, Inbox, ShieldAlert } from "lucide-react";
import { TriageRow } from "@/components/triage/triage-row";
import { TriageSharedProvider } from "@/components/triage/triage-shared-context";
import { EmptyState } from "@/components/onboarding/empty-state";
import {
  WorkbenchListPagination,
  WorkbenchScrollTable,
} from "@/components/workbench/workbench-list-table";
import { useWorkbenchListPage } from "@/components/workbench/use-workbench-list-page";
import { EntityLink } from "@/components/shell/entity-overlay";
import {
  LiveDashboardDeltaBadge,
} from "@/components/dashboard/live-dashboard-widgets";
import {
  formatLiveDashboardClock,
  formatLiveDashboardHours,
} from "@/lib/live-dashboard";
import type { WatchlistQueueHit } from "@/lib/watchlist-alerts";
import type { LiveRankedIndicator } from "@/components/dashboard/use-live-dashboard-queue";
import { cn } from "@/lib/utils";

const LIVE_QUEUE_PAGE_SIZE = 10;

export function LiveViewActiveQueue({
  lastLook,
  newSinceLastLook,
  watchlistHits,
  onAcknowledgeWatchlist,
  onOpenIndicator,
  aboveFloor,
  queue,
  queueDelta,
  queueStats,
  activeGroups,
  showMultiPartnerFilter,
  multiPartnerOnly,
  onToggleMultiPartner,
  kevLinkedOnly,
  onToggleKevLinked,
  knownExploitedCount,
  multiPartnerMin,
  participantWorkspaceCount,
  totalIndicatorCount,
  featuredIndicatorIds,
}: {
  lastLook: Date | null;
  newSinceLastLook: number | null;
  watchlistHits: WatchlistQueueHit[];
  onAcknowledgeWatchlist: (watchlistId: string) => void;
  onOpenIndicator: (indicatorId: string) => void;
  aboveFloor: LiveRankedIndicator[];
  queue: LiveRankedIndicator[];
  queueDelta: number;
  queueStats: { avgDwellH: number; oldestH: number };
  activeGroups: Array<{ id: string; name: string; count: number }>;
  showMultiPartnerFilter: boolean;
  multiPartnerOnly: boolean;
  onToggleMultiPartner: () => void;
  kevLinkedOnly: boolean;
  onToggleKevLinked: () => void;
  knownExploitedCount: number;
  multiPartnerMin: number;
  participantWorkspaceCount: number;
  totalIndicatorCount: number;
  /** Already in Needs attention — marked, not repeated as a surprise. */
  featuredIndicatorIds?: Set<string>;
}) {
  const filterKey = `${multiPartnerOnly ? 1 : 0}:${kevLinkedOnly ? 1 : 0}`;
  const { pageRows, safePage, totalPages, pageStart, pageEnd, setPage, pageSize } =
    useWorkbenchListPage(queue, `${filterKey}:${queue.length}`, LIVE_QUEUE_PAGE_SIZE);

  return (
    <div className="flex h-full min-h-0 flex-col">
      {lastLook && (
        <div className="mb-3 inline-flex items-center gap-2 rounded-md border border-foreground/10 bg-foreground/[0.03] px-2.5 py-1 text-[13px]">
          <Clock className="h-3 w-3 text-[hsl(var(--brand-cyan))]" />
          {newSinceLastLook && newSinceLastLook > 0 ? (
            <span className="text-foreground/85">
              <span className="font-mono tabular-nums text-foreground">{newSinceLastLook}</span> new
              since you last looked at{" "}
              <span className="font-mono tabular-nums">{formatLiveDashboardClock(lastLook)}</span>
            </span>
          ) : (
            <span className="text-foreground/70">
              No new indicators since{" "}
              <span className="font-mono tabular-nums text-foreground/85">
                {formatLiveDashboardClock(lastLook)}
              </span>
            </span>
          )}
        </div>
      )}

      {watchlistHits.length > 0 && (
        <div className="mb-3 rounded-lg border border-amber-300/25 bg-amber-300/[0.04] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="text-[11px] uppercase tracking-[0.14em] text-amber-900 dark:text-amber-200/80">
                Watchlist matches
              </div>
              <span className="rounded-full bg-amber-300/20 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-amber-900 dark:text-amber-200/80">
                {watchlistHits.length}
              </span>
            </div>
          </div>
          <ul className="mt-2 divide-y divide-foreground/[0.06]">
            {watchlistHits.slice(0, 5).map((hit) => (
              <li
                key={`${hit.watchlistId}:${hit.indicator.id}`}
                className="flex flex-wrap items-center justify-between gap-2 py-1.5"
              >
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onOpenIndicator(hit.indicator.id)}
                    className="font-mono text-[13px] text-foreground hover:underline"
                  >
                    {hit.indicator.value}
                  </button>
                  <div className="mt-0.5 text-[12px] text-foreground/65">{hit.watchlistName}</div>
                </div>
                <button
                  type="button"
                  onClick={() => onAcknowledgeWatchlist(hit.watchlistId)}
                  className="rounded-full border border-foreground/15 px-2.5 py-0.5 text-[12px] text-foreground/75 hover:border-foreground/30"
                >
                  Acknowledge
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] uppercase tracking-[0.14em] text-foreground/50">Active queue</div>
          <h2 className="mt-0.5 text-[15px] font-medium tracking-tight text-foreground">
            {totalIndicatorCount === 0
              ? "No indicators in inventory"
              : `${aboveFloor.length} ${aboveFloor.length === 1 ? "indicator" : "indicators"} above your relevance floor`}
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-foreground/70">
            <LiveDashboardDeltaBadge value={queueDelta} suffix="from yesterday" />
            <span className="text-foreground/55">·</span>
            <span>
              avg dwell{" "}
              <span className="font-mono tabular-nums text-foreground">
                {formatLiveDashboardHours(queueStats.avgDwellH)}
              </span>
            </span>
            <span className="text-foreground/55">·</span>
            <span>
              oldest{" "}
              <span className="font-mono tabular-nums text-foreground">
                {formatLiveDashboardHours(queueStats.oldestH)}
              </span>
            </span>
          </div>
        </div>
        <Link
          href="/workbench"
          className="inline-flex items-center gap-2 rounded-full border border-foreground/30 bg-transparent px-3 py-1 text-[13px] font-medium text-foreground transition-colors hover:border-foreground/60"
        >
          <span className="inline-block h-2 w-2 rounded-full bg-gradient-to-br from-[#C66EE0] to-[#7DD3E0]" />
          Open Workbench
        </Link>
      </div>

      {activeGroups.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px]">
          <span className="text-[11px] uppercase tracking-[0.14em] text-foreground/50">
            Active in queue
          </span>
          {activeGroups.map((g, idx) => (
            <span key={g.id} className="inline-flex items-center gap-2">
              {idx > 0 && <span className="text-foreground/55">·</span>}
              <EntityLink
                kind="threat_group"
                id={g.id}
                className="text-foreground hover:underline underline-offset-2"
              >
                {g.name}
              </EntityLink>
              <span className="font-mono tabular-nums text-foreground/70">({g.count})</span>
            </span>
          ))}
        </div>
      )}

      {showMultiPartnerFilter && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleMultiPartner}
            className={cn(
              "inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[13px] font-medium transition-colors",
              multiPartnerOnly
                ? "border-[hsl(var(--brand-cyan))]/40 bg-[hsl(var(--brand-cyan))]/10 text-[hsl(var(--brand-cyan))]"
                : "border-foreground/15 text-foreground/75 hover:border-foreground/25 hover:text-foreground"
            )}
          >
            <Building2 className="h-3.5 w-3.5" />
            {multiPartnerOnly
              ? `Showing ≥${multiPartnerMin} of ${participantWorkspaceCount} partners`
              : `Filter: ≥${multiPartnerMin} of ${participantWorkspaceCount} partners`}
          </button>
          <span className="text-[12px] text-foreground/65">
            {participantWorkspaceCount} active environment
            {participantWorkspaceCount === 1 ? "" : "s"}
          </span>
        </div>
      )}

      {knownExploitedCount > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleKevLinked}
            className={cn(
              "inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[13px] font-medium transition-colors",
              kevLinkedOnly
                ? "border-amber-500/40 bg-amber-500/10 text-amber-100"
                : "border-foreground/15 text-foreground/75 hover:border-foreground/25 hover:text-foreground"
            )}
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            {kevLinkedOnly
              ? "Showing KEV-linked IOCs only"
              : `Filter: KEV-linked IOCs (${knownExploitedCount})`}
          </button>
        </div>
      )}

      {queue.length === 0 && totalIndicatorCount === 0 ? (
        <div className="mt-3">
          <EmptyState
            icon={Inbox}
            title="No indicators yet"
            description="Submit indicators manually to start triage. Environment feeds are connected by your tenant admin."
            action={{
              label: "Submit an indicator",
              href: "/profile/submit-indicator",
            }}
          />
        </div>
      ) : queue.length === 0 ? (
        <div className="mt-3 rounded-lg border border-dashed border-foreground/15 px-4 py-6 text-center">
          <div className="text-[14px] font-medium text-foreground">Nothing in queue</div>
          <p className="mx-auto mt-1.5 max-w-md text-[13px] text-foreground/70">
            No indicators match the current filters. Clear partner or KEV filters, or open Workbench
            for the full inventory.
          </p>
        </div>
      ) : (
        <WorkbenchScrollTable
          className="mt-3 min-h-0 max-h-none flex-1 rounded-lg"
          paged
          innerClassName="p-0"
          footer={
            <WorkbenchListPagination
              total={queue.length}
              pageStart={pageStart}
              pageEnd={pageEnd}
              safePage={safePage}
              totalPages={totalPages}
              pageSize={pageSize}
              onPageChange={setPage}
            />
          }
        >
          <div>
            <TriageSharedProvider>
              {pageRows.map(({ i }) => (
                <TriageRow key={i.id} indicator={i} featured={featuredIndicatorIds?.has(i.id)} />
              ))}
            </TriageSharedProvider>
          </div>
        </WorkbenchScrollTable>
      )}
    </div>
  );
}
