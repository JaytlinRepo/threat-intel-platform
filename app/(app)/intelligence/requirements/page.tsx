"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { ExportMenu } from "@/components/export/export-menu";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { APP_SECTION_TITLE } from "@/components/dashboard/dashboard-typography";
import { cn } from "@/lib/utils";
import type { ExportColumn } from "@/lib/export";
import { ChevronRight, PlusCircle } from "lucide-react";

// Intelligence requirements — the standing priorities the CTI team is tasked to
// answer. Listed highest-priority first; open one to see the indicators matching
// it and its match rule.
export default function RequirementsTab() {
  const irs = useStore((s) => s.intelligenceRequirements);
  const users = useStore((s) => s.users);
  const currentUser = useStore((s) => s.currentUser());
  const isAdmin = currentUser.role === "admin";

  const ranked = useMemo(() => {
    return irs
      .map((ir) => ({ ir, owner: users.find((u) => u.id === ir.owner) }))
      .sort((a, b) => {
        const p = priorityRank(a.ir.priority) - priorityRank(b.ir.priority);
        return p !== 0 ? p : a.ir.pir.localeCompare(b.ir.pir);
      });
  }, [irs, users]);

  const exportRows = useMemo(
    () =>
      ranked.map(({ ir, owner }) => ({
        priority: ir.priority,
        pir: ir.pir,
        description: ir.description,
        active: ir.active ? "active" : "inactive",
        owner: owner?.fullName ?? ir.owner,
      })),
    [ranked]
  );
  const exportColumns: ExportColumn<(typeof exportRows)[number]>[] = [
    { key: "priority", label: "Priority", value: (r) => r.priority },
    { key: "pir", label: "Requirement", value: (r) => r.pir },
    { key: "description", label: "Description", value: (r) => r.description },
    { key: "active", label: "State", value: (r) => r.active },
    { key: "owner", label: "Owner", value: (r) => r.owner },
  ];

  return (
    <div className="space-y-3">
      <header className="flex max-w-2xl flex-wrap items-baseline gap-x-3 gap-y-1">
        <div className="flex items-center gap-2">
          <h2 className={APP_SECTION_TITLE}>
            Intelligence requirements
          </h2>
          <TooltipInfo>
            Standing priorities your CTI team has been asked to answer — for example,{" "}
            <span className="italic">
              &ldquo;Are nation-state actors targeting our sector?&rdquo;
            </span>{" "}
            Click any to see the indicators matching it.
          </TooltipInfo>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[13px] text-foreground/70">
          {ranked.length === 0 ? (
            <span>No requirements yet — add your team&apos;s standing priorities.</span>
          ) : (
            <span>
              <span className="font-mono tabular-nums text-foreground">{ranked.length}</span>{" "}
              standing requirement{ranked.length === 1 ? "" : "s"}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <Link
              href="/intelligence/requirements/new"
              className="inline-flex items-center gap-2 rounded-full border border-foreground/30 px-3 py-1 text-[13px] font-medium text-foreground hover:border-foreground/60"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              Add requirement
            </Link>
          )}
          {ranked.length > 0 && (
            <ExportMenu
              rows={exportRows}
              columns={exportColumns}
              filenameStem="intelligence-requirements"
              sheetName="Requirements"
              label="Export"
              auditResourceKind="intelligence_requirement"
            />
          )}
        </div>
      </div>

      {ranked.length === 0 ? (
        <div className="rounded-lg border border-dashed border-foreground/15 bg-foreground/[0.02] px-4 py-8 text-center">
          <p className="text-[14px] font-medium text-foreground">No intelligence requirements yet</p>
          <p className="mx-auto mt-1.5 max-w-md text-[13px] text-foreground/70">
            Requirements encode what your CTI team is asked to find — APT targeting, ransomware
            brokers, supply chain risk, and so on. Add your own standing priorities here.
          </p>
          {isAdmin && (
            <Link
              href="/intelligence/requirements/new"
              className="mt-4 inline-flex items-center gap-2 rounded-full border border-foreground/30 bg-foreground/[0.04] dark:bg-black/20 px-3 py-1.5 text-[13px] font-medium text-foreground hover:bg-foreground/[0.06]"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              Add your first requirement
            </Link>
          )}
        </div>
      ) : (
        <ul className="divide-y divide-foreground/[0.06] border-t border-foreground/[0.06]">
          {ranked.map(({ ir }) => (
            <li key={ir.id}>
              <Link
                href={`/intelligence/requirements/${ir.id}`}
                className="group -mx-2 flex items-start justify-between gap-4 rounded-md px-2 py-2.5 transition-colors hover:bg-foreground/[0.03]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-[15px] font-medium tracking-tight text-foreground">
                      {ir.pir}
                    </span>
                    <span
                      className={cn(
                        "text-[11px] font-medium uppercase tracking-widest",
                        ir.priority === "p0"
                          ? "text-red-700 dark:text-red-300"
                          : ir.priority === "p1"
                            ? "text-foreground/80"
                            : "text-foreground/55"
                      )}
                    >
                      {ir.priority}
                    </span>
                    {!ir.active && (
                      <span className="text-[11px] uppercase tracking-widest text-foreground/65">
                        Inactive
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 line-clamp-1 text-[13px] text-foreground/55">
                    {ir.description}
                  </p>
                </div>
                <ChevronRight className="mt-1 h-3.5 w-3.5 shrink-0 text-foreground/35 group-hover:text-foreground/70" />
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
