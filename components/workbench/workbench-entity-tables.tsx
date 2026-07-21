"use client";

import Link from "next/link";
import { EntityLink } from "@/components/shell/entity-overlay";
import {
  WorkbenchTableCell,
  WorkbenchTableHeader,
  workbenchTableMinWidth,
} from "@/components/workbench/workbench-list-table";
import {
  ARRIVAL_KIND_LABEL,
  sourceDocumentArrivalKind,
} from "@/lib/source-document";
import { formatEventSummary } from "@/lib/events";
import type { GroupListColumnId } from "@/lib/workbench-entity-columns";
import type { CampaignListColumnId } from "@/lib/workbench-entity-columns";
import type { CaseListColumnId } from "@/lib/workbench-entity-columns";
import type { EventListColumnId } from "@/lib/workbench-entity-columns";
import { GROUP_LIST_COLUMNS } from "@/lib/workbench-entity-columns";
import { CAMPAIGN_LIST_COLUMNS } from "@/lib/workbench-entity-columns";
import { CASE_LIST_COLUMNS } from "@/lib/workbench-entity-columns";
import { EVENT_LIST_COLUMNS } from "@/lib/workbench-entity-columns";
import type {
  Campaign,
  Case,
  CaseStatus,
  Indicator,
  PlatformEvent,
  SourceDocument,
  ThreatGroup,
  User,
} from "@/lib/types";
import { cn, relativeTime } from "@/lib/utils";

function headerFor<T extends string>(store: { labels: Record<T, string> }, id: T, alignRight?: boolean) {
  return (
    <WorkbenchTableHeader key={String(id)} alignRight={alignRight}>
      {store.labels[id]}
    </WorkbenchTableHeader>
  );
}

const SOURCE_OF_OBSERVATION_LABEL: Record<string, string> = {
  siem_alert: "SIEM alert",
  edr_detection: "EDR detection",
  threat_intel_feed: "Threat intel feed",
  partner_share: "Partner share",
  external_report: "External report",
  manual_research: "Manual research",
};

export function GroupsListTable({
  rows,
  visibleColumns,
  selectedId,
  onSelect,
  usersById,
}: {
  rows: SourceDocument[];
  visibleColumns: GroupListColumnId[];
  selectedId?: string;
  onSelect: (id: string) => void;
  usersById: Map<string, User>;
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
        {rows.map((doc) => {
          const kind = sourceDocumentArrivalKind(doc);
          const submitter = usersById.get(doc.uploadedBy);
          return (
            <tr
              key={doc.id}
              className={cn(
                "cursor-pointer transition-colors hover:bg-foreground/[0.03]",
                selectedId === doc.id && "bg-foreground/[0.04] dark:bg-black/20"
              )}
              onClick={() => onSelect(doc.id)}
            >
              {visibleColumns.map((id) => (
                <WorkbenchTableCell key={id}>
                  {id === "name" && (
                    <span className="font-medium text-foreground" title={doc.filename}>
                      {doc.filename}
                    </span>
                  )}
                  {id === "kind" && (
                    <span className="text-[12px] uppercase tracking-widest text-foreground/70">
                      {ARRIVAL_KIND_LABEL[kind]}
                    </span>
                  )}
                  {id === "indicators" && (
                    <span className="font-mono tabular-nums text-foreground/75">
                      {doc.indicatorIds.length}
                    </span>
                  )}
                  {id === "submitted" && (
                    <span className="whitespace-nowrap text-foreground/70">
                      {relativeTime(doc.uploadedAt)}
                    </span>
                  )}
                  {id === "source" && (
                    <span className="text-foreground/75">
                      {SOURCE_OF_OBSERVATION_LABEL[doc.sourceOfObservation] ??
                        doc.sourceOfObservation.replace(/_/g, " ")}
                    </span>
                  )}
                  {id === "submitted_by" && (
                    <span className="text-foreground/75">
                      {submitter?.fullName ?? doc.uploadedBy}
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
