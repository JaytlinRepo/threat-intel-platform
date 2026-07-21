"use client";

// Activity — the platform event log surface. Logs are a utility; they live
// here under My Account rather than on Home (decision: keep Home focused on
// analyst work, not changelog content). URL-driven so deep links from entity
// records land in a pre-filtered view.

import { Suspense, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useStore } from "@/lib/store";
import { useCurrentUser } from "@/components/profile/use-current-user";
import {
  eventsAboutIndicator,
  eventsFor,
  eventsRelevantToUser,
  type EventFilter,
} from "@/lib/events";
import type { EventKind, EventScopeKind } from "@/lib/types";
import { ActivityRow } from "@/components/activity/activity-row";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { Activity } from "lucide-react";

const KIND_LABELS: { value: EventKind; label: string }[] = [
  { value: "indicator.submitted", label: "Indicator submitted" },
  { value: "indicator.promoted", label: "Indicator promoted" },
  { value: "indicator.enriched", label: "Indicator enriched" },
  { value: "case.created", label: "Case created" },
  { value: "case.state_changed", label: "Case status changed" },
  { value: "case.note_added", label: "Case note added" },
  { value: "disposition.received", label: "Disposition received" },
  { value: "source.reliability_changed", label: "Source reliability changed" },
  { value: "integration.paused", label: "Integration paused" },
  { value: "integration.resumed", label: "Integration resumed" },
  { value: "service_principal.added", label: "Service principal added" },
  { value: "service_principal.revoked", label: "Service principal revoked" },
  { value: "webhook.added", label: "Webhook added" },
  { value: "webhook.removed", label: "Webhook removed" },
  { value: "vulnerability.ingested", label: "Vulnerability ingested" },
];

const WINDOW_OPTIONS: { value: string; label: string; hours: number | null }[] = [
  { value: "24h", label: "Last 24 hours", hours: 24 },
  { value: "7d", label: "Last 7 days", hours: 24 * 7 },
  { value: "30d", label: "Last 30 days", hours: 24 * 30 },
  { value: "all", label: "All time", hours: null },
];

const ACTIVITY_DISPLAY_LIMIT = 100;

export default function ActivityPage() {
  return (
    <Suspense fallback={<ActivityFallback />}>
      <ActivityBody />
    </Suspense>
  );
}

function ActivityFallback() {
  return (
    <div className="space-y-6">
      <header>
        <div className="flex items-center gap-2 text-[12px] uppercase tracking-[0.18em] text-foreground/70">
          <Activity className="h-3.5 w-3.5" />
          Activity
        </div>
        <h2 className="mt-1 text-[20px] font-medium tracking-tight text-foreground">
          What&apos;s been happening
        </h2>
      </header>
      <div className="rounded-xl border border-foreground/10 bg-card p-8 text-center text-[14px] text-foreground/70">
        Loading activity…
      </div>
    </div>
  );
}

