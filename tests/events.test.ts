// Event log foundation — analyst-facing companion to the compliance audit log.
// Freezes the seven contracts from the plan:
//   1. event-worthy mutations emit exactly one PlatformEvent
//   2. payloads carry denormalized context
//   3. eventsFor / eventsSince filter correctly
//   4. eventsRelevantToUser respects role + ownership
//   5. eventsAboutIndicator includes scoped + reference events
//   6. audit and event logs are independent
//   7. EventKind strings are past-tense

import { describe, expect, it } from "vitest";
import { useStore } from "@/lib/store";
import {
  appendEvent,
  eventsAboutIndicator,
  eventsFor,
  eventsRelevantToUser,
  eventsSince,
  formatEventSummary,
  isPastTenseKind,
} from "@/lib/events";
import type {
  Case,
  EventKind,
  Indicator,
  PlatformEvent,
  ServicePrincipal,
  User,
  WebhookSubscription,
} from "@/lib/types";
import { makeEvidence, makeIndicator } from "./fixtures";

const ALL_KINDS: EventKind[] = [
  "indicator.submitted",
  "indicator.promoted",
  "indicator.enriched",
  "case.created",
  "case.state_changed",
  "case.note_added",
  "disposition.received",
  "source.reliability_changed",
  "integration.paused",
  "integration.resumed",
  "service_principal.added",
  "service_principal.revoked",
  "webhook.added",
  "webhook.removed",
  "vulnerability.ingested",
];

// ─────────────────────────────────────────────────────────────────────────────
// Helpers

function snapshotInitial() {
  const state = useStore.getState();
  return {
    events: state.events,
    audit: state.audit,
    eventsCount: state.events.length,
    auditCount: state.audit.length,
  };
}

function emittedSince(snapshotEventCount: number): PlatformEvent[] {
  const current = useStore.getState().events;
  return current.slice(0, current.length - snapshotEventCount);
}

function auditAddedSince(snapshotAuditCount: number): number {
  const current = useStore.getState().audit;
  return current.length - snapshotAuditCount;
}

// ─────────────────────────────────────────────────────────────────────────────
// Contract 7 — past-tense kind names

