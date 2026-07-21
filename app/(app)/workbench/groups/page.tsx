"use client";

import { useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { GroupDetailPanel } from "@/components/workbench/group-detail-panel";
import { useWorkbenchListQuery } from "@/components/workbench/workbench-query-context";
import { filterSourceDocuments } from "@/lib/workbench-entity-search";
import { useEntitySearchInterpretation } from "@/lib/use-entity-search-interpretation";
import { useStore } from "@/lib/store";
import { GROUP_LIST_COLUMNS } from "@/lib/workbench-entity-columns";
import {
  WorkbenchEntityHeader,
  WorkbenchEntityToolbar,
} from "@/components/workbench/workbench-entity-header";
import { GroupsListTable } from "@/components/workbench/workbench-entity-tables";
import { usePersistedWorkbenchColumns } from "@/components/workbench/use-persisted-workbench-columns";
import { useWorkbenchListPage } from "@/components/workbench/use-workbench-list-page";
import {
  WorkbenchListPagination,
  WorkbenchScrollTable,
} from "@/components/workbench/workbench-list-table";
import { cn } from "@/lib/utils";

export default function WorkbenchGroupsPage() {
  const indicators = useStore((s) => s.indicators);
  const threatGroups = useStore((s) => s.threatGroups);
  const sourceDocuments = useStore((s) => s.sourceDocuments);
  const users = useStore((s) => s.users);
  const listQuery = useWorkbenchListQuery();
  const { query: parsedQuery } = useEntitySearchInterpretation(listQuery, "/workbench/groups");
  const router = useRouter();
  const params = useSearchParams();
  const selectedId = params.get("selected") ?? undefined;
  const [visibleColumns, setVisibleColumns] = usePersistedWorkbenchColumns(GROUP_LIST_COLUMNS);

  const usersById = useMemo(() => new Map(users.map((user) => [user.id, user])), [users]);

  const filtered = useMemo(
    () => filterSourceDocuments(sourceDocuments, indicators, threatGroups, parsedQuery),
    [sourceDocuments, indicators, threatGroups, parsedQuery]
  );

  const { pageRows, safePage, totalPages, pageStart, pageEnd, setPage } = useWorkbenchListPage(
    filtered,
    `${listQuery}:${filtered.length}`
  );

  const selected = sourceDocuments.find((doc) => doc.id === selectedId);

  function select(id: string | undefined) {
    const sp = new URLSearchParams(params.toString());
    if (id) sp.set("selected", id);
    else sp.delete("selected");
    router.replace(`/workbench/groups${sp.toString() ? `?${sp.toString()}` : ""}`, {
      scroll: false,
    });
  }

  return (
    <div
      className={cn(
        "grid gap-3",
        selected ? "grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px]" : "grid-cols-1"
      )}
    >
      <div className="min-w-0 space-y-3">
        <WorkbenchEntityHeader
          title="Groups"
          tooltip="Indicators that arrived together — report uploads or bulk submits. Membership is co-arrival, not an evidence bridge. Analytical clusters live under Intelligence → Clusters."
          filteredCount={filtered.length}
          totalCount={sourceDocuments.length}
          noun="groups"
          listQuery={listQuery || undefined}
          toolbar={
            <WorkbenchEntityToolbar
              store={GROUP_LIST_COLUMNS}
              visibleColumns={visibleColumns}
              onColumnsChange={setVisibleColumns}
            />
          }
        />

        {filtered.length === 0 ? (
          <div className="rounded-lg border border-foreground/10 bg-card px-4 py-6 text-center text-[14px] text-foreground/70">
            {listQuery
              ? `No groups match "${listQuery}". Try the search bar above.`
              : sourceDocuments.length === 0
                ? "Groups appear when indicators are submitted together via bulk paste or a report upload."
                : "No groups match your filter."}
          </div>
        ) : (
          <WorkbenchScrollTable
            footer={
              <WorkbenchListPagination
                total={filtered.length}
                pageStart={pageStart}
                pageEnd={pageEnd}
                safePage={safePage}
                totalPages={totalPages}
                onPageChange={setPage}
              />
            }
          >
            <GroupsListTable
              rows={pageRows}
              visibleColumns={visibleColumns}
              selectedId={selectedId}
              usersById={usersById}
              onSelect={(id) => select(selectedId === id ? undefined : id)}
            />
          </WorkbenchScrollTable>
        )}
      </div>

      {selected && (
        <aside className="min-w-0 max-h-[calc(100vh-6rem)] overflow-y-auto rounded-lg border border-foreground/10 bg-card p-3 md:p-4 xl:sticky xl:top-4 xl:self-start">
          <GroupDetailPanel id={selected.id} />
        </aside>
      )}
    </div>
  );
}
