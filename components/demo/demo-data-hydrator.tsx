"use client";

import { useEffect, useRef } from "react";
import { isPersistenceEnabledClient } from "@/lib/persistence/config";
import { demoDataEnabled } from "@/lib/demo-data-enabled";
import { useStore } from "@/lib/store";

/** Boot the full sample dataset when persistence is off and the tenant is still empty. */
export function DemoDataHydrator() {
  const hydrated = useRef(false);
  const loadDemoDataset = useStore((s) => s.loadDemoDataset);

  useEffect(() => {
    if (!demoDataEnabled() || hydrated.current) return;
    if (isPersistenceEnabledClient()) return;
    hydrated.current = true;

    const { indicators } = useStore.getState();
    if (indicators.length > 0) return;

    void loadDemoDataset();
  }, [loadDemoDataset]);

  return null;
}
