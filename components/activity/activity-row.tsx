"use client";

import Link from "next/link";
import type { PlatformEvent, User } from "@/lib/types";
import { EntityLink } from "@/components/shell/entity-overlay";
import type { EntityKind } from "@/lib/entity-overlay-paths";
import { formatEventSummary } from "@/lib/events";
import { relativeTime } from "@/lib/utils";
import {
  AlertOctagon,
  Check,
  CircleAlert,
  FileText,
  GitBranch,
  KeyRound,
  PauseCircle,
  PlayCircle,
  PlusCircle,
  RefreshCw,
  Send,
  ShieldCheck,
  Webhook,
  X,
} from "lucide-react";

interface ActivityRowProps {
  event: PlatformEvent;
  users: User[];
  /** Optional override — hides the actor (e.g., when rendering inside a row that already names them). */
  hideActor?: boolean;
}

export function ActivityRow({ event, users, hideActor }: ActivityRowProps) {
  const actor = event.actorId ? users.find((u) => u.id === event.actorId) : undefined;
  const Icon = ICON_BY_KIND[event.kind] ?? FileText;
  const entity = entityTargetFor(event);
  const href = pageHrefFor(event);

  const body = (
    <div className="flex items-start gap-3 rounded-md border border-foreground/10 bg-card/50 p-3 hover:bg-foreground/[0.03]">
      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-foreground/70" />
      <div className="min-w-0 flex-1">
        <div className="text-[14px] text-foreground">{formatEventSummary(event)}</div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12px] text-foreground/70">
          {!hideActor && actor && (
            <>
              <span>{actor.fullName}</span>
              <span className="text-foreground/55">·</span>
            </>
          )}
          {!hideActor && !actor && event.actorId === undefined && (
            <>
              <span className="text-foreground/70">System</span>
              <span className="text-foreground/55">·</span>
            </>
          )}
          <span>{relativeTime(event.at)}</span>
          <span className="text-foreground/55">·</span>
          <span className="font-mono text-[12px] uppercase tracking-widest text-foreground/70">
            {event.kind}
          </span>
        </div>
      </div>
    </div>
  );

  if (entity) {
    return (
      <EntityLink kind={entity.kind} id={entity.id} className="block">
        {body}
      </EntityLink>
    );
  }

  return href ? (
    <Link href={href} className="block">
      {body}
    </Link>
  ) : (
    body
  );
}

const ICON_BY_KIND: Partial<Record<PlatformEvent["kind"], typeof FileText>> = {
  "indicator.submitted": Send,
  "indicator.promoted": Check,
  "indicator.enriched": RefreshCw,
  "case.created": PlusCircle,
  "case.state_changed": GitBranch,
  "case.note_added": FileText,
  "disposition.received": ShieldCheck,
  "source.reliability_changed": CircleAlert,
  "integration.paused": PauseCircle,
  "integration.resumed": PlayCircle,
  "service_principal.added": KeyRound,
  "service_principal.revoked": X,
  "webhook.added": Webhook,
  "webhook.removed": AlertOctagon,
};

function pageHrefFor(event: PlatformEvent): string | undefined {
  switch (event.kind) {
    case "case.created":
    case "case.state_changed":
    case "case.note_added":
      return `/workbench/cases?selected=${event.payload.caseId}`;
    case "integration.paused":
    case "integration.resumed":
      return `/profile/integrations/${event.payload.integrationId}`;
    case "service_principal.added":
    case "service_principal.revoked":
      return `/profile/service-principals`;
    case "webhook.added":
    case "webhook.removed":
      return `/profile/webhooks`;
    case "source.reliability_changed":
      return `/intelligence/sources`;
    default:
      return undefined;
  }
}

function entityTargetFor(event: PlatformEvent): { kind: EntityKind; id: string } | undefined {
  switch (event.kind) {
    case "indicator.submitted":
    case "indicator.promoted":
    case "indicator.enriched":
      return { kind: "indicator", id: event.payload.indicatorId };
    case "disposition.received":
      return { kind: "indicator", id: event.payload.indicatorId };
    default:
      return undefined;
  }
}
