"use client";
import { useStore } from "@/lib/store";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { relativeTime } from "@/lib/utils";

export default function DispositionPage() {
  const { dispositions, indicators } = useStore();

  const total = dispositions.length;
  const blocked = dispositions.filter((d) => d.outcome === "blocked").length;
  const bypassed = dispositions.filter((d) => d.outcome === "bypassed").length;
  const noEncounter = dispositions.filter((d) => d.outcome === "no_encounter").length;
  const pending = dispositions.filter((d) => d.outcome === "pending").length;

  const blockRate = total === 0 ? 0 : (blocked / (blocked + bypassed || 1));

  const byCause: Record<string, number> = {};
  for (const d of dispositions) {
    if (d.bypassCause) byCause[d.bypassCause] = (byCause[d.bypassCause] ?? 0) + 1;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Closed-loop disposition</h1>
        <p className="text-sm text-muted-foreground">
          The platform's most defensible differentiator (§2.3): every published indicator tracked through to whether it actually blocked an attack.
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Stat label="Tracked" value={total} />
        <Stat label="Blocked" value={blocked} accent="text-emerald-300" />
        <Stat label="Bypassed" value={bypassed} accent="text-red-300" />
        <Stat label="No encounter" value={noEncounter} accent="text-muted-foreground" />
        <Stat label="Block rate" value={`${(blockRate * 100).toFixed(0)}%`} accent="text-primary" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6">
        <Card>
          <CardHeader><CardTitle className="text-base">All dispositions</CardTitle></CardHeader>
          <CardContent>
            <ul className="divide-y divide-border/60">
              {dispositions.map((d) => {
                const i = indicators.find((x) => x.id === d.indicatorId);
                return (
                  <li key={d.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <Link href={`/indicators/${d.indicatorId}`} className="block">
                          <div className="ind-value text-sm">{i?.value ?? d.indicatorId}</div>
                        </Link>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                          <Badge variant="outline" className="uppercase text-[10px]">{d.controlKind}</Badge>
                          <Badge variant={d.outcome === "blocked" ? "secondary" : d.outcome === "bypassed" ? "destructive" : "outline"} className="text-[10px] uppercase">
                            {d.outcome.replace(/_/g, " ")}
                          </Badge>
                          {d.bypassCause && (
                            <Badge variant="outline" className="border-amber-400/30 text-amber-300 text-[10px]">
                              {d.bypassCause.replace(/_/g, " ")}
                            </Badge>
                          )}
                          <span className="text-muted-foreground">{relativeTime(d.deployedAt)}</span>
                          <span className="text-muted-foreground">·</span>
                          <span className="text-muted-foreground tabular-nums">enc {d.encounterCount} · blk {d.blockCount}</span>
                        </div>
                        {d.notes && <p className="mt-1 text-xs text-muted-foreground">{d.notes}</p>}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-base">Bypass causes</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {Object.keys(byCause).length === 0 ? (
                <div className="text-muted-foreground">No bypasses yet.</div>
              ) : (
                Object.entries(byCause).sort((a, b) => b[1] - a[1]).map(([cause, count]) => (
                  <div key={cause} className="flex items-center justify-between rounded border bg-card/60 p-2">
                    <span className="capitalize">{cause.replace(/_/g, " ")}</span>
                    <Badge variant="outline" className="text-[10px]">{count}</Badge>
                  </div>
                ))
              )}
              <p className="pt-1 text-[11px] text-muted-foreground">
                Bypass causes are categorized automatically (§5.5) so remediation is targeted, not generic.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Feedback into scoring</CardTitle></CardHeader>
            <CardContent className="space-y-1 text-[11px] text-muted-foreground">
              <p>Every confirmed block or bypass updates the contributing sources' reliability per-tenant.</p>
              <p>Score-vs-outcome calibration: a score of 90 should correspond to a real attack ~90% of the time (§4.4).</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, accent = "text-foreground" }: { label: string; value: number | string; accent?: string }) {
  return (
    <Card>
      <CardContent className="pt-6">
        <div className="stat-label">{label}</div>
        <div className={`stat-num ${accent}`}>{value}</div>
      </CardContent>
    </Card>
  );
}
