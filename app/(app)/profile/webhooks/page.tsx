"use client";

// Webhook subscriptions — outbound notifications for state changes.
// Customer endpoints subscribe to specific event types; we sign payloads with
// the per-tenant PLATFORM_WEBHOOK_SIGNING_SECRET so receivers can verify.
//
// Each subscription row shows: name, URL, subscribed events, delivery/failure
// counts, and a status pill. Create flow is inline. Remove is destructive but
// the audit trail keeps the history.

import { useState } from "react";
import { useStore } from "@/lib/store";
import type { WebhookEventType, WebhookSubscription } from "@/lib/types";
import { ProfileAdminDenied, PROFILE_ADMIN_ONLY_MESSAGE } from "@/components/profile/profile-detail-shared";
import { useIsAdmin } from "@/components/profile/use-current-user";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { relativeTime } from "@/lib/utils";
import {
  CheckCircle2,
  CircleAlert,
  PauseCircle,
  PlusCircle,
  Trash2,
  Webhook,
} from "lucide-react";

const ALL_EVENTS: { kind: WebhookEventType; label: string; description: string }[] = [
  {
    kind: "indicator.created",
    label: "Indicator created",
    description: "A new indicator was submitted and stored.",
  },
  {
    kind: "indicator.promoted",
    label: "Indicator promoted",
    description: "Indicator moved from draft to published.",
  },
  {
    kind: "indicator.deprecated",
    label: "Indicator deprecated",
    description: "Indicator was deprecated or expired out of the active set.",
  },
  {
    kind: "evidence.added",
    label: "Evidence added",
    description: "New evidence attached to an indicator.",
  },
  {
    kind: "verdict.computed",
    label: "Verdict computed",
    description: "First-time verdict scoring completed.",
  },
  {
    kind: "verdict.recomputed",
    label: "Verdict recomputed",
    description: "Verdict was re-scored (new evidence, source reliability change).",
  },
  {
    kind: "disposition.updated",
    label: "Disposition updated",
    description: "Closed-loop disposition changed (blocked, bypassed, etc.).",
  },
  {
    kind: "case.created",
    label: "Case created",
    description: "A new case was opened.",
  },
  {
    kind: "case.closed",
    label: "Case closed",
    description: "A case was closed and resolved.",
  },
  {
    kind: "source.reliability_changed",
    label: "Source reliability changed",
    description: "A source's reliability tier was adjusted.",
  },
];

