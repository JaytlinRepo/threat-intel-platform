"use client";

// Intelligence requirement record — what we're tasked against, plus every
// indicator currently matching it. Turns the IR card from a dead end into a
// navigable surface. The matched-indicator list uses computeIRMatches so the
// page reflects the same logic that drives Live-dashboard relevance ranking.

import { useMemo } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useStore, useSourcesMap } from "@/lib/store";
import { computeVerdict, verdictChipProps } from "@/lib/scoring";
import { computeIRMatches } from "@/components/triage/triage-row";
import { ScoreChip } from "@/components/design-system";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, ArrowUpRight, Target } from "lucide-react";
import { relativeTime } from "@/lib/utils";

export default function RequirementRecord() {
  const params = useParams<{ id: string }>();
  const irs = useStore((s) => s.intelligenceRequirements);
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const groups = useStore((s) => s.threatGroups);
  const users = useStore((s) => s.users);
  const sources = useSourcesMap();

  const ir = irs.find((x) => x.id === params.id);

  const matchingIndicators = useMemo(() => {
    if (!ir) return [];
    return indicators.filter((i) => computeIRMatches(i, [ir], groups).includes(ir.id));
  }, [ir, indicators, groups]);

  if (!ir) {
    return (
      <div className="space-y-4">
        <Link
          href="/intelligence/requirements"
          className="inline-flex items-center gap-1.5 text-[14px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to requirements
        </Link>
        <p className="text-[14px] text-[#D6D8D8]/70">Requirement not found.</p>
      </div>
    );
  }

  const owner = users.find((u) => u.id === ir.owner);

  return (
    <div className="space-y-8">
      <Link
        href="/intelligence/requirements"
        className="inline-flex items-center gap-1.5 text-[14px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to requirements
      </Link>

      <header className="space-y-3">
        <div className="flex items-center gap-2 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
          <Target className="h-3 w-3" />
          Intelligence requirement
        </div>
        <h2 className="text-[24px] font-medium tracking-tight text-[#D6D8D8]">{ir.pir}</h2>
        <p className="text-[14px] leading-relaxed text-[#D6D8D8]/85 max-w-2xl">{ir.description}</p>
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant={ir.priority === "p0" ? "destructive" : ir.priority === "p1" ? "default" : "outline"}
            className="text-[12px] uppercase tracking-widest"
          >
            {ir.priority}
          </Badge>
          <Badge variant="outline" className="text-[12px] uppercase tracking-widest">
            {ir.active ? "Active" : "Inactive"}
          </Badge>
          <span className="text-[13px] text-[#D6D8D8]/70">
            Owner · {owner?.fullName ?? ir.owner}
          </span>
        </div>
      </header>

      <section>
        <div className="mb-3">
          <h3 className="text-[16px] font-medium text-[#D6D8D8]">
            Matching indicators · {matchingIndicators.length}
          </h3>
          <p className="mt-0.5 text-[13px] text-[#D6D8D8]/70">
            Indicators currently in inventory that satisfy this requirement&apos;s match logic.
          </p>
        </div>

        {matchingIndicators.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-card p-6 text-[14px] text-[#D6D8D8]/70">
            No indicators matching this requirement yet. Coverage gap — analysts may need to seed
            collection.
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-white/10 bg-card">
            <ul className="divide-y divide-white/[0.06]">
              {matchingIndicators.map((i) => {
                const ev = evidence.filter((e) => e.subjectId === i.id);
                const verdict = computeVerdict(i, ev, sources);
                return (
                  <li key={i.id}>
                    <Link
                      href={`/workbench/indicators?selected=${i.id}`}
                      className="grid grid-cols-[1fr_auto] items-center gap-3 px-5 py-3 hover:bg-white/[0.03]"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[14px] text-[#D6D8D8] truncate">
                            {i.value}
                          </span>
                          <Badge variant="outline" className="text-[11px] uppercase tracking-widest">
                            {i.type}
                          </Badge>
                          {i.internalObservation && (
                            <Badge
                              variant="outline"
                              className="border-[#D6D8D8] bg-[#D6D8D8] text-[#0F1523] text-[11px] uppercase tracking-widest"
                            >
                              Internal
                            </Badge>
                          )}
                        </div>
                        <div className="mt-0.5 text-[12px] text-[#D6D8D8]/65 capitalize">
                          {i.activityClass.replace(/_/g, " ")} · {relativeTime(i.createdAt)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <ScoreChip {...verdictChipProps(verdict)} variant="compact" />
                        <ArrowUpRight className="h-3 w-3 text-[#D6D8D8]/55" />
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
