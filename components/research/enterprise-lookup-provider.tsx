"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  enterpriseLookupAction,
  enterpriseLookupGetAction,
  enterpriseLookupHistoryAction,
  enterpriseLookupRefreshAction,
} from "@/lib/enterprise-lookup/actions";
import {
  enterpriseLookupSessionHref,
  enterpriseLookupSessionIdFromSearchParams,
  isCurrentEnterpriseLookupHref,
  isEnterpriseLookupPath,
} from "@/lib/enterprise-lookup/paths";
import type {
  LookupHistoryEntry,
  LookupSessionWithVerdict,
} from "@/lib/ide/lookup-repository";
import { userFacingError } from "@/lib/user-facing-errors";

type EnterpriseLookupContextValue = {
  history: LookupHistoryEntry[];
  session: LookupSessionWithVerdict | null;
  busy: boolean;
  error: string | null;
  runLookup: (value: string) => Promise<LookupSessionWithVerdict | null>;
  openSession: (sessionId: string) => Promise<void>;
  refreshSession: (sessionId: string) => Promise<void>;
  clearError: () => void;
};

const EnterpriseLookupContext = createContext<EnterpriseLookupContextValue | null>(null);

export function useEnterpriseLookup(): EnterpriseLookupContextValue {
  const ctx = useContext(EnterpriseLookupContext);
  if (!ctx) {
    throw new Error("useEnterpriseLookup must be used within EnterpriseLookupProvider");
  }
  return ctx;
}

/**
 * Sync the address bar to a session deep-link. Avoid calling this after a
 * `?value=` enrich — flipping value→session remounts the useSearchParams
 * Suspense tree and can blow Radix composeRefs (max update depth).
 */
function replaceSessionUrl(
  router: ReturnType<typeof useRouter>,
  sessionId: string
): void {
  const href = enterpriseLookupSessionHref(sessionId);
  if (isCurrentEnterpriseLookupHref(href)) return;
  router.replace(href, { scroll: false });
}

export function EnterpriseLookupProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchKey = searchParams.toString();
  const [history, setHistory] = useState<LookupHistoryEntry[]>([]);
  const [session, setSession] = useState<LookupSessionWithVerdict | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bootstrapped, setBootstrapped] = useState(false);
  /** Dedupes parallel enrich/get for the same URL key while in flight. */
  const inflightKeyRef = useRef<string | null>(null);
  const sessionRef = useRef<LookupSessionWithVerdict | null>(null);
  sessionRef.current = session;

  const reloadHistory = useCallback(async () => {
    const rows = await enterpriseLookupHistoryAction(50);
    setHistory(rows);
  }, []);

  const clearError = useCallback(() => setError(null), []);

  const runLookup = useCallback(
    async (value: string) => {
      const trimmed = value.trim();
      if (!trimmed) return null;
      const key = `value:${trimmed.toLowerCase()}`;
      if (inflightKeyRef.current === key) return sessionRef.current;
      inflightKeyRef.current = key;
      setBusy(true);
      setError(null);
      try {
        const next = await enterpriseLookupAction({ value: trimmed });
        setSession(next);
        await reloadHistory();
        // Keep `?value=` in the URL — do not canonicalize to `?session=`.
        return next;
      } catch (err) {
        setError(userFacingError(err, "agent"));
        return null;
      } finally {
        if (inflightKeyRef.current === key) inflightKeyRef.current = null;
        setBusy(false);
      }
    },
    [reloadHistory]
  );

  const openSession = useCallback(
    async (sessionId: string) => {
      const key = `session:${sessionId}`;
      if (sessionRef.current?.id === sessionId) {
        if (isEnterpriseLookupPath(pathname)) {
          replaceSessionUrl(router, sessionId);
        }
        return;
      }
      if (inflightKeyRef.current === key) return;
      inflightKeyRef.current = key;
      setBusy(true);
      setError(null);
      try {
        const next = await enterpriseLookupGetAction(sessionId);
        if (!next) {
          setError("Lookup session not found");
          setSession(null);
          return;
        }
        setSession(next);
        if (isEnterpriseLookupPath(pathname)) {
          replaceSessionUrl(router, next.id);
        }
      } catch (err) {
        setError(userFacingError(err, "agent"));
      } finally {
        if (inflightKeyRef.current === key) inflightKeyRef.current = null;
        setBusy(false);
      }
    },
    [pathname, router]
  );

  const refreshSession = useCallback(
    async (sessionId: string) => {
      const key = `refresh:${sessionId}`;
      if (inflightKeyRef.current === key) return;
      inflightKeyRef.current = key;
      setBusy(true);
      setError(null);
      try {
        const next = await enterpriseLookupRefreshAction(sessionId);
        setSession(next);
        await reloadHistory();
      } catch (err) {
        setError(userFacingError(err, "agent"));
      } finally {
        if (inflightKeyRef.current === key) inflightKeyRef.current = null;
        setBusy(false);
      }
    },
    [reloadHistory]
  );

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        await reloadHistory();
      } catch (err) {
        if (!cancelled) setError(userFacingError(err, "agent"));
      } finally {
        if (!cancelled) setBootstrapped(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadHistory]);

  const valueParam = searchParams.get("value")?.trim() ?? "";
  const sessionParam = enterpriseLookupSessionIdFromSearchParams(searchParams) ?? "";

  useEffect(() => {
    if (!bootstrapped || !isEnterpriseLookupPath(pathname)) return;

    let cancelled = false;
    void (async () => {
      if (sessionParam) {
        const key = `session:${sessionParam}`;
        if (sessionRef.current?.id === sessionParam) return;
        if (inflightKeyRef.current === key) return;
        inflightKeyRef.current = key;
        setBusy(true);
        setError(null);
        try {
          const next = await enterpriseLookupGetAction(sessionParam);
          if (cancelled) return;
          if (!next) {
            setError("Lookup session not found");
            setSession(null);
            return;
          }
          setSession(next);
        } catch (err) {
          if (!cancelled) setError(userFacingError(err, "agent"));
        } finally {
          if (inflightKeyRef.current === key) inflightKeyRef.current = null;
          if (!cancelled) setBusy(false);
        }
        return;
      }

      if (valueParam) {
        const key = `value:${valueParam.toLowerCase()}`;
        const current = sessionRef.current;
        if (
          current &&
          current.normalizedValue.toLowerCase() === valueParam.toLowerCase()
        ) {
          // Already enriched — leave `?value=` alone (no session canonicalize).
          return;
        }
        if (inflightKeyRef.current === key) return;
        inflightKeyRef.current = key;
        setBusy(true);
        setError(null);
        try {
          const next = await enterpriseLookupAction({ value: valueParam });
          if (cancelled) return;
          setSession(next);
          await reloadHistory();
        } catch (err) {
          if (!cancelled) setError(userFacingError(err, "agent"));
        } finally {
          if (inflightKeyRef.current === key) inflightKeyRef.current = null;
          if (!cancelled) setBusy(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
    // searchKey captures param identity without URLSearchParams object churn.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- URL-driven bootstrap
  }, [bootstrapped, pathname, searchKey, sessionParam, valueParam, reloadHistory]);

  const value = useMemo<EnterpriseLookupContextValue>(
    () => ({
      history,
      session,
      busy,
      error,
      runLookup,
      openSession,
      refreshSession,
      clearError,
    }),
    [history, session, busy, error, runLookup, openSession, refreshSession, clearError]
  );

  return (
    <EnterpriseLookupContext.Provider value={value}>
      {children}
    </EnterpriseLookupContext.Provider>
  );
}
