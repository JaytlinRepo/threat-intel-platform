"use client";
import { useStore } from "@/lib/store";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";

export default function SourcesPage() {
  const sources = useStore((s) => s.sources);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Sources</h1>
        <p className="text-sm text-muted-foreground">
          Reliability is learned per-tenant from ground truth (§4.4). Independence dimension drives the aggregation layer's discount factor.
        </p>
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="grid grid-cols-[1.5fr_120px_180px_1fr] gap-3 border-b px-4 py-2 text-[10px] uppercase tracking-widest text-muted-foreground">
            <div>Name</div>
            <div>Category</div>
            <div>Reliability (this tenant)</div>
            <div>Independence dimension</div>
          </div>
          <ul className="divide-y divide-border/60">
            {[...sources].sort((a, b) => b.reliability - a.reliability).map((s) => (
              <li key={s.id} className="grid grid-cols-[1.5fr_120px_180px_1fr] gap-3 items-center px-4 py-3">
                <div>
                  <div className="font-medium text-sm">{s.name}</div>
                  <div className="text-[11px] text-muted-foreground">{s.description}</div>
                </div>
                <Badge variant="outline" className="text-[10px] uppercase capitalize w-fit">{s.category}</Badge>
                <div className="flex items-center gap-2">
                  <div className="flex-1"><Progress value={s.reliability * 100} /></div>
                  <span className="mono text-xs tabular-nums w-10 text-right">{(s.reliability * 100).toFixed(0)}%</span>
                </div>
                <span className="mono text-[11px] text-muted-foreground">{s.independentDimension}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
