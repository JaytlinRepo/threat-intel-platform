"use client";

import { useEffect, useRef } from "react";
import { isPersistenceEnabledClient } from "@/lib/persistence/config";
import { useStore } from "@/lib/store";

/** On mount, hydrate persisted tenant state from Postgres when persistence is enabled. */
export function PersistenceHydrator() {
  const hydrated = useRef(false);
  const hydratePersistenceCore = useStore((s) => s.hydratePersistenceCore);

  useEffect(() => {
    if (!isPersistenceEnabledClient() || hydrated.current) return;
    hydrated.current = true;

    void fetch("/api/persistence/tenant")
      .then((res) => res.json())
      .then((body: { enabled?: boolean; snapshot?: Parameters<typeof hydratePersistenceCore>[0] }) => {
        if (body.enabled && body.snapshot) {
          hydratePersistenceCore(body.snapshot);
        }
      })
      .catch((err) => {
        console.error("Persistence hydration failed", err);
      });
  }, [hydratePersistenceCore]);

  return null;
}
