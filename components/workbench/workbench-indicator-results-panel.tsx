"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ExportMenu } from "@/components/export/export-menu";
import { EmptyState } from "@/components/onboarding/empty-state";
import { IndicatorListTable } from "@/components/workbench/indicator-list-table";
import { WorkbenchInterpretationCallout } from "@/components/workbench/workbench-interpretation-callout";
import {
  WorkbenchQueryPills,
  workbenchResultStem,
} from "@/components/workbench/workbench-query-pills";
import { usePersistedWorkbenchColumns } from "@/components/workbench/use-persisted-workbench-columns";
import { useWorkbenchListPage } from "@/components/workbench/use-workbench-list-page";
import {
  WorkbenchListPagination,
  WorkbenchScrollTable,
} from "@/components/workbench/workbench-list-table";
import { WorkbenchColumnPicker } from "@/components/workbench/workbench-column-picker";
import { INDICATOR_LIST_COLUMNS, INDICATOR_LIST_PAGE_SIZE } from "@/lib/indicator-list-columns";
import { indicatorColumns } from "@/lib/export";
import { canViewPartnerRollup } from "@/lib/consortium-hub";
import { computeIndicatorEnvironmentSeen } from "@/lib/indicator-observations";
import { useStore } from "@/lib/store";
import { indexEvidenceByIndicatorId } from "@/lib/evidence-index";
import { isEmptyStructuredQuery, looksStructured, type InterpretationResult, type StructuredQuery } from "@/lib/search-query";
import type { Evidence, Indicator, Source, TenantAsset, ThreatGroup } from "@/lib/types";
import type { IndicatorFacetHandlers } from "@/components/workbench/workbench-indicator-query-types";
import { Inbox, Plus, Upload } from "lucide-react";

