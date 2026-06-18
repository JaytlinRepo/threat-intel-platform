"use client";

import { TooltipInfo } from "@/components/ui/tooltip-info";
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
      <header className="space-y-1.5 max-w-2xl">
        <div className="flex items-center gap-2">
          <h2 className="text-[20px] font-medium text-[#D6D8D8]">{title}</h2>
          <TooltipInfo>{tooltip}</TooltipInfo>
        </div>
        <p className="text-[13px] text-[#D6D8D8]/70">
          <span className="font-mono tabular-nums text-[#D6D8D8]">{filteredCount}</span> of{" "}
          <span className="font-mono tabular-nums text-[#D6D8D8]">{totalCount}</span> {noun}
          {listQuery && (
            <span className="text-[#D6D8D8]/65"> matching &ldquo;{listQuery}&rdquo;</span>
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