function ActivityBody() {
  const router = useRouter();
  const params = useSearchParams();
  const events = useStore((s) => s.events);
  const cases = useStore((s) => s.cases);
  const indicators = useStore((s) => s.indicators);
  const users = useStore((s) => s.users);
  const currentUser = useCurrentUser();

  const isAdmin = currentUser?.role === "admin";

  const selectedKinds = useMemo(
    () => (params.get("kind")?.split(",").filter(Boolean) as EventKind[]) ?? [],
    [params]
  );
  const scopeKind = (params.get("scope") as EventScopeKind | null) ?? undefined;
  const scopeId = params.get("id") ?? undefined;
  const windowKey = params.get("window") ?? "7d";
  const showAll = isAdmin && params.get("all") === "1";

  const filtered = useMemo(() => {
    if (!currentUser) return [];
    const submittedByByIndicatorId = new Map(
      indicators.map((indicator) => [indicator.id, indicator.submittedBy] as const)
    );
    let base = showAll
      ? events
      : eventsRelevantToUser(
          events,
          currentUser,
          cases,
          (id) => submittedByByIndicatorId.get(id)
        );

    if (scopeKind === "indicator" && scopeId) {
      base = eventsAboutIndicator(base, scopeId);
    }

    const window = WINDOW_OPTIONS.find((w) => w.value === windowKey) ?? WINDOW_OPTIONS[1];
    const since = window.hours
      ? new Date(Date.now() - window.hours * 3600 * 1000).toISOString()
      : undefined;
    const filter: EventFilter = {
      kinds: selectedKinds.length ? selectedKinds : undefined,
      scopeKind: scopeKind && scopeKind !== "indicator" ? scopeKind : undefined,
      scopeId: scopeKind && scopeKind !== "indicator" ? scopeId : undefined,
      since,
    };
    return eventsFor(base, filter);
  }, [events, currentUser, cases, indicators, scopeKind, scopeId, windowKey, selectedKinds, showAll]);

  const displayed = useMemo(
    () => filtered.slice(0, ACTIVITY_DISPLAY_LIMIT),
    [filtered]
  );
  function updateParam(name: string, value: string | undefined) {
    const next = new URLSearchParams(params.toString());
    if (value === undefined || value === "") next.delete(name);
    else next.set(name, value);
    router.replace(`/profile/activity?${next.toString()}`, { scroll: false });
  }

  function toggleKind(kind: EventKind) {
    const set = new Set(selectedKinds);
    if (set.has(kind)) set.delete(kind);
    else set.add(kind);
    updateParam("kind", set.size ? [...set].join(",") : undefined);
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-[12px] uppercase tracking-[0.18em] text-foreground/70">
            <Activity className="h-3.5 w-3.5" />
            Activity
          </div>
          <div className="mt-1 flex items-center gap-2">
            <h2 className="text-[20px] font-medium tracking-tight text-foreground">
              What&apos;s been happening
            </h2>
            <TooltipInfo>
              Chronological log of platform events relevant to you.
              {isAdmin ? " As an admin, you can also see every event in the tenant." : ""}
            </TooltipInfo>
          </div>
        </div>
        <div className="text-[12px] text-foreground/70">
          <span className="font-mono tabular-nums text-foreground">{displayed.length}</span>
          {filtered.length > displayed.length ? (
            <>
              {" "}
              of <span className="font-mono tabular-nums text-foreground">{filtered.length}</span>
            </>
          ) : null}{" "}
          event
          {filtered.length === 1 ? "" : "s"}
        </div>
      </header>

      {scopeKind && scopeId && (
        <div className="flex items-center gap-2 rounded-md border border-foreground/30 bg-foreground/[0.03] px-3 py-2 text-[13px] text-foreground">
          <span>
            Scoped to {scopeKind} <span className="font-mono">{scopeId}</span>
          </span>
          <button
            onClick={() => {
              const next = new URLSearchParams(params.toString());
              next.delete("scope");
              next.delete("id");
              router.replace(`/profile/activity?${next.toString()}`, { scroll: false });
            }}
            className="ml-auto text-[12px] text-foreground/70 hover:text-foreground"
          >
            Clear scope
          </button>
        </div>
      )}

      <section className="rounded-xl border border-foreground/10 bg-card p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12px] uppercase tracking-widest text-foreground/70">Window</span>
          <div className="flex flex-wrap gap-1">
            {WINDOW_OPTIONS.map((w) => (
              <button
                key={w.value}
                onClick={() => updateParam("window", w.value === "7d" ? undefined : w.value)}
                className={
                  "rounded-full border px-2.5 py-1 text-[13px] " +
                  (windowKey === w.value
                    ? "border-foreground/40 bg-foreground/[0.05] dark:bg-black/30 text-foreground"
                    : "border-foreground/10 text-foreground/70 hover:border-foreground/20")
                }
              >
                {w.label}
              </button>
            ))}
          </div>
          {isAdmin && (
            <label className="ml-auto inline-flex items-center gap-2 text-[13px] text-foreground/70 cursor-pointer">
              <input
                type="checkbox"
                checked={showAll}
                onChange={(e) => updateParam("all", e.target.checked ? "1" : undefined)}
                className="accent-foreground"
              />
              Show every event (admin)
            </label>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12px] uppercase tracking-widest text-foreground/70">Kind</span>
          <div className="flex flex-wrap gap-1">
            {KIND_LABELS.map((k) => {
              const active = selectedKinds.includes(k.value);
              return (
                <button
                  key={k.value}
                  onClick={() => toggleKind(k.value)}
                  className={
                    "rounded-full border px-2.5 py-1 text-[12px] " +
                    (active
                      ? "border-foreground/40 bg-foreground/[0.05] dark:bg-black/30 text-foreground"
                      : "border-foreground/10 text-foreground/70 hover:border-foreground/20")
                  }
                >
                  {k.label}
                </button>
              );
            })}
            {selectedKinds.length > 0 && (
              <button
                onClick={() => updateParam("kind", undefined)}
                className="rounded-full border border-foreground/10 px-2.5 py-1 text-[12px] text-foreground/70 hover:text-foreground"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      </section>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-foreground/15 p-8 text-center">
          <p className="text-[14px] text-foreground/70">
            No events match these filters.{" "}
            {windowKey !== "all" && "Try widening the time window or clearing the kind filter."}
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {displayed.map((event) => (
            <li key={event.id}>
              <ActivityRow event={event} users={users} />
            </li>
          ))}
        </ul>
      )}    </div>
  );
}
