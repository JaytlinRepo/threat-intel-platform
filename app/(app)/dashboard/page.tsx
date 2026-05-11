"use client";
import { useStore } from "@/lib/store";
import { TriageRow, computeIRMatches } from "@/components/triage/triage-row";
import { computeVerdict, bucketFromScore } from "@/lib/scoring";
import { computeRelevance } from "@/lib/relevance";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Activity, AlertTriangle, ShieldCheck, Target, EyeOff } from "lucide-react";
import Link from "next/link";

export default function DashboardPage() {
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const sources = useStore((s) => s.sourcesById());
  const irs = useStore((s) => s.intelligenceRequirements);
  const groups = useStore((s) => s.threatGroups);
  const user = useStore((s) => s.users.find((u) => u.id === s.currentUserId)!);

  // Rank indicators by relevance (§2.7). "We show you less, on purpose."
  const ranked = indicators
    .filter((i) => i.state !== "deprecated")
    .map((i) => {
      const ev = evidence.filter((e) => e.subjectId === i.id);
      const verdict = computeVerdict(i, ev, sources);
      const irMatches = computeIRMatches(i, irs, groups);
      const relevance = computeRelevance({
        indicator: i,
        verdict,
        activeIRs: irs.filter((ir) => ir.active),
        analyst: user,
        irMatches,
        assetCriticality: i.activityClass === "c2" ? 0.9 : 0.5,
        threatGroupFit: i.threatGroupIds.length > 0 ? 0.85 : 0.2,
        sourceAgreement: 0.6,
      });
      return { i, verdict, relevance };
    })
    .sort((a, b) => b.relevance.total - a.relevance.total);

  const critical = ranked.filter((r) => bucketFromScore(r.verdict.score) === "critical").length;
  const high = ranked.filter((r) => bucketFromScore(r.verdict.score) === "high").length;
  const internal = ranked.filter((r) => r.i.internalObservation).length;
  const massScanners = ranked.filter((r) => r.i.isMassScanner).length;
  const lowConfidence = ranked.filter((r) => r.verdict.flaggedLowConfidence).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Triage queue</h1>
        <p className="text-sm text-muted-foreground">
          Ranked by relevance to your environment, intelligence requirements, and the threats this analyst tracks.
          Activity volume is explicitly not a signal — internal observation is the strongest. We show you less, on purpose.
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <StatCard label="Critical" value={critical} icon={AlertTriangle} accent="text-sev-critical" />
        <StatCard label="High" value={high} icon={Activity} accent="text-sev-high" />
        <StatCard label="Internally observed" value={internal} icon={Target} accent="text-primary" />
        <StatCard label="Mass scanners" value={massScanners} icon={EyeOff} accent="text-amber-300" />
        <StatCard label="Low-confidence verdicts" value={lowConfidence} icon={ShieldCheck} accent="text-muted-foreground" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Active queue · {ranked.length} indicators</h2>
            <Link href="/indicators" className="text-xs text-muted-foreground hover:text-foreground">
              View full inventory →
            </Link>
          </div>
          <div className="space-y-2">
            {ranked.map(({ i }) => (
              <TriageRow key={i.id} indicator={i} />
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Active intelligence requirements</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {irs.filter((i) => i.active).map((ir) => (
                <div key={ir.id} className="rounded border bg-card/60 p-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">{ir.pir}</span>
                    <Badge variant={ir.priority === "p0" ? "destructive" : "outline"} className="text-[10px] uppercase">{ir.priority}</Badge>
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground line-clamp-2">{ir.description}</p>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Why this ranking?</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-muted-foreground">
              <p>Relevance is computed per-analyst from a weighted composite:</p>
              <ul className="space-y-1 list-disc pl-4">
                <li><strong className="text-foreground">Internal observation</strong> — strongest single signal.</li>
                <li><strong className="text-foreground">IR alignment</strong> — your active priority requirements.</li>
                <li><strong className="text-foreground">Activity character</strong> — C2 &amp; exfil &gt; scanning.</li>
                <li><strong className="text-foreground">Recency, threat profile, source agreement.</strong></li>
              </ul>
              <p>Volume is shown but never weighted. Confirmed mass scanners are visually labeled and suppressed unless internally observed.</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon: Icon,
  accent,
}: {
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
}) {
  return (
    <Card>
      <CardContent className="flex items-center justify-between pt-6">
        <div>
          <div className="stat-label">{label}</div>
          <div className="stat-num">{value}</div>
        </div>
        <Icon className={`h-6 w-6 ${accent}`} />
      </CardContent>
    </Card>
  );
}
