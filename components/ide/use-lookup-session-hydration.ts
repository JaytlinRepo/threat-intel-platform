"use client";

import { useEffect, useRef, useState } from "react";
import { ideGetCveSessionAction, ideGetSessionAction } from "@/lib/ide/actions";
import type { CveDossier } from "@/lib/ide/cve-dossier";
import type { LookupSessionWithVerdict } from "@/lib/ide/lookup-repository";

type OpenCveTabInput = {
  sessionId: string;
  dossier: CveDossier;
  createdAt?: string;
  lastViewedAt?: string;
};

/**
 * One-shot deep-link hydrate for a `?session=` or `?cve=` URL opened on
 * first load. `openCveTab`/`openLookupTab` are read through refs (rather
 * than a dependency array) so this effect does not re-run every time those
 * callbacks are recreated in `LookupProvider`.
 */
export function useLookupSessionHydration({
  initialSessionId,
  initialCveSessionId,
}: {
  initialSessionId?: string;
  initialCveSessionId?: string;
}) {
  const [hydrating, setHydrating] = useState(
    Boolean(initialSessionId || initialCveSessionId)
  );
  const openCveTabRef = useRef<(input: OpenCveTabInput) => void>(() => {});
  const openLookupTabRef = useRef<(session: LookupSessionWithVerdict) => void>(() => {});

  useEffect(() => {
    if (!initialSessionId && !initialCveSessionId) {
      setHydrating(false);
      return;
    }
    let cancelled = false;
    const hydrate = async () => {
      try {
        if (initialCveSessionId) {
          const row = await ideGetCveSessionAction(initialCveSessionId);
          if (row?.dossier && !cancelled) {
            openCveTabRef.current({
              sessionId: row.id,
              dossier: row.dossier,
              createdAt: row.createdAt,
              lastViewedAt: row.lastViewedAt,
            });
          }
          return;
        }
        if (initialSessionId) {
          const row = await ideGetSessionAction(initialSessionId);
          if (row && !cancelled) openLookupTabRef.current(row);
        }
      } finally {
        if (!cancelled) setHydrating(false);
      }
    };
    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [initialCveSessionId, initialSessionId]);

  return { hydrating, openCveTabRef, openLookupTabRef };
}
