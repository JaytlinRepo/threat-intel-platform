"use client";

import { useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { isPersistenceEnabledClient } from "@/lib/persistence/config";
import { demoDataEnabled } from "@/lib/demo-data-enabled";
import { clearIndicatorBriefCache } from "@/lib/indicator-brief-cache";
import { useStore } from "@/lib/store";

/** On mount, hydrate persisted tenant state from Postgres for the signed-in user/tenant. */
export function PersistenceHydrator() {
  const hydratedFor = useRef<string | null>(null);
  const hydratePersistenceCore = useStore((s) => s.hydratePersistenceCore);
  const loadDemoDataset = useStore((s) => s.loadDemoDataset);
  const currentUserId = useStore((s) => s.currentUserId);
  const currentTenantId = useStore((s) => s.currentTenantId);
  const { data: session, status } = useSession();

  const tenantKey =
    session?.tenantId ?? currentTenantId ?? "unknown";
  const actorId = session?.userId ?? currentUserId;

  useEffect(() => {
    if (!isPersistenceEnabledClient() || !actorId) return;
    const key = `${tenantKey}:${actorId}`;
    if (hydratedFor.current === key) return;
    hydratedFor.current = key;

    void fetch("/api/persistence/tenant", {
      credentials: "same-origin",
      ...(session?.userId
        ? {}
        : { headers: { "x-tip-user-id": actorId } }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          body: {
            enabled?: boolean;
            payload?: Parameters<typeof hydratePersistenceCore>[0];
          } | null
        ) => {
          if (!body?.enabled || !body.payload) return;
          const snapshot = body.payload.snapshot;
          const isEmptyTenant =
            snapshot.indicators.length === 0 &&
            snapshot.cases.length === 0 &&
            snapshot.evidence.length === 0;
          if (isEmptyTenant && demoDataEnabled()) {
            loadDemoDataset();
            return;
          }
          clearIndicatorBriefCache();
          hydratePersistenceCore(body.payload);
        }
      )
      .catch((err) => {
        console.error("Persistence hydration failed", err);
      });
  }, [actorId, tenantKey, hydratePersistenceCore, loadDemoDataset, status, session?.tenantId]);

  return null;
}