export default function WebhooksPage() {
  const isAdmin = useIsAdmin();
  const webhooks = useStore((s) => s.webhooks);
  const add = useStore((s) => s.addWebhook);
  const remove = useStore((s) => s.removeWebhook);
  const currentUserId = useStore((s) => s.currentUserId);

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [selectedEvents, setSelectedEvents] = useState<Set<WebhookEventType>>(new Set());

  function toggleEvent(e: WebhookEventType) {
    setSelectedEvents((prev) => {
      const next = new Set(prev);
      if (next.has(e)) next.delete(e);
      else next.add(e);
      return next;
    });
  }

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !url.trim() || selectedEvents.size === 0) return;
    const w: WebhookSubscription = {
      id: `wh_${Math.random().toString(36).slice(2, 8)}`,
      name: name.trim(),
      url: url.trim(),
      events: [...selectedEvents],
      status: "active",
      createdAt: new Date().toISOString(),
      createdBy: currentUserId,
      deliveriesLast24h: 0,
      failuresLast24h: 0,
      signingSecretSet: true,
    };
    add(w);
    setName("");
    setUrl("");
    setSelectedEvents(new Set());
    setShowForm(false);
  }

  if (!isAdmin) {
    return <ProfileAdminDenied message={PROFILE_ADMIN_ONLY_MESSAGE} />;
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-center gap-2">
          <h2 className="text-[18px] font-medium tracking-tight text-foreground">
            Webhooks
          </h2>
          <TooltipInfo>
            Outbound notifications when platform state changes. Payloads are HMAC-signed using the
            tenant&apos;s{" "}
            <code className="rounded bg-foreground/[0.04] dark:bg-black/20 px-1 py-0.5 text-[12px] font-mono">
              PLATFORM_WEBHOOK_SIGNING_SECRET
            </code>
            ; receivers verify with the matching header.
          </TooltipInfo>
        </div>
        {!showForm && (
          <button
            onClick={() => setShowForm(true)}
            className="inline-flex items-center gap-2 rounded-full border border-foreground/30 px-4 py-1.5 text-[14px] font-medium text-foreground transition-colors hover:border-foreground/60"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            New webhook
          </button>
        )}
      </header>

      {/* Inline form */}
      {showForm && (
        <form onSubmit={handleCreate} className="rounded-xl border border-foreground/10 bg-card p-5 space-y-4">
          <h3 className="text-[15px] font-medium text-foreground">Create webhook subscription</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-[12px] uppercase tracking-widest text-foreground/70">
                Name
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., SIEM correlator"
                className="mt-1 block w-full rounded-md border border-foreground/10 bg-foreground/[0.05] dark:bg-black/30 px-2.5 py-1.5 text-[14px] text-foreground placeholder:text-foreground/60 focus:border-foreground/30 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="text-[12px] uppercase tracking-widest text-foreground/70">
                URL
              </label>
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                type="url"
                placeholder="https://hooks.example.com/intellescope"
                className="mt-1 block w-full rounded-md border border-foreground/10 bg-foreground/[0.05] dark:bg-black/30 px-2.5 py-1.5 text-[14px] font-mono text-foreground placeholder:text-foreground/60 focus:border-foreground/30 focus:outline-none"
                required
              />
            </div>
          </div>

          <div>
            <label className="text-[12px] uppercase tracking-widest text-foreground/70">
              Events ({selectedEvents.size} selected)
            </label>
            <ul className="mt-2 grid grid-cols-1 md:grid-cols-2 gap-1.5">
              {ALL_EVENTS.map((e) => {
                const checked = selectedEvents.has(e.kind);
                return (
                  <li key={e.kind}>
                    <label
                      className={
                        "flex cursor-pointer items-start gap-2 rounded-md border p-2.5 transition-colors " +
                        (checked
                          ? "border-foreground/40 bg-foreground/[0.04] dark:bg-black/20"
                          : "border-foreground/10 hover:border-foreground/20 hover:bg-foreground/[0.02]")
                      }
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleEvent(e.kind)}
                        className="mt-0.5 accent-foreground"
                      />
                      <div className="min-w-0">
                        <div className="font-mono text-[13px] text-foreground">{e.kind}</div>
                        <div className="text-[12px] text-foreground/70">{e.description}</div>
                      </div>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-[14px] text-foreground/70 hover:text-foreground"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={selectedEvents.size === 0}
              className="inline-flex items-center gap-1.5 rounded-full border border-foreground/30 bg-foreground/[0.03] px-4 py-1.5 text-[14px] font-medium text-foreground hover:border-foreground/60 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Webhook className="h-3 w-3" />
              Create subscription
            </button>
          </div>
        </form>
      )}

      {/* List */}
      <ul className="space-y-2">
        {webhooks.length === 0 && (
          <li className="rounded-lg border border-dashed border-foreground/10 p-8 text-center text-[14px] text-foreground/70">
            No webhook subscriptions yet.
          </li>
        )}
        {webhooks.map((w) => (
          <WebhookRow key={w.id} hook={w} onRemove={() => remove(w.id)} />
        ))}
      </ul>
    </div>
  );
}

function WebhookRow({ hook: w, onRemove }: { hook: WebhookSubscription; onRemove: () => void }) {
  return (
    <li className="rounded-xl border border-foreground/10 bg-card p-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[14px] font-medium text-foreground">{w.name}</span>
            <StatusBadge status={w.status} />
          </div>
          <div className="mt-1 truncate font-mono text-[13px] text-foreground/70">{w.url}</div>
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
            {w.events.map((e, index) => (
              <span key={e} className="inline-flex items-center gap-2">
                {index > 0 && <span className="text-foreground/35">·</span>}
                <span className="font-mono text-[12px] text-[hsl(var(--brand-cyan))]/85">{e}</span>
              </span>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-foreground/70">
            <span>Created {relativeTime(w.createdAt)}</span>
            {w.lastDeliveredAt && (
              <>
                <span className="text-foreground/55">·</span>
                <span>Last delivery {relativeTime(w.lastDeliveredAt)}</span>
              </>
            )}
          </div>
        </div>
        <div className="flex items-center gap-5">
          <div className="text-right">
            <div className="font-mono text-[14px] tabular-nums text-foreground">
              {w.deliveriesLast24h.toLocaleString()}
            </div>
            <div className="text-[11px] uppercase tracking-widest text-foreground/65">
              delivered · 24h
            </div>
          </div>
          {w.failuresLast24h > 0 && (
            <div className="text-right">
              <div className="font-mono text-[14px] tabular-nums text-amber-800 dark:text-amber-300">
                {w.failuresLast24h.toLocaleString()}
              </div>
              <div className="text-[11px] uppercase tracking-widest text-amber-300/85">
                failed · 24h
              </div>
            </div>
          )}
          <button
            onClick={onRemove}
            className="inline-flex items-center gap-1.5 rounded-full border border-foreground/15 bg-foreground/[0.03] px-3 py-1.5 text-[13px] text-foreground hover:border-red-400/30 hover:text-red-700 dark:hover:text-red-300"
          >
            <Trash2 className="h-3 w-3" />
            Remove
          </button>
        </div>
      </div>
    </li>
  );
}

function StatusBadge({ status }: { status: WebhookSubscription["status"] }) {
  const map = {
    active: {
      cls: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
      label: "Active",
      icon: CheckCircle2,
    },
    paused: {
      cls: "border-foreground/15 bg-foreground/[0.04] dark:bg-black/20 text-foreground/70",
      label: "Paused",
      icon: PauseCircle,
    },
    failing: {
      cls: "border-amber-400/30 bg-amber-400/10 text-amber-800 dark:text-amber-300",
      label: "Failing",
      icon: CircleAlert,
    },
  } as const;
  const m = map[status];
  const Icon = m.icon;
  return (
    <span
      className={
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[12px] uppercase tracking-widest " +
        m.cls
      }
    >
      <Icon className="h-2.5 w-2.5" />
      {m.label}
    </span>
  );
}
