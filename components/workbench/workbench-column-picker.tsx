"use client";

import { Columns3, ChevronDown, ChevronUp, RotateCcw } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { WorkbenchColumnStore } from "@/lib/workbench-list-columns";

export function WorkbenchColumnPicker<T extends string>({
  store,
  visibleColumns,
  onChange,
}: {
  store: WorkbenchColumnStore<T>;
  visibleColumns: T[];
  onChange: (columns: T[]) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-white/10 bg-transparent px-3 text-[13px] text-[#D6D8D8]/85 hover:border-white/25 hover:text-[#D6D8D8]"
        >
          <Columns3 className="h-3.5 w-3.5" />
          Columns
          <ChevronDown className="h-3 w-3 opacity-60" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56 border-white/10 bg-card text-[#D6D8D8]">
        <DropdownMenuLabel className="text-[11px] uppercase tracking-widest text-[#D6D8D8]/55">
          Visible columns
        </DropdownMenuLabel>
        {store.order.map((id) => {
          const checked = visibleColumns.includes(id);
          const locked = id === store.requiredColumn;
          return (
            <DropdownMenuCheckboxItem
              key={id}
              checked={checked}
              disabled={locked}
              onCheckedChange={() => onChange(store.toggle(visibleColumns, id))}
              className="text-[13px] focus:bg-white/[0.06] focus:text-[#D6D8D8]"
            >
              {store.labels[id]}
              {locked && (
                <span className="ml-auto text-[10px] uppercase tracking-widest text-[#D6D8D8]/45">
                  Required
                </span>
              )}
            </DropdownMenuCheckboxItem>
          );
        })}
        <DropdownMenuSeparator className="bg-white/10" />
        <div className="space-y-1 px-2 py-1.5">
          <p className="text-[10px] uppercase tracking-widest text-[#D6D8D8]/45">Order</p>
          {visibleColumns.map((id) => (
            <div key={id} className="flex items-center justify-between gap-2 rounded-sm px-1 py-0.5">
              <span className="truncate text-[12px] text-[#D6D8D8]/75">{store.labels[id]}</span>
              {id !== store.requiredColumn && (
                <div className="flex shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    aria-label={`Move ${store.labels[id]} up`}
                    onClick={() => onChange(store.move(visibleColumns, id, "up"))}
                    className="rounded p-0.5 text-[#D6D8D8]/55 hover:bg-white/[0.06] hover:text-[#D6D8D8]"
                  >
                    <ChevronUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${store.labels[id]} down`}
                    onClick={() => onChange(store.move(visibleColumns, id, "down"))}
                    className="rounded p-0.5 text-[#D6D8D8]/55 hover:bg-white/[0.06] hover:text-[#D6D8D8]"
                  >
                    <ChevronDown className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
        <DropdownMenuSeparator className="bg-white/10" />
        <button
          type="button"
          onClick={() => onChange([...store.defaultVisible])}
          className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-[13px] text-[#D6D8D8]/75 hover:bg-white/[0.06] hover:text-[#D6D8D8]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset to default
        </button>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
