"use client";

import { createContext, useContext } from "react";
import type { ideBulkLookupAction, ideCompareAction } from "@/lib/ide/actions";
import type {
  LookupSessionRecord,
  LookupSessionWithVerdict,
} from "@/lib/ide/lookup-repository";

export type CompareResult = Awaited<ReturnType<typeof ideCompareAction>>;
export type BulkResult = Awaited<ReturnType<typeof ideBulkLookupAction>>["results"][number];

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
  runCompare: (left: string, right: string) => Promise<void>;
  busy: boolean;
  error: string | null;
  bulkAllowed: boolean;
  compareAllowed: boolean;
  initialCompareOpen: boolean;
  history: LookupSessionRecord[];
  tabs: WorkspaceTab[];
  activeId: string | null;
  /** True while a deep-linked/refreshed session is loading, before its tab exists. */
  hydrating: boolean;
  setActiveId: (id: string | null) => void;
  closeTab: (id: string) => void;
  openSession: (sessionId: string) => Promise<void>;
  removeFromHistory: (sessionId: string) => Promise<void>;
  showHome: () => void;
}

const IdeLookupContext = createContext<IdeLookupContextValue | null>(null);

export const IdeLookupContextProvider = IdeLookupContext.Provider;

export function useIdeLookup(): IdeLookupContextValue | null {
  return useContext(IdeLookupContext);
}
