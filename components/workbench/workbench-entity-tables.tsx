"use client";

import Link from "next/link";
import { EntityLink } from "@/components/shell/entity-overlay";
import {
  WorkbenchTableCell,
  WorkbenchTableHeader,
  workbenchTableMinWidth,
} from "@/components/workbench/workbench-list-table";
import {
  CLUSTER_KIND_LABEL,
  formatClusterGroupId,
  type ComputedCluster,
} from "@/lib/clusters";
import { formatEventSummary } from "@/lib/events";
import type { GroupListColumnId } from "@/lib/workbench-entity-columns";
import type { CampaignListColumnId } from "@/lib/workbench-entity-columns";
import type { CaseListColumnId } from "@/lib/workbench-entity-columns";
import type { EventListColumnId } from "@/lib/workbench-entity-columns";
import type { WatchlistListColumnId } from "@/lib/workbench-entity-columns";
import { GROUP_LIST_COLUMNS } from "@/lib/workbench-entity-columns";
import { CAMPAIGN_LIST_COLUMNS } from "@/lib/workbench-entity-columns";
import { CASE_LIST_COLUMNS } from "@/lib/workbench-entity-columns";
import { EVENT_LIST_COLUMNS } from "@/lib/workbench-entity-columns";
import { WATCHLIST_LIST_COLUMNS } from "@/lib/workbench-entity-columns";
import { isQueryWatchlist, watchlistSummary } from "@/lib/saved-searches";
import type { SavedSearch } from "@/lib/types";
import type {
  Campaign,
  Case,
  CaseStatus,
  Indicator,
  PlatformEvent,
  ThreatGroup,
  User,
  Watchlist,
} from "@/lib/types";
import { cn, relativeTime } from "@/lib/utils";
import { Trash2 } from "lucide-react";

function headerFor<T extends string>(store: { labels: Record<T, string> }, id: T, alignRight?: boolean) {
  return (
    <WorkbenchTableHeader key={String(id)} alignRight={alignRight}>
      {store.labels[id]}
    </WorkbenchTableHeader>
  );
}

