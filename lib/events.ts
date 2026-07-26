import type {
  Case,
  EventKind,
  EventScopeKind,
  PlatformEvent,
  User,
} from "./types";

export interface EventFilter {
  kinds?: EventKind[];
  scopeKind?: EventScopeKind;
  scopeId?: string;
  actorId?: string;
  since?: string;
  until?: string;
}

type EventInput = Omit<PlatformEvent, "id" | "at"> & { at?: string };

export function appendEvent(events: PlatformEvent[], input: EventInput): PlatformEvent[] {
  const event = {
    ...input,
    id: makeEventId(),
    at: input.at ?? new Date().toISOString(),
  } as PlatformEvent;
  return [event, ...events];
}

export function eventsFor(events: PlatformEvent[], filter: EventFilter): PlatformEvent[] {
  return events.filter((event) => matches(event, filter));
}

export function eventsSince(events: PlatformEvent[], isoTimestamp: string): PlatformEvent[] {
  return events.filter((event) => event.at > isoTimestamp);
}

export function eventsAboutIndicator(
  events: PlatformEvent[],
  indicatorId: string
): PlatformEvent[] {
  return events.filter((event) => referencesIndicator(event, indicatorId));
}

export function eventsRelevantToUser(
  events: PlatformEvent[],
  user: User,
  cases: Case[],
  indicatorSubmittedBy?: (indicatorId: string) => string | undefined
): PlatformEvent[] {
  const ownedCaseIds = new Set(cases.filter((c) => c.assignedTo === user.id).map((c) => c.id));
  const isAdmin = user.role === "admin";

  return events.filter((event) => {
    if (isUserScopedOnly(event.kind)) {
      // source.reliability_changed and customer vuln ingest are relevant to every analyst.
      return true;
    }
    if (isAdminScopedOnly(event.kind)) {
      return isAdmin;
    }
    if (event.kind === "case.created" || event.kind === "case.state_changed" || event.kind === "case.note_added") {
      const caseId = event.payload.caseId;
      if (ownedCaseIds.has(caseId)) return true;
      if (event.kind === "case.note_added" && event.payload.mentions.includes(user.id)) {
        return true;
      }
      return isAdmin;
    }
    if (
      event.kind === "indicator.submitted" ||
      event.kind === "indicator.promoted" ||
      event.kind === "indicator.deprecated" ||
      event.kind === "indicator.enriched"
    ) {
      const submitter = indicatorSubmittedBy?.(event.payload.indicatorId);
      if (submitter === user.id) return true;
      return isAdmin;
    }
    if (event.kind === "disposition.received") {
      const submitter = indicatorSubmittedBy?.(event.payload.indicatorId);
      if (submitter === user.id) return true;
      return isAdmin;
    }
    return isAdmin;
  });
}

// Every event kind in our vocabulary ends in "-ed" (English past tense).
// Used as a lint-style check in tests so new kinds keep the convention.
export function isPastTenseKind(kind: string): boolean {
  return /ed$/.test(kind);
}

export function formatEventSummary(event: PlatformEvent): string {
  switch (event.kind) {
    case "indicator.submitted":
      return `Indicator ${event.payload.valueRedacted} submitted (score ${Math.round(event.payload.verdictScore)})`;
    case "indicator.promoted":
      return `Indicator promoted from ${event.payload.fromState} to ${event.payload.toState}`;
    case "indicator.deprecated":
      return `Indicator deprecated from ${event.payload.fromState}`;
    case "indicator.enriched": {
      const n = event.payload.claimsAttached;
      return n > 0
        ? `Vendor enrichment refreshed · ${n} new claim${n === 1 ? "" : "s"} attached`
        : "Vendor enrichment refreshed · no new claims";
    }
    case "case.created":
      return `Case ${shortId(event.payload.caseId)} created · ${event.payload.severity}`;
    case "case.state_changed":
      return `Case ${shortId(event.payload.caseId)} status changed from ${formatStatus(event.payload.from)} to ${formatStatus(event.payload.to)}`;
    case "case.note_added": {
      const mentions = event.payload.mentions.length;
      return mentions > 0
        ? `Note added to case ${shortId(event.payload.caseId)} · ${mentions} mention${mentions === 1 ? "" : "s"}`
        : `Note added to case ${shortId(event.payload.caseId)}`;
    }
    case "disposition.received": {
      const cause = event.payload.bypassCause ? ` · ${event.payload.bypassCause.replace(/_/g, " ")}` : "";
      return `Disposition received: ${event.payload.outcome.replace(/_/g, " ")}${cause} (score at the time ${Math.round(event.payload.verdictScoreAtTime)})`;
    }
    case "source.reliability_changed": {
      const sign = event.payload.delta >= 0 ? "+" : "";
      return `Source reliability ${sign}${event.payload.delta.toFixed(2)} (now ${event.payload.to.toFixed(2)})`;
    }
    case "integration.paused":
      return `Integration paused`;
    case "integration.resumed":
      return `Integration resumed`;
    case "service_principal.added":
      return `Service principal created`;
    case "service_principal.revoked":
      return `Service principal revoked`;
    case "webhook.added":
      return `Webhook subscription added`;
    case "webhook.removed":
      return `Webhook subscription removed`;
    case "vulnerability.ingested": {
      const via = event.payload.connectorLabel ? ` via ${event.payload.connectorLabel}` : "";
      return `Vulnerability finding ingested: ${event.payload.cveId}${via}`;
    }
    case "verdict.computed":
      return `Verdict computed for ${event.payload.observableType}:${event.payload.observableValue} (score ${Math.round(event.payload.score)})`;
    case "verdict.recomputed":
      return `Verdict recomputed for ${event.payload.observableType}:${event.payload.observableValue} (score ${Math.round(event.payload.score)})`;
  }
}

function matches(event: PlatformEvent, filter: EventFilter): boolean {
  if (filter.kinds && !filter.kinds.includes(event.kind)) return false;
  if (filter.scopeKind && event.scope.kind !== filter.scopeKind) return false;
  if (filter.scopeId && event.scope.id !== filter.scopeId) return false;
  if (filter.actorId && event.actorId !== filter.actorId) return false;
  if (filter.since && event.at <= filter.since) return false;
  if (filter.until && event.at > filter.until) return false;
  return true;
}

function referencesIndicator(event: PlatformEvent, indicatorId: string): boolean {
  if (event.scope.kind === "indicator" && event.scope.id === indicatorId) return true;
  switch (event.kind) {
    case "case.created":
      return event.payload.indicatorIds.includes(indicatorId);
    case "disposition.received":
      return event.payload.indicatorId === indicatorId;
    case "indicator.submitted":
    case "indicator.promoted":
    case "indicator.deprecated":
    case "indicator.enriched":
      return event.payload.indicatorId === indicatorId;
    default:
      return false;
  }
}

function isUserScopedOnly(kind: EventKind): boolean {
  return kind === "source.reliability_changed" || kind === "vulnerability.ingested";
}

function isAdminScopedOnly(kind: EventKind): boolean {
  return (
    kind === "integration.paused" ||
    kind === "integration.resumed" ||
    kind === "service_principal.added" ||
    kind === "service_principal.revoked" ||
    kind === "webhook.added" ||
    kind === "webhook.removed"
  );
}

function makeEventId(): string {
  return `ev_${Math.random().toString(36).slice(2, 10)}`;
}

function shortId(id: string): string {
  return id.length > 8 ? id.slice(0, 8) : id;
}

function formatStatus(status: string): string {
  return status.replace(/_/g, " ");
}
