"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useStore, useSourcesMap } from "@/lib/store";
import { ExportMenu } from "@/components/export/export-menu";
import { CoverageBadge } from "@/components/intelligence/coverage-badge";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { computeIRCoverage, coverageStatusRank } from "@/lib/ir-coverage";
import { buildCollectionPlan } from "@/lib/collection-plan";
import { PLATFORM_ENRICHMENT_KINDS } from "@/lib/integration-catalog";
import { cn } from "@/lib/utils";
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

  // Collection plan — roll the per-requirement collection gaps into a ranked
  // "what to add" list. Requirements drive collection; PLATFORM_ENRICHMENT_KINDS
  // is the always-on baseline, so only genuine gaps (dark-web, supply-chain)
  // surface here.
  const collectionPlan = useMemo(
    () => buildCollectionPlan({ requirements: irs, availableKinds: PLATFORM_ENRICHMENT_KINDS }),
    [irs]
  );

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
      <header className="max-w-2xl">
        <div className="flex items-center gap-2">
          <h2 className="text-[20px] font-medium text-foreground">
            What your team is tasked to track
          </h2>
          <TooltipInfo>
            Standing priorities your CTI team has been asked to answer — for example,{" "}
            <span className="italic">
              &ldquo;Are nation-state actors targeting our sector?&rdquo;
            </span>{" "}
            Sorted by coverage state so requirements with no recent matches surface first. Click any
            to see what you&apos;ve collected against it.
          </TooltipInfo>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-[13px] text-foreground/70">
          {ranked.length === 0 ? (
            <span>No requirements yet — add your team&apos;s standing priorities.</span>
          ) : darkCount > 0 ? (
            <span>
              <span className="font-mono tabular-nums text-red-300">{darkCount}</span> of{" "}
              <span className="font-mono tabular-nums text-foreground">{ranked.length}</span>{" "}
              requirements have no recent coverage.
            </span>
          ) : (
            <span>
              All <span className="font-mono tabular-nums text-foreground">{ranked.length}</span>{" "}
              requirements have matched indicators in the last 30 days.
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <Link
              href="/intelligence/requirements/new"
              className="inline-flex items-center gap-2 rounded-full border border-foreground/30 px-4 py-1.5 text-[14px] font-medium text-foreground hover:border-foreground/60"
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

      {collectionPlan.recommendations.length > 0 && (
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] uppercase tracking-widest text-foreground/65">
              Close your collection gaps
            </span>
            <TooltipInfo>
              What to add to cover the requirements you&apos;re currently blind on, ranked by
              priority-weighted impact. Your requirements drive what you need to collect.
            </TooltipInfo>
          </div>
          <ul className="mt-2 divide-y divide-foreground/[0.06] border-y border-foreground/[0.06]">
            {collectionPlan.recommendations.map((rec) => (
              <li key={rec.archetype} className="flex items-center justify-between gap-3 py-2.5 text-[13px]">
                <div className="min-w-0">
                  <span className="font-medium text-foreground">{rec.label}</span>
                  {!rec.connectorAvailable && (
                    <span className="ml-2 text-[10px] uppercase tracking-widest text-red-300/80">
                      no source yet
                    </span>
                  )}
                  <span className="ml-2 text-foreground/55">
                    covers{" "}
                    {rec.blockedRequirements
                      .map((b) => `${b.pir.split(":")[0]} (${b.priority.toUpperCase()})`)
                      .join(", ")}
                  </span>
                </div>
                <span className="shrink-0 font-mono text-[12px] tabular-nums text-foreground/65">
                  impact {rec.impactScore}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {ranked.length === 0 ? (
        <div className="rounded-xl border border-dashed border-foreground/15 bg-foreground/[0.02] px-6 py-12 text-center">
          <p className="text-[15px] font-medium text-foreground">No intelligence requirements yet</p>
          <p className="mx-auto mt-2 max-w-md text-[14px] text-foreground/70">
            Requirements encode what your CTI team is asked to find — APT targeting, ransomware
            brokers, supply chain risk, and so on. Add your own standing priorities here.
          </p>
          {isAdmin && (
            <Link
              href="/intelligence/requirements/new"
              className="mt-6 inline-flex items-center gap-2 rounded-full border border-foreground/30 bg-foreground/[0.04] dark:bg-black/20 px-4 py-2 text-[14px] font-medium text-foreground hover:bg-foreground/[0.06]"
            >
              <PlusCircle className="h-4 w-4" />
              Add your first requirement
            </Link>
          )}
        </div>
      ) : (
      <ul className="divide-y divide-foreground/[0.06] border-t border-foreground/[0.06]">
        {ranked.map(({ ir, coverage }) => (
          <li key={ir.id}>
            <Link
              href={`/intelligence/requirements/${ir.id}`}
              className="group -mx-2 flex items-start justify-between gap-4 rounded-md px-2 py-3 transition-colors hover:bg-foreground/[0.03]"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-[15px] font-medium tracking-tight text-foreground">
                    {ir.pir}
                  </span>
                  <CoverageBadge status={coverage.status} variant="full" />
                  <span
                    className={cn(
                      "text-[11px] font-medium uppercase tracking-widest",
                      ir.priority === "p0"
                        ? "text-red-300"
                        : ir.priority === "p1"
                          ? "text-foreground/80"
                          : "text-foreground/55"
                    )}
                  >
                    {ir.priority}
                  </span>
                </div>
                <p className="mt-0.5 line-clamp-1 text-[13px] text-foreground/55">{ir.description}</p>
              </div>
              <div className="inline-flex shrink-0 items-center gap-1.5 pt-0.5 text-[13px] text-foreground/70">
                <span className="font-mono tabular-nums text-foreground">
                  {coverage.totalMatches}
                </span>
                <span className="text-foreground/55">matching</span>
                {coverage.newThisWeek > 0 && (
                  <span className="text-emerald-300/85">+{coverage.newThisWeek}</span>
                )}
                <ChevronRight className="h-3.5 w-3.5 text-foreground/35 group-hover:text-foreground/70" />
              </div>
            </Link>
          </li>
        ))}
      </ul>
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
