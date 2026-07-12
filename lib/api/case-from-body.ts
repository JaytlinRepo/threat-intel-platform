import { appendEvent } from "@/lib/events";
import type {
  AuditEntry,
  Case,
  CaseSeverity,
  CaseStatus,
  PlatformEvent,
  User,
} from "@/lib/types";

const CASE_STATUSES: CaseStatus[] = [
  "open",
  "in_progress",
  "suspended",
  "resolved_true_positive",
  "resolved_false_positive",
  "resolved_benign_true",
  "resolved_scope_changed",
  "closed_confirmed",
  "closed_false_positive",
  "closed_no_action",
  "cold",
];

const CASE_SEVERITIES: CaseSeverity[] = ["routine", "elevated", "critical"];

export interface ApiCreateCaseBody {
  title: string;
  severity: string;
  summary: string;
  indicatorIds?: string[];
  assignedTo?: string;
  intelligenceRequirementIds?: string[];
}

export interface ApiPatchCaseBody {
  title?: string;
  status?: string;
  severity?: string;
  summary?: string;
  assignedTo?: string;
  indicatorIds?: string[];
  resolutionNote?: string;
}

function isCaseStatus(value: string): value is CaseStatus {
  return CASE_STATUSES.includes(value as CaseStatus);
}

function isCaseSeverity(value: string): value is CaseSeverity {
  return CASE_SEVERITIES.includes(value as CaseSeverity);
}

export function buildCaseCreate(input: {
  body: ApiCreateCaseBody;
  actor: Pick<User, "id">;
}):
  | {
      ok: true;
      case: Case;
      auditEntry: AuditEntry;
      platformEvent: PlatformEvent;
    }
  | { ok: false; message: string } {
  const title = input.body.title?.trim();
  const summary = input.body.summary?.trim();
  if (!title) return { ok: false, message: "title is required" };
  if (!summary) return { ok: false, message: "summary is required" };
  if (!isCaseSeverity(input.body.severity)) {
    return { ok: false, message: "unsupported severity" };
  }

  const id = `case_${Math.random().toString(36).slice(2, 8)}`;
  const now = new Date().toISOString();
  const caseRow: Case = {
    id,
    title,
    status: "open",
    severity: input.body.severity,
    assignedTo: input.body.assignedTo?.trim() || input.actor.id,
    createdAt: now,
    intelligenceRequirementIds: input.body.intelligenceRequirementIds ?? [],
    indicatorIds: input.body.indicatorIds ?? [],
    summary,
    notes: [],
    actions: [],
    timeline: [
      {
        id: `tl_${Math.random().toString(36).slice(2, 8)}`,
        at: now,
        kind: "case_created",
        actorId: input.actor.id,
        summary: "Case opened via API",
      },
    ],
  };

  const auditEntry: AuditEntry = {
    id: `a_${Math.random().toString(36).slice(2, 10)}`,
    at: now,
    actorId: input.actor.id,
    actorKind: "user",
    action: "case.create",
    resourceKind: "case",
    resourceId: id,
  };

  const platformEvent = appendEvent([], {
    kind: "case.created",
    actorId: input.actor.id,
    scope: { kind: "case", id },
    payload: {
      caseId: id,
      indicatorIds: caseRow.indicatorIds,
      severity: caseRow.severity,
    },
  })[0]!;

  return { ok: true, case: caseRow, auditEntry, platformEvent };
}

export function buildCasePatch(input: {
  existing: Case;
  body: ApiPatchCaseBody;
  actor: Pick<User, "id">;
}):
  | {
      ok: true;
      case: Case;
      auditEntry: AuditEntry;
      platformEvents: PlatformEvent[];
    }
  | { ok: false; message: string } {
  if (input.body.status && !isCaseStatus(input.body.status)) {
    return { ok: false, message: "unsupported status" };
  }
  if (input.body.severity && !isCaseSeverity(input.body.severity)) {
    return { ok: false, message: "unsupported severity" };
  }

  const resolvedStatuses: CaseStatus[] = [
    "resolved_true_positive",
    "resolved_false_positive",
    "resolved_benign_true",
    "resolved_scope_changed",
    "closed_confirmed",
    "closed_false_positive",
    "closed_no_action",
  ];
  const nextStatus = (input.body.status ?? input.existing.status) as CaseStatus;
  if (
    resolvedStatuses.includes(nextStatus) &&
    !(input.body.resolutionNote?.trim() || input.existing.resolutionNote)
  ) {
    return { ok: false, message: "resolutionNote is required when resolving a case" };
  }

  const now = new Date().toISOString();
  const updated: Case = {
    ...input.existing,
    ...(input.body.title !== undefined ? { title: input.body.title.trim() } : {}),
    ...(input.body.status !== undefined
      ? { status: input.body.status as CaseStatus }
      : {}),
    ...(input.body.severity !== undefined
      ? { severity: input.body.severity as CaseSeverity }
      : {}),
    ...(input.body.summary !== undefined ? { summary: input.body.summary.trim() } : {}),
    ...(input.body.assignedTo !== undefined
      ? { assignedTo: input.body.assignedTo.trim() }
      : {}),
    ...(input.body.indicatorIds !== undefined
      ? { indicatorIds: input.body.indicatorIds }
      : {}),
    ...(input.body.resolutionNote !== undefined
      ? { resolutionNote: input.body.resolutionNote.trim() }
      : {}),
    ...(input.body.status && resolvedStatuses.includes(input.body.status as CaseStatus)
      ? { closedAt: now }
      : {}),
  };

  const auditEntry: AuditEntry = {
    id: `a_${Math.random().toString(36).slice(2, 10)}`,
    at: now,
    actorId: input.actor.id,
    actorKind: "user",
    action: input.body.status ? "case.state_change" : "case.update",
    resourceKind: "case",
    resourceId: input.existing.id,
  };

  const platformEvents: PlatformEvent[] = [];
  if (input.body.status && input.body.status !== input.existing.status) {
    platformEvents.push(
      appendEvent([], {
        kind: "case.state_changed",
        actorId: input.actor.id,
        scope: { kind: "case", id: input.existing.id },
        payload: {
          caseId: input.existing.id,
          from: input.existing.status,
          to: input.body.status as CaseStatus,
        },
      })[0]!
    );
  }

  return { ok: true, case: updated, auditEntry, platformEvents };
}

/** Soft-delete: move the case to cold. Cases are not hard-deleted (audit trail). */
export function buildCaseDelete(input: {
  existing: Case;
  actor: Pick<User, "id">;
}):
  | {
      ok: true;
      case: Case;
      auditEntry: AuditEntry;
      platformEvents: PlatformEvent[];
    }
  | { ok: false; message: string } {
  if (input.existing.status === "cold") {
    return { ok: false, message: "case is already cold" };
  }
  return buildCasePatch({
    existing: input.existing,
    body: {
      status: "cold",
      resolutionNote: input.existing.resolutionNote ?? "Closed via API delete",
    },
    actor: input.actor,
  });
}
