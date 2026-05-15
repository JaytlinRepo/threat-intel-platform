"use client";
import { useMemo } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { Badge } from "@/components/ui/badge";
import { computeIRMatches } from "@/components/triage/triage-row";
import { ChevronRight } from "lucide-react";

// Intelligence requirements — first-class objects (§3.1) that drive ingestion
// priority, enrichment depth, triage ranking, and dashboard relevance.
export default function RequirementsTab() {
  const irs = useStore((s) => s.intelligenceRequirements);
  const users = useStore((s) => s.users);
  const indicators = useStore((s) => s.indicators);
  const groups = useStore((s) => s.threatGroups);

  // Match counts per IR — same logic as the Live dashboard's relevance ranking.
  const matchCountByIR = useMemo(() => {
    const counts = new Map<string, number>();
    for (const i of indicators) {
      for (const irId of computeIRMatches(i, irs, groups)) {
        counts.set(irId, (counts.get(irId) ?? 0) + 1);
      }
    }
    return counts;
  }, [indicators, irs, groups]);

  return (
    <div className="space-y-5">
      <header className="space-y-2 max-w-2xl">
        <h2 className="text-[20px] font-medium text-[#D6D8D8]">
          What your team is tasked to track
        </h2>
        <p className="text-[14px] leading-relaxed text-[#D6D8D8]/70">
          Standing priorities your CTI team has been asked to answer — for example,{" "}
          <span className="italic text-[#D6D8D8]/85">
            &ldquo;Are nation-state actors targeting our sector?&rdquo;
          </span>{" "}
          Every requirement here drives what the platform prioritizes collecting and how it ranks
          relevance on the Live dashboard.{" "}
          <span className="text-[#D6D8D8]/85">
            Click a requirement to see what you&apos;ve collected against it.
          </span>
        </p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {irs.map((ir) => {
          const owner = users.find((u) => u.id === ir.owner);
          const matches = matchCountByIR.get(ir.id) ?? 0;
          return (
            <Link
              key={ir.id}
              href={`/intelligence/requirements/${ir.id}`}
              className="rounded-xl border border-white/10 bg-card p-5 transition-colors hover:border-white/25 hover:bg-white/[0.03]"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-[15px] font-medium tracking-tight text-[#D6D8D8]">{ir.pir}</h3>
                <Badge
                  variant={ir.priority === "p0" ? "destructive" : ir.priority === "p1" ? "default" : "outline"}
                  className="text-[12px] uppercase tracking-widest shrink-0"
                >
                  {ir.priority}
                </Badge>
              </div>
              <p className="mt-2 text-[14px] leading-relaxed text-[#D6D8D8]/80">{ir.description}</p>
              <div className="mt-3 flex items-center justify-between gap-2 text-[13px] text-[#D6D8D8]/70">
                <span className="truncate">Owner · {owner?.fullName ?? "—"}</span>
                <span className="inline-flex items-center gap-1 shrink-0">
                  <span className="font-mono tabular-nums text-[#D6D8D8]">{matches}</span>
                  <span>matching</span>
                  <ChevronRight className="h-3 w-3" />
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
