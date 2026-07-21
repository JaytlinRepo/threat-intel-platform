"use client";
import { useMemo, useState } from "react";
import { useStore, useSourcesMap } from "@/lib/store";
import { TriageRow, computeIRMatches } from "@/components/triage/triage-row";
import { computeIndicatorVerdict } from "@/lib/indicator-verdict";
import { bucketFromScore } from "@/lib/scoring";
import { computeRelevance } from "@/lib/relevance";
import { indexEvidenceByIndicatorId } from "@/lib/evidence-index";
import { Badge } from "@/components/ui/badge";
import { Activity, AlertTriangle, ShieldCheck, Target, EyeOff, EyeIcon, ChevronDown } from "lucide-react";
import Link from "next/link";

// §2.7 — "Low-relevance data stays in the platform and remains searchable and
// exportable; it does not get shoved at the analyst by default."
// Anything below this floor is hidden from the default triage queue. The analyst
// can opt into seeing it, and can always reach it via /indicators.
const RELEVANCE_FLOOR = 0.35;

export default function DashboardPage() {
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const sources = useSourcesMap();
  const irs = useStore((s) => s.intelligenceRequirements);
  const groups = useStore((s) => s.threatGroups);
  const user = useStore((s) => s.users.find((u) => u.id === s.currentUserId)!);

  const ranked = useMemo(() => {
    const evidenceByIndicatorId = indexEvidenceByIndicatorId(evidence);
    return indicators
      .filter((i) => i.state !== "deprecated")
      .map((i) => {
        const ev = evidenceByIndicatorId.get(i.id) ?? [];
        const verdict = computeIndicatorVerdict(i, ev, sources);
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
  }, [indicators, evidence, sources, irs, groups, user]);

  const aboveFloor = ranked.filter((r) => r.relevance.total >= RELEVANCE_FLOOR);
  const belowFloor = ranked.filter((r) => r.relevance.total < RELEVANCE_FLOOR);
  const [showSuppressed, setShowSuppressed] = useState(false);
  const visible = showSuppressed ? ranked : aboveFloor;

  const critical = aboveFloor.filter((r) => bucketFromScore(r.verdict.score) === "critical").length;
  const high = aboveFloor.filter((r) => bucketFromScore(r.verdict.score) === "high").length;
  const internal = aboveFloor.filter((r) => r.i.internalObservation).length;
  const massScanners = aboveFloor.filter((r) => r.i.isMassScanner).length;
  const lowConfidence = aboveFloor.filter((r) => r.verdict.flaggedLowConfidence).length;

  return (
    <div className="mx-auto max-w-7xl space-y-10">
      <section>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <StatCard label="Critical" value={critical} icon={AlertTriangle} accent="text-red-600" />
          <StatCard label="High" value={high} icon={Activity} accent="text-orange-600" />
          <StatCard label="Internally observed" value={internal} icon={Target} accent="text-foreground" emphasized />
          <StatCard label="Mass scanners" value={massScanners} icon={EyeOff} accent="text-amber-700" />
          <StatCard label="Low-confidence" value={lowConfidence} icon={ShieldCheck} accent="text-foreground/70" />
        </div>
      </section>

      {/* Active queue + side rail */}
      <section className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-10">
        <div>
          <div className="flex items-center justify-between">
            <div className="text-[13px] uppercase tracking-[0.18em] text-foreground/70">
              Queue · {aboveFloor.length}
            </div>
            <Link
              href="/indicators"
              className="text-[15px] font-medium text-foreground hover:underline"
            >
              Full inventory →
            </Link>
          </div>

          <div className="mt-4 space-y-2.5">
            {visible.map(({ i }) => (
              <TriageRow key={i.id} indicator={i} />
            ))}
            {aboveFloor.length === 0 && !showSuppressed && (
              <div className="rounded-xl border border-dashed border-foreground/15 bg-foreground/[0.03] px-6 py-8 text-center text-[14px] text-foreground/70">
                Queue · 0
              </div>
            )}
          </div>

          {/* §2.7 suppression affordance — surface the count of hidden items
              without surfacing the items themselves. */}
          {belowFloor.length > 0 && (
            <button
              onClick={() => setShowSuppressed((v) => !v)}
              className="mt-4 flex w-full items-center justify-between rounded-md border border-dashed border-foreground/15 bg-foreground/[0.02] px-4 py-3 text-[14px] text-foreground/70 transition-colors hover:border-foreground/20 hover:bg-foreground/[0.04]"
              aria-expanded={showSuppressed}
            >
              <span className="inline-flex items-center gap-2">
                <EyeIcon className="h-3.5 w-3.5 text-foreground/70" />
                <span className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">
                  Below floor (≤ {(RELEVANCE_FLOOR * 100).toFixed(0)}) ·{" "}
                  <span className="font-mono tabular-nums text-foreground">{belowFloor.length}</span>
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                {showSuppressed ? "Hide" : "Show"}
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${showSuppressed ? "rotate-180" : ""}`}
                />
              </span>
            </button>
          )}
        </div>

        <aside className="space-y-6">
          <div className="rounded-xl border border-foreground/10 bg-card p-6">
            <div className="text-[13px] uppercase tracking-[0.18em] text-foreground/70">
              Active intelligence requirements · {irs.filter((i) => i.active).length}
            </div>
            <div className="mt-4 space-y-2.5">
              {irs.filter((i) => i.active).map((ir) => (
                <div
                  key={ir.id}
                  className="rounded-md border border-foreground/10 bg-foreground/[0.03] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[15px] font-semibold text-foreground">{ir.pir}</span>
                    <Badge
                      variant={ir.priority === "p0" ? "destructive" : "outline"}
                      className="text-[12px] uppercase tracking-widest"
                    >
                      {ir.priority}
                    </Badge>
                  </div>
                  <p className="mt-1 text-[14px] leading-relaxed text-foreground/70 line-clamp-2">
                    {ir.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </section>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon: Icon,
  accent,
  emphasized = false,
}: {
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
  emphasized?: boolean;
}) {
  return (
    <div
      className={
        emphasized
          ? "rounded-xl border border-foreground/15 bg-card p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
          : "rounded-xl border border-foreground/10 bg-card p-5"
      }
    >
      <div className="flex items-start justify-between">
        <div className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">{label}</div>
        <Icon className={`h-4 w-4 ${accent}`} />
      </div>
      <div className="mt-4 font-mono text-[32px] leading-none font-semibold tabular-nums tracking-tight text-foreground">
        {value}
      </div>
    </div>
  );
}
