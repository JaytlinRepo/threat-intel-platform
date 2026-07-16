"use client";

// Platform-owner view of audit log mirroring. Tenants do not configure this —
// destination wiring is an application-owner concern.

import { useMemo } from "react";
import { useStore } from "@/lib/store";
import { OpsPageHeader } from "@/components/ops/ops-detail-shared";
import { StatusPill } from "@/components/integrations/status-pill";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { relativeTime } from "@/lib/utils";
import { CheckCircle2, Database, ScrollText } from "lucide-react";

const KIND_LABEL: Record<string, { name: string; vendor: string }> = {
  azure_log_analytics: { name: "Azure Log Analytics", vendor: "Microsoft" },
  splunk_hec: { name: "Splunk HEC", vendor: "Splunk" },
  aws_cloudwatch: { name: "AWS CloudWatch Logs", vendor: "Amazon" },
  datadog: { name: "Datadog", vendor: "Datadog" },
};

export default function OpsAuditDestinationPage() {
  const ad = useStore((s) => s.auditDestination);
  const audit = useStore((s) => s.audit);
  const recentAudit = useMemo(() => audit.slice(0, 8), [audit]);
  const meta = KIND_LABEL[ad.kind];

  return (
    <div className="space-y-8">
      <OpsPageHeader
        title="Audit destination"
        description="Where the platform mirrors every audit event in near real-time. Configured by the application owner — not exposed to tenant admins."
      />

      <section className="rounded-xl border border-foreground/10 bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Database className="h-4 w-4 text-foreground/70" />
              <h3 className="text-[14px] font-medium text-foreground">{meta.name}</h3>
              <StatusPill status={ad.status} />
            </div>
            <p className="mt-1 text-[13px] text-foreground/70">{meta.vendor}</p>
          </div>
          <div className="text-right text-[13px] text-foreground/70">
            {ad.lastEventAt && <div>Last event {relativeTime(ad.lastEventAt)}</div>}
            <div className="mt-0.5 font-mono uppercase tracking-widest text-[11px]">{ad.kind}</div>
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-1 gap-x-8 gap-y-3 text-[14px] md:grid-cols-2">
          {ad.workspaceId && (
            <Field
              label="Workspace ID"
              value={<span className="font-mono text-[13px] text-foreground">{ad.workspaceId}</span>}
            />
          )}
          {ad.endpoint && (
            <Field
              label="Endpoint"
              value={<span className="font-mono text-[13px] text-foreground">{ad.endpoint}</span>}
            />
          )}
          <Field
            label="Retention"
            value={
              <span className="font-mono text-[14px] text-foreground">{ad.retentionDays} days</span>
            }
          />
          <Field label="Configured" value={relativeTime(ad.configuredAt)} />
        </dl>
      </section>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <MetricTile label="Events · 24h" value={ad.eventsLast24h.toLocaleString()} icon={ScrollText} />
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
        />
      </section>

      <section className="rounded-xl border border-foreground/5 bg-card/40 p-5">
        <div className="flex items-center gap-2">
          <h3 className="text-[15px] font-medium text-foreground">What we ship</h3>
          <TooltipInfo>
            Every audit event is mirrored to the destination with the original timestamp, actor,
            action, and resource. PII inside payloads is redacted before ship; raw evidence is
            referenced by ID, not embedded.
          </TooltipInfo>
        </div>
        <ul className="mt-4 space-y-2 text-[14px] text-foreground/70">
          <Bullet>Actor (user or service principal) + IP + session ID</Bullet>
          <Bullet>
            Action verb (e.g.,{" "}
            <code className="rounded bg-foreground/[0.04] dark:bg-black/20 px-1 font-mono text-[13px] text-foreground/80">
              indicator.promote
            </code>
            )
          </Bullet>
          <Bullet>Resource kind + ID + version</Bullet>
          <Bullet>Before/after state diff (for mutations)</Bullet>
          <Bullet>Per-tenant signing key on every record — receivers can verify provenance</Bullet>
        </ul>
      </section>

      <section className="rounded-xl border border-foreground/10 bg-card p-5">
        <div className="flex items-center gap-2">
          <h3 className="text-[15px] font-medium text-foreground">Recent events (sample)</h3>
          <TooltipInfo>Sample of payloads mirrored to the destination.</TooltipInfo>
        </div>
        <ul className="mt-3 divide-y divide-foreground/5">
          {recentAudit.length === 0 && (
            <li className="py-3 text-[14px] text-foreground/70">No audit events yet.</li>
          )}
          {recentAudit.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-3 py-2.5 text-[14px]">
              <span className="w-24 text-foreground/70">{relativeTime(a.at)}</span>
              <span className="font-mono text-foreground/70">
                {a.actorKind}:{a.actorId}
              </span>
              <span className="font-mono text-foreground">{a.action}</span>
              <span className="font-mono text-foreground/70">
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
    <div>
      <dt className="text-[12px] uppercase tracking-[0.18em] text-foreground/65">{label}</dt>
      <dd className="mt-1 text-foreground/85">{value}</dd>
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
  const valueCls = tone === "amber" ? "text-amber-800 dark:text-amber-300" : "text-foreground";
  return (
    <div className="rounded-xl border border-foreground/10 bg-card p-4">
      <div className="flex items-center justify-between">
        <span className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">{label}</span>
        {Icon && <Icon className="h-3.5 w-3.5 text-foreground/70" />}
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
