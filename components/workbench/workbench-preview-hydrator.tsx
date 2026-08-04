"use client";

import { useEffect } from "react";
import { useStore } from "@/lib/store";
import { isPersistenceEnabledClient } from "@/lib/persistence/config";

/** Loads sample workbench data when key slices are still empty. */
export function WorkbenchPreviewHydrator() {
  const threatGroups = useStore((s) => s.threatGroups);
  const indicators = useStore((s) => s.indicators);
  const cases = useStore((s) => s.cases);
  const watchlists = useStore((s) => s.watchlists);
  const dispositions = useStore((s) => s.dispositions);
  const events = useStore((s) => s.events);
  const savedSearches = useStore((s) => s.savedSearches);
  const seedWorkbenchPreview = useStore((s) => s.seedWorkbenchPreview);

  useEffect(() => {
    // Persistence mode: empty slices stay empty (same tenant as MCP).
    if (isPersistenceEnabledClient()) return;
    seedWorkbenchPreview();
  }, [
    threatGroups,
    indicators,
    cases,
    watchlists,
    dispositions,
    events,
    savedSearches,
    seedWorkbenchPreview,
  ]);

  return null;
}
