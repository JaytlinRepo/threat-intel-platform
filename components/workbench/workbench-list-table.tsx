"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { WORKBENCH_LIST_PAGE_SIZE } from "@/lib/workbench-list-columns";
import { cn } from "@/lib/utils";

export function WorkbenchListPagination({
  total,
  pageStart,
  pageEnd,
  safePage,
  totalPages,
  onPageChange,
  pageSize = WORKBENCH_LIST_PAGE_SIZE,
}: {
  total: number;
  pageStart: number;
  pageEnd: number;
  safePage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  pageSize?: number;
}) {
  if (total <= pageSize) return null;

  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-foreground/10 px-3 py-2">
      <p className="text-[12px] text-foreground/65">
        Showing{" "}
        <span className="font-mono tabular-nums text-foreground">
          {pageStart + 1}–{pageEnd}
        </span>{" "}
        of <span className="font-mono tabular-nums text-foreground">{total}</span>
      </p>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(Math.max(1, safePage - 1))}
          className="inline-flex items-center gap-1 rounded-md border border-foreground/10 px-2 py-1 text-[12px] text-foreground/80 hover:border-foreground/20 disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Prev
        </button>
        <span className="font-mono text-[12px] tabular-nums text-foreground/70">
          {safePage} / {totalPages}
        </span>
        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
          className="inline-flex items-center gap-1 rounded-md border border-foreground/10 px-2 py-1 text-[12px] text-foreground/80 hover:border-foreground/20 disabled:opacity-40"
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function WorkbenchScrollTable({
  children,
  footer,
  className,
  innerClassName,
  /** When true, the table grows with its rows — pagination replaces vertical scroll. */
  paged = false,
}: {
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  innerClassName?: string;
  paged?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 w-full flex-col rounded-lg border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent",
        !paged && "max-h-[calc(100vh-14rem)] overflow-hidden",
        className
      )}
    >
      <div
        className={cn(
          paged ? "overflow-x-auto" : "min-h-0 flex-1 overflow-auto",
          innerClassName
        )}
      >
        {children}
      </div>
      {footer}
    </div>
  );
}

export function workbenchTableClass(visibleColumnCount: number): string {
  return `w-full text-left text-[14px]`;
}

export function workbenchTableMinWidth(visibleColumnCount: number): string {
  return `${Math.max(visibleColumnCount * 7, 36)}rem`;
}

export function WorkbenchTableHeader({
  children,
  alignRight,
}: {
  children: React.ReactNode;
  alignRight?: boolean;
}) {
  return (
    <th
      className={`bg-card px-4 py-2.5 text-[11px] font-medium uppercase tracking-widest text-foreground/55 ${
        alignRight ? "px-5 text-right" : ""
      }`}
    >
      {children}
    </th>
  );
}

export function WorkbenchTableCell({
  children,
  alignRight,
  className = "",
}: {
  children: React.ReactNode;
  alignRight?: boolean;
  className?: string;
}) {
  return (
    <td className={`px-4 py-3 ${alignRight ? "px-5 text-right" : ""} ${className}`}>{children}</td>
  );
}
