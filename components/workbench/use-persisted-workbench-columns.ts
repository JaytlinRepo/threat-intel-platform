"use client";

import { useEffect, useState } from "react";
import type { WorkbenchColumnStore } from "@/lib/workbench-list-columns";

export function usePersistedWorkbenchColumns<T extends string>(
  store: WorkbenchColumnStore<T>
): [T[], (columns: T[]) => void] {
  const [visibleColumns, setVisibleColumns] = useState<T[]>(() => [...store.defaultVisible]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setVisibleColumns(store.load());
    setLoaded(true);
  }, [store]);

  useEffect(() => {
    if (!loaded) return;
    store.save(visibleColumns);
  }, [visibleColumns, loaded, store]);

  return [visibleColumns, setVisibleColumns];
}
