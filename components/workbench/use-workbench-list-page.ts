"use client";

import { useEffect, useState } from "react";
import { WORKBENCH_LIST_PAGE_SIZE } from "@/lib/workbench-list-columns";

export function useWorkbenchListPage<T>(rows: T[], resetKey: string) {
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [resetKey]);

  const totalPages = Math.max(1, Math.ceil(rows.length / WORKBENCH_LIST_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * WORKBENCH_LIST_PAGE_SIZE;
  const pageRows = rows.slice(pageStart, pageStart + WORKBENCH_LIST_PAGE_SIZE);
  const pageEnd = Math.min(pageStart + WORKBENCH_LIST_PAGE_SIZE, rows.length);

  return {
    pageRows,
    safePage,
    totalPages,
    pageStart,
    pageEnd,
    setPage,
    pageSize: WORKBENCH_LIST_PAGE_SIZE,
  };
}
