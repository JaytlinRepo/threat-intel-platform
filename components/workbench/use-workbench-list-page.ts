"use client";

import { useEffect, useState } from "react";
import { WORKBENCH_LIST_PAGE_SIZE } from "@/lib/workbench-list-columns";

export function useWorkbenchListPage<T>(
  rows: T[],
  resetKey: string,
  pageSize: number = WORKBENCH_LIST_PAGE_SIZE
) {
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [resetKey]);

  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * pageSize;
  const pageRows = rows.slice(pageStart, pageStart + pageSize);
  const pageEnd = Math.min(pageStart + pageSize, rows.length);

  return {
    pageRows,
    safePage,
    totalPages,
    pageStart,
    pageEnd,
    setPage,
    pageSize,
  };
}
