"use client";

import { createContext, useContext } from "react";
import type { ideBulkLookupAction, ideCompareAction } from "@/lib/ide/actions";
import type {
  LookupHistoryEntry,
  LookupSessionWithVerdict,
} from "@/lib/ide/lookup-repository";

export type CompareResult = Awaited<ReturnType<typeof ideCompareAction>>;
export type BulkResult = Awaited<ReturnType<typeof ideBulkLookupAction>>["results"][number];

export type BulkHistoryEntry = {
  id: string;
  createdAt: string;
  title: string;
  results: BulkResult[];
  succeeded: number;
  failed: number;
};

export type WorkspaceTab =
  | {
      id: string;
      kind: "lookup";
      sessionId: string;
      title: string;
      session: LookupSessionWithVerdict;
    }
  | { id: string; kind: "compare"; title: string; result: CompareResult }
  | { id: string; kind: "bulk"; title: string; results: BulkResult[] };

/** Shared lookup state so the top-nav search and the workspace body stay in sync. */
export interface IdeLookupContextValue {
  runLookup: (raw: string) => Promise<void>;
  /** Submit one segment — builds an incremental bulk tab when bulk is allowed. */
  appendLookupSegment: (segment: string) => Promise<void>;
  runCompare: (left: string, right: string) => Promise<void>;
  busy: boolean;
  /** What kind of work is in flight — drives loading chrome. */
  busyKind: "lookup" | "bulk" | null;
  error: string | null;
  clearError: () => void;
  bulkAllowed: boolean;
  compareAllowed: boolean;
  initialCompareOpen: boolean;
  history: LookupHistoryEntry[];
  bulkHistory: BulkHistoryEntry[];
  tabs: WorkspaceTab[];
  activeId: string | null;
  /** True while a deep-linked/refreshed session is loading, before its tab exists. */
  hydrating: boolean;
  activateTab: (id: string) => void;
  closeTab: (id: string) => void;
  openSession: (sessionId: string) => Promise<void>;
  openBulkHistory: (entryId: string) => void;
  removeFromHistory: (sessionId: string) => Promise<void>;
  removeBulkFromHistory: (entryId: string) => void;
  showHome: () => void;
}

const IdeLookupContext = createContext<IdeLookupContextValue | null>(null);

export const IdeLookupContextProvider = IdeLookupContext.Provider;

export function useIdeLookup(): IdeLookupContextValue | null {
  return useContext(IdeLookupContext);
}
