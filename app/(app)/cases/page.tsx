"use client";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { relativeTime } from "@/lib/utils";

export default function CasesPage() {
  const { cases, users, indicators } = useStore();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Cases</h1>
        <p className="text-sm text-muted-foreground">
          Analytical workspaces. Closures feed ground-truth into source reliability and verdict calibration.
        </p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {cases.map((c) => {
          const owner = users.find((u) => u.id === c.assignedTo);
          const indicatorsOnCase = indicators.filter((i) => c.indicatorIds.includes(i.id));
          return (
            <Link key={c.id} href={`/cases/${c.id}`}>
              <Card className="hover:bg-accent/30 transition-colors">
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-base">{c.title}</CardTitle>
                    <Badge variant={c.status === "closed_confirmed" ? "secondary" : c.status === "in_progress" ? "default" : "outline"} className="text-[10px] uppercase">
                      {c.status.replace(/_/g, " ")}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  <p className="text-muted-foreground">{c.summary}</p>
                  <div className="flex items-center gap-3 text-[11px]">
                    <span>Assignee: {owner?.fullName ?? "—"}</span>
                    <span>·</span>
                    <span>{indicatorsOnCase.length} indicator{indicatorsOnCase.length === 1 ? "" : "s"}</span>
                    <span>·</span>
                    <span>{relativeTime(c.createdAt)}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {indicatorsOnCase.slice(0, 4).map((i) => (
                      <Badge key={i.id} variant="outline" className="text-[10px] mono">{i.value.length > 24 ? i.value.slice(0, 22) + "…" : i.value}</Badge>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
