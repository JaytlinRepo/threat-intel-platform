"use client";
import { useState } from "react";
import { useStore, useSourcesMap } from "@/lib/store";
import { TriageRow, computeIRMatches } from "@/components/triage/triage-row";
import { computeVerdict, bucketFromScore } from "@/lib/scoring";
import { computeRelevance } from "@/lib/relevance";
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
          <StatCard label="Internally observed" value={internal} icon={Target} accent="text-neutral-900" emphasized />
          <StatCard label="Mass scanners" value={massScanners} icon={EyeOff} accent="text-amber-700" />
          <StatCard label="Low-confidence" value={lowConfidence} icon={ShieldCheck} accent="text-neutral-500" />
        </div>
      </section>

      {/* Active queue + side rail */}
      <section className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-10">
        <div>
          <div className="flex items-center justify-between">
            <div className="text-[11px] uppercase tracking-[0.18em] text-neutral-500">
              Queue · {aboveFloor.length}
            </div>
            <Link
              href="/indicators"
              className="text-[13px] font-medium text-neutral-900 hover:underline"
            >
              Full inventory →
            </Link>
          </div>

          <div className="mt-4 space-y-2.5">
            {visible.map(({ i }) => (
              <TriageRow key={i.id} indicator={i} />
            ))}
            {aboveFloor.length === 0 && !showSuppressed && (
              <div className="rounded-xl border border-dashed border-neutral-300 bg-neutral-50/60 px-6 py-8 text-center text-[12px] text-neutral-500">
                Queue · 0
              </div>
            )}
          </div>

          {/* §2.7 suppression affordance — surface the count of hidden items
              without surfacing the items themselves. */}
          {belowFloor.length > 0 && (
            <button
              onClick={() => setShowSuppressed((v) => !v)}
              className="mt-4 flex w-full items-center justify-between rounded-md border border-dashed border-neutral-300 bg-neutral-50/40 px-4 py-3 text-[12px] text-neutral-600 transition-colors hover:border-neutral-400 hover:bg-neutral-50"
              aria-expanded={showSuppressed}
            >
              <span className="inline-flex items-center gap-2">
                <EyeIcon className="h-3.5 w-3.5 text-neutral-500" />
                <span className="text-[10px] uppercase tracking-[0.18em] text-neutral-500">
                  Below floor (≤ {(RELEVANCE_FLOOR * 100).toFixed(0)}) ·{" "}
                  <span className="font-mono tabular-nums text-neutral-900">{belowFloor.length}</span>
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-neutral-900">
                {showSuppressed ? "Hide" : "Show"}
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${showSuppressed ? "rotate-180" : ""}`}
                />
              </span>
            </button>
          )}
        </div>

        <aside className="space-y-6">
          <div className="rounded-xl border border-neutral-200 bg-white p-6">
            <div className="text-[11px] uppercase tracking-[0.18em] text-neutral-500">
              Active intelligence requirements · {irs.filter((i) => i.active).length}
            </div>
            <div className="mt-4 space-y-2.5">
              {irs.filter((i) => i.active).map((ir) => (
                <div
                  key={ir.id}
                  className="rounded-md border border-neutral-200 bg-neutral-50/60 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-neutral-900">{ir.pir}</span>
                    <Badge
                      variant={ir.priority === "p0" ? "destructive" : "outline"}
                      className="text-[10px] uppercase tracking-widest"
                    >
                      {ir.priority}
                    </Badge>
                  </div>
                  <p className="mt-1 text-[12px] leading-relaxed text-neutral-600 line-clamp-2">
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
          ? "rounded-xl border border-neutral-300 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
          : "rounded-xl border border-neutral-200 bg-white p-5"
      }
    >
      <div className="flex items-start justify-between">
        <div className="text-[10px] uppercase tracking-[0.18em] text-neutral-500">{label}</div>
        <Icon className={`h-4 w-4 ${accent}`} />
      </div>
      <div className="mt-4 font-mono text-[32px] leading-none font-semibold tabular-nums tracking-tight text-neutral-900">
        {value}
      </div>
    </div>
  );
}
