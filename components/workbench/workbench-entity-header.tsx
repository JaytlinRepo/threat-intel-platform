"use client";

import { TooltipInfo } from "@/components/ui/tooltip-info";
import { APP_SECTION_TITLE } from "@/components/dashboard/dashboard-typography";
import { WorkbenchColumnPicker } from "@/components/workbench/workbench-column-picker";
import type { WorkbenchColumnStore } from "@/lib/workbench-list-columns";

export function WorkbenchEntityHeader({
  title,
  tooltip,
  filteredCount,
  totalCount,
  noun,
  listQuery,
  toolbar,
}: {
  title: string;
  tooltip: string;
  filteredCount: number;
  totalCount: number;
  noun: string;
  listQuery?: string;
  toolbar?: React.ReactNode;
}) {
  return (
    <>
      <header className="flex max-w-2xl flex-wrap items-baseline gap-x-3 gap-y-1">
        <div className="flex items-center gap-2">
          <h2 className={APP_SECTION_TITLE}>{title}</h2>
          <TooltipInfo>{tooltip}</TooltipInfo>
        </div>
        <p className="text-[13px] text-foreground/70">
          <span className="font-mono tabular-nums text-foreground">{filteredCount}</span> of{" "}
          <span className="font-mono tabular-nums text-foreground">{totalCount}</span> {noun}
          {listQuery && (
            <span className="text-foreground/65"> matching &ldquo;{listQuery}&rdquo;</span>
          )}
        </p>
      </header>

      {toolbar && (
        <div className="flex flex-wrap items-center justify-end gap-2">{toolbar}</div>
      )}
    </>
  );
}

export function WorkbenchEntityToolbar<T extends string>({
  store,
  visibleColumns,
  onColumnsChange,
  actions,
}: {
  store: WorkbenchColumnStore<T>;
  visibleColumns: T[];
  onColumnsChange: (columns: T[]) => void;
  actions?: React.ReactNode;
}) {
  return (
    <>
      {actions}
      <WorkbenchColumnPicker
        store={store}
        visibleColumns={visibleColumns}
        onChange={onColumnsChange}
      />
    </>
  );
}
