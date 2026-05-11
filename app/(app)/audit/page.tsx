"use client";
import { useStore } from "@/lib/store";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { relativeTime } from "@/lib/utils";
import { Lock } from "lucide-react";

export default function AuditPage() {
  const audit = useStore((s) => s.audit);
  const users = useStore((s) => s.users);

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Audit</h1>
          <p className="text-sm text-muted-foreground">
            Every action that affects data state is logged immutably (§7.7). Logs write to your tenant's own Log Analytics workspace.
          </p>
        </div>
        <div className="inline-flex items-center gap-1 text-xs text-emerald-400">
          <Lock className="h-3.5 w-3.5" /> Customer-owned · tamper-evident
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="grid grid-cols-[120px_180px_120px_2fr_1fr] gap-3 border-b px-4 py-2 text-[10px] uppercase tracking-widest text-muted-foreground">
            <div>When</div>
            <div>Actor</div>
            <div>Action</div>
            <div>Resource</div>
            <div>Justification</div>
          </div>
          <ul className="divide-y divide-border/60">
            {audit.map((a) => {
              const u = users.find((x) => x.id === a.actorId);
              return (
                <li key={a.id} className="grid grid-cols-[120px_180px_120px_2fr_1fr] gap-3 items-start px-4 py-2.5 text-xs">
                  <span className="text-muted-foreground">{relativeTime(a.at)}</span>
                  <div className="min-w-0">
                    <div className="font-medium truncate">{u?.fullName ?? a.actorId}</div>
                    <Badge variant="outline" className="text-[10px] uppercase">{a.actorKind.replace("_", " ")}</Badge>
                  </div>
                  <span className="mono">{a.action}</span>
                  <span className="mono">{a.resourceKind}/{a.resourceId}</span>
                  <span className="text-muted-foreground">{a.justification ?? "—"}</span>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