export function GroupsListTable({
  rows,
  visibleColumns,
  selectedId,
  onSelect,
}: {
  rows: ComputedCluster[];
  visibleColumns: GroupListColumnId[];
  selectedId?: string;
  onSelect: (id: string) => void;
}) {
  return (
    <table
      className="w-full text-left text-[14px]"
      style={{ minWidth: workbenchTableMinWidth(visibleColumns.length) }}
    >
      <thead className="sticky top-0 z-10">
        <tr className="border-b border-foreground/10 bg-card">
          {visibleColumns.map((id) => headerFor(GROUP_LIST_COLUMNS, id))}
        </tr>
      </thead>
      <tbody className="divide-y divide-foreground/[0.06]">
        {rows.map((cluster) => (
          <tr
            key={cluster.id}
            className={cn(
              "cursor-pointer transition-colors hover:bg-foreground/[0.03]",
              selectedId === cluster.id && "bg-foreground/[0.04] dark:bg-black/20"
            )}
            onClick={() => onSelect(cluster.id)}
          >
            {visibleColumns.map((id) => (
              <WorkbenchTableCell key={id}>
                {id === "name" && (
                  <span className="font-medium text-foreground">{cluster.label}</span>
                )}
                {id === "group_id" && (
                  <span className="font-mono text-foreground/70">
                    #{formatClusterGroupId(cluster.groupId)}
                  </span>
                )}
                {id === "kind" && (
                  <span className="text-[12px] uppercase tracking-widest text-foreground/70">
                    {CLUSTER_KIND_LABEL[cluster.kind]}
                  </span>
                )}
                {id === "bridge" && (
                  <span className="block max-w-[16rem] truncate text-foreground/75" title={cluster.bridge}>
                    {cluster.bridge}
                  </span>
                )}
                {id === "indicators" && (
                  <span className="font-mono tabular-nums text-foreground/75">
                    {cluster.indicatorIds.length}
                  </span>
                )}
                {id === "active_range" && (
                  <span className="whitespace-nowrap text-foreground/70">
                    {relativeTime(cluster.firstSeen)} → {relativeTime(cluster.lastSeen)}
                  </span>
                )}
                {id === "internal" && (
                  <span className="text-foreground/75">{cluster.hasInternal ? "Yes" : "No"}</span>
                )}
              </WorkbenchTableCell>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function CampaignsListTable({
  rows,
  visibleColumns,
  threatGroupsById,
  indicatorCountByCampaign,
}: {
  rows: Campaign[];
  visibleColumns: CampaignListColumnId[];
  threatGroupsById: Map<string, ThreatGroup>;
  indicatorCountByCampaign: Map<string, number>;
}) {
  return (
    <table
      className="w-full text-left text-[14px]"
      style={{ minWidth: workbenchTableMinWidth(visibleColumns.length) }}
    >
      <thead className="sticky top-0 z-10">
        <tr className="border-b border-foreground/10 bg-card">
          {visibleColumns.map((id) => headerFor(CAMPAIGN_LIST_COLUMNS, id))}
        </tr>
      </thead>
      <tbody className="divide-y divide-foreground/[0.06]">
        {rows.map((campaign) => {
          const group = campaign.threatGroupId
            ? threatGroupsById.get(campaign.threatGroupId)
            : undefined;
          const linked = indicatorCountByCampaign.get(campaign.id) ?? 0;
          return (
            <tr key={campaign.id} className="transition-colors hover:bg-foreground/[0.03]">
              {visibleColumns.map((id) => (
                <WorkbenchTableCell key={id}>
                  {id === "name" && (
                    <span className="font-medium text-foreground">{campaign.name}</span>
                  )}
                  {id === "threat_group" &&
                    (group ? (
                      <EntityLink
                        kind="threat_group"
                        id={group.id}
                        className="text-foreground/85 hover:underline"
                      >
                        {group.canonicalName}
                      </EntityLink>
                    ) : (
                      <span className="text-foreground/55">—</span>
                    ))}
                  {id === "summary" && (
                    <span
                      className="block max-w-[20rem] truncate text-foreground/75"
                      title={campaign.summary}
                    >
                      {campaign.summary}
                    </span>
                  )}
                  {id === "started" && (
                    <span className="whitespace-nowrap text-foreground/70">
                      {relativeTime(campaign.startedAt)}
                    </span>
                  )}
                  {id === "ended" && (
                    <span className="whitespace-nowrap text-foreground/70">
                      {campaign.endedAt ? relativeTime(campaign.endedAt) : "Active"}
                    </span>
                  )}
                  {id === "indicators" && (
                    <span className="font-mono tabular-nums text-foreground/75">{linked}</span>
                  )}
                </WorkbenchTableCell>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

const CASE_STATUS_LABEL: Record<CaseStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  suspended: "Suspended",
  resolved_true_positive: "Resolved · TP",
  resolved_false_positive: "Resolved · FP",
  resolved_benign_true: "Resolved · benign",
  resolved_scope_changed: "Resolved · rescoped",
  closed_confirmed: "Resolved · TP",
  closed_false_positive: "Resolved · FP",
  closed_no_action: "Resolved · benign",
  cold: "Cold",
};

export function CasesListTable({
  rows,
  visibleColumns,
  selectedId,
  usersById,
  onSelect,
}: {
  rows: Case[];
  visibleColumns: CaseListColumnId[];
  selectedId?: string;
  usersById: Map<string, User>;
  onSelect: (id: string) => void;
}) {
  return (
    <table
      className="w-full text-left text-[14px]"
      style={{ minWidth: workbenchTableMinWidth(visibleColumns.length) }}
    >
      <thead className="sticky top-0 z-10">
        <tr className="border-b border-foreground/10 bg-card">
          {visibleColumns.map((id) => headerFor(CASE_LIST_COLUMNS, id))}
        </tr>
      </thead>
      <tbody className="divide-y divide-foreground/[0.06]">
        {rows.map((c) => (
          <tr
            key={c.id}
            className={cn(
              "cursor-pointer transition-colors hover:bg-foreground/[0.03]",
              selectedId === c.id && "bg-foreground/[0.04] dark:bg-black/20"
            )}
            onClick={() => onSelect(c.id)}
          >
            {visibleColumns.map((id) => (
              <WorkbenchTableCell key={id}>
                {id === "title" && (
                  <span className="block max-w-[18rem] truncate font-medium text-foreground">
                    {c.title}
                  </span>
                )}
                {id === "status" && (
                  <span className="text-foreground/75">{CASE_STATUS_LABEL[c.status]}</span>
                )}
                {id === "severity" && (
                  <span className="capitalize text-foreground/75">{c.severity}</span>
                )}
                {id === "assignee" && (
                  <span className="text-foreground/75">
                    {usersById.get(c.assignedTo)?.fullName ?? c.assignedTo}
                  </span>
                )}
                {id === "indicators" && (
                  <span className="font-mono tabular-nums text-foreground/75">
                    {c.indicatorIds.length}
                  </span>
                )}
                {id === "created" && (
                  <span className="whitespace-nowrap text-foreground/70">
                    {relativeTime(c.createdAt)}
                  </span>
                )}
              </WorkbenchTableCell>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function eventScopeLabel(event: PlatformEvent): string {
  const scope = event.scope;
  if (!scope) return "—";
  return `${scope.kind.replace(/_/g, " ")} · ${scope.id}`;
}

export function EventsListTable({
  rows,
  visibleColumns,
  usersById,
}: {
  rows: PlatformEvent[];
  visibleColumns: EventListColumnId[];
  usersById: Map<string, User>;
}) {
  return (
    <table
      className="w-full text-left text-[14px]"
      style={{ minWidth: workbenchTableMinWidth(visibleColumns.length) }}
    >
      <thead className="sticky top-0 z-10">
        <tr className="border-b border-foreground/10 bg-card">
          {visibleColumns.map((id) => headerFor(EVENT_LIST_COLUMNS, id))}
        </tr>
      </thead>
      <tbody className="divide-y divide-foreground/[0.06]">
        {rows.map((event) => {
          const actor = event.actorId ? usersById.get(event.actorId) : undefined;
          return (
            <tr key={event.id} className="transition-colors hover:bg-foreground/[0.03]">
              {visibleColumns.map((id) => (
                <WorkbenchTableCell key={id}>
                  {id === "summary" && (
                    <span className="block max-w-[24rem] truncate text-foreground">
                      {formatEventSummary(event)}
                    </span>
                  )}
                  {id === "actor" && (
                    <span className="text-foreground/75">
                      {actor?.fullName ?? (event.actorId ? event.actorId : "System")}
                    </span>
                  )}
                  {id === "kind" && (
                    <span className="font-mono text-[12px] uppercase tracking-widest text-foreground/70">
                      {event.kind}
                    </span>
                  )}
                  {id === "time" && (
                    <span className="whitespace-nowrap text-foreground/70">
                      {relativeTime(event.at)}
                    </span>
                  )}
                  {id === "scope" && (
                    <span className="font-mono text-[12px] text-foreground/65">
                      {eventScopeLabel(event)}
                    </span>
                  )}
                </WorkbenchTableCell>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function WatchlistsListTable({
  rows,
  visibleColumns,
  savedSearches,
  matchCountByWatchlist,
  newMatchCountByWatchlist,
  unmatchedCountByWatchlist,
  onRemove,
  onAcknowledge,
}: {
  rows: Watchlist[];
  visibleColumns: WatchlistListColumnId[];
  savedSearches: SavedSearch[];
  matchCountByWatchlist: Map<string, number>;
  newMatchCountByWatchlist: Map<string, number>;
  unmatchedCountByWatchlist: Map<string, number>;
  onRemove?: (id: string) => void;
  onAcknowledge?: (id: string) => void;
}) {
  return (
    <table
      className="w-full text-left text-[14px]"
      style={{ minWidth: workbenchTableMinWidth(visibleColumns.length) }}
    >
      <thead className="sticky top-0 z-10">
        <tr className="border-b border-foreground/10 bg-card">
          {visibleColumns.map((id) => headerFor(WATCHLIST_LIST_COLUMNS, id))}
        </tr>
      </thead>
      <tbody className="divide-y divide-foreground/[0.06]">
        {rows.map((wl) => (
          <tr key={wl.id} className="transition-colors hover:bg-foreground/[0.03]">
            {visibleColumns.map((id) => (
              <WorkbenchTableCell key={id}>
                {id === "name" && (
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium text-foreground">{wl.name}</div>
                      {(wl.scope ?? "personal") === "team" && (
                        <div className="mt-0.5 text-[11px] uppercase tracking-widest text-foreground/55">
                          Team
                        </div>
                      )}
                    </div>
                    {onRemove && (
                      <button
                        type="button"
                        onClick={() => onRemove(wl.id)}
                        className="shrink-0 text-foreground/65 hover:text-red-700 dark:text-red-300/80"
                        aria-label={`Remove ${wl.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                )}
                {id === "description" && (
                  <span
                    className="block max-w-[16rem] truncate text-foreground/75"
                    title={wl.description}
                  >
                    {wl.description || "—"}
                  </span>
                )}
                {id === "source" && (
                  <span
                    className="block max-w-[18rem] truncate text-foreground/75"
                    title={watchlistSummary(wl, savedSearches)}
                  >
                    {watchlistSummary(wl, savedSearches)}
                    {isQueryWatchlist(wl) && wl.matchThresholdScore !== undefined && (
                      <span className="ml-1 font-mono text-foreground/55">
                        ≥{wl.matchThresholdScore}
                      </span>
                    )}
                  </span>
                )}
                {id === "matches" && (
                  <span className="font-mono tabular-nums text-foreground/75">
                    {matchCountByWatchlist.get(wl.id) ?? 0}
                  </span>
                )}
                {id === "newMatches" && (
                  <span className="font-mono tabular-nums text-foreground/75">
                    {(newMatchCountByWatchlist.get(wl.id) ?? 0) > 0 ? (
                      <button
                        type="button"
                        onClick={() => onAcknowledge?.(wl.id)}
                        className="rounded-full border border-amber-300/40 px-2 py-0.5 text-amber-200 hover:border-amber-200/70"
                        title="Acknowledge new matches"
                      >
                        {newMatchCountByWatchlist.get(wl.id)}
                      </button>
                    ) : (
                      "0"
                    )}
                  </span>
                )}
                {id === "unmatched" && (
                  <span className="font-mono tabular-nums text-foreground/75">
                    {unmatchedCountByWatchlist.get(wl.id) ?? 0}
                  </span>
                )}
                {id === "created" && (
                  <span className="whitespace-nowrap text-foreground/70">
                    {relativeTime(wl.createdAt)}
                  </span>
                )}
              </WorkbenchTableCell>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
