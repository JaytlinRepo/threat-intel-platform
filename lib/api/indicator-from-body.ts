import { appendEvent } from "@/lib/events";
import type {
  ActivityClass,
  AuditEntry,
  Indicator,
  IndicatorState,
  PlatformEvent,
  User,
} from "@/lib/types";

const ACTIVITY_CLASSES: ActivityClass[] = [
  "c2",
  "scanning",
  "phishing_infrastructure",
  "exploit_kit",
  "credential_harvesting",
  "malware_distribution",
  "lateral_movement",
  "exfiltration",
  "ddos",
  "unknown",
];

export interface ApiPatchIndicatorBody {
  description?: string;
  tags?: string[];
  activityClass?: string;
  /** Lifecycle transition. Use "published" to promote, "deprecated" to retire. */
  state?: "published" | "deprecated";
}

function isActivityClass(value: string): value is ActivityClass {
  return ACTIVITY_CLASSES.includes(value as ActivityClass);
}

export function buildIndicatorPatch(input: {
  existing: Indicator;
  body: ApiPatchIndicatorBody;
  actor: Pick<User, "id">;
}):
  | {
      ok: true;
      kind: "curation" | "promote" | "deprecate";
      indicator: Indicator;
      auditEntry: AuditEntry;
      platformEvents: PlatformEvent[];
    }
  | { ok: false; message: string } {
  if (input.body.activityClass !== undefined && !isActivityClass(input.body.activityClass)) {
    return { ok: false, message: "unsupported activityClass" };
  }
  if (input.body.tags !== undefined && !Array.isArray(input.body.tags)) {
    return { ok: false, message: "tags must be an array of strings" };
  }

  const nextState = input.body.state;
  if (nextState === "published" && input.existing.state === "deprecated") {
    return { ok: false, message: "cannot promote a deprecated indicator" };
  }
  if (nextState === "published" && input.existing.state === "published") {
    return { ok: false, message: "indicator is already published" };
  }
  if (nextState === "deprecated" && input.existing.state === "deprecated") {
    return { ok: false, message: "indicator is already deprecated" };
  }

  const now = new Date().toISOString();
  const curated: Indicator = {
    ...input.existing,
    ...(input.body.description !== undefined
      ? { description: input.body.description.trim() || undefined }
      : {}),
    ...(input.body.tags !== undefined
      ? { tags: input.body.tags.map((tag) => String(tag).trim()).filter(Boolean) }
      : {}),
    ...(input.body.activityClass !== undefined
      ? { activityClass: input.body.activityClass as ActivityClass }
      : {}),
  };

  if (nextState === "published") {
    const indicator = { ...curated, state: "published" as IndicatorState };
    const auditEntry: AuditEntry = {
      id: `a_${Math.random().toString(36).slice(2, 10)}`,
      at: now,
      actorId: input.actor.id,
      actorKind: "user",
      action: "indicator.promote",
      resourceKind: "indicator",
      resourceId: input.existing.id,
    };
    const platformEvent = appendEvent([], {
      kind: "indicator.promoted",
      actorId: input.actor.id,
      scope: { kind: "indicator", id: input.existing.id },
      payload: {
        indicatorId: input.existing.id,
        fromState: input.existing.state,
        toState: "published",
      },
    })[0]!;
    return {
      ok: true,
      kind: "promote",
      indicator,
      auditEntry,
      platformEvents: [platformEvent],
    };
  }

  if (nextState === "deprecated") {
    return buildIndicatorDeprecate({
      existing: curated,
      actor: input.actor,
      fromState: input.existing.state,
    });
  }

  const auditEntry: AuditEntry = {
    id: `a_${Math.random().toString(36).slice(2, 10)}`,
    at: now,
    actorId: input.actor.id,
    actorKind: "user",
    action: "indicator.update",
    resourceKind: "indicator",
    resourceId: input.existing.id,
  };

  return {
    ok: true,
    kind: "curation",
    indicator: curated,
    auditEntry,
    platformEvents: [],
  };
}

export function buildIndicatorDeprecate(input: {
  existing: Indicator;
  actor: Pick<User, "id">;
  fromState?: IndicatorState;
}):
  | {
      ok: true;
      kind: "deprecate";
      indicator: Indicator;
      auditEntry: AuditEntry;
      platformEvents: PlatformEvent[];
    }
  | { ok: false; message: string } {
  if (input.existing.state === "deprecated") {
    return { ok: false, message: "indicator is already deprecated" };
  }

  const now = new Date().toISOString();
  const fromState = input.fromState ?? input.existing.state;
  const indicator: Indicator = { ...input.existing, state: "deprecated" };
  const auditEntry: AuditEntry = {
    id: `a_${Math.random().toString(36).slice(2, 10)}`,
    at: now,
    actorId: input.actor.id,
    actorKind: "user",
    action: "indicator.deprecate",
    resourceKind: "indicator",
    resourceId: input.existing.id,
  };
  const platformEvent = appendEvent([], {
    kind: "indicator.deprecated",
    actorId: input.actor.id,
    scope: { kind: "indicator", id: input.existing.id },
    payload: {
      indicatorId: input.existing.id,
      fromState,
      toState: "deprecated",
    },
  })[0]!;

  return {
    ok: true,
    kind: "deprecate",
    indicator,
    auditEntry,
    platformEvents: [platformEvent],
  };
}
