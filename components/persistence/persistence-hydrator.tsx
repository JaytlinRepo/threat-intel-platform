"use client";

import { useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { isPersistenceEnabledClient } from "@/lib/persistence/config";
import { demoDataEnabled } from "@/lib/demo-data-enabled";
import { clearIndicatorBriefCache } from "@/lib/indicator-brief-cache";
import { TENANT_ACME } from "@/lib/tenants/registry";
import { useStore } from "@/lib/store";

/** On mount, hydrate persisted tenant state from Postgres for the signed-in user/tenant. */
export function PersistenceHydrator() {
  const hydratedFor = useRef<string | null>(null);
  const inFlightFor = useRef<string | null>(null);
  const hydratePersistenceCore = useStore((s) => s.hydratePersistenceCore);
  const loadDemoDataset = useStore((s) => s.loadDemoDataset);
  const currentUserId = useStore((s) => s.currentUserId);
  const currentTenantId = useStore((s) => s.currentTenantId);
  const { data: session, status } = useSession();

  const tenantKey = session?.tenantId ?? currentTenantId ?? "unknown";
  const actorId = session?.userId ?? currentUserId;
  const productKind = session?.productKind ?? "unknown";

  useEffect(() => {
    if (!isPersistenceEnabledClient() || !actorId) return;
    // Re-run when productKind arrives so Lookup tenants are not stuck on a
    // demo dataset loaded before the JWT was classified.
    const key = `${tenantKey}:${actorId}:${productKind}`;
    if (hydratedFor.current === key || inFlightFor.current === key) return;
    inFlightFor.current = key;

    void fetch("/api/persistence/tenant", {
      credentials: "same-origin",
      ...(session?.userId ? {} : { headers: { "x-tip-user-id": actorId } }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          body: {
            enabled?: boolean;
            payload?: Parameters<typeof hydratePersistenceCore>[0];
          } | null
        ) => {
          if (inFlightFor.current !== key) return;
          inFlightFor.current = null;
          if (!body?.enabled || !body.payload) return;

          hydratedFor.current = key;

          const isLookupTenant =
            session?.productKind === "analyst_ide" ||
            (session?.tenantId != null && session.tenantId !== TENANT_ACME.id);

          if (isLookupTenant) {
            clearIndicatorBriefCache();
            hydratePersistenceCore(body.payload);
            return;
          }

          const isAcmeDemoTenant =
            session?.tenantId === TENANT_ACME.id || !session?.tenantId;
          // Acme + demo mode: always use the in-memory seed (relative
          // hoursAgo/daysAgo). Postgres freezes absolute timestamps from the
          // last `db:seed:demo`, so the Live dashboard's 24h lenses go empty
          // within a day even though indicators still exist in the DB.
          if (demoDataEnabled() && isAcmeDemoTenant) {
            void loadDemoDataset();
            return;
          }
          clearIndicatorBriefCache();
          hydratePersistenceCore(body.payload);
        }
      )
      .catch((err) => {
        if (inFlightFor.current === key) inFlightFor.current = null;
        console.error("Persistence hydration failed", err);
      });
  }, [
    actorId,
    tenantKey,
    productKind,
    hydratePersistenceCore,
    loadDemoDataset,
    status,
    session?.tenantId,
    session?.productKind,
    session?.userId,
  ]);

  return null;
}
