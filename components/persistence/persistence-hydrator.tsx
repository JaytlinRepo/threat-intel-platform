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
  const setPersistenceHydration = useStore((s) => s.setPersistenceHydration);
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
    setPersistenceHydration("loading");

    void fetch("/api/persistence/tenant", {
      credentials: "same-origin",
      ...(session?.userId ? {} : { headers: { "x-tip-user-id": actorId } }),
    })
      .then(async (res) => {
        if (res.status === 401 || res.status === 403) {
          return { kind: "unauthorized" as const };
        }
        if (res.status === 503) {
          const body = (await res.json().catch(() => null)) as {
            enabled?: boolean;
            reason?: string;
          } | null;
          if (body && body.enabled === false) {
            return { kind: "disabled" as const, reason: body.reason };
          }
          return { kind: "error" as const };
        }
        if (!res.ok) return { kind: "error" as const };
        const body = (await res.json()) as {
          enabled?: boolean;
          payload?: Parameters<typeof hydratePersistenceCore>[0];
          reason?: string;
        };
        if (body.enabled === false) {
          return { kind: "disabled" as const, reason: body.reason };
        }
        if (!body.payload) return { kind: "error" as const };
        return { kind: "ok" as const, payload: body.payload };
      })
      .then((result) => {
        if (inFlightFor.current !== key) return;
        inFlightFor.current = null;

        if (result.kind === "unauthorized") {
          setPersistenceHydration("unauthorized");
          return;
        }
        if (result.kind === "disabled") {
          setPersistenceHydration("disabled");
          console.error(
            "Persistence hydration disabled by server",
            result.reason ?? "unknown"
          );
          return;
        }
        if (result.kind === "error") {
          setPersistenceHydration("error");
          return;
        }

        hydratedFor.current = key;

        const isLookupTenant =
          session?.productKind === "analyst_ide" ||
          (session?.tenantId != null && session.tenantId !== TENANT_ACME.id);

        if (isLookupTenant) {
          clearIndicatorBriefCache();
          hydratePersistenceCore(result.payload);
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
          setPersistenceHydration("ready");
          return;
        }
        clearIndicatorBriefCache();
        hydratePersistenceCore(result.payload);
      })
      .catch((err) => {
        if (inFlightFor.current === key) inFlightFor.current = null;
        setPersistenceHydration("error");
        console.error("Persistence hydration failed", err);
      });
  }, [
    actorId,
    tenantKey,
    productKind,
    hydratePersistenceCore,
    setPersistenceHydration,
    loadDemoDataset,
    status,
    session?.tenantId,
    session?.productKind,
    session?.userId,
  ]);

  return null;
}
