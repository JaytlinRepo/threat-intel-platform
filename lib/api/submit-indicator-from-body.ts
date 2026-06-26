import { DEMO_ANALYST_SOURCE_ID } from "@/lib/demo-session";
import { appendEvent } from "@/lib/events";
import type {
  ActivityClass,
  AuditEntry,
  Evidence,
  Indicator,
  IndicatorType,
  PlatformEvent,
  Sensitivity,
  SubmissionDraft,
  User,
  ValidationFinding,
} from "@/lib/types";
import {
  activityTagsForDraft,
  resolveActivityClassFromTags,
} from "@/lib/submission/activity-tags";
import { normalizeIndicatorValue } from "@/lib/indicator-normalize";
import { canProceed, validateSchema } from "@/lib/validation";

function redactValue(value: string): string {
  if (value.length <= 8) return "***";
  return `${value.slice(0, 4)}…${value.slice(-4)}`;
}

const INDICATOR_TYPES: IndicatorType[] = [
  "ip",
  "domain",
  "url",
  "hash_sha256",
  "hash_md5",
  "email",
];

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

const SENSITIVITIES: Sensitivity[] = [
  "TLP:CLEAR",
  "TLP:GREEN",
  "TLP:AMBER",
  "TLP:AMBER+STRICT",
  "TLP:RED",
];

export interface ApiSubmitIndicatorBody {
  type: string;
  value: string;
  activityClass: string;
  sensitivity: string;
  context: string;
  sourceOfObservation?: string;
  description?: string;
  tags?: string[];
}

export type ApiSubmitIndicatorResult =
  | {
      ok: true;
      indicator: Indicator;
      evidence: Evidence[];
      auditEntry: AuditEntry;
      platformEvent: PlatformEvent;
    }
  | { ok: false; errors: ValidationFinding[] }
  | { ok: false; errors: { code: string; message: string }[] };

function isIndicatorType(value: string): value is IndicatorType {
  return INDICATOR_TYPES.includes(value as IndicatorType);
}

function isActivityClass(value: string): value is ActivityClass {
  return ACTIVITY_CLASSES.includes(value as ActivityClass);
}

function isSensitivity(value: string): value is Sensitivity {
  return SENSITIVITIES.includes(value as Sensitivity);
}

export function buildIndicatorSubmission(input: {
  body: ApiSubmitIndicatorBody;
  actor: Pick<User, "id" | "qualityScore">;
}): ApiSubmitIndicatorResult {
  const fieldErrors: { code: string; message: string }[] = [];

  if (!isIndicatorType(input.body.type)) {
    fieldErrors.push({ code: "invalid_type", message: "Unsupported indicator type." });
  }
  if (
    !input.body.tags?.length &&
    (!input.body.activityClass || !isActivityClass(input.body.activityClass))
  ) {
    fieldErrors.push({
      code: "invalid_activity_class",
      message: "Unsupported activity classification.",
    });
  }
  if (!isSensitivity(input.body.sensitivity)) {
    fieldErrors.push({ code: "invalid_sensitivity", message: "Unsupported sensitivity label." });
  }

  const activityTags = activityTagsForDraft(
    input.body.tags?.length
      ? input.body.tags
      : input.body.activityClass
        ? [input.body.activityClass]
        : []
  );

  if (activityTags.length === 0) {
    fieldErrors.push({
      code: "invalid_activity_class",
      message: "At least one activity tag is required.",
    });
  }

  if (fieldErrors.length > 0) {
    return { ok: false, errors: fieldErrors };
  }

  const draft: SubmissionDraft = {
    indicatorType: input.body.type as IndicatorType,
    value: normalizeIndicatorValue(input.body.type as IndicatorType, input.body.value),
    sourceOfObservation: (input.body.sourceOfObservation ??
      "manual_research") as SubmissionDraft["sourceOfObservation"],
    contextOfObservation: input.body.context.trim(),
    activityTags,
    corroboratingEvidence: "",
    sensitivity: input.body.sensitivity as Sensitivity,
  };

  const findings = validateSchema(draft);
  if (!canProceed(findings)) {
    return { ok: false, errors: findings };
  }

  const id = `ind_${Math.random().toString(36).slice(2, 8)}`;
  const now = new Date().toISOString();
  const internalObservation = ["siem_alert", "edr_detection"].includes(
    draft.sourceOfObservation
  );

  const indicator: Indicator = {
    id,
    type: draft.indicatorType,
    value: draft.value,
    state: "provisional",
    createdAt: now,
    submittedBy: input.actor.id,
    sensitivity: draft.sensitivity,
    activityClass: resolveActivityClassFromTags(activityTags),
    tags: activityTags,
    threatGroupIds: [],
    campaignIds: [],
    internalObservation,
    internalObservationCount: internalObservation ? 1 : undefined,
    isMassScanner: false,
    description: input.body.description?.trim() || undefined,
  };

  const evidence: Evidence = {
    id: `ev_${Math.random().toString(36).slice(2, 8)}`,
    subjectId: id,
    subjectKind: "indicator",
    claimType: "human_analyst_assertion",
    claimValue: draft.contextOfObservation,
    sourceId: DEMO_ANALYST_SOURCE_ID,
    sourceConfidence: input.actor.qualityScore ?? 0.7,
    observedAt: now,
    assertedAt: now,
    isTransitive: false,
    chainOfCustody: [{ at: now, by: input.actor.id, action: "api_submitted" }],
    signal: "supporting",
  };

  const auditEntry: AuditEntry = {
    id: `a_${Math.random().toString(36).slice(2, 10)}`,
    at: now,
    actorId: input.actor.id,
    actorKind: "user",
    action: "indicator.submit",
    resourceKind: "indicator",
    resourceId: id,
  };

  const platformEvent = appendEvent([], {
    kind: "indicator.submitted",
    actorId: input.actor.id,
    scope: { kind: "indicator", id },
    payload: {
      indicatorId: id,
      indicatorType: indicator.type,
      valueRedacted: redactValue(indicator.value),
      verdictScore: 50,
    },
  })[0]!;

  return {
    ok: true,
    indicator,
    evidence: [evidence],
    auditEntry,
    platformEvent,
  };
}