describe("EventKind naming convention", () => {
  it("uses past-tense verbs for every kind", () => {
    for (const kind of ALL_KINDS) {
      expect(isPastTenseKind(kind), kind).toBe(true);
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Contract 3 — eventsFor / eventsSince filtering

describe("eventsFor", () => {
  const sample: PlatformEvent[] = [
    {
      id: "1",
      at: "2026-05-10T00:00:00.000Z",
      kind: "indicator.submitted",
      actorId: "u_a",
      scope: { kind: "indicator", id: "ind_1" },
      payload: { indicatorId: "ind_1", indicatorType: "ip", valueRedacted: "1.1.1.1", verdictScore: 70 },
    },
    {
      id: "2",
      at: "2026-05-11T00:00:00.000Z",
      kind: "case.created",
      actorId: "u_b",
      scope: { kind: "case", id: "case_1" },
      payload: { caseId: "case_1", indicatorIds: ["ind_1"], severity: "elevated" },
    },
    {
      id: "3",
      at: "2026-05-12T00:00:00.000Z",
      kind: "integration.paused",
      actorId: "u_admin",
      scope: { kind: "integration", id: "int_1" },
      payload: { integrationId: "int_1" },
    },
  ];

  it("filters by kind", () => {
    const out = eventsFor(sample, { kinds: ["case.created"] });
    expect(out).toHaveLength(1);
    expect(out[0].id).toBe("2");
  });

  it("filters by scope kind + id", () => {
    const out = eventsFor(sample, { scopeKind: "integration", scopeId: "int_1" });
    expect(out).toHaveLength(1);
    expect(out[0].kind).toBe("integration.paused");
  });

  it("filters by actor", () => {
    const out = eventsFor(sample, { actorId: "u_b" });
    expect(out).toHaveLength(1);
    expect(out[0].id).toBe("2");
  });

  it("filters by time window (since exclusive)", () => {
    const out = eventsFor(sample, { since: "2026-05-11T00:00:00.000Z" });
    expect(out.map((e) => e.id)).toEqual(["3"]);
  });

  it("combines multiple filters", () => {
    const out = eventsFor(sample, {
      kinds: ["case.created", "indicator.submitted"],
      since: "2026-05-10T00:00:00.000Z",
    });
    expect(out).toHaveLength(1);
    expect(out[0].id).toBe("2");
  });
});

describe("eventsSince", () => {
  it("returns only events strictly after the cursor", () => {
    const cursor = "2026-05-11T00:00:00.000Z";
    const events: PlatformEvent[] = [
      {
        id: "a",
        at: "2026-05-12T00:00:00.000Z",
        kind: "integration.paused",
        scope: { kind: "integration", id: "x" },
        payload: { integrationId: "x" },
      },
      {
        id: "b",
        at: "2026-05-10T00:00:00.000Z",
        kind: "integration.paused",
        scope: { kind: "integration", id: "y" },
        payload: { integrationId: "y" },
      },
    ];
    expect(eventsSince(events, cursor).map((e) => e.id)).toEqual(["a"]);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Contract 5 — eventsAboutIndicator: scoped + reference events

describe("eventsAboutIndicator", () => {
  const events: PlatformEvent[] = [
    {
      id: "1",
      at: "2026-05-10T00:00:00.000Z",
      kind: "indicator.submitted",
      scope: { kind: "indicator", id: "target" },
      payload: { indicatorId: "target", indicatorType: "ip", valueRedacted: "x", verdictScore: 70 },
    },
    {
      id: "2",
      at: "2026-05-11T00:00:00.000Z",
      kind: "disposition.received",
      scope: { kind: "indicator", id: "target" },
      payload: { indicatorId: "target", outcome: "blocked", verdictScoreAtTime: 75 },
    },
    {
      id: "3",
      at: "2026-05-11T00:00:00.000Z",
      kind: "case.created",
      scope: { kind: "case", id: "case_x" },
      payload: { caseId: "case_x", indicatorIds: ["target", "other"], severity: "elevated" },
    },
    {
      id: "4",
      at: "2026-05-11T00:00:00.000Z",
      kind: "integration.paused",
      scope: { kind: "integration", id: "int_x" },
      payload: { integrationId: "int_x" },
    },
  ];

  it("returns scoped events", () => {
    const out = eventsAboutIndicator(events, "target");
    expect(out.map((e) => e.id)).toContain("1");
    expect(out.map((e) => e.id)).toContain("2");
  });

  it("returns events that reference the indicator in payload", () => {
    const out = eventsAboutIndicator(events, "target");
    expect(out.map((e) => e.id)).toContain("3");
  });

  it("excludes unrelated events", () => {
    const out = eventsAboutIndicator(events, "target");
    expect(out.map((e) => e.id)).not.toContain("4");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Contract 4 — eventsRelevantToUser respects role + ownership

describe("eventsRelevantToUser", () => {
  const admin: User = {
    id: "u_admin",
    fullName: "Admin",
    email: "a@example.com",
    role: "admin",
    team: "Security",
  };
  const owner: User = {
    id: "u_owner",
    fullName: "Owner",
    email: "o@example.com",
    role: "user",
    team: "CTI",
  };
  const stranger: User = {
    id: "u_stranger",
    fullName: "Stranger",
    email: "s@example.com",
    role: "user",
    team: "CTI",
  };

  const cases: Case[] = [
    {
      id: "case_owned",
      title: "Owned",
      status: "open",
      severity: "elevated",
      assignedTo: "u_owner",
      createdAt: "2026-05-01T00:00:00Z",
      intelligenceRequirementIds: [],
      indicatorIds: ["ind_owned"],
      summary: "",
    },
  ];

  const indicators: Indicator[] = [
    makeIndicator({ id: "ind_owned", submittedBy: "u_owner" }),
    makeIndicator({ id: "ind_other", submittedBy: "u_stranger" }),
  ];
  const submittedBy = (id: string) => indicators.find((i) => i.id === id)?.submittedBy;

  const events: PlatformEvent[] = [
    {
      id: "src_change",
      at: "2026-05-10T00:00:00Z",
      kind: "source.reliability_changed",
      scope: { kind: "source", id: "src_a" },
      payload: { sourceId: "src_a", from: 0.8, to: 0.85, delta: 0.05 },
    },
    {
      id: "owners_indicator",
      at: "2026-05-11T00:00:00Z",
      kind: "indicator.submitted",
      actorId: "u_owner",
      scope: { kind: "indicator", id: "ind_owned" },
      payload: {
        indicatorId: "ind_owned",
        indicatorType: "ip",
        valueRedacted: "x",
        verdictScore: 70,
      },
    },
    {
      id: "strangers_indicator",
      at: "2026-05-11T00:00:00Z",
      kind: "indicator.submitted",
      actorId: "u_stranger",
      scope: { kind: "indicator", id: "ind_other" },
      payload: {
        indicatorId: "ind_other",
        indicatorType: "ip",
        valueRedacted: "y",
        verdictScore: 60,
      },
    },
    {
      id: "owners_case",
      at: "2026-05-12T00:00:00Z",
      kind: "case.state_changed",
      scope: { kind: "case", id: "case_owned" },
      payload: { caseId: "case_owned", from: "open", to: "in_progress" },
    },
    {
      id: "integration_event",
      at: "2026-05-13T00:00:00Z",
      kind: "integration.paused",
      scope: { kind: "integration", id: "int_x" },
      payload: { integrationId: "int_x" },
    },
    {
      id: "mentions_owner",
      at: "2026-05-14T00:00:00Z",
      kind: "case.note_added",
      scope: { kind: "case", id: "case_other" },
      payload: { caseId: "case_other", noteId: "n_1", mentions: ["u_owner"] },
    },
  ];

  it("owner sees their own indicator + own case + source change + mention", () => {
    const out = eventsRelevantToUser(events, owner, cases, submittedBy);
    const ids = out.map((e) => e.id);
    expect(ids).toContain("src_change");
    expect(ids).toContain("owners_indicator");
    expect(ids).toContain("owners_case");
    expect(ids).toContain("mentions_owner");
    expect(ids).not.toContain("strangers_indicator");
    expect(ids).not.toContain("integration_event");
  });

  it("admin sees every event", () => {
    const out = eventsRelevantToUser(events, admin, cases, submittedBy);
    expect(out).toHaveLength(events.length);
  });

  it("stranger doesn't see the owner's case events", () => {
    const out = eventsRelevantToUser(events, stranger, cases, submittedBy);
    const ids = out.map((e) => e.id);
    expect(ids).not.toContain("owners_case");
    expect(ids).not.toContain("mentions_owner");
    expect(ids).toContain("src_change");
    expect(ids).toContain("strangers_indicator");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Contracts 1, 2, 6 — store mutations emit exactly one event with the right
// shape, and audit + event logs stay independent.

describe("Store mutations emit PlatformEvents", () => {
  it("addIndicator emits indicator.submitted with denormalized payload", () => {
    const before = snapshotInitial();
    const newIndicator = makeIndicator({ id: "ind_new", value: "203.0.113.5" });
    useStore.getState().addIndicator(newIndicator, [makeEvidence({ subjectId: "ind_new" })]);

    const events = emittedSince(before.eventsCount);
    expect(events).toHaveLength(1);
    expect(events[0].kind).toBe("indicator.submitted");
    expect(events[0].scope).toEqual({ kind: "indicator", id: "ind_new" });
    if (events[0].kind === "indicator.submitted") {
      expect(events[0].payload.indicatorId).toBe("ind_new");
      expect(events[0].payload.valueRedacted).toBeTruthy();
    }
    // Audit got exactly one entry too — independence proven.
    expect(auditAddedSince(before.auditCount)).toBe(1);
  });

  it("promoteIndicator emits indicator.promoted with from/to state", () => {
    const indicator = makeIndicator({ id: "ind_to_promote", state: "provisional" });
    useStore.getState().addIndicator(indicator, []);
    const before = snapshotInitial();

    useStore.getState().promoteIndicator("ind_to_promote");

    const events = emittedSince(before.eventsCount);
    const promoteEvents = events.filter((e) => e.kind === "indicator.promoted");
    expect(promoteEvents).toHaveLength(1);
    const promoted = promoteEvents[0];
    if (promoted.kind === "indicator.promoted") {
      expect(promoted.payload.fromState).toBe("provisional");
      expect(promoted.payload.toState).toBe("published");
    }
    expect(auditAddedSince(before.auditCount)).toBe(1);
  });

  it("addCase emits case.created with indicatorIds + severity", () => {
    const before = snapshotInitial();
    const newCase: Case = {
      id: "case_new",
      title: "Test case",
      status: "open",
      severity: "critical",
      assignedTo: "u_priya",
      createdAt: new Date().toISOString(),
      intelligenceRequirementIds: [],
      indicatorIds: ["ind_x", "ind_y"],
      summary: "",
    };
    useStore.getState().addCase(newCase);

    const events = emittedSince(before.eventsCount);
    expect(events).toHaveLength(1);
    expect(events[0].kind).toBe("case.created");
    if (events[0].kind === "case.created") {
      expect(events[0].payload.indicatorIds).toEqual(["ind_x", "ind_y"]);
      expect(events[0].payload.severity).toBe("critical");
    }
    expect(auditAddedSince(before.auditCount)).toBe(1);
  });

  it("updateCase emits case.state_changed only when status actually changes", () => {
    const original: Case = {
      id: "case_ss",
      title: "x",
      status: "open",
      severity: "elevated",
      assignedTo: "u_priya",
      createdAt: new Date().toISOString(),
      intelligenceRequirementIds: [],
      indicatorIds: [],
      summary: "",
    };
    useStore.getState().addCase(original);
    const before = snapshotInitial();

    // No status change → no state_changed event
    useStore.getState().updateCase("case_ss", { summary: "tweaked" });
    let events = emittedSince(before.eventsCount);
    expect(events.filter((e) => e.kind === "case.state_changed")).toHaveLength(0);

    // Status change → exactly one
    useStore.getState().updateCase("case_ss", { status: "resolved_true_positive" });
    events = emittedSince(before.eventsCount);
    const stateChanges = events.filter((e) => e.kind === "case.state_changed");
    expect(stateChanges).toHaveLength(1);
    if (stateChanges[0].kind === "case.state_changed") {
      expect(stateChanges[0].payload.from).toBe("open");
      expect(stateChanges[0].payload.to).toBe("resolved_true_positive");
    }
  });

  it("updateCase emits case.note_added when a new note appears", () => {
    const original: Case = {
      id: "case_note",
      title: "x",
      status: "open",
      severity: "routine",
      assignedTo: "u_priya",
      createdAt: new Date().toISOString(),
      intelligenceRequirementIds: [],
      indicatorIds: [],
      summary: "",
      notes: [],
    };
    useStore.getState().addCase(original);
    const before = snapshotInitial();

    useStore.getState().updateCase("case_note", {
      notes: [
        {
          id: "n_new",
          at: new Date().toISOString(),
          authorId: "u_priya",
          body: "@u_kira check this",
          mentions: ["u_kira"],
        },
      ],
    });

    const events = emittedSince(before.eventsCount);
    const noteEvents = events.filter((e) => e.kind === "case.note_added");
    expect(noteEvents).toHaveLength(1);
    if (noteEvents[0].kind === "case.note_added") {
      expect(noteEvents[0].payload.mentions).toEqual(["u_kira"]);
    }
  });

  it("pauseIntegration / resumeIntegration each emit one event", () => {
    const before = snapshotInitial();
    useStore.getState().pauseIntegration("int_splunk");
    useStore.getState().resumeIntegration("int_splunk");

    const events = emittedSince(before.eventsCount);
    expect(events.filter((e) => e.kind === "integration.paused")).toHaveLength(1);
    expect(events.filter((e) => e.kind === "integration.resumed")).toHaveLength(1);
  });

  it("addServicePrincipal + revokeServicePrincipal each emit one event", () => {
    const sp: ServicePrincipal = {
      id: "sp_test",
      name: "test",
      purpose: "test",
      role: "user",
      status: "active",
      createdAt: new Date().toISOString(),
      createdBy: "u_kira",
      callsLast7d: 0,
    };
    const before = snapshotInitial();
    useStore.getState().addServicePrincipal(sp);
    useStore.getState().revokeServicePrincipal("sp_test");

    const events = emittedSince(before.eventsCount);
    expect(events.filter((e) => e.kind === "service_principal.added")).toHaveLength(1);
    expect(events.filter((e) => e.kind === "service_principal.revoked")).toHaveLength(1);
  });

  it("addWebhook + removeWebhook each emit one event", () => {
    const hook: WebhookSubscription = {
      id: "wh_test",
      name: "test",
      url: "https://example.com",
      events: ["indicator.created"],
      status: "active",
      createdAt: new Date().toISOString(),
      createdBy: "u_kira",
      deliveriesLast24h: 0,
      failuresLast24h: 0,
      signingSecretSet: true,
    };
    const before = snapshotInitial();
    useStore.getState().addWebhook(hook);
    useStore.getState().removeWebhook("wh_test");

    const events = emittedSince(before.eventsCount);
    expect(events.filter((e) => e.kind === "webhook.added")).toHaveLength(1);
    expect(events.filter((e) => e.kind === "webhook.removed")).toHaveLength(1);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Sanity — appendEvent + formatEventSummary

describe("appendEvent + formatEventSummary", () => {
  it("appendEvent prepends and fills id + at", () => {
    const out = appendEvent([], {
      kind: "integration.paused",
      scope: { kind: "integration", id: "int_z" },
      payload: { integrationId: "int_z" },
    });
    expect(out).toHaveLength(1);
    expect(out[0].id).toMatch(/^ev_/);
    expect(out[0].at).toBeTruthy();
  });

  it("formatEventSummary produces a non-empty string for every kind", () => {
    const samples: PlatformEvent[] = [
      {
        id: "1",
        at: "x",
        kind: "indicator.submitted",
        scope: { kind: "indicator", id: "i" },
        payload: { indicatorId: "i", indicatorType: "ip", valueRedacted: "1.1.1.1", verdictScore: 65 },
      },
      {
        id: "2",
        at: "x",
        kind: "source.reliability_changed",
        scope: { kind: "source", id: "s" },
        payload: { sourceId: "s", from: 0.8, to: 0.85, delta: 0.05 },
      },
      {
        id: "3",
        at: "x",
        kind: "disposition.received",
        scope: { kind: "indicator", id: "i" },
        payload: { indicatorId: "i", outcome: "blocked", verdictScoreAtTime: 80 },
      },
    ];
    for (const event of samples) {
      const summary = formatEventSummary(event);
      expect(summary.length).toBeGreaterThan(5);
    }
  });
});
