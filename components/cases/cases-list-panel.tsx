"use client";

// Cases list — §9.7 left half of the two-screen rule. Filters, sorts (active
// cases before resolved), and paginates the tenant's cases; selection and the
// URL param it drives live in the page.

import { useMemo, useState } from "react";
import { useWorkbenchListQuery } from "@/components/workbench/workbench-query-context";
import { filterCases } from "@/lib/workbench-entity-search";
import { useEntitySearchInterpretation } from "@/lib/use-entity-search-interpretation";
import { useStore } from "@/lib/store";
import { CASE_LIST_COLUMNS } from "@/lib/workbench-entity-columns";
import type { CaseStatus } from "@/lib/types";
import {
  WorkbenchEntityHeader,
  WorkbenchEntityToolbar,
} from "@/components/workbench/workbench-entity-header";
import { CasesListTable } from "@/components/workbench/workbench-entity-tables";
import { usePersistedWorkbenchColumns } from "@/components/workbench/use-persisted-workbench-columns";
import { useWorkbenchListPage } from "@/components/workbench/use-workbench-list-page";
import {
  WorkbenchListPagination,
  WorkbenchScrollTable,
} from "@/components/workbench/workbench-list-table";
import { Plus, Briefcase } from "lucide-react";
import { NewCaseTemplateGrid } from "@/components/cases/new-case-template-grid";
import { EmptyState } from "@/components/onboarding/empty-state";

// Active vs resolved bucket — for sectioning the list
export const ACTIVE_STATUSES = new Set<CaseStatus>(["open", "in_progress", "suspended"]);

export function CasesListPanel({
  selectedId,
  onSelect,
}: {
  selectedId: string | undefined;
  onSelect: (id: string | undefined) => void;
}) {
  const cases = useStore((s) => s.cases);
  const users = useStore((s) => s.users);
  const indicators = useStore((s) => s.indicators);
  const listQuery = useWorkbenchListQuery();
  const { query: parsedQuery } = useEntitySearchInterpretation(listQuery, "/workbench/cases");
  const [showNew, setShowNew] = useState(false);
  const [visibleColumns, setVisibleColumns] = usePersistedWorkbenchColumns(CASE_LIST_COLUMNS);

  const filtered = useMemo(
    () => filterCases(cases, parsedQuery, indicators),
    [cases, parsedQuery, indicators]
  );

  const sorted = useMemo(() => {
    const active = filtered.filter((c) => ACTIVE_STATUSES.has(c.status));
    const resolved = filtered.filter((c) => !ACTIVE_STATUSES.has(c.status));
    return [...active, ...resolved];
  }, [filtered]);

  const usersById = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);

  const { pageRows, safePage, totalPages, pageStart, pageEnd, setPage } = useWorkbenchListPage(
    sorted,
    `${listQuery}:${sorted.length}`
  );

  return (
    <section className="space-y-4 min-w-0">
      <WorkbenchEntityHeader
        title="Investigations in progress"
        tooltip='A case groups multiple indicators into a single investigation — e.g. "Phishing campaign against finance team · 14 indicators." Open one when an incident needs structured notes, evidence timeline, and a resolution. Indicators on their own do not need a case.'
        filteredCount={filtered.length}
        totalCount={cases.length}
        noun="cases"
        listQuery={listQuery || undefined}
        toolbar={
          <>
            <button
              onClick={() => setShowNew((v) => !v)}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-foreground/30 px-3 text-[13px] text-foreground hover:border-foreground/60"
            >
              <Plus className="h-3.5 w-3.5" />
              New case
            </button>
            <WorkbenchEntityToolbar
              store={CASE_LIST_COLUMNS}
              visibleColumns={visibleColumns}
              onColumnsChange={setVisibleColumns}
            />
          </>
        }
      />

      {showNew && (
        <NewCaseTemplateGrid
          onClose={() => setShowNew(false)}
          onCreate={(id) => {
            setShowNew(false);
            onSelect(id);
          }}
        />
      )}

      {cases.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No cases yet"
          description="Cases group indicators into investigations. Create one when you need structured notes and a resolution path — often after your first feed sync surfaces priorities."
          action={{ label: "New case", onClick: () => setShowNew(true) }}
          className="mt-2"
        />
      ) : sorted.length === 0 ? (
        <div className="rounded-xl border border-dashed border-foreground/15 p-8 text-center text-[14px] text-foreground/70">
          No cases match your filter.
        </div>
      ) : (
        <WorkbenchScrollTable
          footer={
            <WorkbenchListPagination
              total={sorted.length}
              pageStart={pageStart}
              pageEnd={pageEnd}
              safePage={safePage}
              totalPages={totalPages}
              onPageChange={setPage}
            />
          }
        >
          <CasesListTable
            rows={pageRows}
            visibleColumns={visibleColumns}
            selectedId={selectedId}
            usersById={usersById}
            onSelect={(id) => onSelect(selectedId === id ? undefined : id)}
          />
        </WorkbenchScrollTable>
      )}
    </section>
  );
}
