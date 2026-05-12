"use client";
import { useStore } from "@/lib/store";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ROLE_LABEL } from "@/lib/rbac";
import { KeyRound, Lock, Server, ShieldCheck, UserPlus, Workflow } from "lucide-react";

export default function SettingsPage() {
  const { tenantName, tenantSubscriptionId, tenantRegion, users } = useStore();

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <Tabs defaultValue="tenant">
        <TabsList className="bg-transparent p-0 h-auto gap-2">
          <SettingsTab value="tenant">Tenant</SettingsTab>
          <SettingsTab value="identity">Identity</SettingsTab>
          <SettingsTab value="integrations">Integrations</SettingsTab>
          <SettingsTab value="service_principals">Service principals</SettingsTab>
        </TabsList>

        <TabsContent value="tenant" className="mt-8 space-y-6">
          <SectionCard eyebrow="Per-tenant isolation" icon={Lock}>
            <dl className="space-y-3 text-[13px]">
              <Row label="Tenant" value={tenantName} />
              <Row label="Subscription" value={<span className="font-mono text-[12px]">{tenantSubscriptionId}</span>} />
              <Row label="Region" value={tenantRegion} />
              <Row
                label="Encryption"
                value={
                  <span>
                    Customer-managed key ·{" "}
                    <span className="font-mono text-[12px]">akv-acmefin-prod / cmk-tip-2025-q3</span>
                  </span>
                }
              />
              <Row label="Data residency" value={`Pinned to ${tenantRegion}. No cross-region replication.`} />
            </dl>
          </SectionCard>

          <SectionCard eyebrow="Compute & storage" icon={Server}>
            <dl className="space-y-3 text-[13px]">
              <Row label="Database" value="PostgreSQL Flexible Server · zone-redundant · CMK" />
              <Row label="Raw artifacts" value="ADLS Gen2 · immutable / WORM" />
              <Row label="Compute" value="Container Apps · isolated per workload" />
              <Row label="Logging" value="Customer-owned Log Analytics workspace · Azure Monitor" />
            </dl>
          </SectionCard>
        </TabsContent>

        <TabsContent value="identity" className="mt-8 space-y-6">
          <SectionCard eyebrow={`Users · ${users.length}`} icon={UserPlus}>
            <ul className="divide-y divide-neutral-100">
              {users.map((u) => (
                <li
                  key={u.id}
                  className="grid grid-cols-[1.4fr_140px_140px_160px] items-center gap-4 py-3.5 text-[13px]"
                >
                  <div>
                    <div className="font-medium text-neutral-900">{u.fullName}</div>
                    <div className="mt-0.5 text-[11px] text-neutral-500">{u.email}</div>
                  </div>
                  <Badge variant="outline" className="text-[10px] uppercase tracking-widest w-fit">
                    {ROLE_LABEL[u.role]}
                  </Badge>
                  <span className="text-[12px] text-neutral-500">{u.team}</span>
                  {u.qualityScore !== undefined ? (
                    <div className="text-right text-[11px] text-neutral-500">
                      <div>
                        Quality{" "}
                        <span className="font-mono text-neutral-900">
                          {(u.qualityScore * 100).toFixed(0)}%
                        </span>
                      </div>
                      <div>
                        Override{" "}
                        <span className="font-mono text-neutral-900">
                          {((u.overrideRate ?? 0) * 100).toFixed(0)}%
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="text-right text-[11px] text-neutral-400">—</div>
                  )}
                </li>
              ))}
            </ul>
          </SectionCard>
        </TabsContent>

        <TabsContent value="integrations" className="mt-8 space-y-6">
          <SectionCard eyebrow="Integrations" icon={Workflow}>
            <ul className="space-y-2">
              {[
                { name: "Splunk Enterprise Security", kind: "siem", direction: "Push indicators · pull encounter telemetry" },
                { name: "Microsoft Defender XDR", kind: "edr", direction: "Push indicators · pull block/encounter outcomes" },
                { name: "Palo Alto Panorama", kind: "ngfw", direction: "Push to External Dynamic List · pull syslog" },
                { name: "Proofpoint TAP", kind: "email_gateway", direction: "Push URLs/domains · pull click+block telemetry" },
                { name: "Zscaler Internet Access", kind: "proxy", direction: "Push URL/IP categories · pull encounter logs" },
                { name: "Cisco Umbrella", kind: "dns_security", direction: "Push domains · pull block telemetry" },
              ].map((i) => (
                <li
                  key={i.name}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-neutral-200 bg-neutral-50/60 px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="text-[14px] font-medium text-neutral-900">{i.name}</div>
                    <div className="mt-0.5 text-[11.5px] text-neutral-500">{i.direction}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-[10px] uppercase tracking-widest capitalize">
                      {i.kind.replace(/_/g, " ")}
                    </Badge>
                    <Badge
                      variant="outline"
                      className="border-emerald-200 bg-emerald-50 text-emerald-700 text-[10px] uppercase tracking-widest"
                    >
                      Healthy
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          </SectionCard>
        </TabsContent>

        <TabsContent value="service_principals" className="mt-8 space-y-6">
          <SectionCard eyebrow="Service principals" icon={KeyRound}>
            <ul className="space-y-2">
              {[
                { name: "splunk-export", purpose: "Read indicators for Splunk ES enrichment", role: "viewer" },
                { name: "defender-push", purpose: "Push verified indicators to Defender XDR custom indicators", role: "service" },
                { name: "audit-shipper", purpose: "Ship audit logs to customer SIEM", role: "audit-reader" },
              ].map((sp) => (
                <li
                  key={sp.name}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-neutral-200 bg-neutral-50/60 px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-[13px] font-medium text-neutral-900">{sp.name}</div>
                    <div className="mt-0.5 text-[11.5px] text-neutral-500">{sp.purpose}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-[10px] uppercase tracking-widest">
                      {sp.role}
                    </Badge>
                    <Badge
                      variant="outline"
                      className="border-emerald-200 bg-emerald-50 text-emerald-700 text-[10px] inline-flex items-center gap-1"
                    >
                      <ShieldCheck className="h-3 w-3" /> OAuth 2.0 · rotated
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          </SectionCard>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function SettingsTab({ value, children }: { value: string; children: React.ReactNode }) {
  return (
    <TabsTrigger
      value={value}
      className="rounded-md border border-neutral-200 bg-white px-4 py-2 text-[13px] font-medium text-neutral-600 data-[state=active]:border-neutral-900 data-[state=active]:bg-neutral-900 data-[state=active]:text-white data-[state=active]:shadow-none"
    >
      {children}
    </TabsTrigger>
  );
}

function SectionCard({
  eyebrow,
  icon: Icon,
  children,
}: {
  eyebrow: string;
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-6 md:p-8">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-md bg-neutral-100">
          <Icon className="h-4 w-4 text-neutral-900" />
        </span>
        <div className="text-[10px] uppercase tracking-[0.18em] text-neutral-500">{eyebrow}</div>
      </div>
      <div className="mt-5">{children}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[140px_1fr] items-baseline gap-4">
      <dt className="text-[10px] uppercase tracking-[0.18em] text-neutral-500">{label}</dt>
      <dd className="text-neutral-900">{value}</dd>
    </div>
  );
}
