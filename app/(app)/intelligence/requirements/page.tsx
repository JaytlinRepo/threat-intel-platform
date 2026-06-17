"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useStore, useSourcesMap } from "@/lib/store";
import { Badge } from "@/components/ui/badge";
import { ExportMenu } from "@/components/export/export-menu";
import { CoverageBadge } from "@/components/intelligence/coverage-badge";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { computeIRCoverage, coverageStatusRank } from "@/lib/ir-coverage";
import { relativeTime } from "@/lib/utils";
import type { ExportColumn } from "@/lib/export";
import { ChevronRight, PlusCircle } from "lucide-react";

// Intelligence requirements — first-class objects (§3.1) that drive ingestion
// priority, enrichment depth, triage ranking, and dashboard relevance. The
// list view sorts by coverage state — dark P0s float to the top so the CTI
// lead lands on what's actually unaddressed.
export default function RequirementsTab() {
  const irs = useStore((s) => s.intelligenceRequirements);
  const users = useStore((s) => s.users);
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const groups = useStore((s) => s.threatGroups);
  const sources = useSourcesMap();
  const currentUser = useStore((s) => s.currentUser());
  const isAdmin = currentUser.role === "admin";

  // Compute coverage per IR + sort: dark first, then low, then healthy.
  // Within each band, P0 → P1 → P2 so the highest-priority gap rises first.
  const ranked = useMemo(() => {
    return irs
      .map((ir) => ({
        ir,
        owner: users.find((u) => u.id === ir.owner),
        coverage: computeIRCoverage(ir, indicators, evidence, groups, sources),
      }))
      .sort((a, b) => {
        const sa = coverageStatusRank(a.coverage.status);
        const sb = coverageStatusRank(b.coverage.status);
        if (sa !== sb) return sa - sb;
        return priorityRank(a.ir.priority) - priorityRank(b.ir.priority);
      });
  }, [irs, users, indicators, evidence, groups, sources]);

  // CSV / Excel export — coverage snapshot the CTI lead can paste into a deck.
  const exportRows = useMemo(
    () =>
      ranked.map(({ ir, owner, coverage }) => ({
        priority: ir.priority,
        status: coverage.status,
        pir: ir.pir,
        active: ir.active ? "active" : "inactive",
        owner: owner?.fullName ?? ir.owner,
        totalMatches: coverage.totalMatches,
        newThisWeek: coverage.newThisWeek,
        mostRecent: coverage.mostRecent ?? "",
        topContributor: coverage.topContributor?.sourceName ?? "",
      })),
    [ranked]
  );
  const exportColumns: ExportColumn<(typeof exportRows)[number]>[] = [
    { key: "priority", label: "Priority", value: (r) => r.priority },
    { key: "status", label: "Coverage", value: (r) => r.status },
    { key: "pir", label: "Requirement", value: (r) => r.pir },
    { key: "active", label: "State", value: (r) => r.active },
    { key: "owner", label: "Owner", value: (r) => r.owner },
    { key: "totalMatches", label: "Matching indicators", value: (r) => String(r.totalMatches) },
    { key: "newThisWeek", label: "New (7d)", value: (r) => String(r.newThisWeek) },
    { key: "mostRecent", label: "Most recent match", value: (r) => r.mostRecent },
    { key: "topContributor", label: "Top contributor", value: (r) => r.topContributor },
  ];

  const darkCount = ranked.filter((r) => r.coverage.status === "dark").length;

  return (
    <div className="space-y-5">
      <header className="space-y-1.5 max-w-2xl">
        <div className="flex items-center gap-2">
          <h2 className="text-[20px] font-medium text-[#D6D8D8]">
            What your team is tasked to track
          </h2>
          <TooltipInfo>
            Standing priorities your CTI team has been asked to answer — for example,{" "}
            <span className="italic">
              &ldquo;Are nation-state actors targeting our sector?&rdquo;
            </span>{" "}
            Sorted by coverage state so requirements with no recent matches surface first.
          </TooltipInfo>
        </div>
        <p className="text-[13px] text-[#D6D8D8]/70">
          Standing priorities. Click any to see what you&apos;ve collected against it.
        </p>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-[13px] text-[#D6D8D8]/70">
          {ranked.length === 0 ? (
            <span>No requirements yet — add your team&apos;s standing priorities.</span>
          ) : darkCount > 0 ? (
            <span>
              <span className="font-mono tabular-nums text-red-300">{darkCount}</span> of{" "}
              <span className="font-mono tabular-nums text-[#D6D8D8]">{ranked.length}</span>{" "}
              requirements have no recent coverage.
            </span>
          ) : (
            <span>
              All <span className="font-mono tabular-nums text-[#D6D8D8]">{ranked.length}</span>{" "}
              requirements have matched indicators in the last 30 days.
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <Link
              href="/intelligence/requirements/new"
              className="inline-flex items-center gap-2 rounded-full border border-[#D6D8D8]/30 px-4 py-1.5 text-[14px] font-medium text-[#D6D8D8] hover:border-[#D6D8D8]/60"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              Add requirement
            </Link>
          )}
          {ranked.length > 0 && (
            <ExportMenu
              rows={exportRows}
              columns={exportColumns}
              filenameStem="ir-coverage"
              sheetName="IR coverage"
              label="Export coverage"
              auditResourceKind="intelligence_requirement"
            />
          )}
        </div>
      </div>

      {ranked.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-12 text-center">
          <p className="text-[15px] font-medium text-[#D6D8D8]">No intelligence requirements yet</p>
          <p className="mx-auto mt-2 max-w-md text-[14px] text-[#D6D8D8]/70">
            Requirements encode what your CTI team is asked to find — APT targeting, ransomware
            brokers, supply chain risk, and so on. Add your own standing priorities here.
          </p>
          {isAdmin && (
            <Link
              href="/intelligence/requirements/new"
              className="mt-6 inline-flex items-center gap-2 rounded-full border border-[#D6D8D8]/30 bg-white/[0.04] px-4 py-2 text-[14px] font-medium text-[#D6D8D8] hover:bg-white/[0.06]"
            >
              <PlusCircle className="h-4 w-4" />
              Add your first requirement
            </Link>
          )}
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {ranked.map(({ ir, owner, coverage }) => (
          <Link
            key={ir.id}
            href={`/intelligence/requirements/${ir.id}`}
            className="rounded-xl border border-white/10 bg-card p-5 transition-colors hover:border-white/25 hover:bg-white/[0.03]"
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-[15px] font-medium tracking-tight text-[#D6D8D8]">{ir.pir}</h3>
              <div className="flex items-center gap-1.5 shrink-0">
                <CoverageBadge status={coverage.status} variant="full" />
                <Badge
                  variant={
                    ir.priority === "p0"
                      ? "destructive"
                      : ir.priority === "p1"
                      ? "default"
                      : "outline"
                  }
                  className="text-[11px] uppercase tracking-widest"
                >
                  {ir.priority}
                </Badge>
              </div>
            </div>
            <p className="mt-2 text-[14px] leading-relaxed text-[#D6D8D8]/80">{ir.description}</p>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#D6D8D8]/70">
              <span className="truncate">Owner · {owner?.fullName ?? "—"}</span>
              <span className="inline-flex items-center gap-1.5 shrink-0">
                <span>
                  <span className="font-mono tabular-nums text-[#D6D8D8]">
                    {coverage.totalMatches}
                  </span>{" "}
                  matching
                </span>
                {coverage.newThisWeek > 0 && (
                  <span className="text-emerald-300/85">
                    +{coverage.newThisWeek} this week
                  </span>
                )}
                {coverage.mostRecent && (
                  <span className="text-[#D6D8D8]/55">
                    · last {relativeTime(coverage.mostRecent)}
                  </span>
                )}
                <ChevronRight className="h-3 w-3" />
              </span>
            </div>
          </Link>
        ))}
      </div>
      )}
    </div>
  );
}

function priorityRank(p: string): number {
  if (p === "p0") return 0;
  if (p === "p1") return 1;
  if (p === "p2") return 2;
  return 3;
}
