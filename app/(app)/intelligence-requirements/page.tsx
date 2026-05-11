"use client";
import { useStore } from "@/lib/store";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default function IRsPage() {
  const irs = useStore((s) => s.intelligenceRequirements);
  const users = useStore((s) => s.users);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Intelligence requirements</h1>
        <p className="text-sm text-muted-foreground">
          First-class objects (§3.1). Drive ingestion priority, enrichment depth, triage ranking, and dashboard relevance.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {irs.map((ir) => {
          const owner = users.find((u) => u.id === ir.owner);
          return (
            <Card key={ir.id}>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-base">{ir.pir}</CardTitle>
                  <Badge variant={ir.priority === "p0" ? "destructive" : ir.priority === "p1" ? "default" : "outline"} className="text-[10px] uppercase">
                    {ir.priority}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p>{ir.description}</p>
                <div className="text-[11px] text-muted-foreground">
                  Owner: {owner?.fullName} · {ir.active ? "Active" : "Inactive"}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
