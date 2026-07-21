"use client";

import { useCallback, useEffect, useState } from "react";
import type { useSession } from "next-auth/react";
import { ideHistoryAction } from "@/lib/ide/actions";
import type { IdeHistoryEntry } from "@/lib/ide/history-entry";
import type { LookupSessionWithVerdict } from "@/lib/ide/lookup-repository";

type AuthStatus = ReturnType<typeof useSession>["status"];

/**
 * Keeps the IDE history sidebar in sync with the server: loads on auth,
 * retries once to survive a session-hydration race, and reloads on window
 * focus. Also exposes optimistic upsert helpers so a newly opened tab shows
 * up in history immediately, without waiting on a `refreshMeta` round trip.
 */
export function useLookupHistorySync(authStatus: AuthStatus, authUserId: string | undefined) {
  const [history, setHistory] = useState<IdeHistoryEntry[]>([]);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const refreshMeta = useCallback(async () => {
    try {
      const rows = await ideHistoryAction();
      setHistory(rows);
      setHistoryError(null);
    } catch (err) {
      console.error("[lookup] failed to load history:", err);
      setHistoryError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    // Server actions resolve the user from the session cookie — do not gate on
    // client `userId` or history stays stuck at [] ("No lookups yet.") while
    // the avatar still shows a display name from session.user.
    if (authStatus !== "authenticated") return;
    void refreshMeta();
    // Retry once — first server-action call can race session hydration.
    const retry = window.setTimeout(() => {
      void refreshMeta();
    }, 400);
    return () => window.clearTimeout(retry);
  }, [authStatus, authUserId, refreshMeta]);

  useEffect(() => {
    if (authStatus !== "authenticated") return;
    const onFocus = () => {
      void refreshMeta();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [authStatus, refreshMeta]);

  const upsertHistoryEntry = useCallback((session: LookupSessionWithVerdict) => {
    const entry: IdeHistoryEntry = {
      kind: "indicator",
      id: session.id,
      indicatorType: session.indicatorType,
      value: session.value,
      normalizedValue: session.normalizedValue,
      createdAt: session.createdAt,
      lastViewedAt: session.lastViewedAt,
      verdictChip: session.verdictChip,
    };
    setHistory((previous) => [
      entry,
      ...previous.filter((row) => !(row.kind === "indicator" && row.id === entry.id)),
    ]);
  }, []);

  const upsertCveHistoryEntry = useCallback(
    (row: { id: string; cveId: string; createdAt: string; lastViewedAt: string }) => {
      const entry: IdeHistoryEntry = {
        kind: "cve",
        id: row.id,
        cveId: row.cveId,
        createdAt: row.createdAt,
        lastViewedAt: row.lastViewedAt,
      };
      setHistory((previous) => {
        const existing = previous.find((item) => item.kind === "cve" && item.id === entry.id);
        if (
          existing &&
          existing.kind === "cve" &&
          existing.cveId === entry.cveId &&
          previous[0]?.kind === "cve" &&
          previous[0]?.id === entry.id
        ) {
          return previous;
        }
        return [entry, ...previous.filter((item) => !(item.kind === "cve" && item.id === entry.id))];
      });
    },
    []
  );

  const upsertMalwareHistoryEntry = useCallback(
    (row: {
      id: string;
      familyId: string;
      familyName: string;
      createdAt: string;
      lastViewedAt: string;
    }) => {
      const entry: IdeHistoryEntry = {
        kind: "malware",
        id: row.id,
        familyId: row.familyId,
        familyName: row.familyName,
        createdAt: row.createdAt,
        lastViewedAt: row.lastViewedAt,
      };
      setHistory((previous) => [
        entry,
        ...previous.filter((item) => !(item.kind === "malware" && item.id === entry.id)),
      ]);
    },
    []
  );

  return {
    history,
    historyError,
    refreshMeta,
    upsertHistoryEntry,
    upsertCveHistoryEntry,
    upsertMalwareHistoryEntry,
  };
}
