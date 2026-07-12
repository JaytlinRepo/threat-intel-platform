"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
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

export function EnterpriseLookupProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [history, setHistory] = useState<LookupHistoryEntry[]>([]);
  const [session, setSession] = useState<LookupSessionWithVerdict | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bootstrapped, setBootstrapped] = useState(false);

  const reloadHistory = useCallback(async () => {
    const rows = await enterpriseLookupHistoryAction(50);
    setHistory(rows);
  }, []);

  const runLookup = useCallback(
    async (value: string) => {
      const trimmed = value.trim();
      if (!trimmed) return null;
      setBusy(true);
      setError(null);
      try {
        const next = await enterpriseLookupAction({ value: trimmed });
        setSession(next);
        await reloadHistory();
        if (isEnterpriseLookupPath(pathname)) {
          router.replace(enterpriseLookupSessionHref(next.id), { scroll: false });
        }
        return next;
      } catch (err) {
        setError(userFacingError(err, "agent"));
        return null;
      } finally {
        setBusy(false);
      }
    },
    [pathname, reloadHistory, router]
  );

  const openSession = useCallback(
    async (sessionId: string) => {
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
          router.replace(enterpriseLookupSessionHref(next.id), { scroll: false });
        }
      } catch (err) {
        setError(userFacingError(err, "agent"));
      } finally {
        setBusy(false);
      }
    },
    [pathname, router]
  );

  const refreshSession = useCallback(
    async (sessionId: string) => {
      setBusy(true);
      setError(null);
      try {
        const next = await enterpriseLookupRefreshAction(sessionId);
        setSession(next);
        await reloadHistory();
      } catch (err) {
        setError(userFacingError(err, "agent"));
      } finally {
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
  const selectedParam = searchParams.get("selected")?.trim() ?? "";

  useEffect(() => {
    if (!bootstrapped || !isEnterpriseLookupPath(pathname)) return;

    let cancelled = false;
    void (async () => {
      if (selectedParam) {
        if (session?.id === selectedParam) return;
        setBusy(true);
        setError(null);
        try {
          const next = await enterpriseLookupGetAction(selectedParam);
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
          if (!cancelled) setBusy(false);
        }
        return;
      }

      if (valueParam) {
        if (
          session &&
          session.normalizedValue.toLowerCase() === valueParam.toLowerCase()
        ) {
          return;
        }
        setBusy(true);
        setError(null);
        try {
          const next = await enterpriseLookupAction({ value: valueParam });
          if (cancelled) return;
          setSession(next);
          await reloadHistory();
          router.replace(enterpriseLookupSessionHref(next.id), { scroll: false });
        } catch (err) {
          if (!cancelled) setError(userFacingError(err, "agent"));
        } finally {
          if (!cancelled) setBusy(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
    // Intentionally keyed on URL params + bootstrap, not session (avoids loops).
    // eslint-disable-next-line react-hooks/exhaustive-deps -- URL-driven bootstrap
  }, [bootstrapped, pathname, selectedParam, valueParam]);

  const value = useMemo<EnterpriseLookupContextValue>(
    () => ({
      history,
      session,
      busy,
      error,
      runLookup,
      openSession,
      refreshSession,
      clearError: () => setError(null),
    }),
    [history, session, busy, error, runLookup, openSession, refreshSession]
  );

  return (
    <EnterpriseLookupContext.Provider value={value}>
      {children}
    </EnterpriseLookupContext.Provider>
  );
}
