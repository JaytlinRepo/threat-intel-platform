"use client";

import { useMemo } from "react";
import { useWorkbenchListQuery } from "@/components/workbench/workbench-query-context";
import { filterCampaigns } from "@/lib/workbench-entity-search";
import { useEntitySearchInterpretation } from "@/lib/use-entity-search-interpretation";
import { useStore } from "@/lib/store";
import { CAMPAIGN_LIST_COLUMNS } from "@/lib/workbench-entity-columns";
import {
  WorkbenchEntityHeader,
  WorkbenchEntityToolbar,
} from "@/components/workbench/workbench-entity-header";
import { CampaignsListTable } from "@/components/workbench/workbench-entity-tables";
import { usePersistedWorkbenchColumns } from "@/components/workbench/use-persisted-workbench-columns";
import { useWorkbenchListPage } from "@/components/workbench/use-workbench-list-page";
import {
  WorkbenchListPagination,
  WorkbenchScrollTable,
} from "@/components/workbench/workbench-list-table";

export default function WorkbenchCampaignsPage() {
  const campaigns = useStore((s) => s.campaigns);
  const groups = useStore((s) => s.threatGroups);
  const indicators = useStore((s) => s.indicators);
  const listQuery = useWorkbenchListQuery();
  const { query: parsedQuery } = useEntitySearchInterpretation(listQuery, "/workbench/campaigns");
  const [visibleColumns, setVisibleColumns] = usePersistedWorkbenchColumns(CAMPAIGN_LIST_COLUMNS);

  const filtered = useMemo(
    () => filterCampaigns(campaigns, groups, parsedQuery),
    [campaigns, groups, parsedQuery]
  );

  const threatGroupsById = useMemo(() => new Map(groups.map((g) => [g.id, g])), [groups]);
  const indicatorCountByCampaign = useMemo(() => {
    const counts = new Map<string, number>();
    for (const i of indicators) {
      for (const cid of i.campaignIds) {
        counts.set(cid, (counts.get(cid) ?? 0) + 1);
      }
    }
    return counts;
  }, [indicators]);

  const { pageRows, safePage, totalPages, pageStart, pageEnd, setPage } = useWorkbenchListPage(
    filtered,
    `${listQuery}:${filtered.length}`
  );

  return (
    <div className="space-y-3">
      <WorkbenchEntityHeader
        title="Campaigns"
        tooltip="Named attack waves and operations linked to threat groups and indicators. Filter with the search bar above."
        filteredCount={filtered.length}
        totalCount={campaigns.length}
        noun="campaigns"
        listQuery={listQuery || undefined}
        toolbar={
          <WorkbenchEntityToolbar
            store={CAMPAIGN_LIST_COLUMNS}
            visibleColumns={visibleColumns}
            onColumnsChange={setVisibleColumns}
          />
        }
      />

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-foreground/10 bg-card px-4 py-6 text-center text-[14px] text-foreground/70">
          {listQuery
            ? `No campaigns match "${listQuery}". Try the search bar above.`
            : "No campaigns in your tenant yet."}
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
          <CampaignsListTable
            rows={pageRows}
            visibleColumns={visibleColumns}
            threatGroupsById={threatGroupsById}
            indicatorCountByCampaign={indicatorCountByCampaign}
          />
        </WorkbenchScrollTable>
      )}
    </div>
  );
}
