"use client";
import { useStore } from "@/lib/store";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ROLE_LABEL } from "@/lib/rbac";
import { KeyRound, Lock, Server, ShieldCheck, UserPlus, Workflow } from "lucide-react";

export default function SettingsPage() {
  const { tenantName, tenantSubscriptionId, tenantRegion, users } = useStore();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">Tenant configuration, identity, integrations, and service principals.</p>
      </div>

      <Tabs defaultValue="tenant">
        <TabsList>
          <TabsTrigger value="tenant">Tenant</TabsTrigger>
          <TabsTrigger value="identity">Identity</TabsTrigger>
          <TabsTrigger value="integrations">Integrations</TabsTrigger>
          <TabsTrigger value="service_principals">Service principals</TabsTrigger>
        </TabsList>

        <TabsContent value="tenant" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2"><Lock className="h-4 w-4 text-emerald-400" />Per-tenant isolation</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <Row label="Tenant">{tenantName}</Row>
              <Row label="Azure subscription"><span className="mono text-xs">{tenantSubscriptionId}</span></Row>
              <Row label="Region">{tenantRegion}</Row>
              <Row label="Encryption">Customer-managed key · <span className="mono text-xs">akv-acmefin-prod / cmk-tip-2025-q3</span></Row>
              <Row label="Data residency">Pinned to {tenantRegion}. No cross-region replication.</Row>
              <Separator />
              <p className="text-[11px] text-muted-foreground">
                No shared data plane. No cross-tenant enrichment cache. No cross-tenant ML training. No CAL-style community signal layer (§2.5).
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2"><Server className="h-4 w-4 text-primary" />Compute & storage</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <Row label="Database">PostgreSQL Flexible Server · zone-redundant · CMK</Row>
              <Row label="Raw artifact storage">ADLS Gen2 · immutable / WORM</Row>
              <Row label="Compute">Container Apps · isolated per workload</Row>
              <Row label="Logging">Customer-owned Log Analytics workspace · Azure Monitor</Row>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="identity" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2"><UserPlus className="h-4 w-4 text-primary" />Users</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="divide-y divide-border/60">
                {users.map((u) => (
                  <li key={u.id} className="grid grid-cols-[1fr_140px_120px_140px] items-center gap-3 py-2.5 text-sm">
                    <div>
                      <div className="font-medium">{u.fullName}</div>
                      <div className="text-[11px] text-muted-foreground">{u.email}</div>
                    </div>
                    <Badge variant="outline" className="text-[10px] uppercase w-fit">{ROLE_LABEL[u.role]}</Badge>
                    <span className="text-xs text-muted-foreground">{u.team}</span>
                    {u.qualityScore !== undefined ? (
                      <div className="text-[11px] text-right">
                        <div>Quality <span className="mono">{(u.qualityScore * 100).toFixed(0)}%</span></div>
                        <div className="text-muted-foreground">Override rate <span className="mono">{((u.overrideRate ?? 0) * 100).toFixed(0)}%</span></div>
                      </div>
                    ) : (
                      <div className="text-[11px] text-right text-muted-foreground">—</div>
                    )}
                  </li>
                ))}
              </ul>
              <p className="pt-3 text-[11px] text-muted-foreground">
                IdP integration: Entra ID + Okta · SCIM provisioning · PIM-style just-in-time elevation supported (§7.5).
              </p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="integrations" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2"><Workflow className="h-4 w-4 text-primary" />Bidirectional integrations</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {[
                { name: "Splunk Enterprise Security", kind: "siem", direction: "Push indicators · pull encounter telemetry" },
                { name: "Microsoft Defender XDR", kind: "edr", direction: "Push indicators · pull block/encounter outcomes" },
                { name: "Palo Alto Panorama", kind: "ngfw", direction: "Push to External Dynamic List · pull syslog" },
                { name: "Proofpoint TAP", kind: "email_gateway", direction: "Push URLs/domains · pull click+block telemetry" },
                { name: "Zscaler Internet Access", kind: "proxy", direction: "Push URL/IP categories · pull encounter logs" },
                { name: "Cisco Umbrella", kind: "dns_security", direction: "Push domains · pull block telemetry" },
              ].map((i) => (
                <div key={i.name} className="flex items-center justify-between rounded border bg-card/60 p-3">
                  <div>
                    <div className="text-sm font-medium">{i.name}</div>
                    <div className="text-[11px] text-muted-foreground">{i.direction}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-[10px] uppercase">{i.kind.replace(/_/g, " ")}</Badge>
                    <Badge variant="outline" className="border-emerald-400/30 text-emerald-300 text-[10px]">Healthy</Badge>
                  </div>
                </div>
              ))}
              <p className="pt-1 text-[11px] text-muted-foreground">
                Every integration is bidirectional (§2.3) — without encounter telemetry pulled back, closed-loop disposition can't function.
              </p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="service_principals" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2"><KeyRound className="h-4 w-4 text-primary" />Service principals</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {[
                { name: "splunk-export", purpose: "Read indicators for Splunk ES enrichment", role: "viewer" },
                { name: "defender-push", purpose: "Push verified indicators to Defender XDR custom indicators", role: "service" },
                { name: "audit-shipper", purpose: "Ship audit logs to customer SIEM", role: "audit-reader" },
              ].map((sp) => (
                <div key={sp.name} className="flex items-center justify-between rounded border bg-card/60 p-3">
                  <div>
                    <div className="mono text-sm font-medium">{sp.name}</div>
                    <div className="text-[11px] text-muted-foreground">{sp.purpose}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-[10px] uppercase">{sp.role}</Badge>
                    <Badge variant="outline" className="border-emerald-400/30 text-emerald-300 text-[10px]">
                      <ShieldCheck className="h-3 w-3 mr-1" /> OAuth 2.0 · rotated
                    </Badge>
                  </div>
                </div>
              ))}
              <p className="pt-1 text-[11px] text-muted-foreground">
                Service principals are role-scoped (§7.8). Read-only-for-indicators API means programmatic dumping is structurally impossible (§7.4).
              </p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[140px_1fr] items-start gap-3">
      <span className="text-[10px] uppercase tracking-widest text-muted-foreground">{label}</span>
      <div>{children}</div>
    </div>
  );
}