export function WorkbenchIndicatorResultsPanel({
  searchMode,
  urlQ,
  query,
  interpretation,
  rows,
  totalCount,
  suppressedNoiseCount,
  focusOnThreats,
  onFocusOnThreatsChange,
  submitAllowed,
  evidence,
  sourcesById,
  threatGroups,
  tenantAssets,
  handlers,
  onOpenIndicator,
  onDismissInterpretation,
  onClearInterpretation,
  commitQuery,
}: {
  searchMode: boolean;
  urlQ: string;
  query: StructuredQuery;
  interpretation: InterpretationResult | null;
  rows: Indicator[];
  totalCount: number;
  suppressedNoiseCount: number;
  focusOnThreats: boolean;
  onFocusOnThreatsChange: (value: boolean) => void;
  submitAllowed: boolean;
  evidence: Evidence[];
  sourcesById: Record<string, Source>;
  threatGroups: ThreatGroup[];
  tenantAssets: TenantAsset[];
  handlers: IndicatorFacetHandlers;
  onOpenIndicator: (id: string) => void;
  onDismissInterpretation: () => void;
  onClearInterpretation: () => void;
  commitQuery: (updater: StructuredQuery | ((q: StructuredQuery) => StructuredQuery)) => void;
}) {
  const structured = looksStructured(urlQ);
  const queryFailed = searchMode && isEmptyStructuredQuery(query) && Boolean(urlQ);
  const [visibleColumns, setVisibleColumns] = usePersistedWorkbenchColumns(INDICATOR_LIST_COLUMNS);
  const { pageRows, safePage, totalPages, pageStart, pageEnd, setPage, pageSize } =
    useWorkbenchListPage(rows, `${urlQ}:${rows.length}`, INDICATOR_LIST_PAGE_SIZE);
  const workspaceObservations = useStore((s) => s.workspaceObservations);
  const currentUser = useStore((s) => s.currentUser());
  const tenantFeatures = useStore((s) => s.tenantFeatures);
  const persistenceHydration = useStore((s) => s.persistenceHydration);
  const persistenceUnavailable =
    persistenceHydration === "disabled" ||
    persistenceHydration === "error" ||
    persistenceHydration === "unauthorized";
  const hubView = Boolean(currentUser && canViewPartnerRollup(currentUser, tenantFeatures));

  const environmentSeenById = useMemo(() => {
    const evidenceByIndicatorId = indexEvidenceByIndicatorId(evidence);
    const map = new Map<string, ReturnType<typeof computeIndicatorEnvironmentSeen>>();
    for (const indicator of pageRows) {
      const ev = evidenceByIndicatorId.get(indicator.id) ?? [];
      map.set(
        indicator.id,
        computeIndicatorEnvironmentSeen({
          indicatorId: indicator.id,
          indicator,
          evidence: ev,
          sources: sourcesById,
          workspaceObservations:
            workspaceObservations.length > 0 ? workspaceObservations : undefined,
          workspaceId: hubView ? undefined : currentUser?.workspaceId,
        })
      );
    }
    return map;
  }, [pageRows, evidence, sourcesById, workspaceObservations, hubView, currentUser?.workspaceId]);

  const exportColumns = useMemo(
    () => indicatorColumns(evidence, sourcesById, threatGroups),
    [evidence, sourcesById, threatGroups]
  );

  const threatGroupsById = useMemo(
    () => new Map(threatGroups.map((g) => [g.id, g])),
    [threatGroups]
  );

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[14px] text-foreground/70">
          <span className="font-mono tabular-nums text-foreground">{rows.length}</span>
          {searchMode ? (
            <> result{rows.length === 1 ? "" : "s"}</>
          ) : (
            <>
              {" "}
              of <span className="font-mono tabular-nums text-foreground">{totalCount}</span>{" "}
              indicators
            </>
          )}
          {searchMode && urlQ && !structured && (
            <span className="ml-2 text-[13px] text-foreground/65">
              from &ldquo;{urlQ}&rdquo;
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportMenu
            rows={rows}
            columns={exportColumns}
            filenameStem={searchMode ? workbenchResultStem(urlQ) : "indicators"}
            sheetName={searchMode ? "Search results" : "Indicators"}
            auditResourceKind="indicator"
            stixExport={{
              indicators: rows,
              evidence,
              sources: sourcesById,
              threatGroups,
            }}
          />
          <WorkbenchColumnPicker
            store={INDICATOR_LIST_COLUMNS}
            visibleColumns={visibleColumns}
            onChange={setVisibleColumns}
          />
          {submitAllowed && (
            <>
              <Link
                href="/profile/submit-indicator"
                className="inline-flex items-center gap-1.5 rounded-md border border-foreground/10 bg-transparent px-3 py-1.5 text-[13px] text-foreground/85 hover:border-foreground/25 hover:text-foreground"
              >
                <Plus className="h-3 w-3" />
                Submit indicator
              </Link>
              <Link
                href="/profile/submit-indicator?mode=bulk"
                className="inline-flex items-center gap-1.5 rounded-md border border-foreground/10 bg-transparent px-3 py-1.5 text-[13px] text-foreground/85 hover:border-foreground/25 hover:text-foreground"
              >
                <Upload className="h-3 w-3" />
                Upload report
              </Link>
            </>
          )}
        </div>
      </div>

      {suppressedNoiseCount > 0 && focusOnThreats && !searchMode && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-foreground/10 px-3 py-2.5 text-[13px] text-foreground/75">
          <span>
            <span className="font-mono tabular-nums text-foreground">{suppressedNoiseCount}</span>{" "}
            internet-noise indicators hidden (mass scanners, vendor-benign noise without tenant
            sightings).
          </span>
          <button
            type="button"
            onClick={() => onFocusOnThreatsChange(false)}
            className="text-foreground underline underline-offset-2 hover:text-foreground"
          >
            Show all
          </button>
        </div>
      )}

      {interpretation && (queryFailed || isEmptyStructuredQuery(query)) && (
        <WorkbenchInterpretationCallout
          result={interpretation}
          onAccept={onDismissInterpretation}
          onClear={onClearInterpretation}
        />
      )}

      {searchMode && !isEmptyStructuredQuery(query) && (
        <div className="flex flex-wrap gap-1.5">
          <WorkbenchQueryPills
            query={query}
            onClearText={() => commitQuery((q) => ({ ...q, text: undefined }))}
            onToggleType={handlers.toggleType}
            onToggleActivity={handlers.toggleActivity}
            onToggleSource={handlers.toggleSourceCat}
            onClearInternal={() => handlers.setInternalOnly(false)}
            onClearMass={() => handlers.setMassScanner(undefined)}
            onClearScore={handlers.clearScores}
            onToggleState={handlers.toggleState}
            onClearWindow={() => handlers.setObservedWithinDays(undefined)}
          />
        </div>
      )}

      {queryFailed ? (
        <div className="rounded-xl border border-dashed border-foreground/15 p-8 text-center">
          <p className="text-[14px] text-foreground/70">
            Couldn&apos;t build a query from that input. Try different phrasing in the search bar
            above, or use facets on the left.
          </p>
        </div>
      ) : persistenceUnavailable ? (
        <EmptyState
          icon={Inbox}
          title="Inventory unavailable"
          description="The workbench could not load tenant indicators from the database. This is not an empty inventory — persistence is off or failed. Retry after refresh, or contact your platform operator."
        />
      ) : totalCount === 0 ? (
        <EmptyState
          icon={Inbox}
          title="Inventory is empty"
          description="Indicators appear when analysts submit IOCs or upload a report. Environment feeds are connected by your tenant admin."
          action={{ label: "Submit an indicator", href: "/profile/submit-indicator" }}
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="No matches"
          description="Nothing fits this query. Clear the search bar or loosen facets on the left."
          action={
            searchMode
              ? { label: "Show full inventory", href: "/workbench/indicators" }
              : undefined
          }
        />
      ) : (
        <WorkbenchScrollTable
          paged
          footer={
            <WorkbenchListPagination
              total={rows.length}
              pageStart={pageStart}
              pageEnd={pageEnd}
              safePage={safePage}
              totalPages={totalPages}
              pageSize={pageSize}
              onPageChange={setPage}
            />
          }
        >
          <IndicatorListTable
            rows={pageRows}
            visibleColumns={visibleColumns}
            evidence={evidence}
            sourcesById={sourcesById}
            threatGroupsById={threatGroupsById}
            tenantAssets={tenantAssets}
            environmentSeenById={environmentSeenById}
            onOpenIndicator={onOpenIndicator}
          />
        </WorkbenchScrollTable>
      )}
    </>
  );
}
