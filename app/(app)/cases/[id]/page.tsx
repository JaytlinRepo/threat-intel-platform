"use client";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { computeVerdict } from "@/lib/scoring";
import { VerdictBar } from "@/components/verdict/verdict-bar";
import { ArrowLeft } from "lucide-react";
import { relativeTime } from "@/lib/utils";

export default function CaseDetailPage() {
  const params = useParams<{ id: string }>();
  const c = useStore((s) => s.cases.find((x) => x.id === params.id));
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const sources = useStore((s) => s.sourcesById());
  const users = useStore((s) => s.users);
  const irs = useStore((s) => s.intelligenceRequirements);

  if (!c) return <div>Case not found.</div>;

  const owner = users.find((u) => u.id === c.assignedTo);
  const caseIndicators = indicators.filter((i) => c.indicatorIds.includes(i.id));

  return (
    <div className="space-y-6">
      <div>
        <Link href="/cases" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-3 w-3" /> Cases
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">{c.title}</h1>
        <div className="text-xs text-muted-foreground">
          Assignee: {owner?.fullName} · {relativeTime(c.createdAt)} · status <Badge variant="outline" className="text-[10px] uppercase">{c.status.replace(/_/g, " ")}</Badge>
        </div>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Summary</CardTitle></CardHeader>
        <CardContent>
          <p className="text-sm">{c.summary}</p>
          {c.intelligenceRequirementIds.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1">
              {c.intelligenceRequirementIds.map((id) => {
                const ir = irs.find((x) => x.id === id);
                return ir ? <Badge key={id} variant="outline" className="text-[10px]">{ir.pir}</Badge> : null;
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Indicators on this case ({caseIndicators.length})</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {caseIndicators.map((i) => {
            const ev = evidence.filter((e) => e.subjectId === i.id);
            const v = computeVerdict(i, ev, sources);
            return (
              <Link key={i.id} href={`/indicators/${i.id}`} className="block panel row-hover px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="ind-value">{i.value}</div>
                    <div className="text-[11px] text-muted-foreground capitalize">{i.activityClass.replace(/_/g, " ")} · {relativeTime(i.createdAt)}</div>
                  </div>
                  <VerdictBar verdict={v} compact />
                </div>
              </Link>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
