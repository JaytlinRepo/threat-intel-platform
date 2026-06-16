"use client";

// Audit destination — singleton per tenant. Where the platform mirrors every
// audit event so the customer owns their own copy. Default is Azure Log
// Analytics; switching is mocked.

import { useStore } from "@/lib/store";
import { StatusPill } from "@/components/integrations/status-pill";
import { relativeTime } from "@/lib/utils";
import { CheckCircle2, Database, ScrollText } from "lucide-react";

const KIND_LABEL: Record<string, { name: string; vendor: string }> = {
  azure_log_analytics: { name: "Azure Log Analytics", vendor: "Microsoft" },
  splunk_hec: { name: "Splunk HEC", vendor: "Splunk" },
  aws_cloudwatch: { name: "AWS CloudWatch Logs", vendor: "Amazon" },
  datadog: { name: "Datadog", vendor: "Datadog" },
};

export default function AuditDestinationPage() {
  const ad = useStore((s) => s.auditDestination);
  const recentAudit = useStore((s) => s.audit.slice(0, 8));
  const meta = KIND_LABEL[ad.kind];

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[18px] font-medium tracking-tight text-[#D6D8D8]">
            Audit destination
          </h2>
          <p className="mt-1 max-w-2xl text-[15px] text-[#D6D8D8]/70">
            Where the platform mirrors every audit event in near real-time. The customer
            owns their own copy — the platform's audit log is a redundant convenience.
            Retention beyond ours lives entirely in your destination.
          </p>
        </div>
        <button
          disabled
          title="Available in production — requires customer-side workspace credentials."
          className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-[14px] text-[#D6D8D8]/65"
        >
          Change destination
        </button>
      </header>

      {/* Destination summary */}
      <section className="rounded-xl border border-white/10 bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Database className="h-4 w-4 text-[#D6D8D8]/70" />
              <h3 className="text-[14px] font-medium text-[#D6D8D8]">{meta.name}</h3>
              <StatusPill status={ad.status} />
            </div>
            <p className="mt-1 text-[13px] text-[#D6D8D8]/70">{meta.vendor}</p>
          </div>
          <div className="text-right text-[13px] text-[#D6D8D8]/70">
            {ad.lastEventAt && <div>Last event {relativeTime(ad.lastEventAt)}</div>}
            <div className="mt-0.5 font-mono uppercase tracking-widest text-[11px]">{ad.kind}</div>
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3 text-[14px]">
          {ad.workspaceId && (
            <Field
              label="Workspace ID"
              value={<span className="font-mono text-[13px] text-[#D6D8D8]">{ad.workspaceId}</span>}
            />
          )}
          {ad.endpoint && (
            <Field
              label="Endpoint"
              value={<span className="font-mono text-[13px] text-[#D6D8D8]">{ad.endpoint}</span>}
            />
          )}
          <Field
            label="Retention"
            value={
              <span className="font-mono text-[14px] text-[#D6D8D8]">
                {ad.retentionDays} days
              </span>
            }
          />
          <Field label="Configured" value={relativeTime(ad.configuredAt)} />
        </dl>
      </section>

      {/* Mirror health */}
      <section className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <MetricTile
          label="Events · 24h"
          value={ad.eventsLast24h.toLocaleString()}
          icon={ScrollText}
        />
        <MetricTile
          label="Failures · 24h"
          value={ad.failuresLast24h.toLocaleString()}
          tone={ad.failuresLast24h > 0 ? "amber" : "default"}
        />
        <MetricTile
          label="Delivery"
          value={
            ad.eventsLast24h === 0
              ? "—"
              : `${(
                  ((ad.eventsLast24h - ad.failuresLast24h) / ad.eventsLast24h) *
                  100
                ).toFixed(2)}%`
          }
          tone="default"
        />
      </section>

      {/* What we ship */}
      <section className="rounded-xl border border-white/5 bg-card/40 p-5">
        <h3 className="text-[15px] font-medium text-[#D6D8D8]">What we ship</h3>
        <p className="mt-1 text-[13px] text-[#D6D8D8]/70">
          Every audit event is mirrored to the destination with the original timestamp, actor,
          action, and resource. PII inside payloads is redacted before ship; raw evidence is
          referenced by ID, not embedded.
        </p>
        <ul className="mt-4 space-y-2 text-[14px] text-[#D6D8D8]/70">
          <Bullet>Actor (user or service principal) + IP + session ID</Bullet>
          <Bullet>Action verb (e.g., <code className="rounded bg-white/[0.04] px-1 font-mono text-[13px] text-[#D6D8D8]/80">indicator.promote</code>)</Bullet>
          <Bullet>Resource kind + ID + version</Bullet>
          <Bullet>Before/after state diff (for mutations)</Bullet>
          <Bullet>Per-tenant signing key on every record — receivers can verify provenance</Bullet>
        </ul>
      </section>

      {/* Recent local audit (preview of what's mirrored) */}
      <section className="rounded-xl border border-white/10 bg-card p-5">
        <div className="flex items-baseline justify-between">
          <div>
            <h3 className="text-[15px] font-medium text-[#D6D8D8]">Recent events (sample)</h3>
            <p className="mt-0.5 text-[13px] text-[#D6D8D8]/70">
              The same payloads mirrored to your destination.
            </p>
          </div>
          <a
            href="/profile/audit"
            className="text-[13px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
          >
            See full audit log →
          </a>
        </div>
        <ul className="mt-3 divide-y divide-white/5">
          {recentAudit.length === 0 && (
            <li className="py-3 text-[14px] text-[#D6D8D8]/70">No audit events yet.</li>
          )}
          {recentAudit.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-3 py-2.5 text-[14px]">
              <span className="w-24 text-[#D6D8D8]/70">{relativeTime(a.at)}</span>
              <span className="font-mono text-[#D6D8D8]/70">{a.actorKind}:{a.actorId}</span>
              <span className="font-mono text-[#D6D8D8]">{a.action}</span>
              <span className="font-mono text-[#D6D8D8]/70">
                {a.resourceKind}/{a.resourceId}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-white/5 pb-2">
      <dt className="text-[13px] uppercase tracking-[0.14em] text-[#D6D8D8]/65">{label}</dt>
      <dd className="text-[14px] text-[#D6D8D8]">{value}</dd>
    </div>
  );
}

function MetricTile({
  label,
  value,
  icon: Icon,
  tone = "default",
}: {
  label: string;
  value: string;
  icon?: React.ComponentType<{ className?: string }>;
  tone?: "default" | "amber";
}) {
  const valueCls = tone === "amber" ? "text-amber-300" : "text-[#D6D8D8]";
  return (
    <div className="rounded-xl border border-white/10 bg-card p-4">
      <div className="flex items-center justify-between">
        <span className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">{label}</span>
        {Icon && <Icon className="h-3.5 w-3.5 text-[#D6D8D8]/70" />}
      </div>
      <div className={"mt-2 font-mono text-[20px] leading-none tabular-nums " + valueCls}>
        {value}
      </div>
    </div>
  );
}

function Bullet({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2">
      <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-300" />
      <span>{children}</span>
    </li>
  );
}
