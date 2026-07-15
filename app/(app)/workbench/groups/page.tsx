"use client";

import { useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ClusterDetailPanel } from "@/components/intelligence/cluster-detail-panel";
import { useWorkbenchListQuery } from "@/components/workbench/workbench-query-context";
import { filterClusters } from "@/lib/workbench-entity-search";
import { useEntitySearchInterpretation } from "@/lib/use-entity-search-interpretation";
import { useStore, useSourcesMap } from "@/lib/store";
import { computeClusters } from "@/lib/clusters";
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
  const evidence = useStore((s) => s.evidence);
  const threatGroups = useStore((s) => s.threatGroups);
  const clusterDefinitions = useStore((s) => s.clusterDefinitions);
  const sources = useSourcesMap();
  const listQuery = useWorkbenchListQuery();
  const { query: parsedQuery } = useEntitySearchInterpretation(listQuery, "/workbench/groups");
  const router = useRouter();
  const params = useSearchParams();
  const selectedId = params.get("selected") ?? undefined;
  const [visibleColumns, setVisibleColumns] = usePersistedWorkbenchColumns(GROUP_LIST_COLUMNS);

  const clusters = useMemo(
    () => computeClusters(indicators, evidence, sources, threatGroups, clusterDefinitions),
    [indicators, evidence, sources, threatGroups, clusterDefinitions]
  );

  const filtered = useMemo(
    () => filterClusters(clusters, indicators, threatGroups, parsedQuery),
    [clusters, indicators, threatGroups, parsedQuery]
  );

  const { pageRows, safePage, totalPages, pageStart, pageEnd, setPage } = useWorkbenchListPage(
    filtered,
    `${listQuery}:${filtered.length}`
  );

  const selected = clusters.find((c) => c.id === selectedId);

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
        "grid gap-6",
        selected ? "grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px]" : "grid-cols-1"
      )}
    >
      <div className="space-y-5 min-w-0">
        <WorkbenchEntityHeader
          title="Groups"
          tooltip="Evidence-backed indicator groups computed from your inventory — each gets a stable numeric group ID. Membership comes from shared bridges (TLS fingerprints, source pipelines, analyst rules, discovered associations), not a separate seed layer."
          filteredCount={filtered.length}
          totalCount={clusters.length}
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
          <div className="rounded-xl border border-foreground/10 bg-card p-6 text-center text-[14px] text-foreground/70">
            {listQuery
              ? `No groups match "${listQuery}". Try the search bar above.`
              : indicators.length < 2
                ? "Groups appear when two or more indicators share an evidence-backed bridge."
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
              onSelect={(id) => select(selectedId === id ? undefined : id)}
            />
          </WorkbenchScrollTable>
        )}
      </div>

      {selected && (
        <aside className="min-w-0 xl:sticky xl:top-4 xl:self-start max-h-[calc(100vh-6rem)] overflow-y-auto rounded-xl border border-foreground/10 bg-card p-4 md:p-5">
          <ClusterDetailPanel id={selected.id} />
        </aside>
      )}
    </div>
  );
}
