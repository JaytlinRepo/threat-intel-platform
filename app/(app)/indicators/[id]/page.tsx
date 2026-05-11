"use client";
import { useStore } from "@/lib/store";
import { useParams } from "next/navigation";
import { computeVerdict } from "@/lib/scoring";
import { VerdictBar, MassScannerBadge } from "@/components/verdict/verdict-bar";
import { VerdictDecomposition } from "@/components/verdict/verdict-decomposition";
import { EvidenceList } from "@/components/verdict/evidence-list";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { cn, relativeTime, pct } from "@/lib/utils";
import { can } from "@/lib/rbac";
import { ArrowLeft, CheckCircle2, ShieldOff, Workflow, History, ShieldAlert } from "lucide-react";
import Link from "next/link";

export default function IndicatorDetailPage() {
  const params = useParams<{ id: string }>();
  const indicator = useStore((s) => s.indicators.find((i) => i.id === params.id));
  const evidence = useStore((s) => s.evidenceFor(params.id));
  const sources = useStore((s) => s.sourcesById());
  const dispositions = useStore((s) => s.dispositions.filter((d) => d.indicatorId === params.id));
  const cases = useStore((s) => s.cases.filter((c) => c.indicatorIds.includes(params.id)));
  const groups = useStore((s) => s.threatGroups);
  const campaigns = useStore((s) => s.campaigns);
  const audit = useStore((s) => s.audit.filter((a) => a.resourceId === params.id));
  const user = useStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const promoteIndicator = useStore((s) => s.promoteIndicator);
  const appendAudit = useStore((s) => s.appendAudit);

  if (!indicator) {
    return (
      <div className="space-y-3">
        <Link href="/indicators" className="text-sm text-muted-foreground hover:text-foreground">← Indicators</Link>
        <div className="text-sm text-muted-foreground">Indicator not found.</div>
      </div>
    );
  }

  const verdict = computeVerdict(indicator, evidence, sources);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Link href="/indicators" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-3 w-3" /> Indicators
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="ind-value text-xl font-semibold">{indicator.value}</h1>
            <Badge variant="outline" className="uppercase text-[10px]">{indicator.type}</Badge>
            <Badge variant={indicator.state === "published" ? "secondary" : "outline"} className="uppercase text-[10px]">
              {indicator.state}
            </Badge>
            <Badge variant="outline" className={cn("text-[10px]", tlpClass(indicator.sensitivity))}>{indicator.sensitivity}</Badge>
            {indicator.isMassScanner && <MassScannerBadge />}
            {indicator.internalObservation && (
              <Badge variant="outline" className="border-primary/30 bg-primary/10 text-primary text-[10px]">
                Internal observation · {indicator.internalObservationCount ?? "—"}
              </Badge>
            )}
          </div>
          <div className="text-xs text-muted-foreground">
            Created {relativeTime(indicator.createdAt)} · Activity: <span className="capitalize">{indicator.activityClass.replace(/_/g, " ")}</span>
            {indicator.tags.length > 0 && <> · {indicator.tags.join(" · ")}</>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {indicator.state === "provisional" && can(user.role, "indicator.promote") && (
            <Button
              size="sm"
              onClick={() => {
                promoteIndicator(indicator.id);
                appendAudit({
                  actorId: user.id,
                  actorKind: "user",
                  action: "indicator.promote",
                  resourceKind: "indicator",
                  resourceId: indicator.id,
                  justification: "Peer review — promoted to published.",
                });
              }}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Promote to published
            </Button>
          )}
          {indicator.state !== "deprecated" && can(user.role, "indicator.deprecate") && (
            <Button variant="outline" size="sm">
              <ShieldOff className="h-3.5 w-3.5" />
              Deprecate
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Verdict</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <VerdictBar verdict={verdict} />
              <Separator />
              <VerdictDecomposition verdict={verdict} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Evidence ({evidence.length})</CardTitle>
            </CardHeader>
            <CardContent>
              <EvidenceList evidence={evidence} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Disposition (closed-loop)</CardTitle>
            </CardHeader>
            <CardContent>
              {dispositions.length === 0 ? (
                <div className="text-xs text-muted-foreground">No disposition recorded.</div>
              ) : (
                <ul className="space-y-3">
                  {dispositions.map((d) => (
                    <li key={d.id} className="rounded border bg-card/60 p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="uppercase text-[10px]">{d.controlKind}</Badge>
                        <Badge variant={d.outcome === "blocked" ? "secondary" : d.outcome === "bypassed" ? "destructive" : "outline"} className="text-[10px] uppercase">
                          {d.outcome.replace(/_/g, " ")}
                        </Badge>
                        {d.bypassCause && (
                          <Badge variant="outline" className="border-amber-400/30 text-amber-300 text-[10px]">
                            {d.bypassCause.replace(/_/g, " ")}
                          </Badge>
                        )}
                        {d.analystConfirmed && (
                          <Badge variant="outline" className="border-emerald-400/30 text-emerald-300 text-[10px]">
                            analyst-confirmed
                          </Badge>
                        )}
                        <span className="ml-auto text-[10px] text-muted-foreground">deployed {relativeTime(d.deployedAt)}</span>
                      </div>
                      <div className="mt-2 flex items-center gap-4 text-[11px] text-muted-foreground">
                        <span>encounters <span className="mono text-foreground">{d.encounterCount}</span></span>
                        <span>blocks <span className="mono text-foreground">{d.blockCount}</span></span>
                        {d.lastEncounterAt && <span>last encounter {relativeTime(d.lastEncounterAt)}</span>}
                      </div>
                      {d.notes && <p className="mt-1 text-xs">{d.notes}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Context</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <Row label="Threat groups">
                {indicator.threatGroupIds.length === 0 ? <span className="text-muted-foreground">—</span> : (
                  <div className="flex flex-wrap gap-1">
                    {indicator.threatGroupIds.map((gid) => {
                      const g = groups.find((x) => x.id === gid);
                      return <Badge key={gid} variant="outline" className="text-[10px]">{g?.canonicalName} {g && <span className="opacity-60">({g.aliases.join(", ")})</span>}</Badge>;
                    })}
                  </div>
                )}
              </Row>
              <Row label="Campaigns">
                {indicator.campaignIds.length === 0 ? <span className="text-muted-foreground">—</span> : (
                  <div className="flex flex-wrap gap-1">
                    {indicator.campaignIds.map((cid) => {
                      const c = campaigns.find((x) => x.id === cid);
                      return <Badge key={cid} variant="outline" className="text-[10px]">{c?.name}</Badge>;
                    })}
                  </div>
                )}
              </Row>
              <Row label="Cases">
                {cases.length === 0 ? <span className="text-muted-foreground">—</span> : (
                  <div className="space-y-1">
                    {cases.map((c) => (
                      <Link key={c.id} href={`/cases/${c.id}`} className="block rounded border bg-card/60 px-2 py-1 hover:bg-accent">
                        <div className="text-xs font-medium">{c.title}</div>
                        <div className="text-[10px] text-muted-foreground capitalize">{c.status.replace(/_/g, " ")}</div>
                      </Link>
                    ))}
                  </div>
                )}
              </Row>
              <Row label="Internal observation">
                {indicator.internalObservation ? (
                  <span className="text-primary">Yes · {indicator.internalObservationCount ?? "—"} sightings</span>
                ) : (
                  <span className="text-muted-foreground">None</span>
                )}
              </Row>
              <Row label="Mass scanner">
                {indicator.isMassScanner ? <span className="text-amber-300">Confirmed (§4.6)</span> : <span className="text-muted-foreground">No</span>}
              </Row>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2"><History className="h-4 w-4" />Audit trail</CardTitle>
            </CardHeader>
            <CardContent>
              {audit.length === 0 ? (
                <div className="text-xs text-muted-foreground">No audit entries for this indicator.</div>
              ) : (
                <ul className="space-y-2">
                  {audit.slice(0, 6).map((a) => (
                    <li key={a.id} className="text-[11px]">
                      <div className="flex items-center gap-2">
                        <span className="mono">{a.action}</span>
                        <span className="text-muted-foreground">by {a.actorId}</span>
                      </div>
                      <div className="text-muted-foreground">{relativeTime(a.at)} {a.justification && `— ${a.justification}`}</div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2"><Workflow className="h-4 w-4" />Orchestration events</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-[11px] text-muted-foreground">
              <p>This indicator emitted the following typed events to subscribers (built-in + customer code via webhooks).</p>
              <ul className="space-y-1">
                <li className="mono">indicator.created → push.edr, push.ngfw</li>
                <li className="mono">evidence.added × {evidence.length} → recompute.verdict</li>
                <li className="mono">verdict.computed → notify.watchers</li>
                {indicator.threatGroupIds.length > 0 && <li className="mono">campaign.associated → case.linker</li>}
              </ul>
            </CardContent>
          </Card>

          {verdict.completeness < 0.5 && (
            <Card className="border-amber-400/40">
              <CardContent className="pt-6 text-xs">
                <div className="flex items-center gap-2 font-semibold text-amber-300">
                  <ShieldAlert className="h-4 w-4" />
                  Low completeness ({pct(verdict.completeness)})
                </div>
                <p className="mt-1 text-muted-foreground">
                  Some expected evidence types for {indicator.type} indicators are missing. Verdict marked low-confidence.
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[110px_1fr] items-start gap-2">
      <span className="text-[10px] uppercase tracking-widest text-muted-foreground">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function tlpClass(s: string): string {
  if (s.startsWith("TLP:CLEAR")) return "tlp-clear";
  if (s.startsWith("TLP:GREEN")) return "tlp-green";
  if (s.startsWith("TLP:AMBER")) return "tlp-amber";
  if (s.startsWith("TLP:RED")) return "tlp-red";
  return "";
}
