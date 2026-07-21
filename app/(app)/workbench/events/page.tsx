"use client";

import { useMemo } from "react";
import { useWorkbenchListQuery } from "@/components/workbench/workbench-query-context";
import { filterPlatformEvents } from "@/lib/workbench-entity-search";
import { useEntitySearchInterpretation } from "@/lib/use-entity-search-interpretation";
import { useStore } from "@/lib/store";
import { EVENT_LIST_COLUMNS } from "@/lib/workbench-entity-columns";
import {
  WorkbenchEntityHeader,
  WorkbenchEntityToolbar,
} from "@/components/workbench/workbench-entity-header";
import { EventsListTable } from "@/components/workbench/workbench-entity-tables";
import { usePersistedWorkbenchColumns } from "@/components/workbench/use-persisted-workbench-columns";
import { useWorkbenchListPage } from "@/components/workbench/use-workbench-list-page";
import {
  WorkbenchListPagination,
  WorkbenchScrollTable,
} from "@/components/workbench/workbench-list-table";

export default function WorkbenchEventsPage() {
  const events = useStore((s) => s.events);
  const users = useStore((s) => s.users);
  const listQuery = useWorkbenchListQuery();
  const { query: parsedQuery } = useEntitySearchInterpretation(listQuery, "/workbench/events");
  const [visibleColumns, setVisibleColumns] = usePersistedWorkbenchColumns(EVENT_LIST_COLUMNS);

  const filtered = useMemo(
    () => filterPlatformEvents(events, users, parsedQuery),
    [events, users, parsedQuery]
  );

  const sorted = useMemo(
    () => [...filtered].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()),
    [filtered]
  );

  const usersById = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);

  const { pageRows, safePage, totalPages, pageStart, pageEnd, setPage } = useWorkbenchListPage(
    sorted,
    `${listQuery}:${sorted.length}`
  );

  return (
    <div className="space-y-3">
      <WorkbenchEntityHeader
        title="Events"
        tooltip="Platform activity — submissions, enrichments, case changes, and integration events. Filter with the search bar above."
        filteredCount={sorted.length}
        totalCount={events.length}
        noun="events"
        listQuery={listQuery || undefined}
        toolbar={
          <WorkbenchEntityToolbar
            store={EVENT_LIST_COLUMNS}
            visibleColumns={visibleColumns}
            onColumnsChange={setVisibleColumns}
          />
        }
      />

      {sorted.length === 0 ? (
        <div className="rounded-lg border border-foreground/10 bg-card px-4 py-6 text-center text-[14px] text-foreground/70">
          {listQuery
            ? `No events match "${listQuery}". Try the search bar above.`
            : "No platform events yet."}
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
          <EventsListTable
            rows={pageRows}
            visibleColumns={visibleColumns}
            usersById={usersById}
          />
        </WorkbenchScrollTable>
      )}
    </div>
  );
}
