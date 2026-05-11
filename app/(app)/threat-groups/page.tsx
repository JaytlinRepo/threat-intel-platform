"use client";
import { useStore } from "@/lib/store";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";

export default function ThreatGroupsPage() {
  const groups = useStore((s) => s.threatGroups);
  const campaigns = useStore((s) => s.campaigns);
  const indicators = useStore((s) => s.indicators);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Threat groups</h1>
        <p className="text-sm text-muted-foreground">
          Alias resolution: APT29 = Cozy Bear = Midnight Blizzard collapses natively to one canonical group with preserved aliases (§3.1).
        </p>
      </div>

      <div className="space-y-4">
        {groups.map((g) => {
          const groupCampaigns = campaigns.filter((c) => c.threatGroupId === g.id);
          const groupIndicators = indicators.filter((i) => i.threatGroupIds.includes(g.id));
          return (
            <Card key={g.id}>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-base">{g.canonicalName}</CardTitle>
                  <Badge variant={g.active ? "default" : "outline"} className="text-[10px] uppercase">{g.active ? "Active" : "Dormant"}</Badge>
                </div>
                <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                  Aliases: {g.aliases.map((a) => <Badge key={a} variant="outline" className="text-[10px]">{a}</Badge>)}
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div><span className="text-muted-foreground">Motivation:</span> {g.motivation}</div>
                  <div><span className="text-muted-foreground">Origin:</span> {g.origin}</div>
                </div>
                {groupCampaigns.length > 0 && (
                  <div>
                    <div className="stat-label">Campaigns ({groupCampaigns.length})</div>
                    <ul className="mt-1 space-y-1 text-xs">
                      {groupCampaigns.map((c) => (
                        <li key={c.id} className="rounded border bg-card/60 p-2">
                          <div className="font-medium">{c.name}</div>
                          <div className="text-muted-foreground">{c.summary}</div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {groupIndicators.length > 0 && (
                  <div>
                    <div className="stat-label">Indicators ({groupIndicators.length})</div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {groupIndicators.map((i) => (
                        <Link key={i.id} href={`/indicators/${i.id}`}>
                          <Badge variant="outline" className="text-[10px] mono">{i.value.length > 24 ? i.value.slice(0, 22) + "…" : i.value}</Badge>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
